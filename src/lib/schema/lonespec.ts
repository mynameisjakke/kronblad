import { z } from 'zod';
import { Anstalld } from './anstalld';
import { Foretag } from './foretag';
import { LoneartGrupp } from './loneart';
import { Parametrar } from './parametrar';
import { SemesterSaldo } from './semester';
import { IsoDatum, Ore, Period, Procent, Skattekolumn, Skattetabellnummer } from './primitives';

export const Lonerad = z.object({
	id: z.string(),
	loneartKod: z.number().int(),
	/** Ögonblicksbild av löneartens namn. Får skrivas över per rad. */
	benamning: z.string().min(1),
	/**
	 * Per rad, inte per specifikation. Avräkningsperioden släpar: sjukfrånvaro i mars hamnar på
	 * aprilspecifikationen. Rader på samma specifikation refererar rutinmässigt olika månader.
	 */
	fromDatum: IsoDatum.nullable(),
	tomDatum: IsoDatum.nullable(),
	antal: z.number().nullable(),
	aPrisOre: Ore.nullable(),
	beloppOre: Ore,
	/** Beloppet är handskrivet — räkna inte om det ur antal × à-pris. */
	beloppLast: z.boolean().default(false),
	/** Id på källraden när raden genererats av motorn (karensavdragstrion, schablonuppdelning). */
	genereradAv: z.string().nullable(),
	notering: z.string().nullable()
});
export type Lonerad = z.infer<typeof Lonerad>;

export const AckumulatorSnapshot = z.object({
	kalenderar: z.number().int(),
	tomPeriod: Period,
	bruttolonOre: Ore,
	formanerOre: Ore,
	avdragenSkattOre: Ore,
	nettolonOre: Ore,
	skattefriaErsattningarOre: Ore
});
export type AckumulatorSnapshot = z.infer<typeof AckumulatorSnapshot>;

export const BeraknadRad = z.object({
	rad: Lonerad,
	grupp: LoneartGrupp,
	sortering: z.number().int(),
	visaAntal: z.boolean(),
	visaAPris: z.boolean(),
	visaDatumintervall: z.boolean()
});
export type BeraknadRad = z.infer<typeof BeraknadRad>;

export const Underlag = z.object({
	kontantbruttoOre: Ore,
	/** Efter avdrag för nettolöneavdrag, aldrig under noll. */
	formansbruttoOre: Ore,
	engangsUnderlagOre: Ore,
	skattefriaErsattningarOre: Ore,
	nettohandelserOre: Ore,
	/** Vismas "Underlag skatt" — förmåner inräknade. */
	underlagSkattOre: Ore,
	/** Vismas "Underlag utbetalning" — förmåner urräknade. */
	underlagUtbetalningOre: Ore
});
export type Underlag = z.infer<typeof Underlag>;

export const Skatteresultat = z.object({
	metod: z.enum(['jamkning', 'tabell', 'schablon30']),
	tabellskattOre: Ore,
	engangsskattOre: Ore,
	engangsskattProcent: z.number().nullable(),
	extraSkatteavdragOre: Ore,
	totalOre: Ore
});
export type Skatteresultat = z.infer<typeof Skatteresultat>;

export const Varning = z.object({
	niva: z.enum(['info', 'varning']),
	text: z.string()
});
export type Varning = z.infer<typeof Varning>;

export const Semesterresultat = z.object({
	ingaende: SemesterSaldo,
	utgaende: SemesterSaldo,
	/** Dagar uttagna i den här perioden, per sort. Viks ihop av senare perioder. */
	uttag: z.object({ betald: z.number(), obetald: z.number(), sparad: z.number() }),
	/** Årgångar vars femårsfrist gick ut den här perioden. Visas som varning, inte tyst. */
	forfallnaDagar: z.number()
});
export type Semesterresultat = z.infer<typeof Semesterresultat>;

export const BeraknatResultat = z.object({
	rader: z.array(BeraknadRad),
	underlag: Underlag,
	skatt: Skatteresultat,
	semester: Semesterresultat,
	/** Före öresavrundning. */
	nettoOre: Ore,
	avrundningOre: Ore,
	/** Hela kronor. Slutar alltid på 00. */
	attUtbetalaOre: Ore,
	ackumulator: z.object({ ingaende: AckumulatorSnapshot, utgaende: AckumulatorSnapshot }),
	arbetsgivarkostnad: z.object({ avgiftOre: Ore, totalkostnadOre: Ore }),
	varningar: z.array(Varning)
});
export type BeraknatResultat = z.infer<typeof BeraknatResultat>;

export const SkattInput = z.object({
	/** null = ärv från den anställda vid beräkning. */
	tabell: Skattetabellnummer.nullable(),
	kolumn: Skattekolumn.nullable(),
	jamkningProcent: Procent.nullable(),
	/** Uppskattad årslön som styr vilket engångsskatteskikt som gäller. */
	engangsskattArslonOre: Ore.nullable(),
	extraSkatteavdragOre: Ore.nullable()
});

/**
 * Vad någon faktiskt matar in. Allt annat i en lönespecifikation är härlett ur det här.
 */
export const LonespecInput = z.object({
	schemaVersion: z.literal(1),
	/** `${anstalldId}__${period}` */
	id: z.string(),
	anstalldId: z.string(),
	/** Utbetalningsmånad. */
	period: Period,
	utbetalningsdatum: IsoDatum,
	avserPeriodFran: IsoDatum,
	avserPeriodTom: IsoDatum,
	rader: z.array(Lonerad),
	skattInput: SkattInput
});
export type LonespecInput = z.infer<typeof LonespecInput>;

export const Harkomst = z.object({
	motorVersion: z.string(),
	skattetabellFil: z.string(),
	skattetabellSha256: z.string(),
	skapad: z.string(),
	senastAndrad: z.string()
});

/**
 * Den sparade specifikationen: indata plus de siffror den räknades fram till, plus exakt de
 * förutsättningar som gällde då.
 *
 * Ingenting är låst — specifikationen går alltid att redigera. Ögonblicksbilderna är skyddet mot
 * något annat: att ändra parametrar, företagsuppgifter eller motorn i efterhand skriver om en
 * specifikation som redan skickats. Den ändras bara när någon ändrar den.
 */
export const Lonespec = LonespecInput.extend({
	resultat: BeraknatResultat,
	/** Kopierade, inte refererade. */
	parametrarSnapshot: Parametrar,
	foretagSnapshot: Foretag,
	anstalldSnapshot: Anstalld,
	harkomst: Harkomst
});

export type Lonespec = z.infer<typeof Lonespec>;
