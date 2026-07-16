/**
 * Läsning och skrivning av lönedata. Allt går via `store.ts`, som är enda stället med fs.
 */
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { error } from '@sveltejs/kit';
import type { z } from 'zod';
import { Anstalld } from '$lib/schema/anstalld';
import { Foretag } from '$lib/schema/foretag';
import { Loneart, Loneartsplan } from '$lib/schema/loneart';
import { Parametrar } from '$lib/schema/parametrar';
import { Lonespec, type LonespecInput } from '$lib/schema/lonespec';
import { dataKatalog, lasFil, skrivFil } from './store';

const krav = async <T>(sokvag: string, schema: z.ZodType<T>): Promise<T> => {
	const v = await lasFil(sokvag, schema);
	if (v === null) {
		error(404, `Hittar inte ${sokvag}. Kör \`pnpm seed\` för att lägga upp exempeldata.`);
	}
	return v;
};

const jsonFiler = async (katalog: string): Promise<string[]> => {
	try {
		const filer = await readdir(resolve(dataKatalog(), katalog));
		return filer.filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw e;
	}
};

export const hamtaForetag = () => krav('foretag.json', Foretag);
export const sparaForetag = (f: Foretag) => skrivFil('foretag.json', Foretag, f);

export const hamtaAnstalld = (id: string) => krav(`anstallda/${id}.json`, Anstalld);
export const sparaAnstalld = (a: Anstalld) => skrivFil(`anstallda/${a.id}.json`, Anstalld, a);
export const finnsAnstalld = async (id: string) =>
	(await lasFil(`anstallda/${id}.json`, Anstalld)) !== null;

export const hamtaParametrar = (ar: string) => krav(`parametrar/${ar}.json`, Parametrar);

export const sparaLoneartsplan = (lonearter: Loneart[]) =>
	skrivFil('lonearter.json', Loneartsplan, lonearter);

/** Hela planen, även inaktiva lönearter. `hamtaLoneartsplan` filtrerar bort de inaktiva. */
export const hamtaAllaLonearter = () => krav('lonearter.json', Loneartsplan);

/**
 * `"Anna"`, `"Andersson"` → `"anna-andersson"`, `"anna-andersson-2"` om den är upptagen.
 * Id:t är filnamn och URL — det måste vara stabilt och får inte krocka.
 */
export async function ledigtAnstalldId(fornamn: string, efternamn: string): Promise<string> {
	const bas =
		`${fornamn}-${efternamn}`
			.toLowerCase()
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'anstalld';

	if (!(await finnsAnstalld(bas))) return bas;
	for (let n = 2; n < 1000; n++) {
		const kandidat = `${bas}-${n}`;
		if (!(await finnsAnstalld(kandidat))) return kandidat;
	}
	throw new Error(`Hittar inget ledigt id för ${bas}.`);
}

export const hamtaLoneartsplan = async (): Promise<Map<number, Loneart>> => {
	const lonearter = await krav('lonearter.json', Loneartsplan);
	return new Map(lonearter.filter((l) => l.aktiv).map((l) => [l.kod, l]));
};

export const listaAnstallda = async (): Promise<Anstalld[]> => {
	const ider = await jsonFiler('anstallda');
	const alla = await Promise.all(ider.map((id) => hamtaAnstalld(id)));
	return alla.sort((a, b) => a.efternamn.localeCompare(b.efternamn, 'sv'));
};

export const listaPerioder = (anstalldId: string) => jsonFiler(`lonespecar/${anstalldId}`);

const specSokvag = (anstalldId: string, period: string) => `lonespecar/${anstalldId}/${period}.json`;

export const hamtaLonespec = (anstalldId: string, period: string) =>
	lasFil(specSokvag(anstalldId, period), Lonespec);

export const skrivLonespec = (spec: Lonespec) =>
	skrivFil(specSokvag(spec.anstalldId, spec.period), Lonespec, spec);

/** Alla sparade specifikationer för en anställd, i periodordning. */
export const listaLonespecar = async (anstalldId: string): Promise<Lonespec[]> => {
	const perioder = await listaPerioder(anstalldId);
	const alla = await Promise.all(perioder.map((p) => hamtaLonespec(anstalldId, p)));
	return alla.filter((l): l is Lonespec => l !== null).sort((a, b) => a.period.localeCompare(b.period));
};

/** Sista dagen i månaden. `new Date(år, månad, 0)` ger föregående månads sista dag. */
const sistaDagen = (period: string): string => {
	const [ar, manad] = period.split('-').map(Number);
	return `${period}-${String(new Date(ar, manad, 0).getDate()).padStart(2, '0')}`;
};

/** Tom specifikation för en period som inte finns än. Sparas först när något ändras. */
export const nyLonespec = (anstalldId: string, period: string): LonespecInput => ({
	schemaVersion: 1,
	id: `${anstalldId}__${period}`,
	anstalldId,
	period,
	utbetalningsdatum: `${period}-25`,
	avserPeriodFran: `${period}-01`,
	avserPeriodTom: sistaDagen(period),
	rader: [],
	skattInput: {
		tabell: null,
		kolumn: null,
		jamkningProcent: null,
		engangsskattArslonOre: null,
		extraSkatteavdragOre: null
	}
});
