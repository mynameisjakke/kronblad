/**
 * Beräkningsmotorn.
 *
 * Ren funktion. Importerar ingenting från `$app`, `$env`, `node:fs` eller Svelte. Det är därför
 * exakt samma kod kan köra på servern vid sparning och i webbläsaren för direktförhandsvisning —
 * ingen dubblerad logik, ingen väntan på nätverket.
 *
 * Pipelinen är åtta namngivna steg. Varje steg exporteras och testas för sig.
 */
import type { Anstalld } from '../schema/anstalld';
import type { Foretag } from '../schema/foretag';
import type { Loneart } from '../schema/loneart';
import type { Parametrar } from '../schema/parametrar';
import type {
	AckumulatorSnapshot,
	BeraknatResultat,
	Lonerad,
	Lonespec,
	Skatteresultat,
	Underlag,
	Varning
} from '../schema/lonespec';
import type { Kolumn, SkattetabellIndex } from './skatt/parser';
import { slaUppSkatt } from './skatt/uppslag';
import { GRUPPORDNING } from '../schema/loneart';
import {
	delaSchablon,
	karensavdragsrader,
	raknaBelopp,
	semestertillaggsrad
} from './expandera';
import {
	semesterarFor,
	semesterparametrar,
	beraknaSemestersaldo,
	rensaForfallnaSparade,
	type Semesterparametrar
} from './semester';
import { tomtSemestersaldo, type SemesterSaldo } from '../schema/semester';
import {
	golvaTillHelKrona,
	mulProcent,
	oresavrundning,
	oresavrundningsdifferens,
	summera,
	type Ore
} from './money';

/** Stämplas in i varje specifikation. Höj vid ändringar som flyttar siffror. */
export const MOTOR_VERSION = 'motor@1';

/**
 * Vad motorn faktiskt behöver ur en tidigare lönespecifikation.
 *
 * Avsiktligt smalare än `Lonespec`: en sparad specifikation bär ögonblicksbilder av parametrar,
 * företag och anställd, och inget av det behövs för att vika ihop en ackumulator. Den smala typen
 * gör att servern kan skicka historiken till webbläsarens förhandsvisning utan att skicka
 * hundratals kilobyte — och `Lonespec` uppfyller den strukturellt, så inget behöver konverteras.
 */
export interface Historikpost {
	readonly period: string;
	readonly resultat: {
		readonly underlag: Pick<
			Underlag,
			'kontantbruttoOre' | 'engangsUnderlagOre' | 'formansbruttoOre' | 'skattefriaErsattningarOre'
		>;
		readonly skatt: Pick<Skatteresultat, 'totalOre'>;
		readonly attUtbetalaOre: Ore;
		readonly semester: { readonly uttag: { betald: number; obetald: number; sparad: number } };
	};
}

export interface BeraknaInput {
	readonly lonespec: Pick<Lonespec, 'rader' | 'skattInput' | 'period'>;
	readonly anstalld: Anstalld;
	readonly foretag: Foretag;
	readonly parametrar: Parametrar;
	readonly loneartsplan: ReadonlyMap<number, Loneart>;
	readonly skattetabell: SkattetabellIndex;
	/**
	 * Tidigare specifikationer för samma anställd. Ackumulatorerna viks fram ur strömmen.
	 *
	 * Skickas den tom blir årets värden lika med periodens — vilket ser rimligt ut i januari och
	 * är fel i alla andra månader.
	 */
	readonly historik: readonly Historikpost[];
}

export class OkandLoneartError extends Error {
	constructor(kod: number) {
		super(`Löneart ${kod} finns inte i löneartsplanen.`);
		this.name = 'OkandLoneartError';
	}
}

// ── (1) expandera ────────────────────────────────────────────────────────────────────────────
/**
 * Räknar fram belopp och vecklar ut makrorader.
 *
 * En rad in kan bli tre ut (karensavdrag) eller två (schablon över gränsen). Mellanleden skrivs
 * ut i stället för att gömmas — det är så en anställd kan kontrollräkna sin lön.
 */
export function expandera(
	rader: readonly Lonerad[],
	loneartsplan: ReadonlyMap<number, Loneart>,
	anstalld: Anstalld,
	parametrar: Parametrar,
	semesterP: Semesterparametrar
): Lonerad[] {
	return rader.flatMap((rad) => {
		const loneart = loneartsplan.get(rad.loneartKod);
		if (!loneart) return [rad]; // klassificera() kastar strax; låt felet komma därifrån.

		if (loneart.makro === 'karensavdrag') return karensavdragsrader(rad, anstalld, parametrar);
		if (loneart.makro === 'semestertillagg') {
			return [semestertillaggsrad(rad, anstalld, semesterP.semestertillaggProcent)];
		}
		if (loneart.effekt.schablon) return delaSchablon(raknaBelopp(rad), loneart, parametrar);

		return [raknaBelopp(rad)];
	});
}

// ── (2) klassificera ─────────────────────────────────────────────────────────────────────────
export interface KlassadRad {
	readonly rad: Lonerad;
	readonly loneart: Loneart;
}

/** Okänd löneartskod är ett hårt fel. Att tyst tappa en rad vore att tyst ändra någons lön. */
export function klassificera(
	rader: readonly Lonerad[],
	loneartsplan: ReadonlyMap<number, Loneart>
): KlassadRad[] {
	return rader.map((rad) => {
		const loneart = loneartsplan.get(rad.loneartKod);
		if (!loneart) throw new OkandLoneartError(rad.loneartKod);
		return { rad, loneart };
	});
}

// ── (3) beraknaUnderlag ──────────────────────────────────────────────────────────────────────
export function beraknaUnderlag(rader: readonly KlassadRad[]): Underlag {
	const summaDar = (predikat: (r: KlassadRad) => boolean) =>
		summera(rader.filter(predikat).map((r) => r.rad.beloppOre));

	const kontantbruttoOre = summaDar((r) => r.loneart.effekt.kontantunderlag && !r.loneart.effekt.engangsskatt);
	const engangsUnderlagOre = summaDar((r) => r.loneart.effekt.kontantunderlag && r.loneart.effekt.engangsskatt);

	const formanerOre = summaDar((r) => r.loneart.effekt.formansunderlag);
	const nettoloneavdragOre = summaDar((r) => r.loneart.effekt.reducerarFormansvarde);
	// Ett nettolöneavdrag kan nolla en förmån men aldrig göra den negativ.
	const formansbruttoOre = Math.max(0, formanerOre - Math.abs(nettoloneavdragOre));

	// Skattefria ersättningar och nettolönehändelser gör samma sak ekonomiskt: de betalas ut utan
	// att röra något skatteunderlag. Skillnaden är vilken rad de hamnar på, så gruppen — inte
	// flaggan — avgör vilken hink de räknas i.
	const utbetalasUtanSkatt = (r: KlassadRad) => r.loneart.effekt.nettoutbetalning;
	const skattefriaErsattningarOre = summaDar(
		(r) => utbetalasUtanSkatt(r) && r.loneart.grupp === 'kostnadsersattning'
	);
	const nettohandelserOre = summaDar(
		(r) => utbetalasUtanSkatt(r) && r.loneart.grupp !== 'kostnadsersattning'
	);

	// Skatteunderlaget anges i hela kronor.
	const underlagSkattOre = golvaTillHelKrona(kontantbruttoOre + formansbruttoOre);

	return {
		kontantbruttoOre,
		formansbruttoOre,
		engangsUnderlagOre,
		skattefriaErsattningarOre,
		nettohandelserOre,
		underlagSkattOre,
		// Innehåller förmånen, som sedan dras av i beraknaNetto. Se kommentaren där.
		underlagUtbetalningOre: kontantbruttoOre + engangsUnderlagOre + formansbruttoOre
	};
}

// ── (4) beraknaSkatt ─────────────────────────────────────────────────────────────────────────
function engangsskattProcentFor(parametrar: Parametrar, kolumn: Kolumn, arslonOre: Ore): number {
	const trappa = parametrar.engangsskattTrappa.find((t) => t.kolumn === kolumn);
	if (!trappa) return 0;
	for (const steg of trappa.steg) {
		if (steg.tomArslonOre === null || arslonOre <= steg.tomArslonOre) return steg.procent;
	}
	return trappa.steg.at(-1)?.procent ?? 0;
}

/**
 * Turordning: jämkning → tabelluppslag → 30 % schablon.
 *
 * Jämkning ERSÄTTER tabellen, den justerar den inte. Engångsskatt räknas separat och läggs till —
 * engångsbeloppen ligger utanför tabellunderlaget.
 */
export function beraknaSkatt(
	underlag: Underlag,
	input: BeraknaInput
): Skatteresultat {
	const { lonespec, anstalld, parametrar, skattetabell } = input;
	const s = lonespec.skattInput;

	const tabell = s.tabell ?? anstalld.skatt.tabell;
	const kolumn = (s.kolumn ?? anstalld.skatt.kolumn) as Kolumn;
	const jamkning = s.jamkningProcent ?? anstalld.skatt.jamkningProcent;
	const extraSkatteavdragOre = s.extraSkatteavdragOre ?? anstalld.skatt.extraSkatteavdragOre ?? 0;

	let metod: Skatteresultat['metod'];
	let tabellskattOre: Ore;

	if (jamkning !== null) {
		metod = 'jamkning';
		tabellskattOre = mulProcent(underlag.underlagSkattOre, jamkning);
	} else if (tabell !== null) {
		metod = 'tabell';
		tabellskattOre = slaUppSkatt(skattetabell, tabell, kolumn, underlag.underlagSkattOre).skattOre;
	} else {
		metod = 'schablon30';
		tabellskattOre = mulProcent(underlag.underlagSkattOre, parametrar.schablonskattProcent);
	}

	let engangsskattOre: Ore = 0;
	let engangsskattProcent: number | null = null;
	if (underlag.engangsUnderlagOre !== 0) {
		const arslon = s.engangsskattArslonOre ?? (anstalld.lon.manadslonOre ?? 0) * 12;
		engangsskattProcent = engangsskattProcentFor(parametrar, kolumn, arslon);
		engangsskattOre = mulProcent(underlag.engangsUnderlagOre, engangsskattProcent);
	}

	return {
		metod,
		tabellskattOre,
		engangsskattOre,
		engangsskattProcent,
		extraSkatteavdragOre,
		totalOre: tabellskattOre + engangsskattOre + extraSkatteavdragOre
	};
}

// ── (5) beraknaNetto ─────────────────────────────────────────────────────────────────────────
/**
 * Utbetalningen, före öresavrundning.
 *
 * Förmånen läggs till och dras av igen. Det ser onödigt ut men är hela poängen: `underlagUtbetalning`
 * innehåller förmånen, så att specifikationen kan visa "du beskattades för 48 000" och sedan räkna
 * bort de 3 000 du inte fick i pengar. De två posterna tar ut varandra exakt, och kvar blir bara
 * skatteeffekten — vilket är precis vad en förmån ska göra.
 *
 * Att bara dra av förmånen utan att först lägga till den vore att låta den anställda betala
 * förmånsvärdet kontant. Det är den vanligaste buggen i förmånshantering.
 */
export function beraknaNetto(underlag: Underlag, skatt: Skatteresultat): Ore {
	return (
		underlag.underlagUtbetalningOre -
		skatt.totalOre -
		underlag.formansbruttoOre +
		underlag.skattefriaErsattningarOre +
		underlag.nettohandelserOre
	);
}

// ── (7) ackumulatorer ────────────────────────────────────────────────────────────────────────
const arAv = (period: string) => Number(period.slice(0, 4));

const tomtSnapshot = (kalenderar: number, tomPeriod: string): AckumulatorSnapshot => ({
	kalenderar,
	tomPeriod,
	bruttolonOre: 0,
	formanerOre: 0,
	avdragenSkattOre: 0,
	nettolonOre: 0,
	skattefriaErsattningarOre: 0
});

/**
 * Viker ihop ingående balanser och tidigare specifikationer för samma kalenderår.
 *
 * Läser aldrig föregående specifikations utgående värde för att räkna fram det här — det kedjar
 * fel. Ackumulatorn härleds alltid ur strömmen. Följden är att en rättad marsspecifikation
 * automatiskt gör april rätt.
 */
export function beraknaIngaendeAckumulator(
	period: string,
	historik: readonly Historikpost[],
	anstalld: Anstalld
): AckumulatorSnapshot {
	const ar = arAv(period);
	const tidigare = historik.filter((l) => arAv(l.period) === ar && l.period < period);

	// Vad som gällde innan systemet tog över. Utan detta blir alla mitt-i-året-starter fel.
	const ingaende = anstalld.ingaendeBalanser.kalenderar.find((k) => k.ar === ar);
	const start: AckumulatorSnapshot = ingaende
		? { ...tomtSnapshot(ar, period), ...ingaende, kalenderar: ar, tomPeriod: period }
		: tomtSnapshot(ar, period);

	return tidigare.reduce<AckumulatorSnapshot>(
		(ack, l) => ({
			...ack,
			bruttolonOre:
				ack.bruttolonOre + l.resultat.underlag.kontantbruttoOre + l.resultat.underlag.engangsUnderlagOre,
			formanerOre: ack.formanerOre + l.resultat.underlag.formansbruttoOre,
			avdragenSkattOre: ack.avdragenSkattOre + l.resultat.skatt.totalOre,
			nettolonOre: ack.nettolonOre + l.resultat.attUtbetalaOre,
			skattefriaErsattningarOre:
				ack.skattefriaErsattningarOre + l.resultat.underlag.skattefriaErsattningarOre
		}),
		start
	);
}

// ── semester ─────────────────────────────────────────────────────────────────────────────────
/**
 * Uttagna dagar per sort. Nycklas på RADENS datum, inte specifikationens period: semester uttagen
 * i mars hör till semesteråret 2025/2026 även när den syns på aprilspecifikationen.
 */
export function uttagnaDagar(
	rader: readonly KlassadRad[],
	semesterar: string
): { betald: number; obetald: number; sparad: number } {
	const uttag = { betald: 0, obetald: 0, sparad: 0 };
	for (const { rad, loneart } of rader) {
		const sort = loneart.semesterpaverkan.forbrukarDagar;
		if (!sort) continue;
		const datum = rad.fromDatum;
		if (datum && semesterarFor(datum) !== semesterar) continue;
		uttag[sort] += rad.antal ?? 0;
	}
	return uttag;
}

/** Ingående saldo: den anställdas öppningsbalans minus allt som tagits ut i tidigare perioder. */
export function beraknaIngaendeSemester(
	semesterar: string,
	historik: readonly Historikpost[],
	period: string,
	anstalld: Anstalld
): SemesterSaldo {
	const start = anstalld.ingaendeBalanser.semester ?? tomtSemestersaldo(semesterar);
	const tidigare = historik.filter((l) => l.period < period);

	const uttag = tidigare.reduce(
		(sum, l) => {
			const u = l.resultat.semester?.uttag;
			if (!u) return sum;
			return {
				betald: sum.betald + u.betald,
				obetald: sum.obetald + u.obetald,
				sparad: sum.sparad + u.sparad
			};
		},
		{ betald: 0, obetald: 0, sparad: 0 }
	);

	const { kvar } = rensaForfallnaSparade(start.sparade, semesterar);
	return {
		...start,
		semesterar,
		sparade: kvar,
		betaldaDagar: start.betaldaDagar - uttag.betald,
		obetaldaDagar: start.obetaldaDagar - uttag.obetald
	};
}

// ── (8) sortering ────────────────────────────────────────────────────────────────────────────
const GRUPPINDEX = new Map(GRUPPORDNING.map((g, i) => [g, i]));

// ── pipeline ─────────────────────────────────────────────────────────────────────────────────
export function beraknaLonespec(input: BeraknaInput): BeraknatResultat {
	const varningar: Varning[] = [];
	const semesterP = semesterparametrar(input.anstalld, input.parametrar);

	const expanderade = expandera(
		input.lonespec.rader,
		input.loneartsplan,
		input.anstalld,
		input.parametrar,
		semesterP
	);
	const klassade = klassificera(expanderade, input.loneartsplan);

	const underlag = beraknaUnderlag(klassade);
	const skatt = beraknaSkatt(underlag, input);
	const nettoOre = beraknaNetto(underlag, skatt);

	const avrundningOre = oresavrundningsdifferens(nettoOre);
	const attUtbetalaOre = oresavrundning(nettoOre);

	if (attUtbetalaOre < 0) {
		varningar.push({
			niva: 'varning',
			text: 'Nettolönen är negativ — specifikationen ger en löneskuld i stället för en utbetalning.'
		});
	}
	if (skatt.metod === 'schablon30') {
		varningar.push({
			niva: 'varning',
			text: 'Varken skattetabell eller jämkning är satt. Skatten är beräknad med 30 % schablon.'
		});
	}

	const ingaende = beraknaIngaendeAckumulator(input.lonespec.period, input.historik, input.anstalld);
	const bruttoDennaPeriod = underlag.kontantbruttoOre + underlag.engangsUnderlagOre;
	const utgaende: AckumulatorSnapshot = {
		...ingaende,
		bruttolonOre: ingaende.bruttolonOre + bruttoDennaPeriod,
		formanerOre: ingaende.formanerOre + underlag.formansbruttoOre,
		avdragenSkattOre: ingaende.avdragenSkattOre + skatt.totalOre,
		nettolonOre: ingaende.nettolonOre + attUtbetalaOre,
		skattefriaErsattningarOre: ingaende.skattefriaErsattningarOre + underlag.skattefriaErsattningarOre
	};

	// ── semester ──
	// Semesteråret följer specifikationens period; enskilda rader kan höra till ett annat och
	// filtreras i uttagnaDagar().
	const semesterar = semesterarFor(`${input.lonespec.period}-01`);
	const ingaendeSemester = beraknaIngaendeSemester(
		semesterar,
		input.historik,
		input.lonespec.period,
		input.anstalld
	);
	const uttag = uttagnaDagar(klassade, semesterar);
	const { forfallna } = rensaForfallnaSparade(
		input.anstalld.ingaendeBalanser.semester?.sparade ?? [],
		semesterar
	);
	const forfallnaDagar = forfallna.reduce((n, s) => n + s.dagar, 0);
	const utgaendeSemester = beraknaSemestersaldo(ingaendeSemester, uttag, semesterar);

	if (forfallnaDagar > 0) {
		varningar.push({
			niva: 'varning',
			text: `${forfallnaDagar} sparade semesterdagar har passerat femårsgränsen och förfallit.`
		});
	}
	if (utgaendeSemester.betaldaDagar < 0) {
		varningar.push({
			niva: 'varning',
			text: `Fler betalda semesterdagar är uttagna än intjänade (${utgaendeSemester.betaldaDagar}).`
		});
	}

	// Sammalöneregeln är olämplig när rörliga delar är minst 10 % av lönen (semesterlagen 16 §).
	// Motorn byter aldrig regel i tysthet — den säger till.
	if (semesterP.regel === 'sammalone' && bruttoDennaPeriod > 0) {
		const rorligt = summera(
			klassade.filter((r) => r.loneart.semesterpaverkan.rorligLonedel).map((r) => r.rad.beloppOre)
		);
		if (rorligt / bruttoDennaPeriod >= 0.1) {
			varningar.push({
				niva: 'info',
				text: `Rörliga lönedelar är ${Math.round((rorligt / bruttoDennaPeriod) * 100)} % av bruttolönen. Semesterlagen 16 § kan kräva procentregeln i stället för sammalöneregeln.`
			});
		}
	}

	// Arbetsgivaravgifter dras aldrig från den anställda. Visas bara som informationspost.
	const avgiftsunderlag = bruttoDennaPeriod + underlag.formansbruttoOre;
	const avgiftOre = mulProcent(avgiftsunderlag, input.parametrar.arbetsgivaravgiftProcent);

	const rader = klassade
		.map(({ rad, loneart }) => ({
			rad,
			grupp: loneart.grupp,
			sortering: loneart.visning.sortering,
			visaAntal: loneart.visning.visaAntal,
			visaAPris: loneart.visning.visaAPris,
			visaDatumintervall: loneart.visning.visaDatumintervall
		}))
		.sort((a, b) => {
			const g = GRUPPINDEX.get(a.grupp)! - GRUPPINDEX.get(b.grupp)!;
			if (g !== 0) return g;
			if (a.sortering !== b.sortering) return a.sortering - b.sortering;
			return (a.rad.fromDatum ?? '').localeCompare(b.rad.fromDatum ?? '');
		});

	return {
		rader,
		underlag,
		skatt,
		semester: {
			ingaende: ingaendeSemester,
			utgaende: utgaendeSemester,
			uttag,
			forfallnaDagar
		},
		nettoOre,
		avrundningOre,
		attUtbetalaOre,
		ackumulator: { ingaende, utgaende },
		arbetsgivarkostnad: { avgiftOre, totalkostnadOre: avgiftsunderlag + avgiftOre },
		varningar
	};
}
