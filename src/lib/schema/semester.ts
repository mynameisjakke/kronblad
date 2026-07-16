import { z } from 'zod';
import { Ore, Semesterar } from './primitives';

/**
 * Semesteråret löper 1 april–31 mars (semesterlagen 3 §). Det är en annan klocka än kalenderåret,
 * som pengaackumulatorerna följer. Modellera aldrig båda på samma klocka.
 */
export const semesterarFor = (datum: string): string => {
	const ar = Number(datum.slice(0, 4));
	const manad = Number(datum.slice(5, 7));
	const start = manad >= 4 ? ar : ar - 1;
	return `${start}/${start + 1}`;
};

export const semesterarFonster = (semesterar: string): { fran: string; tom: string } => {
	const start = Number(semesterar.slice(0, 4));
	return { fran: `${start}-04-01`, tom: `${start + 1}-03-31` };
};

/** Semesteråret N år senare. Används för femårsgränsen på sparade dagar. */
export const semesterarPlus = (semesterar: string, ar: number): string => {
	const start = Number(semesterar.slice(0, 4)) + ar;
	return `${start}/${start + 1}`;
};

/**
 * Sparade dagar per årgång.
 *
 * Årgången måste följa med: sparade dagar ska tas ut inom fem år (semesterlagen 18–22 §§), och
 * utan att veta vilket år de tjänades in går det inte att säga vilka som förfaller.
 */
export const SparadeDagar = z.object({
	intjanatSemesterar: Semesterar,
	dagar: z.number().min(0),
	forfallerEfterSemesterar: Semesterar
});

export const SemesterSaldo = z.object({
	semesterar: Semesterar,
	betaldaDagar: z.number(),
	obetaldaDagar: z.number(),
	/** Förskottssemester skapar en skuld (29 a §). */
	forskottsDagar: z.number().default(0),
	sparade: z.array(SparadeDagar).default([]),
	/** Förfallen rörlig lön under intjänandeåret — underlag för procentregeln. */
	semesterlonegrundandeRorligOre: Ore.default(0)
});

export type SemesterSaldo = z.infer<typeof SemesterSaldo>;
export type SparadeDagar = z.infer<typeof SparadeDagar>;

export const tomtSemestersaldo = (semesterar: string): SemesterSaldo => ({
	semesterar,
	betaldaDagar: 0,
	obetaldaDagar: 0,
	forskottsDagar: 0,
	sparade: [],
	semesterlonegrundandeRorligOre: 0
});
