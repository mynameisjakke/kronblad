import { describe, it, expect } from 'vitest';
import {
	beraknaSemestersaldo,
	rensaForfallnaSparade,
	semesterarFor,
	semesterarPlus,
	semesterlonProcentregeln,
	semesterparametrar,
	semestertillaggSammalone,
	sparaDagar,
	summaSparade,
	type Semesterparametrar
} from './semester';
import { semesterarFonster, tomtSemestersaldo, type SemesterSaldo } from '../schema/semester';
import { anstalld, parametrar } from './testfixtur';

const p: Semesterparametrar = {
	semestertillaggProcent: 0.43,
	rorligSemesterlonProcent: 12,
	sparadeTroskelDagar: 20,
	sparadeGiltighetAr: 5,
	regel: 'sammalone'
};

describe('semesteråret — en annan klocka än kalenderåret', () => {
	it('löper 1 april–31 mars', () => {
		expect(semesterarFor('2026-04-01')).toBe('2026/2027');
		expect(semesterarFor('2027-03-31')).toBe('2026/2027');
	});

	it('lägger mars i föregående semesterår', () => {
		// Poängen med hela klockan: semester uttagen i mars hör till förra semesteråret även när
		// den syns på aprilspecifikationen.
		expect(semesterarFor('2026-03-31')).toBe('2025/2026');
		expect(semesterarFor('2026-04-01')).toBe('2026/2027');
	});

	it('ger rätt fönster', () => {
		expect(semesterarFonster('2026/2027')).toEqual({ fran: '2026-04-01', tom: '2027-03-31' });
	});

	it('semesterarPlus räknar fram femårsgränsen', () => {
		expect(semesterarPlus('2026/2027', 5)).toBe('2031/2032');
	});
});

describe('semesterparametrar — lagen som förval, kollektivavtalet som override', () => {
	it('använder årets parametrar när den anställda inte har override', () => {
		const sp = semesterparametrar(anstalld(), parametrar);
		expect(sp.semestertillaggProcent).toBe(0.43);
		expect(sp.rorligSemesterlonProcent).toBe(12);
	});

	it('låter den anställdas override vinna — kollektivavtal gäller per person', () => {
		const sp = semesterparametrar(
			anstalld({
				semester: {
					dagarPerAr: 25,
					regel: 'sammalone',
					semestertillaggProcentOverride: 0.8,
					rorligSemesterlonProcentOverride: 13
				}
			}),
			parametrar
		);
		expect(sp.semestertillaggProcent).toBe(0.8);
		expect(sp.rorligSemesterlonProcent).toBe(13);
	});
});

describe('sammalöneregeln (16 a §)', () => {
	it('ger 0,43 % av månadslönen per betald dag', () => {
		expect(semestertillaggSammalone(5, 45_000_00, 0, p)).toBe(967_50);
	});

	it('lägger till procentsatsen på rörliga lönedelar', () => {
		// 5 × 193,50 = 967,50 plus 12 % av 10 000 = 1 200.
		expect(semestertillaggSammalone(5, 45_000_00, 10_000_00, p)).toBe(967_50 + 1_200_00);
	});

	it('räknar med kollektivavtalets 0,8 % när den gäller', () => {
		expect(semestertillaggSammalone(5, 45_000_00, 0, { ...p, semestertillaggProcent: 0.8 })).toBe(1_800_00);
	});
});

describe('procentregeln (16 b §)', () => {
	it('ger 12 % av förfallen lön', () => {
		expect(semesterlonProcentregeln(500_000_00, p)).toBe(60_000_00);
	});

	it('ger 13 % under kollektivavtal', () => {
		expect(semesterlonProcentregeln(500_000_00, { ...p, rorligSemesterlonProcent: 13 })).toBe(65_000_00);
	});
});

describe('sparade dagar (18–22 §§)', () => {
	const saldo = (betalda: number): SemesterSaldo => ({ ...tomtSemestersaldo('2026/2027'), betaldaDagar: betalda });

	it('sparar bara det som överstiger tjugo dagar', () => {
		const { sparade, kvarBetalda } = sparaDagar(saldo(25), p);
		expect(summaSparade(sparade)).toBe(5);
		expect(kvarBetalda).toBe(20);
	});

	it('sparar ingenting vid exakt tjugo dagar', () => {
		const { sparade, kvarBetalda } = sparaDagar(saldo(20), p);
		expect(sparade).toHaveLength(0);
		expect(kvarBetalda).toBe(20);
	});

	it('sparar ingenting under tröskeln', () => {
		expect(sparaDagar(saldo(12), p).sparade).toHaveLength(0);
	});

	it('stämplar årgången med femårsgränsen', () => {
		const { sparade } = sparaDagar(saldo(25), p);
		expect(sparade[0]).toEqual({
			intjanatSemesterar: '2026/2027',
			dagar: 5,
			forfallerEfterSemesterar: '2031/2032'
		});
	});
});

describe('femårsgränsen — därför årgången måste följa med', () => {
	const sparade = [
		{ intjanatSemesterar: '2020/2021', dagar: 2, forfallerEfterSemesterar: '2025/2026' },
		{ intjanatSemesterar: '2022/2023', dagar: 3, forfallerEfterSemesterar: '2027/2028' },
		{ intjanatSemesterar: '2024/2025', dagar: 4, forfallerEfterSemesterar: '2029/2030' }
	];

	it('behåller alla årgångar som inte gått ut', () => {
		const { kvar, forfallna } = rensaForfallnaSparade(sparade, '2025/2026');
		expect(forfallna).toHaveLength(0);
		expect(summaSparade(kvar)).toBe(9);
	});

	it('släpper årgången året efter att den förfallit', () => {
		const { kvar, forfallna } = rensaForfallnaSparade(sparade, '2026/2027');
		expect(forfallna.map((s) => s.intjanatSemesterar)).toEqual(['2020/2021']);
		expect(summaSparade(kvar)).toBe(7);
	});

	it('släpper flera årgångar när tiden gått', () => {
		const { kvar, forfallna } = rensaForfallnaSparade(sparade, '2028/2029');
		expect(forfallna).toHaveLength(2);
		expect(summaSparade(kvar)).toBe(4);
	});
});

describe('uttag ur saldot', () => {
	const ingaende: SemesterSaldo = {
		...tomtSemestersaldo('2026/2027'),
		betaldaDagar: 25,
		obetaldaDagar: 3,
		sparade: [
			{ intjanatSemesterar: '2022/2023', dagar: 3, forfallerEfterSemesterar: '2027/2028' },
			{ intjanatSemesterar: '2024/2025', dagar: 4, forfallerEfterSemesterar: '2029/2030' }
		]
	};

	it('drar betalda och obetalda dagar', () => {
		const ut = beraknaSemestersaldo(ingaende, { betald: 5, obetald: 1, sparad: 0 }, '2026/2027');
		expect(ut.betaldaDagar).toBe(20);
		expect(ut.obetaldaDagar).toBe(2);
	});

	it('tar sparade dagar ur den äldsta årgången först', () => {
		// Annars förfaller de i onödan.
		const ut = beraknaSemestersaldo(ingaende, { betald: 0, obetald: 0, sparad: 2 }, '2026/2027');
		expect(ut.sparade).toEqual([
			{ intjanatSemesterar: '2022/2023', dagar: 1, forfallerEfterSemesterar: '2027/2028' },
			{ intjanatSemesterar: '2024/2025', dagar: 4, forfallerEfterSemesterar: '2029/2030' }
		]);
	});

	it('tömmer en årgång helt och går vidare till nästa', () => {
		const ut = beraknaSemestersaldo(ingaende, { betald: 0, obetald: 0, sparad: 5 }, '2026/2027');
		expect(ut.sparade).toEqual([
			{ intjanatSemesterar: '2024/2025', dagar: 2, forfallerEfterSemesterar: '2029/2030' }
		]);
	});

	it('rensar förfallna årgångar vid uttaget', () => {
		const ut = beraknaSemestersaldo(ingaende, { betald: 0, obetald: 0, sparad: 0 }, '2029/2030');
		expect(summaSparade(ut.sparade)).toBe(4); // 2022/2023 har förfallit
	});

	it('halva dagar fungerar', () => {
		const ut = beraknaSemestersaldo(ingaende, { betald: 0.5, obetald: 0, sparad: 0 }, '2026/2027');
		expect(ut.betaldaDagar).toBe(24.5);
	});
});
