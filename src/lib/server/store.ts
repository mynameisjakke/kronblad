/**
 * Enda stället i kodbasen som rör filsystemet.
 *
 * Skrivningar går via temporärfil + rename: en krasch mitt i en skrivning kan aldrig lämna en
 * halvskriven lönespecifikation. Zod validerar både på väg in och på väg ut — en motorbugg ska
 * fastna vid gränsen, inte upptäckas när filen läses ett halvår senare.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { env } from '$env/dynamic/private';
import type { z } from 'zod';

/** Tester pekar om den här till en tmpdir. */
export const DATA_DIR = resolve(env.DATA_DIR ?? 'data');

const absolut = (relativ: string) => resolve(DATA_DIR, relativ);

/** En löftekedja per sökväg. En användare, men två flikar är ett verkligt scenario. */
const las = new Map<string, Promise<unknown>>();

async function medLas<T>(sokvag: string, fn: () => Promise<T>): Promise<T> {
	const foregaende = las.get(sokvag) ?? Promise.resolve();
	const nuvarande = foregaende.then(fn, fn);
	las.set(
		sokvag,
		nuvarande.catch(() => undefined)
	);
	try {
		return await nuvarande;
	} finally {
		if (las.get(sokvag) === nuvarande) las.delete(sokvag);
	}
}

export class DataValideringsError extends Error {
	constructor(sokvag: string, orsak: z.ZodError) {
		super(`${sokvag} stämmer inte med sitt schema:\n${JSON.stringify(orsak.issues, null, 2)}`);
		this.name = 'DataValideringsError';
	}
}

/** `null` när filen inte finns. Allt annat fel kastas. */
export async function lasFil<T>(relativ: string, schema: z.ZodType<T>): Promise<T | null> {
	let text: string;
	try {
		text = await readFile(absolut(relativ), 'utf8');
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
		throw e;
	}

	const resultat = schema.safeParse(JSON.parse(text));
	if (!resultat.success) throw new DataValideringsError(relativ, resultat.error);
	return resultat.data;
}

export async function skrivFil<T>(relativ: string, schema: z.ZodType<T>, varde: T): Promise<void> {
	const resultat = schema.safeParse(varde);
	if (!resultat.success) throw new DataValideringsError(relativ, resultat.error);

	const mal = absolut(relativ);
	await medLas(mal, async () => {
		await mkdir(dirname(mal), { recursive: true });
		const temp = `${mal}.${randomUUID()}.tmp`;
		await writeFile(temp, JSON.stringify(resultat.data, null, 2) + '\n', 'utf8');
		// Atomiskt inom samma filsystem.
		await rename(temp, mal);
	});
}
