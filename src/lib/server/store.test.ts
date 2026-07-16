import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';

import { lasBinar, lasFil, skrivBinar, skrivFil } from './store';

let katalog: string;

const Sak = z.object({ namn: z.string(), antal: z.number().int() });

/** DATA_DIR läses vid varje anrop, så det räcker att sätta den innan testet kör. */
const laddaStore = async (dir: string) => {
	process.env.DATA_DIR = dir;
	return { lasFil, skrivFil, lasBinar, skrivBinar };
};

beforeEach(async () => {
	katalog = await mkdtemp(join(tmpdir(), 'lonespec-test-'));
});

afterEach(async () => {
	await rm(katalog, { recursive: true, force: true });
});

describe('lasFil', () => {
	it('ger null när filen inte finns — det är inte ett fel', async () => {
		const { lasFil } = await laddaStore(katalog);
		expect(await lasFil('finns-inte.json', Sak)).toBeNull();
	});

	it('läser och validerar', async () => {
		const { lasFil, skrivFil } = await laddaStore(katalog);
		await skrivFil('sak.json', Sak, { namn: 'test', antal: 3 });
		expect(await lasFil('sak.json', Sak)).toEqual({ namn: 'test', antal: 3 });
	});

	it('kastar på fil som inte stämmer med schemat i stället för att returnera skräp', async () => {
		const { lasFil } = await laddaStore(katalog);
		await writeFile(join(katalog, 'trasig.json'), '{"namn":"test","antal":"tre"}');
		await expect(lasFil('trasig.json', Sak)).rejects.toThrow(/stämmer inte med sitt schema/);
	});
});

describe('skrivFil', () => {
	it('validerar på väg ut — en motorbugg ska fastna vid gränsen, inte upptäckas ett halvår senare', async () => {
		const { skrivFil } = await laddaStore(katalog);
		// antal ska vara heltal. Typen tillåter det, schemat gör det inte.
		await expect(skrivFil('sak.json', Sak, { namn: 'test', antal: 1.5 })).rejects.toThrow();
	});

	it('skapar kataloger som saknas', async () => {
		const { lasFil, skrivFil } = await laddaStore(katalog);
		await skrivFil('djupt/ner/sak.json', Sak, { namn: 'x', antal: 1 });
		expect(await lasFil('djupt/ner/sak.json', Sak)).toEqual({ namn: 'x', antal: 1 });
	});

	it('lämnar inga temporärfiler efter sig', async () => {
		const { skrivFil } = await laddaStore(katalog);
		await skrivFil('sak.json', Sak, { namn: 'x', antal: 1 });
		const filer = await readdir(katalog);
		expect(filer.filter((f) => f.includes('.tmp'))).toHaveLength(0);
		expect(filer).toEqual(['sak.json']);
	});

	it('skriver via temporärfil och rename — en halvskriven lönespecifikation får aldrig finnas', async () => {
		const { skrivFil } = await laddaStore(katalog);
		await skrivFil('sak.json', Sak, { namn: 'x', antal: 1 });
		const text = await readFile(join(katalog, 'sak.json'), 'utf8');
		// Hela innehållet finns och är giltig JSON — ingen trunkering.
		expect(JSON.parse(text)).toEqual({ namn: 'x', antal: 1 });
		expect(text.endsWith('\n')).toBe(true);
	});

	it('serialiserar samtidiga skrivningar till samma fil', async () => {
		// En användare, men två flikar är ett verkligt scenario.
		const { lasFil, skrivFil } = await laddaStore(katalog);
		await Promise.all(
			Array.from({ length: 20 }, (_, i) => skrivFil('sak.json', Sak, { namn: 'x', antal: i }))
		);
		// Sista skrivningen vinner, och filen är hel — inte en blandning av två.
		const resultat = await lasFil('sak.json', Sak);
		expect(resultat).not.toBeNull();
		expect(Number.isInteger(resultat!.antal)).toBe(true);
	});
});

describe('binärfiler (logotypen)', () => {
	it('skriver och läser tillbaka oförändrat', async () => {
		const { lasBinar, skrivBinar } = await laddaStore(katalog);
		const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		await skrivBinar('assets/logo.png', png);
		expect(await lasBinar('assets/logo.png')).toEqual(png);
	});

	it('ger null när filen inte finns', async () => {
		const { lasBinar } = await laddaStore(katalog);
		expect(await lasBinar('assets/finns-inte.png')).toBeNull();
	});
});

describe('DATA_DIR', () => {
	it('skriver under den katalog som pekats ut', async () => {
		const { skrivFil } = await laddaStore(katalog);
		await mkdir(katalog, { recursive: true });
		await skrivFil('sak.json', Sak, { namn: 'x', antal: 1 });
		expect(await readdir(katalog)).toContain('sak.json');
	});
});
