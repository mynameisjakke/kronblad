/**
 * Pengar i heltal öre. Aldrig flyttal — 0,1 + 0,2 ≠ 0,3 och en lönespecifikation måste stämma.
 *
 * 42350_00 = 42 350,00 kr
 */
export type Ore = number;

/** 1 krona i öre. */
export const KRONA: Ore = 100;

export const kronorTillOre = (kronor: number): Ore => Math.round(kronor * 100);

/** Trunkerar mot noll. Används bara där ett helt kronbelopp krävs, aldrig för utbetalning. */
export const oreTillHelaKronor = (belopp: Ore): number => Math.trunc(belopp / 100);

export const summera = (belopp: readonly Ore[]): Ore => belopp.reduce((a, b) => a + b, 0);

/**
 * Avrundning halvt uppåt vid öre — 0,5 öre går mot plus oändligheten.
 *
 * `Math.round` duger inte: den avrundar bort från noll för negativa tal, så −0,5 blir −1 i stället
 * för 0. Negativa belopp uppstår på riktigt (löneskuld, retroaktiva avdrag).
 */
export const avrundaTillOre = (belopp: number): Ore => Math.floor(belopp + 0.5);

/** Procent av ett belopp, avrundat halvt uppåt till hela öre. `mulProcent(10000_00, 30)` = 3000_00. */
export const mulProcent = (belopp: Ore, procent: number): Ore =>
	avrundaTillOre((belopp * procent) / 100);

/**
 * Skatteunderlaget anges alltid i hela kronor. Golvet gäller mot minus oändligheten,
 * vilket är rätt för ett underlag som ska slås upp i en tabell med heltalsintervall.
 */
export const golvaTillHelKrona = (belopp: Ore): Ore => Math.floor(belopp / 100) * 100;

/**
 * Öresavrundning enligt lag (1970:1029) om avrundning av vissa öresbelopp.
 *
 * 1–49 öre avrundas nedåt, 50–99 öre uppåt. Alltså halvt uppåt — inte banker's rounding:
 * både 2,50 och 3,50 går uppåt.
 *
 * Tillämpas exakt en gång, på slutligt belopp att utbetala. Aldrig på delsummor.
 */
export const oresavrundning = (belopp: Ore): Ore => Math.floor((belopp + 50) / 100) * 100;

/**
 * Differensen öresavrundningen införde. Redovisas som en synlig justeringsrad (löneart 90000)
 * så att specifikationen summerar till att-utbetala utan att läsaren behöver tro på magi.
 */
export const oresavrundningsdifferens = (belopp: Ore): Ore => oresavrundning(belopp) - belopp;
