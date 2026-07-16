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
import type { z } from 'zod';

/**
 * Var lönedatan bor. Läses vid varje anrop, inte en gång vid modulladdning: tester pekar om
 * DATA_DIR till en tmpdir, och en konstant som fryses vid import går inte att peka om.
 *
 * `process.env` och inte `$env/dynamic/private`: den senare tar en ögonblicksbild vid import och
 * ser aldrig ett värde som sätts efteråt.
 */
export const dataKatalog = () => resolve(process.env.DATA_DIR ?? 'data');

const absolut = (relativ: string) => resolve(dataKatalog(), relativ);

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

/** Binärfiler (logotypen). Samma atomiska skrivning, ingen schemavalidering att göra. */
export async function skrivBinar(relativ: string, data: Buffer): Promise<void> {
	const mal = absolut(relativ);
	await medLas(mal, async () => {
		await mkdir(dirname(mal), { recursive: true });
		const temp = `${mal}.${randomUUID()}.tmp`;
		await writeFile(temp, data);
		await rename(temp, mal);
	});
}

/** `null` när filen inte finns. Används för att servera logotypen ur data/. */
export async function lasBinar(relativ: string): Promise<Buffer | null> {
	try {
		return await readFile(absolut(relativ));
	} catch (e) {
		if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
		throw e;
	}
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
