import { z } from 'zod';
import { Adress } from './foretag';
import { SemesterSaldo } from './semester';
import { IsoDatum, Ore, Personnummer, Procent, Skattekolumn, Skattetabellnummer } from './primitives';

export const Skatteinstallning = z.object({
	/**
	 * Tabellnummer. Härled det aldrig ur den anställdas kommun: det ignorerar församlings- och
	 * trossamfundsavgift samt jämkning. Kommer från skattsedeln eller Skatteverkets FOS-tjänst.
	 */
	tabell: Skattetabellnummer.nullable(),
	kolumn: Skattekolumn.default(1),
	/** Jämkningsbeslut i procent. ERSÄTTER tabelluppslaget helt — justerar det inte. */
	jamkningProcent: Procent.nullable(),
	jamkningGiltigTom: IsoDatum.nullable(),
	/** Frivilligt extra skatteavdrag som den anställda begärt. */
	extraSkatteavdragOre: Ore.nullable()
});

export const Anstalld = z.object({
	schemaVersion: z.literal(1),
	/** Stabil slug. Används som filnamn. */
	id: z.string().regex(/^[a-z0-9-]+$/),
	/** Srf: anställningsid bör aldrig vara personnummer. */
	anstallningsnummer: z.string().min(1),
	personnummer: Personnummer,
	fornamn: z.string().min(1),
	efternamn: z.string().min(1),
	adress: Adress,
	epost: z.email().nullable(),
	befattning: z.string().nullable(),
	anstallningsdatum: IsoDatum,
	slutdatum: IsoDatum.nullable(),

	lon: z.object({
		typ: z.enum(['manadslon', 'timlon']),
		manadslonOre: Ore.nullable(),
		timlonOre: Ore.nullable(),
		sysselsattningsgrad: z.number().min(0).max(100).default(100),
		/** Krävs för karensavdrag — 20 % av en genomsnittlig veckas sjuklön. */
		arbetstidPerVeckaTimmar: z.number().positive(),
		arbetsdagarPerVecka: z.number().positive().default(5)
	}),

	skatt: Skatteinstallning,

	semester: z.object({
		dagarPerAr: z.number().default(25),
		regel: z.enum(['sammalone', 'procent']).default('sammalone'),
		/** null = använd årets parametrar. Satt = kollektivavtalspåslag (0,8 i stället för 0,43). */
		semestertillaggProcentOverride: z.number().nullable().default(null),
		/** null = använd årets parametrar. Satt = kollektivavtalspåslag (13 i stället för 12). */
		rorligSemesterlonProcentOverride: z.number().nullable().default(null)
	}),

	bank: z
		.object({
			clearing: z.string().regex(/^\d{4,5}$/),
			konto: z.string().min(1)
		})
		.nullable(),

	/**
	 * Vad som gällde när det här systemet tog över. Utan detta blir ackumulatorerna fel för alla
	 * som anställdes före första lönekörningen här — och det är alla.
	 */
	ingaendeBalanser: z.object({
		galltFranOchMed: IsoDatum,
		kalenderar: z
			.array(
				z.object({
					ar: z.number().int(),
					bruttolonOre: Ore.default(0),
					formanerOre: Ore.default(0),
					avdragenSkattOre: Ore.default(0),
					nettolonOre: Ore.default(0),
					skattefriaErsattningarOre: Ore.default(0)
				})
			)
			.default([]),
		semester: SemesterSaldo.nullable().default(null)
	})
});

export type Anstalld = z.infer<typeof Anstalld>;

export const heltNamn = (a: Pick<Anstalld, 'fornamn' | 'efternamn'>) => `${a.fornamn} ${a.efternamn}`;
