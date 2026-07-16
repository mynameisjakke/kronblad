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
import { LonespecInput } from '$lib/schema/lonespec';
import { DATA_DIR, lasFil, skrivFil } from './store';

const krav = async <T>(sokvag: string, schema: z.ZodType<T>): Promise<T> => {
	const v = await lasFil(sokvag, schema);
	if (v === null) {
		error(404, `Hittar inte ${sokvag}. Kör \`pnpm seed\` för att lägga upp exempeldata.`);
	}
	return v;
};

const jsonFiler = async (katalog: string): Promise<string[]> => {
	try {
		const filer = await readdir(resolve(DATA_DIR, katalog));
		return filer.filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
		throw e;
	}
};

export const hamtaForetag = () => krav('foretag.json', Foretag);
export const hamtaAnstalld = (id: string) => krav(`anstallda/${id}.json`, Anstalld);
export const hamtaParametrar = (ar: string) => krav(`parametrar/${ar}.json`, Parametrar);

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
	lasFil(specSokvag(anstalldId, period), LonespecInput);

export const sparaLonespec = (spec: LonespecInput) =>
	skrivFil(specSokvag(spec.anstalldId, spec.period), LonespecInput, spec);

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
