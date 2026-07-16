import { describe, it, expect } from 'vitest';
import {
	avrundaTillOre,
	golvaTillHelKrona,
	kronorTillOre,
	mulProcent,
	oresavrundning,
	oresavrundningsdifferens,
	oreTillHelaKronor,
	summera
} from './money';

describe('oresavrundning — lag (1970:1029)', () => {
	it('avrundar 1–49 öre nedåt', () => {
		expect(oresavrundning(100_01)).toBe(100_00);
		expect(oresavrundning(100_49)).toBe(100_00);
	});

	it('avrundar 50–99 öre uppåt', () => {
		expect(oresavrundning(100_50)).toBe(101_00);
		expect(oresavrundning(100_99)).toBe(101_00);
	});

	it('lämnar hela kronor orörda', () => {
		expect(oresavrundning(0)).toBe(0);
		expect(oresavrundning(100_00)).toBe(100_00);
		expect(oresavrundning(42_350_00)).toBe(42_350_00);
	});

	it('är halvt uppåt, inte banker’s rounding: både 2,50 och 3,50 går uppåt', () => {
		// Banker's rounding hade gett 2,00 respektive 4,00 (mot jämnt tal).
		expect(oresavrundning(2_50)).toBe(3_00);
		expect(oresavrundning(3_50)).toBe(4_00);
	});

	it('avrundar negativa belopp halvt uppåt, dvs. mot plus oändligheten', () => {
		// Löneskuld. −1,49 kr → −1 kr. −1,50 kr → −1 kr (50 öre går uppåt = mot noll här).
		// −1,51 kr → −2 kr. Math.round hade gett fel: den avrundar bort från noll.
		expect(oresavrundning(-1_49)).toBe(-1_00);
		expect(oresavrundning(-1_50)).toBe(-1_00);
		expect(oresavrundning(-1_51)).toBe(-2_00);
	});

	it('ger alltid ett belopp i hela kronor', () => {
		for (const belopp of [0, 1, 49, 50, 99, 100, 12_345_67, -9_999_99]) {
			// Math.abs: negativa belopp ger −0, och Object.is(−0, 0) är false.
			expect(Math.abs(oresavrundning(belopp) % 100)).toBe(0);
		}
	});
});

describe('oresavrundningsdifferens', () => {
	it('ger differensen som justeringsraden ska visa', () => {
		expect(oresavrundningsdifferens(100_49)).toBe(-49);
		expect(oresavrundningsdifferens(100_50)).toBe(50);
		expect(oresavrundningsdifferens(100_00)).toBe(0);
	});

	it('summerar alltid till det avrundade beloppet', () => {
		for (const belopp of [0, 1, 49, 50, 99, 12_345_67, -1_51]) {
			expect(belopp + oresavrundningsdifferens(belopp)).toBe(oresavrundning(belopp));
		}
	});
});

describe('avrundaTillOre', () => {
	it('avrundar halvt uppåt', () => {
		expect(avrundaTillOre(10.4)).toBe(10);
		expect(avrundaTillOre(10.5)).toBe(11);
		expect(avrundaTillOre(-10.5)).toBe(-10);
		expect(avrundaTillOre(-10.6)).toBe(-11);
	});
});

describe('mulProcent', () => {
	it('räknar procent av ett belopp', () => {
		expect(mulProcent(10_000_00, 30)).toBe(3_000_00);
		expect(mulProcent(80_001_00, 30)).toBe(24_000_30);
	});

	it('avrundar till hela öre halvt uppåt', () => {
		// 33 % av 10,01 kr = 3,3033 kr → 3,30 kr
		expect(mulProcent(10_01, 33)).toBe(3_30);
		// 0,5 öre ska gå uppåt
		expect(mulProcent(1_00, 0.5)).toBe(1);
	});

	it('hanterar noll och negativa belopp', () => {
		expect(mulProcent(0, 30)).toBe(0);
		expect(mulProcent(-1_000_00, 30)).toBe(-300_00);
	});
});

describe('golvaTillHelKrona', () => {
	it('golvar mot minus oändligheten', () => {
		expect(golvaTillHelKrona(100_99)).toBe(100_00);
		expect(golvaTillHelKrona(100_00)).toBe(100_00);
		expect(golvaTillHelKrona(-100_01)).toBe(-101_00);
	});
});

describe('hjälpfunktioner', () => {
	it('kronorTillOre', () => {
		expect(kronorTillOre(42_350)).toBe(42_350_00);
		expect(kronorTillOre(0.5)).toBe(50);
	});

	it('oreTillHelaKronor trunkerar mot noll', () => {
		expect(oreTillHelaKronor(42_350_99)).toBe(42_350);
		expect(oreTillHelaKronor(-42_350_99)).toBe(-42_350);
	});

	it('summera', () => {
		expect(summera([])).toBe(0);
		expect(summera([1_00, 2_50, -50])).toBe(3_00);
	});
});
