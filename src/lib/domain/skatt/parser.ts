/**
 * Parser för Skatteverkets allmänna skattetabeller.
 *
 * Ren funktion: tar filens innehåll som sträng, returnerar ett uppslagsindex. Ingen fs, ingen
 * nätverkstrafik. Se `src/lib/data/skattetabeller/README.md` för filens ursprung och format.
 *
 * Formatet har **fast kolumnbredd** — fälten får inte delas på whitespace. Rader med höga belopp
 * löper ihop utan avgränsare:
 *
 *     30B29  79801  80000239922365920554211862774627746
 *                        └────┴────┴────┴────┴────┴──── kolumn 1–6, 5 tecken styck
 */

/** 1-baserade positioner ur Skatteverkets tekniska beskrivning, som 0-baserade slice-index. */
const FALT = {
	period: [0, 2],
	typ: [2, 3],
	tabell: [3, 5],
	franKr: [5, 12],
	tomKr: [12, 19]
} as const;

const KOLUMN_START = 19;
const KOLUMN_BREDD = 5;
const ANTAL_KOLUMNER = 6;
const RADLANGD = 49;

/** Endast månadstabeller stöds. Skatteverket publicerar även vecko- och tvåveckorstabeller. */
const PERIOD_MANAD = '30';

export const LAGSTA_TABELL = 29;
export const HOGSTA_TABELL = 42;

/** Skattekolumn 1–6. Se SKV 433 § 3. Kolumn 1 = lön, under 66 år vid årets ingång. */
export type Kolumn = 1 | 2 | 3 | 4 | 5 | 6;

export type Kolumnvarden = readonly [number, number, number, number, number, number];

export interface Skikt {
	/** Inkomstintervallets nedre gräns i hela kronor, inklusive. */
	readonly franKr: number;
	/** Övre gräns i hela kronor, inklusive. `null` = öppet, dvs. tabellens högsta skikt. */
	readonly tomKr: number | null;
	/**
	 * Kolumn 1–6. För kronorskikt: skatt i hela kronor. För procentskikt: hel procent av
	 * **hela** underlaget — inte bara delen över 80 000 kr. Se README för beviset.
	 */
	readonly kolumner: Kolumnvarden;
}

export interface Skattetabell {
	readonly tabell: number;
	/** Skikt med skatt angiven i kronor. Upp till och med 80 000 kr. */
	readonly kronorskikt: readonly Skikt[];
	/** Skikt med skatt angiven i procent. Från 80 001 kr. Sista skiktet har `tomKr: null`. */
	readonly procentskikt: readonly Skikt[];
}

export interface SkattetabellIndex {
	readonly tabeller: ReadonlyMap<number, Skattetabell>;
}

/**
 * Bygger ett index ur färdiga tabeller.
 *
 * Behövs för att skicka tabellen till webbläsaren: ett `Map` överlever inte serialisering, men
 * `Skattetabell` är rena arrayer och tal. Servern skickar bara den anställdas egen tabell — 1 av
 * 14, ca 10 kB — och klienten bygger tillbaka indexet så att motorn kan köra direkt i
 * förhandsvisningen.
 */
export const skattetabellIndexAv = (tabeller: readonly Skattetabell[]): SkattetabellIndex => ({
	tabeller: new Map(tabeller.map((t) => [t.tabell, t]))
});

export class SkattetabellFormatError extends Error {
	constructor(radnummer: number, orsak: string, rad: string) {
		super(`Rad ${radnummer}: ${orsak}\n  ${JSON.stringify(rad)}`);
		this.name = 'SkattetabellFormatError';
	}
}

const heltal = (rad: string, radnummer: number, falt: readonly [number, number], namn: string) => {
	const text = rad.slice(falt[0], falt[1]).trim();
	if (!/^\d+$/.test(text)) {
		throw new SkattetabellFormatError(radnummer, `${namn} är inte ett heltal: ${JSON.stringify(text)}`, rad);
	}
	return Number(text);
};

/** Tar bort UTF-8 BOM. Filen från Skatteverket inleds med EF BB BF. */
const utanBom = (text: string) => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);

export function parseSkattetabell(filinnehall: string): SkattetabellIndex {
	const rader = utanBom(filinnehall)
		.split('\n')
		.map((r) => r.replace(/\r$/, ''))
		.filter((r) => r.length > 0);

	if (rader.length === 0) throw new Error('Skattetabellsfilen är tom.');

	const kronor = new Map<number, Skikt[]>();
	const procent = new Map<number, Skikt[]>();

	rader.forEach((rad, i) => {
		const radnummer = i + 1;

		if (rad.length !== RADLANGD) {
			throw new SkattetabellFormatError(radnummer, `förväntade ${RADLANGD} tecken, fick ${rad.length}`, rad);
		}

		const period = rad.slice(...FALT.period);
		if (period !== PERIOD_MANAD) {
			throw new SkattetabellFormatError(radnummer, `okänd period ${JSON.stringify(period)}, väntade "30"`, rad);
		}

		const typ = rad.slice(...FALT.typ);
		if (typ !== 'B' && typ !== '%') {
			throw new SkattetabellFormatError(radnummer, `okänd typ ${JSON.stringify(typ)}, väntade "B" eller "%"`, rad);
		}

		const tabell = heltal(rad, radnummer, FALT.tabell, 'tabellnummer');
		if (tabell < LAGSTA_TABELL || tabell > HOGSTA_TABELL) {
			throw new SkattetabellFormatError(radnummer, `tabell ${tabell} utanför ${LAGSTA_TABELL}–${HOGSTA_TABELL}`, rad);
		}

		const franKr = heltal(rad, radnummer, FALT.franKr, 'inkomst från och med');

		// Blankt tom-fält = öppet intervall. Förekommer exakt en gång per tabell, i högsta skiktet.
		const tomText = rad.slice(...FALT.tomKr).trim();
		const tomKr = tomText === '' ? null : heltal(rad, radnummer, FALT.tomKr, 'inkomst till och med');
		if (tomKr !== null && tomKr < franKr) {
			throw new SkattetabellFormatError(radnummer, `intervallet slutar (${tomKr}) före det börjar (${franKr})`, rad);
		}

		const kolumner = Array.from({ length: ANTAL_KOLUMNER }, (_, k) => {
			const start = KOLUMN_START + k * KOLUMN_BREDD;
			return heltal(rad, radnummer, [start, start + KOLUMN_BREDD], `kolumn ${k + 1}`);
		}) as unknown as Kolumnvarden;

		const skikt: Skikt = { franKr, tomKr, kolumner };
		const mal = typ === 'B' ? kronor : procent;
		const lista = mal.get(tabell);
		if (lista) lista.push(skikt);
		else mal.set(tabell, [skikt]);
	});

	const tabellnummer = [...new Set([...kronor.keys(), ...procent.keys()])].sort((a, b) => a - b);
	const tabeller = new Map<number, Skattetabell>();

	for (const tabell of tabellnummer) {
		const sortera = (s: Skikt[]) => [...s].sort((a, b) => a.franKr - b.franKr);
		tabeller.set(tabell, {
			tabell,
			kronorskikt: sortera(kronor.get(tabell) ?? []),
			procentskikt: sortera(procent.get(tabell) ?? [])
		});
	}

	return { tabeller };
}
