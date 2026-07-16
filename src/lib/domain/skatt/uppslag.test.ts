import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseSkattetabell, type Kolumn } from './parser';
import { OkandSkattetabellError, slaUppSkatt } from './uppslag';

const index = parseSkattetabell(
	readFileSync(
		fileURLToPath(new URL('../../data/skattetabeller/allmanna-tabeller-manad-2026.txt', import.meta.url)),
		'utf8'
	)
);

const skatt = (tabell: number, kolumn: Kolumn, kronor: number) =>
	slaUppSkatt(index, tabell, kolumn, kronor * 100);

describe('slaUppSkatt — värden ur 2026 års tabell', () => {
	// Hämtade direkt ur den publicerade filen. Parsningen är i sin tur korsvaliderad rad för rad
	// mot Skatteverkets XLSX-utgåva av samma tabell (7 966 av 7 966 rader identiska).
	it.each([
		{ tabell: 33, kolumn: 1 as Kolumn, lon: 30_000, forvantad: 5_878 },
		{ tabell: 33, kolumn: 1 as Kolumn, lon: 45_000, forvantad: 10_052 },
		{ tabell: 33, kolumn: 3 as Kolumn, lon: 25_000, forvantad: 2_006 },
		{ tabell: 30, kolumn: 2 as Kolumn, lon: 10_000, forvantad: 1_020 },
		{ tabell: 42, kolumn: 6 as Kolumn, lon: 50_000, forvantad: 20_364 },
		{ tabell: 29, kolumn: 1 as Kolumn, lon: 80_000, forvantad: 23_992 }
	])('tabell $tabell kolumn $kolumn vid $lon kr ger $forvantad kr', ({ tabell, kolumn, lon, forvantad }) => {
		const r = skatt(tabell, kolumn, lon);
		expect(r.skattOre).toBe(forvantad * 100);
		expect(r.kalla).toBe('kronorskikt');
		expect(r.procentsats).toBeNull();
	});

	it('ger en rimlig nettolön — 30 000 kr på tabell 33 lämnar 24 122 kr kvar', () => {
		// Sanity check mot verkligheten: ~19,6 % effektiv skatt, eftersom grundavdrag och
		// jobbskatteavdrag redan ligger i tabellen.
		const brutto = 30_000_00;
		const netto = brutto - skatt(33, 1, 30_000).skattOre;
		expect(netto).toBe(24_122_00);
	});
});

describe('slaUppSkatt — växlingen mellan kronor- och procentskikt vid 80 000/80 001', () => {
	it('använder kronorskiktet till och med 80 000 kr', () => {
		const r = skatt(29, 1, 80_000);
		expect(r.kalla).toBe('kronorskikt');
		expect(r.skattOre).toBe(23_992_00);
	});

	it('växlar till procentskiktet vid 80 001 kr', () => {
		const r = skatt(29, 1, 80_001);
		expect(r.kalla).toBe('procentskikt');
		expect(r.procentsats).toBe(30);
		// 30 % av HELA underlaget, inte bara kronan över gränsen.
		expect(r.skattOre).toBe(24_000_30);
	});

	it('gör inget hopp i skatten över gränsen', () => {
		const fore = skatt(29, 1, 80_000).skattOre;
		const efter = skatt(29, 1, 80_001).skattOre;
		expect(efter - fore).toBe(8_30); // 8,30 kr, inte 24 000 kr
	});

	it('räknar procentskikt på hela underlaget även högt upp', () => {
		const r = skatt(42, 1, 2_000_000);
		expect(r.kalla).toBe('procentskikt');
		expect(r.procentsats).toBe(61);
		expect(r.skattOre).toBe(1_220_000_00); // 61 % av 2 000 000
	});

	it('hanterar det öppna toppskiktet', () => {
		const r = skatt(29, 4, 1_243_001);
		expect(r.kalla).toBe('procentskikt');
		expect(r.procentsats).toBe(41);
		expect(r.skattOre).toBe(509_630_41);
	});
});

describe('slaUppSkatt — skiktgränser', () => {
	// Skiktet 29 801–30 000 i tabell 33, kolumn 1.
	it('är inklusive i båda ändar', () => {
		expect(skatt(33, 1, 29_801).skattOre).toBe(skatt(33, 1, 30_000).skattOre);
	});

	it('byter skikt precis utanför gränserna', () => {
		expect(skatt(33, 1, 29_800).skattOre).toBeLessThan(skatt(33, 1, 29_801).skattOre);
		expect(skatt(33, 1, 30_001).skattOre).toBeGreaterThan(skatt(33, 1, 30_000).skattOre);
	});

	it('täcker alla sex kolumner', () => {
		for (const kolumn of [1, 2, 3, 4, 5, 6] as Kolumn[]) {
			expect(skatt(33, kolumn, 30_000).skattOre).toBeGreaterThan(0);
		}
	});

	it('växer monotont inom kronorskikten', () => {
		for (const tabell of [29, 33, 42]) {
			for (const kolumn of [1, 3, 6] as Kolumn[]) {
				let forra = -1;
				for (const lon of [2_000, 10_000, 25_000, 45_000, 60_000, 80_000]) {
					const s = skatt(tabell, kolumn, lon).skattOre;
					expect(s, `tabell ${tabell} kol ${kolumn} vid ${lon}`).toBeGreaterThanOrEqual(forra);
					forra = s;
				}
			}
		}
	});

	it('växer monotont inom procentskikten', () => {
		for (const tabell of [29, 33, 42]) {
			for (const kolumn of [1, 3, 6] as Kolumn[]) {
				let forra = -1;
				for (const lon of [80_001, 100_000, 200_000, 500_000, 2_000_000]) {
					const s = skatt(tabell, kolumn, lon).skattOre;
					expect(s, `tabell ${tabell} kol ${kolumn} vid ${lon}`).toBeGreaterThanOrEqual(forra);
					forra = s;
				}
			}
		}
	});

	it('är INTE monoton över gränsen 80 000/80 001 — det är tabellens eget beteende', () => {
		// Dokumenterar en egenhet i Skatteverkets tabell, inte en bugg hos oss: procentsatsen är
		// avrundad till hel procent, så för vissa tabeller sjunker skatten när lönen passerar
		// 80 000 kr. Tabell 33 kolumn 1: 26 595 kr vid 80 000 kr, 26 400,33 kr vid 80 001 kr.
		// En krona mer i lön ger 194,67 kr mindre i skatt.
		expect(skatt(33, 1, 80_000).skattOre).toBe(26_595_00);
		expect(skatt(33, 1, 80_001).skattOre).toBe(26_400_33);
		expect(skatt(33, 1, 80_001).skattOre).toBeLessThan(skatt(33, 1, 80_000).skattOre);
	});
});

describe('slaUppSkatt — underlag som inte ger skatt', () => {
	it('noll underlag ger noll skatt', () => {
		expect(skatt(33, 1, 0).skattOre).toBe(0);
	});

	it('negativt underlag ger noll skatt, inte negativ skatt', () => {
		expect(slaUppSkatt(index, 33, 1, -5_000_00).skattOre).toBe(0);
	});

	it('lägsta skiktet ger noll skatt', () => {
		expect(skatt(29, 1, 2_000).skattOre).toBe(0);
	});

	it('golvar underlaget till hel krona före uppslag', () => {
		// 29 800,99 kr ska slås upp som 29 800 kr, inte 29 801 kr.
		expect(slaUppSkatt(index, 33, 1, 29_800_99).skattOre).toBe(skatt(33, 1, 29_800).skattOre);
	});
});

describe('slaUppSkatt — okänd tabell', () => {
	it('kastar med de kända tabellerna i felmeddelandet', () => {
		expect(() => skatt(99, 1, 30_000)).toThrow(OkandSkattetabellError);
		expect(() => skatt(99, 1, 30_000)).toThrow(/29, 30, 31/);
	});
});
