/**
 * Uppslag av skatteavdrag i Skatteverkets allmänna tabeller.
 *
 * Grundavdrag och jobbskatteavdrag är **redan inbakade i tabellen** (SKV 433 § 2). Räkna aldrig
 * fram dem separat — det dubbelräknar.
 */
import { golvaTillHelKrona, mulProcent, type Ore } from '../money';
import type { Kolumn, Skattetabell, SkattetabellIndex, Skikt } from './parser';

export class OkandSkattetabellError extends Error {
	constructor(tabell: number, kanda: readonly number[]) {
		super(`Skattetabell ${tabell} finns inte. Kända tabeller: ${kanda.join(', ')}.`);
		this.name = 'OkandSkattetabellError';
	}
}

/** Binärsökning. Skikten är sorterade och täcker intervallet utan glapp. */
function hittaSkikt(skikt: readonly Skikt[], kronor: number): Skikt | undefined {
	let lag = 0;
	let hog = skikt.length - 1;
	while (lag <= hog) {
		const mitt = (lag + hog) >> 1;
		const s = skikt[mitt];
		if (kronor < s.franKr) hog = mitt - 1;
		else if (s.tomKr !== null && kronor > s.tomKr) lag = mitt + 1;
		else return s;
	}
	return undefined;
}

export interface Skatteuppslag {
	readonly skattOre: Ore;
	/** Hur skatten togs fram — visas i felsökning och gör resultatet granskningsbart. */
	readonly kalla: 'kronorskikt' | 'procentskikt';
	/** Satt endast för procentskikt. Hel procent av hela underlaget. */
	readonly procentsats: number | null;
}

/**
 * Slår upp skatteavdraget för ett underlag.
 *
 * Underlaget golvas till hel krona före uppslaget — tabellens intervall är heltal.
 *
 * Under 80 001 kr anger tabellen skatten i kronor. Från 80 001 kr anger den i stället en hel
 * procentsats som gäller **hela** underlaget, inte bara delen över gränsen. Se
 * `data/skattetabeller/README.md`.
 */
export function slaUppSkatt(
	index: SkattetabellIndex,
	tabell: number,
	kolumn: Kolumn,
	underlagOre: Ore
): Skatteuppslag {
	const t: Skattetabell | undefined = index.tabeller.get(tabell);
	if (!t) throw new OkandSkattetabellError(tabell, [...index.tabeller.keys()].sort((a, b) => a - b));

	// Negativt eller noll underlag ger ingen skatt. Tabellen börjar på 1 kr.
	const golvat = golvaTillHelKrona(underlagOre);
	if (golvat <= 0) return { skattOre: 0, kalla: 'kronorskikt', procentsats: null };

	const kronor = golvat / 100;
	const i = kolumn - 1;

	const kronorskikt = hittaSkikt(t.kronorskikt, kronor);
	if (kronorskikt) {
		return { skattOre: kronorskikt.kolumner[i] * 100, kalla: 'kronorskikt', procentsats: null };
	}

	const procentskikt = hittaSkikt(t.procentskikt, kronor);
	if (!procentskikt) {
		// Går inte att nå: skikten täcker 1 kr → oändligheten utan glapp, vilket parsertestet vaktar.
		throw new Error(`Inget skikt täcker ${kronor} kr i tabell ${tabell}.`);
	}
	const procentsats = procentskikt.kolumner[i];
	return { skattOre: mulProcent(golvat, procentsats), kalla: 'procentskikt', procentsats };
}
