import { z } from 'zod';
import { Ore } from './primitives';

/**
 * Löneartsgrupper enligt Srf konsulternas löneartsplan (LAP), Srf LUT 2.
 *
 * **Deklarationsordningen är renderingsordningen** — raderna på specifikationen grupperas
 * uppifrån och ner i den här ordningen.
 */
export const LoneartGrupp = z.enum([
	'lon', //                10000  Lön och lönetillägg
	'forman', //             20000  Förmåner
	'semester', //           30000  Semester
	'franvaro', //           40000  Frånvaro
	'kostnadsersattning', // 50000  Kostnadsersättningar och traktamente
	'skatt', //              60000  Skatter och skulder
	'nettolonehandelse', //  70000  Nettolönehändelser
	'ovrigt_brutto', //      80000  Övriga bruttolönehändelser
	'justering' //           90000  Justeringslönearter
]);
export type LoneartGrupp = z.infer<typeof LoneartGrupp>;

/** Renderingsordning. Samma ordning som LoneartGrupp deklareras i. */
export const GRUPPORDNING: readonly LoneartGrupp[] = LoneartGrupp.options;

export const GRUPPRUBRIK: Record<LoneartGrupp, string> = {
	lon: 'Lön',
	forman: 'Förmåner',
	semester: 'Semester',
	franvaro: 'Frånvaro',
	kostnadsersattning: 'Kostnadsersättningar',
	skatt: 'Skatt',
	nettolonehandelse: 'Nettolönehändelser',
	ovrigt_brutto: 'Övrigt',
	justering: 'Justering'
};

export const Enhet = z.enum(['tim', 'dag', 'mil', 'styck', 'manad', 'procent']);

/** Skattefria schablonbelopp. Beloppet över schablonen omklassas till skattepliktig lön. */
export const Schablon = z.enum([
	'mil_egen_bil',
	'traktamente_hel',
	'traktamente_halv',
	'traktamente_natt'
]);
export type Schablon = z.infer<typeof Schablon>;

/**
 * Vad löneartens belopp gör med underlagen.
 *
 * Hela skattelogiken bor här, deklarativt. Motorn läser flaggor — den innehåller inte ett enda
 * `if (kod === 4321)`. Det är det som gör att bilförmån, bruttolöneavdrag och milersättning kan
 * läggas till som data i stället för som kod.
 */
export const Loneeffekt = z.object({
	/** Ökar det kontanta skatteunderlaget. Får vara negativt (frånvaroavdrag, bruttolöneavdrag). */
	kontantunderlag: z.boolean(),
	/**
	 * Förmånsvärde. Läggs till skatteunderlaget OCH dras av igen före utbetalning — den anställda
	 * beskattas för förmånen men får inga pengar. Nettoeffekten på utbetalningen är exakt noll;
	 * bara skatten rör sig.
	 */
	formansunderlag: z.boolean(),
	/**
	 * Nettolöneavdrag: minskar förmånsvärdet krona för krona. 2 000 kr förmån + 2 000 kr avdrag
	 * ger förmånsvärde 0. Ej att förväxla med bruttolöneavdrag, som INTE minskar förmånsvärdet.
	 */
	reducerarFormansvarde: z.boolean(),
	/** Beskattas med engångsskatt och hålls utanför tabelluppslaget. Bonus, retroaktiv lön. */
	engangsskatt: z.boolean(),
	/** Påverkar utbetalningen utan att röra något skatteunderlag. Utlägg, löneförskott. */
	nettoutbetalning: z.boolean(),
	/** Skattefri upp till schablon; överskjutande del omklassas till kontantunderlag. */
	schablon: Schablon.nullable(),
	/** Raden ÄR skatten. Genereras av motorn, matas aldrig in för hand. */
	arSkatt: z.boolean()
});

/**
 * Rader som vecklar ut sig till flera.
 *
 * `karensavdrag`: en inmatad sjukperiod → sjukavdrag −100 %, sjuklön +80 %, karensavdrag −20 %
 * av en genomsnittlig veckas sjuklön. Tre rader, för att det är så en anställd kan räkna efter.
 *
 * `semestertillagg`: antal betalda dagar → tillägg per dag ur månadslönen.
 */
export const Makro = z.enum(['karensavdrag', 'semestertillagg']);
export type Makro = z.infer<typeof Makro>;

export const Semesterpaverkan = z.object({
	semestergrundande: z.boolean(),
	/** Rörlig lönedel — underlag för procentregelns 12 % (13 % enligt vissa kollektivavtal). */
	rorligLonedel: z.boolean(),
	/** Vilken sorts semesterdagar raden förbrukar. */
	forbrukarDagar: z.enum(['betald', 'obetald', 'sparad']).nullable()
});

export const Loneart = z.object({
	kod: z.number().int().min(10000).max(99999),
	benamning: z.string().min(1),
	grupp: LoneartGrupp,
	aktiv: z.boolean().default(true),
	visning: z.object({
		visaAntal: z.boolean(),
		visaAPris: z.boolean(),
		visaDatumintervall: z.boolean(),
		enhet: Enhet.nullable(),
		/** Sortering inom gruppen. */
		sortering: z.number().int()
	}),
	effekt: Loneeffekt,
	semesterpaverkan: Semesterpaverkan,
	/** Vecklar raden ut sig till flera? Se `domain/expandera.ts`. */
	makro: Makro.nullable().default(null),
	standardAPrisOre: Ore.nullable()
});

export type Loneart = z.infer<typeof Loneart>;
export type Loneeffekt = z.infer<typeof Loneeffekt>;

/**
 * Lönearter är redigerbar data, inte kod — man upptäcker en saknad löneart 22:00 den 24:e.
 * Priset är att inkoherenta flaggkombinationer måste stoppas här i stället för av typsystemet.
 */
export const Loneartsplan = z.array(Loneart).superRefine((lonearter, ctx) => {
	const sedda = new Set<number>();
	for (const [i, l] of lonearter.entries()) {
		if (sedda.has(l.kod)) {
			ctx.addIssue({ code: 'custom', path: [i, 'kod'], message: `Löneartskod ${l.kod} förekommer flera gånger` });
		}
		sedda.add(l.kod);

		const e = l.effekt;
		const fel = (message: string) => ctx.addIssue({ code: 'custom', path: [i, 'effekt'], message });

		if (e.formansunderlag && e.nettoutbetalning) {
			fel('En förmån kan inte samtidigt vara en nettoutbetalning — förmånen betalas per definition inte ut.');
		}
		if (e.formansunderlag && e.kontantunderlag) {
			fel('En löneart är antingen kontant lön eller en förmån, inte båda.');
		}
		if (e.reducerarFormansvarde && (e.kontantunderlag || e.formansunderlag)) {
			fel('Ett nettolöneavdrag rör inte bruttolönen och är inte självt en förmån.');
		}
		if (e.engangsskatt && !e.kontantunderlag) {
			fel('Engångsskatt förutsätter ett kontant underlag att beskatta.');
		}
		if (e.schablon && !e.kontantunderlag) {
			fel('En schablonersättning måste ha kontantunderlag — delen över schablonen blir skattepliktig lön.');
		}
		if (e.arSkatt && l.grupp !== 'skatt') {
			fel('Lönearter som är skatt hör hemma i skattegruppen.');
		}
	}
});
