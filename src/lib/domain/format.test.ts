import { describe, it, expect } from 'vitest';
import {
	formateraAntal,
	formateraDatumintervall,
	formateraKronor,
	formateraOre,
	formateraPeriod,
	formateraProcent,
	slug
} from './format';

const NBSP = ' ';

describe('formateraOre', () => {
	it('använder komma som decimaltecken och hårt mellanslag som tusentalsavgränsare', () => {
		expect(formateraOre(42_350_00)).toBe(`42${NBSP}350,00`);
		expect(formateraOre(1_234_567_89)).toBe(`1${NBSP}234${NBSP}567,89`);
	});

	it('visar alltid två decimaler', () => {
		expect(formateraOre(0)).toBe('0,00');
		expect(formateraOre(5)).toBe('0,05');
		expect(formateraOre(50)).toBe('0,50');
		expect(formateraOre(100)).toBe('1,00');
	});

	it('grupperar inte tal under 1 000', () => {
		expect(formateraOre(999_00)).toBe('999,00');
		expect(formateraOre(1_000_00)).toBe(`1${NBSP}000,00`);
	});

	it('använder minustecken (U+2212), inte bindestreck', () => {
		expect(formateraOre(-1_234_50)).toBe(`−1${NBSP}234,50`);
		expect(formateraOre(-1_234_50).charCodeAt(0)).toBe(0x2212);
	});

	it('formateraKronor lägger på enheten med hårt mellanslag', () => {
		expect(formateraKronor(42_350_00)).toBe(`42${NBSP}350,00${NBSP}kr`);
	});
});

describe('formateraAntal', () => {
	it('visar två decimaler', () => {
		expect(formateraAntal(1)).toBe('1,00');
		expect(formateraAntal(12.5)).toBe('12,50');
		expect(formateraAntal(0.5)).toBe('0,50');
	});

	it('hanterar negativa antal', () => {
		expect(formateraAntal(-2)).toBe('−2,00');
	});
});

describe('formateraProcent', () => {
	it('använder komma och hårt mellanslag', () => {
		expect(formateraProcent(30)).toBe(`30${NBSP}%`);
		expect(formateraProcent(0.43)).toBe(`0,43${NBSP}%`);
	});
});

describe('formateraDatumintervall', () => {
	it('kortar av när året och månaden är desamma', () => {
		expect(formateraDatumintervall('2026-01-01', '2026-01-31')).toBe(`2026-01-01${NBSP}–${NBSP}31`);
	});

	it('kortar av året när bara månaden skiljer', () => {
		expect(formateraDatumintervall('2026-01-01', '2026-03-15')).toBe(`2026-01-01${NBSP}–${NBSP}03-15`);
	});

	it('skriver ut båda datumen över årsskiftet', () => {
		expect(formateraDatumintervall('2025-12-01', '2026-01-31')).toBe(`2025-12-01${NBSP}–${NBSP}2026-01-31`);
	});

	it('visar ett enda datum när från och med = till och med', () => {
		expect(formateraDatumintervall('2026-01-15', '2026-01-15')).toBe('2026-01-15');
	});

	it('hanterar saknade datum', () => {
		expect(formateraDatumintervall(null, null)).toBe('');
		expect(formateraDatumintervall('2026-01-01', null)).toBe('2026-01-01');
	});
});

describe('formateraPeriod', () => {
	it('skriver månadsnamn på svenska', () => {
		expect(formateraPeriod('2026-01')).toBe('januari 2026');
		expect(formateraPeriod('2026-12')).toBe('december 2026');
	});
});

describe('slug', () => {
	it('translittererar å, ä och ö', () => {
		expect(slug('Åsa')).toBe('Asa');
		expect(slug('Öman')).toBe('Oman');
		expect(slug('Ärlig Ärling')).toBe('Arlig_Arling');
	});

	it('tar bort tecken som inte hör hemma i ett filnamn', () => {
		expect(slug('Anna/Andersson')).toBe('Anna_Andersson');
		expect(slug('  mellanslag  ')).toBe('mellanslag');
	});
});
