/**
 * Semester enligt semesterlagen (1977:480).
 *
 * Ingen procentsats här är en konstant. 0,43 % och 12 % är lagens nivåer; kollektivavtal höjer
 * rutinmässigt till 0,8 % och 13 %. Allt kommer från parametrarna eller den anställdas override.
 */
import type { Anstalld } from '../schema/anstalld';
import type { Parametrar } from '../schema/parametrar';
import {
	semesterarFor,
	semesterarPlus,
	tomtSemestersaldo,
	type SemesterSaldo,
	type SparadeDagar
} from '../schema/semester';
import { avrundaTillOre, mulProcent, type Ore } from './money';

export interface Semesterparametrar {
	readonly semestertillaggProcent: number;
	readonly rorligSemesterlonProcent: number;
	readonly sparadeTroskelDagar: number;
	readonly sparadeGiltighetAr: number;
	readonly regel: 'sammalone' | 'procent';
}

/** Den anställdas override vinner över årets parametrar. Kollektivavtal är per anställd. */
export function semesterparametrar(anstalld: Anstalld, parametrar: Parametrar): Semesterparametrar {
	return {
		semestertillaggProcent:
			anstalld.semester.semestertillaggProcentOverride ??
			parametrar.semester.semestertillaggProcentAvManadslon,
		rorligSemesterlonProcent:
			anstalld.semester.rorligSemesterlonProcentOverride ?? parametrar.semester.rorligSemesterlonProcent,
		sparadeTroskelDagar: parametrar.semester.sparadeTroskelDagar,
		sparadeGiltighetAr: parametrar.semester.sparadeGiltighetAr,
		regel: anstalld.semester.regel
	};
}

/**
 * Sammalöneregeln (16 a §): semestertillägg är 0,43 % av månadslönen per betald dag, plus en
 * procentsats på rörliga lönedelar.
 *
 * Fasta lönetillägg ska räknas in i månadslönen INNAN procentsatsen tillämpas.
 */
export function semestertillaggSammalone(
	dagar: number,
	manadslonOre: Ore,
	rorligtUnderlagOre: Ore,
	p: Semesterparametrar
): Ore {
	const perDag = mulProcent(manadslonOre, p.semestertillaggProcent);
	const rorligt = mulProcent(rorligtUnderlagOre, p.rorligSemesterlonProcent);
	return avrundaTillOre(perDag * dagar) + rorligt;
}

/**
 * Procentregeln (16 b §): 12 % av förfallen lön under intjänandeåret, fördelat på dagarna.
 *
 * Tvingande (16 § 2 st) när lönen inte är per vecka eller månad, när rörliga delar är minst 10 %,
 * eller när sysselsättningsgraden varierat.
 */
export function semesterlonProcentregeln(forfallenLonOre: Ore, p: Semesterparametrar): Ore {
	return mulProcent(forfallenLonOre, p.rorligSemesterlonProcent);
}

/**
 * Bara betalda dagar som överstiger tjugo per år får sparas (18 §), och de måste tas ut inom fem
 * år (20 §).
 */
export function sparaDagar(
	saldo: SemesterSaldo,
	p: Semesterparametrar
): { sparade: SparadeDagar[]; kvarBetalda: number } {
	const overskott = Math.max(0, saldo.betaldaDagar - p.sparadeTroskelDagar);
	if (overskott === 0) return { sparade: saldo.sparade, kvarBetalda: saldo.betaldaDagar };

	return {
		sparade: [
			...saldo.sparade,
			{
				intjanatSemesterar: saldo.semesterar,
				dagar: overskott,
				forfallerEfterSemesterar: semesterarPlus(saldo.semesterar, p.sparadeGiltighetAr)
			}
		],
		kvarBetalda: saldo.betaldaDagar - overskott
	};
}

/** Årgångar vars femårsfrist gått ut. `forfallerEfterSemesterar` är sista giltiga året. */
export function rensaForfallnaSparade(
	sparade: readonly SparadeDagar[],
	nuvarandeSemesterar: string
): { kvar: SparadeDagar[]; forfallna: SparadeDagar[] } {
	const kvar: SparadeDagar[] = [];
	const forfallna: SparadeDagar[] = [];
	for (const s of sparade) {
		if (s.forfallerEfterSemesterar < nuvarandeSemesterar) forfallna.push(s);
		else kvar.push(s);
	}
	return { kvar, forfallna };
}

export const summaSparade = (sparade: readonly SparadeDagar[]): number =>
	sparade.reduce((n, s) => n + s.dagar, 0);

/**
 * Saldot vid periodens slut.
 *
 * Fönstret nycklas på radens eget datum, inte på specifikationens period: semester uttagen i mars
 * hör till semesteråret 2025/2026 även när den syns på aprilspecifikationen.
 */
export function beraknaSemestersaldo(
	ingaende: SemesterSaldo,
	uttagnaDagar: { betald: number; obetald: number; sparad: number },
	nuvarandeSemesterar: string
): SemesterSaldo {
	const { kvar } = rensaForfallnaSparade(ingaende.sparade, nuvarandeSemesterar);

	// Sparade dagar tas ur äldsta årgången först — annars förfaller de i onödan.
	let attTa = uttagnaDagar.sparad;
	const sorterade = [...kvar].sort((a, b) => a.intjanatSemesterar.localeCompare(b.intjanatSemesterar));
	const efterUttag: SparadeDagar[] = [];
	for (const s of sorterade) {
		const tas = Math.min(attTa, s.dagar);
		attTa -= tas;
		if (s.dagar - tas > 0) efterUttag.push({ ...s, dagar: s.dagar - tas });
	}

	return {
		...ingaende,
		semesterar: nuvarandeSemesterar,
		betaldaDagar: ingaende.betaldaDagar - uttagnaDagar.betald,
		obetaldaDagar: ingaende.obetaldaDagar - uttagnaDagar.obetald,
		sparade: efterUttag
	};
}

export { semesterarFor, semesterarPlus, tomtSemestersaldo };
