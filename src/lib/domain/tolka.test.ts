import { describe, it, expect } from 'vitest';
import { tolkaAntal, tolkaKronor } from './tolka';
import { formateraOre } from './format';

describe('tolkaKronor', () => {
	it('tolkar rena siffror', () => {
		expect(tolkaKronor('45000')).toBe(45_000_00);
		expect(tolkaKronor('0')).toBe(0);
	});

	it('bryr sig inte om tusentalsavgränsare', () => {
		expect(tolkaKronor('45 000')).toBe(45_000_00); // vanligt mellanslag
		expect(tolkaKronor('45 000')).toBe(45_000_00); // hårt mellanslag, som vi själva skriver ut
		expect(tolkaKronor('45.000')).toBe(45_000_00); // punkt som tusental
		expect(tolkaKronor('1 234 567')).toBe(1_234_567_00);
	});

	it('tar både komma och punkt som decimaltecken', () => {
		expect(tolkaKronor('45000,50')).toBe(45_000_50);
		expect(tolkaKronor('45000.50')).toBe(45_000_50);
	});

	it('skiljer tusental från decimaler när båda finns', () => {
		expect(tolkaKronor('45.000,50')).toBe(45_000_50);
		expect(tolkaKronor('45 000,50')).toBe(45_000_50);
		expect(tolkaKronor('1.234.567,89')).toBe(1_234_567_89);
	});

	it('tolkar "45.000" som tusental men "45.5" som decimaler', () => {
		// Tre siffror efter punkt = tusental. Allt annat = decimaler.
		expect(tolkaKronor('45.000')).toBe(45_000_00);
		expect(tolkaKronor('45.5')).toBe(45_50);
		expect(tolkaKronor('45.50')).toBe(45_50);
	});

	it('fyller ut och kapar decimaler', () => {
		expect(tolkaKronor('10,5')).toBe(10_50);
		expect(tolkaKronor('10,')).toBe(10_00);
		expect(tolkaKronor('10,567')).toBe(10_56); // kapar, avrundar inte
	});

	it('hanterar negativa belopp, även med vårt eget minustecken', () => {
		expect(tolkaKronor('-1500')).toBe(-1_500_00);
		expect(tolkaKronor('−1 500,50')).toBe(-1_500_50); // U+2212, som formateraOre skriver ut
	});

	it('ger null för tomt fält — inte noll', () => {
		// Skillnaden spelar roll: ett à-pris som saknas är inte ett à-pris på noll.
		expect(tolkaKronor('')).toBeNull();
		expect(tolkaKronor('   ')).toBeNull();
		expect(tolkaKronor('-')).toBeNull();
	});

	it('tar tillbaka exakt det formateraOre skrev ut', () => {
		// Fältet visar formaterad text och läser tillbaka den vid nästa redigering.
		for (const belopp of [0, 5, 50, 1_00, 999_00, 45_000_50, 1_234_567_89, -1_500_50]) {
			expect(tolkaKronor(formateraOre(belopp)), formateraOre(belopp)).toBe(belopp);
		}
	});
});

describe('tolkaAntal', () => {
	it('tar både komma och punkt', () => {
		expect(tolkaAntal('12,5')).toBe(12.5);
		expect(tolkaAntal('12.5')).toBe(12.5);
		expect(tolkaAntal('8')).toBe(8);
	});

	it('ger null för tomt eller skräp', () => {
		expect(tolkaAntal('')).toBeNull();
		expect(tolkaAntal('abc')).toBeNull();
	});

	it('hanterar negativa antal', () => {
		expect(tolkaAntal('-2')).toBe(-2);
	});
});
