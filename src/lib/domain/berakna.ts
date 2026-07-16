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
	avrundaTillOre,
	golvaTillHelKrona,
	mulProcent,
	oresavrundning,
	oresavrundningsdifferens,
	summera,
	type Ore
} from './money';

/** Stämplas in i varje specifikation. Höj vid ändringar som flyttar siffror. */
export const MOTOR_VERSION = 'motor@1';

export interface BeraknaInput {
	readonly lonespec: Pick<Lonespec, 'rader' | 'skattInput' | 'period'>;
	readonly anstalld: Anstalld;
	readonly foretag: Foretag;
	readonly parametrar: Parametrar;
	readonly loneartsplan: ReadonlyMap<number, Loneart>;
	readonly skattetabell: SkattetabellIndex;
	/** Tidigare specifikationer för samma anställd. Ackumulatorerna viks fram ur strömmen. */
	readonly historik: readonly Lonespec[];
}

export class OkandLoneartError extends Error {
	constructor(kod: number) {
		super(`Löneart ${kod} finns inte i löneartsplanen.`);
		this.name = 'OkandLoneartError';
	}
}

// ── (1) expandera ────────────────────────────────────────────────────────────────────────────
/**
 * Räknar fram belopp ur antal × à-pris.
 *
 * Makrona (karensavdragstrion, schablonuppdelning av mil och traktamente, semestertillägg) läggs
 * till i senare faser och hakar i här.
 */
export function expandera(rader: readonly Lonerad[]): Lonerad[] {
	return rader.map((rad) => {
		if (rad.beloppLast) return rad;
		if (rad.antal === null || rad.aPrisOre === null) return rad;
		return { ...rad, beloppOre: avrundaTillOre(rad.antal * rad.aPrisOre) };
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

	const skattefriaErsattningarOre = summaDar((r) => r.loneart.effekt.schablon !== null);
	const nettohandelserOre = summaDar((r) => r.loneart.effekt.nettoutbetalning);

	// Skatteunderlaget anges i hela kronor.
	const underlagSkattOre = golvaTillHelKrona(kontantbruttoOre + formansbruttoOre);

	return {
		kontantbruttoOre,
		formansbruttoOre,
		engangsUnderlagOre,
		skattefriaErsattningarOre,
		nettohandelserOre,
		underlagSkattOre,
		// Fylls i av beraknaNetto — hålls ihop här för att typen ska vara en enda sanning.
		underlagUtbetalningOre: 0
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
 * Förmånen dras av igen här. Den anställda beskattas för den men får inga pengar — nettoeffekten
 * på utbetalningen är exakt noll, bara skatten rör sig.
 */
export function beraknaNetto(underlag: Underlag, skatt: Skatteresultat): Ore {
	return (
		underlag.kontantbruttoOre +
		underlag.engangsUnderlagOre -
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
 * Viker ihop tidigare specifikationer för samma kalenderår.
 *
 * Läser aldrig föregående specifikations utgående värde för att räkna fram det här — det kedjar
 * fel. Ackumulatorn härleds alltid ur strömmen.
 */
export function beraknaIngaendeAckumulator(
	period: string,
	historik: readonly Lonespec[]
): AckumulatorSnapshot {
	const ar = arAv(period);
	const tidigare = historik.filter((l) => arAv(l.period) === ar && l.period < period);

	return tidigare.reduce<AckumulatorSnapshot>(
		(ack, l) => ({
			...ack,
			bruttolonOre: ack.bruttolonOre + l.resultat.underlag.kontantbruttoOre + l.resultat.underlag.engangsUnderlagOre,
			formanerOre: ack.formanerOre + l.resultat.underlag.formansbruttoOre,
			avdragenSkattOre: ack.avdragenSkattOre + l.resultat.skatt.totalOre,
			nettolonOre: ack.nettolonOre + l.resultat.attUtbetalaOre,
			skattefriaErsattningarOre: ack.skattefriaErsattningarOre + l.resultat.underlag.skattefriaErsattningarOre
		}),
		tomtSnapshot(ar, period)
	);
}

// ── (8) sortering ────────────────────────────────────────────────────────────────────────────
const GRUPPINDEX = new Map(GRUPPORDNING.map((g, i) => [g, i]));

// ── pipeline ─────────────────────────────────────────────────────────────────────────────────
export function beraknaLonespec(input: BeraknaInput): BeraknatResultat {
	const varningar: Varning[] = [];

	const expanderade = expandera(input.lonespec.rader);
	const klassade = klassificera(expanderade, input.loneartsplan);

	const underlagBas = beraknaUnderlag(klassade);
	const skatt = beraknaSkatt(underlagBas, input);
	const nettoOre = beraknaNetto(underlagBas, skatt);

	const underlag: Underlag = {
		...underlagBas,
		underlagUtbetalningOre: underlagBas.kontantbruttoOre + underlagBas.engangsUnderlagOre
	};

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

	const ingaende = beraknaIngaendeAckumulator(input.lonespec.period, input.historik);
	const bruttoDennaPeriod = underlag.kontantbruttoOre + underlag.engangsUnderlagOre;
	const utgaende: AckumulatorSnapshot = {
		...ingaende,
		bruttolonOre: ingaende.bruttolonOre + bruttoDennaPeriod,
		formanerOre: ingaende.formanerOre + underlag.formansbruttoOre,
		avdragenSkattOre: ingaende.avdragenSkattOre + skatt.totalOre,
		nettolonOre: ingaende.nettolonOre + attUtbetalaOre,
		skattefriaErsattningarOre: ingaende.skattefriaErsattningarOre + underlag.skattefriaErsattningarOre
	};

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
		nettoOre,
		avrundningOre,
		attUtbetalaOre,
		ackumulator: { ingaende, utgaende },
		arbetsgivarkostnad: { avgiftOre, totalkostnadOre: avgiftsunderlag + avgiftOre },
		varningar
	};
}
