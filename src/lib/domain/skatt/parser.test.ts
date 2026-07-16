import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseSkattetabell, SkattetabellFormatError, type Skikt } from './parser';

const las = (ar: number) =>
	readFileSync(
		fileURLToPath(new URL(`../../data/skattetabeller/allmanna-tabeller-manad-${ar}.txt`, import.meta.url))
	);

const FIL = fileURLToPath(
	new URL('../../data/skattetabeller/allmanna-tabeller-manad-2026.txt', import.meta.url)
);

const bytes = readFileSync(FIL);
const innehall = bytes.toString('utf8');

/**
 * Ändras någon av dessa har filen bytts ut. Se README i skattetabeller/. En ny fil får inte
 * smygas in: varje lönespecifikation stämplas med den sha256 den räknades fram ur.
 */
const SHA256 = {
	2024: 'eb2f8952500fd2d63452b233e40d0822b155f175ef2f49e5733a2d8e2238f428',
	2025: 'fcf50442cdc54e092f403f3340289c5991c3d2d6d8264d46a6f4c4aecd226c1f',
	2026: '8c5abe81d774ce083fec81ceed430282e39208c8b5a7a961a4760e4875e850ce'
};

const RADER = { 2024: 7587, 2025: 7934, 2026: 7966 };

describe.each([2024, 2025, 2026] as const)('skattetabellsfilen %i', (ar) => {
	const b = las(ar);

	it('är exakt den fil vi granskat', () => {
		expect(createHash('sha256').update(b).digest('hex')).toBe(SHA256[ar]);
	});

	it('inleds med UTF-8 BOM', () => {
		expect(b.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
	});

	it('har rader om exakt 49 tecken', () => {
		const rader = b
			.toString('utf8')
			.replace(/^﻿/, '')
			.split('\n')
			.filter((r: string) => r.length > 0);
		expect(rader).toHaveLength(RADER[ar]);
		expect([...new Set(rader.map((r) => r.length))]).toEqual([49]);
	});

	it('går att tolka och ger alla 14 tabeller', () => {
		const index = parseSkattetabell(b.toString('utf8'));
		expect([...index.tabeller.keys()].sort((x, y) => x - y)).toEqual([
			29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42
		]);
	});
});

describe('parseSkattetabell — golden test mot den riktiga filen', () => {
	const index = parseSkattetabell(innehall);

	it('hittar alla 14 tabeller, 29–42', () => {
		expect([...index.tabeller.keys()].sort((a, b) => a - b)).toEqual([
			29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42
		]);
	});

	it('delar upp alla 7 966 skikt i kronor- och procentskikt', () => {
		const tabeller = [...index.tabeller.values()];
		const kronor = tabeller.reduce((n, t) => n + t.kronorskikt.length, 0);
		const procent = tabeller.reduce((n, t) => n + t.procentskikt.length, 0);
		expect(kronor).toBe(6734);
		expect(procent).toBe(1232);
		expect(kronor + procent).toBe(7966);
	});

	it('ger varje tabell exakt ett öppet toppskikt, och bara i procentdelen', () => {
		for (const [nr, t] of index.tabeller) {
			expect(t.kronorskikt.filter((s) => s.tomKr === null), `tabell ${nr} kronorskikt`).toHaveLength(0);
			const oppna = t.procentskikt.filter((s) => s.tomKr === null);
			expect(oppna, `tabell ${nr} procentskikt`).toHaveLength(1);
			expect(oppna[0]).toBe(t.procentskikt.at(-1));
		}
	});

	it('lämnar inga glapp eller överlapp mellan skikten', () => {
		for (const [nr, t] of index.tabeller) {
			const alla: Skikt[] = [...t.kronorskikt, ...t.procentskikt];
			expect(alla[0].franKr, `tabell ${nr} börjar på 1 kr`).toBe(1);
			for (let i = 1; i < alla.length; i++) {
				expect(alla[i].franKr, `tabell ${nr} skikt ${i}`).toBe((alla[i - 1].tomKr as number) + 1);
			}
		}
	});

	it('växlar från kronor till procent vid 80 000/80 001 kr i varje tabell', () => {
		for (const [nr, t] of index.tabeller) {
			expect(t.kronorskikt.at(-1)!.tomKr, `tabell ${nr}`).toBe(80_000);
			expect(t.procentskikt[0].franKr, `tabell ${nr}`).toBe(80_001);
		}
	});

	it('anger procentskikten i hel procent, aldrig skalat', () => {
		// Vore 5,50 % kodat som "550" skulle värdena ligga i hundratal. Spannet är 26–61.
		const varden = [...index.tabeller.values()].flatMap((t) => t.procentskikt.flatMap((s) => [...s.kolumner]));
		expect(Math.min(...varden)).toBe(26);
		expect(Math.max(...varden)).toBe(61);
	});

	it('läser tabell 29:s första och sista skikt rätt', () => {
		const t = index.tabeller.get(29)!;
		expect(t.kronorskikt[0]).toEqual({ franKr: 1, tomKr: 2000, kolumner: [0, 0, 0, 0, 0, 0] });
		expect(t.procentskikt.at(-1)).toEqual({
			franKr: 1_243_001,
			tomKr: null,
			kolumner: [48, 48, 48, 41, 48, 48]
		});
	});
});

describe('procentsatsen gäller hela underlaget, inte bara delen över 80 000', () => {
	const index = parseSkattetabell(innehall);

	// Formatbeskrivningen säger inte vad procenten gäller. De två tolkningarna ger olika svar, och
	// skatten kan inte hoppa 24 000 kr mellan 80 000 och 80 001 kr i lön. Testet ställer
	// tolkningarna mot varandra i stället för mot en godtycklig tröskel.
	it.each([...Array(14).keys()].map((i) => i + 29))('tabell %i är kontinuerlig vid gränsen', (nr) => {
		const t = index.tabeller.get(nr)!;
		const skattVid80000 = t.kronorskikt.at(-1)!.kolumner;
		const procentsats = t.procentskikt[0].kolumner;

		for (let kol = 0; kol < 6; kol++) {
			const faktisk = skattVid80000[kol];
			const helaUnderlaget = (procentsats[kol] / 100) * 80_001;
			const baraOverskjutande = (procentsats[kol] / 100) * (80_001 - 80_000);

			// Hela underlaget landar inom 2,5 % av föregående skikt (uppmätt max 2,014 %,
			// medel 0,893 % — precis vad avrundning till hel procent ger)...
			expect(Math.abs(helaUnderlaget - faktisk) / faktisk).toBeLessThan(0.025);
			// ...medan bara-överskjutande skulle radera i stort sett hela skatten.
			expect(Math.abs(baraOverskjutande - faktisk)).toBeGreaterThan(
				Math.abs(helaUnderlaget - faktisk) * 20
			);
		}
	});
});

describe('parseSkattetabell — fast kolumnbredd', () => {
	// Den enda anledningen till att parsern inte får dela på whitespace: kolumnerna löper ihop.
	const ihopLupen = '30B29  79801  80000239922365920554211862774627746';

	it('läser ihoplupna kolumner i höginkomstrader', () => {
		expect(ihopLupen).toHaveLength(49);
		const t = parseSkattetabell(ihopLupen).tabeller.get(29)!;
		expect(t.kronorskikt[0]).toEqual({
			franKr: 79_801,
			tomKr: 80_000,
			kolumner: [23992, 23659, 20554, 21186, 27746, 27746]
		});
	});

	it('hade gett fel svar om fälten delades på whitespace', () => {
		// Vakt mot att någon "förenklar" parsern till split(/\s+/).
		expect(ihopLupen.trim().split(/\s+/)).toEqual(['30B29', '79801', '80000239922365920554211862774627746']);
	});

	it('strippar BOM', () => {
		const utan = parseSkattetabell(ihopLupen);
		const med = parseSkattetabell('﻿' + ihopLupen);
		expect(med.tabeller.get(29)).toEqual(utan.tabeller.get(29));
	});

	it('hanterar CRLF och avslutande radbrytning', () => {
		const index = parseSkattetabell(ihopLupen + '\r\n');
		expect(index.tabeller.get(29)!.kronorskikt).toHaveLength(1);
	});
});

describe('parseSkattetabell — avvisar trasig indata i stället för att gissa', () => {
	const giltig = '30B29  79801  80000239922365920554211862774627746';

	it('tom fil', () => {
		expect(() => parseSkattetabell('')).toThrow(/tom/);
	});

	it('fel radlängd', () => {
		expect(() => parseSkattetabell(giltig.slice(0, 48))).toThrow(SkattetabellFormatError);
	});

	it('okänd period (t.ex. veckotabell)', () => {
		expect(() => parseSkattetabell('01' + giltig.slice(2))).toThrow(/okänd period/);
	});

	it('okänd typ', () => {
		expect(() => parseSkattetabell(giltig.slice(0, 2) + 'X' + giltig.slice(3))).toThrow(/okänd typ/);
	});

	it('tabellnummer utanför 29–42', () => {
		expect(() => parseSkattetabell(giltig.slice(0, 3) + '99' + giltig.slice(5))).toThrow(/utanför/);
	});

	it('icke-numeriskt belopp', () => {
		expect(() => parseSkattetabell(giltig.slice(0, 5) + '  abcde' + giltig.slice(12))).toThrow(/inte ett heltal/);
	});
});
