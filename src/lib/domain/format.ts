/**
 * Formatering för svensk lönespecifikation.
 *
 * Egen implementation i stället för Intl.NumberFormat: ICU byter tusentalsavgränsare mellan
 * versioner (vanligt mellanslag, U+00A0, U+202F) och en lönespecifikation ska se likadan ut i
 * webbläsaren som i PDF:en, oavsett var den renderas.
 */
import type { Ore } from './money';

/** Hårt mellanslag (U+00A0). Ett belopp får aldrig radbrytas mitt itu. */
const NBSP = ' ';

/** `42350_00` → `"42 350,00"`. Alltid två decimaler, aldrig valutasuffix — det står i kolumnrubriken. */
export function formateraOre(belopp: Ore): string {
	const negativ = belopp < 0;
	const abs = Math.abs(belopp);
	const kronor = Math.trunc(abs / 100);
	const ore = abs % 100;

	const grupperat = String(kronor).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
	const tecken = negativ ? '−' : ''; // U+2212 minus, inte bindestreck

	return `${tecken}${grupperat},${String(ore).padStart(2, '0')}`;
}

/** `42350_00` → `"42 350,00 kr"`. Används där enheten inte framgår av sammanhanget. */
export const formateraKronor = (belopp: Ore): string => `${formateraOre(belopp)}${NBSP}kr`;

/** `1` → `"1,00"`, `12.5` → `"12,50"`. Antal visas med två decimaler; `0,5 dag` förekommer. */
export function formateraAntal(antal: number): string {
	const negativ = antal < 0;
	const abs = Math.abs(antal);
	const heltal = Math.trunc(abs);
	const decimaler = Math.round((abs - heltal) * 100);
	const grupperat = String(heltal).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
	return `${negativ ? '−' : ''}${grupperat},${String(decimaler).padStart(2, '0')}`;
}

export const formateraProcent = (procent: number): string =>
	`${String(procent).replace('.', ',')}${NBSP}%`;

/**
 * `"2026-01-01"`, `"2026-01-31"` → `"2026-01-01 – 01-31"`. Samma år och månad skrivs kort.
 * Rader på en lönespecifikation refererar rutinmässigt olika månader (avräkningsperiod), så
 * datumintervallet måste alltid vara läsbart.
 */
export function formateraDatumintervall(from: string | null, tom: string | null): string {
	if (!from && !tom) return '';
	if (!tom || from === tom) return from ?? '';
	if (!from) return `– ${tom}`;

	const [fa, fm] = from.split('-');
	const [ta, tm, td] = tom.split('-');
	if (fa === ta && fm === tm) return `${from}${NBSP}–${NBSP}${td}`;
	if (fa === ta) return `${from}${NBSP}–${NBSP}${tm}-${td}`;
	return `${from}${NBSP}–${NBSP}${tom}`;
}

/** `"2026-01"` → `"januari 2026"`. */
const MANADER = [
	'januari', 'februari', 'mars', 'april', 'maj', 'juni',
	'juli', 'augusti', 'september', 'oktober', 'november', 'december'
];

export function formateraPeriod(period: string): string {
	const [ar, manad] = period.split('-');
	return `${MANADER[Number(manad) - 1]} ${ar}`;
}

/** Filnamnsvänlig sträng: å/ä/ö → a/a/o, allt annat utanför [A-Za-z0-9_-] bort. */
export function slug(text: string): string {
	return text
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^A-Za-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '');
}
