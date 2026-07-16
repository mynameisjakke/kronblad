import { z } from 'zod';
import { Ore } from './primitives';

/**
 * Allt som varierar med lag, kollektivavtal eller år. Aldrig konstanter i koden.
 *
 * Kollektivavtalspåslag (0,8 % i stället för 0,43 %, 13 % i stället för 12 %) är bara andra
 * värden i den här filen.
 */
export const Parametrar = z.object({
	schemaVersion: z.literal(1),
	ar: z.number().int(),

	/** Filnamn i src/lib/data/skattetabeller/. */
	skattetabellFil: z.string(),

	/** Används när varken jämkning eller tabell finns. */
	schablonskattProcent: z.number().default(30),

	/** 31,42 % för 2025 och 2026. Oförändrad sedan 2009. */
	arbetsgivaravgiftProcent: z.number().default(31.42),

	/**
	 * Engångsskatt. En trappa per skattekolumn — det finns inte en enda universell engångstabell.
	 * Skiktet väljs på uppskattad årslön, inte på månadsbeloppet. Bygger på genomsnittsskatten
	 * 34 % och är därför inte kommunspecifik.
	 */
	engangsskattTrappa: z.array(
		z.object({
			kolumn: z.number().int().min(1).max(6),
			steg: z.array(
				z.object({
					/** Övre gräns för årslönen. null = översta skiktet. */
					tomArslonOre: Ore.nullable(),
					procent: z.number()
				})
			)
		})
	),

	ersattningar: z.object({
		/** Skattefri milersättning egen bil. 25,00 kr/mil sedan 2023. */
		milOreEgenBil: Ore,
		/**
		 * Drivmedel vid bilförmån. Axeln är **el eller inte el** — den gamla uppdelningen
		 * diesel/övrigt avskaffades 1 januari 2023.
		 *
		 * `helt eldriven` 9,50 kr/mil. `övrigt` 12,00 kr/mil och rymmer diesel, bensin, etanol och
		 * laddhybrid. Fällan: 9,50 finns kvar som siffra men betyder numera el, inte bensin.
		 *
		 * `.default(null)` och inte bara `.nullable()`: varje sparad lönespecifikation bär en
		 * ögonblicksbild av parametrarna, och ett fält som läggs till eller byter namn i efterhand
		 * gör annars alla gamla specifikationer oläsbara. Ögonblicksbilderna finns för att gamla
		 * siffror ska gå att läsa — då får schemat inte vara det som hindrar det.
		 */
		milOreFormansbilEldriven: Ore.nullable().default(null),
		milOreFormansbilOvrigt: Ore.nullable().default(null),
		/**
		 * Traktamente. 290/145/145 kr 2024–2025, 300/150/150 kr från 2026.
		 * Kräver övernattning utanför den vanliga orten.
		 */
		traktamenteHelDagOre: Ore,
		traktamenteHalvDagOre: Ore,
		traktamenteNattOre: Ore
	}),

	semester: z.object({
		standardDagarPerAr: z.number().default(25),
		/** 0,43 % enligt semesterlagen 16 a §. Ofta 0,8 % enligt kollektivavtal. */
		semestertillaggProcentAvManadslon: z.number(),
		/** 12 % enligt 16 b §. Ofta 13 %. */
		rorligSemesterlonProcent: z.number(),
		/** Bara betalda dagar över 20 per år får sparas (18–22 §§). */
		sparadeTroskelDagar: z.number().default(20),
		/** Sparade dagar måste tas ut inom fem år. */
		sparadeGiltighetAr: z.number().default(5)
	}),

	sjuklon: z.object({
		sjuklonProcent: z.number().default(80),
		/** Karensavdrag = 20 % av en genomsnittlig veckas sjuklön. */
		karensavdragProcentAvVeckoSjuklon: z.number().default(20),
		sjuklonPeriodDagar: z.number().default(14)
	})
});

export type Parametrar = z.infer<typeof Parametrar>;
