/**
 * Makron: rader som veckla ut sig till flera rader.
 *
 * En användare matar in "3 sjukdagar". Specifikationen ska visa de tre raderna sjukavdrag,
 * sjuklön och karensavdrag — för att det är så en anställd kan kontrollräkna sin lön. Motorn
 * skriver ut mellanleden i stället för att gömma dem.
 */
import type { Anstalld } from '../schema/anstalld';
import type { Loneart, Schablon } from '../schema/loneart';
import type { Parametrar } from '../schema/parametrar';
import type { Lonerad } from '../schema/lonespec';
import { avrundaTillOre, mulProcent, type Ore } from './money';

/** Löneartskoder motorn själv genererar. Måste finnas i löneartsplanen. */
export const GENERERADE = {
	sjukavdrag: 40010,
	sjuklon: 40020,
	karensavdrag: 40030,
	skattefriErsattning: 50900,
	skattepliktigErsattning: 10900
} as const;

const skablonbeloppOre = (schablon: Schablon, p: Parametrar): Ore =>
	({
		mil_egen_bil: p.ersattningar.milOreEgenBil,
		traktamente_hel: p.ersattningar.traktamenteHelDagOre,
		traktamente_halv: p.ersattningar.traktamenteHalvDagOre,
		traktamente_natt: p.ersattningar.traktamenteNattOre
	})[schablon];

/** Belopp ur antal × à-pris, om raden inte är handskriven. */
export function raknaBelopp(rad: Lonerad): Lonerad {
	if (rad.beloppLast) return rad;
	if (rad.antal === null || rad.aPrisOre === null) return rad;
	return { ...rad, beloppOre: avrundaTillOre(rad.antal * rad.aPrisOre) };
}

/**
 * Delar en schablonersättning i en skattefri och en skattepliktig del.
 *
 * 14 mil à 30 kr = 420 kr, varav 14 × 25 = 350 kr är skattefritt och 70 kr är lön. Betalar
 * arbetsgivaren mindre än schablonen blir allt skattefritt och ingen extrarad uppstår.
 */
export function delaSchablon(
	rad: Lonerad,
	loneart: Loneart,
	parametrar: Parametrar
): Lonerad[] {
	const schablon = loneart.effekt.schablon;
	if (!schablon) return [rad];

	const antal = rad.antal ?? 0;
	if (antal === 0) return [rad];

	const skattefriPerEnhet = skablonbeloppOre(schablon, parametrar);
	const utbetaltPerEnhet = rad.aPrisOre ?? skattefriPerEnhet;

	const skattefriDel = avrundaTillOre(antal * Math.min(utbetaltPerEnhet, skattefriPerEnhet));
	const totalt = avrundaTillOre(antal * utbetaltPerEnhet);
	const skattepliktigDel = totalt - skattefriDel;

	/**
	 * Raderna kodas om. Den inmatade lönearten bär både `kontantunderlag` och `schablon` — den
	 * beskriver en ersättning som ännu inte delats upp. Behöll vi koden skulle den skattefria
	 * delen räknas både som skattefri ersättning och som skattepliktig bruttolön.
	 */
	const skattefriRad: Lonerad = {
		...rad,
		loneartKod: GENERERADE.skattefriErsattning,
		aPrisOre: Math.min(utbetaltPerEnhet, skattefriPerEnhet),
		beloppOre: skattefriDel,
		beloppLast: true,
		genereradAv: rad.id
	};

	if (skattepliktigDel === 0) return [skattefriRad];

	return [
		skattefriRad,
		{
			...rad,
			id: `${rad.id}__skattepliktig`,
			loneartKod: GENERERADE.skattepliktigErsattning,
			benamning: `${rad.benamning}, del över schablon`,
			antal,
			aPrisOre: utbetaltPerEnhet - skattefriPerEnhet,
			beloppOre: skattepliktigDel,
			beloppLast: true,
			genereradAv: rad.id
		}
	];
}

/**
 * Genomsnittlig veckoinkomst — underlaget för karensavdraget.
 *
 * Månadslön × 12 / 52. Skiljer sig från "en veckas lön" för att månader inte är fyra veckor.
 */
export const veckoinkomstOre = (manadslonOre: Ore): Ore => avrundaTillOre((manadslonOre * 12) / 52);

/**
 * Karensavdrag enligt 2019 års modell: tre rader, inte en.
 *
 * 1. Sjukavdrag  −100 % av lönen för frånvarotiden
 * 2. Sjuklön     +80 % av samma
 * 3. Karensavdrag −20 % av en genomsnittlig veckas sjuklön
 *
 * Karensavdraget är alltså ett fast belopp per sjukperiod, inte per dag — det var hela poängen
 * med reformen. Blir sjukperioden kortare än avdraget dras bara det som finns.
 */
export function karensavdragsrader(
	rad: Lonerad,
	anstalld: Anstalld,
	parametrar: Parametrar
): Lonerad[] {
	const dagar = rad.antal ?? 0;
	const manadslon = anstalld.lon.manadslonOre;
	if (dagar === 0 || manadslon === null) return [rad];

	const arbetsdagarPerManad = (anstalld.lon.arbetsdagarPerVecka * 52) / 12;
	const lonPerDag = avrundaTillOre(manadslon / arbetsdagarPerManad);

	const sjukavdragOre = -avrundaTillOre(lonPerDag * dagar);
	const sjuklonOre = mulProcent(-sjukavdragOre, parametrar.sjuklon.sjuklonProcent);

	// 20 % av en genomsnittlig veckas sjuklön.
	const veckoSjuklon = mulProcent(veckoinkomstOre(manadslon), parametrar.sjuklon.sjuklonProcent);
	const fulltKarensavdrag = mulProcent(veckoSjuklon, parametrar.sjuklon.karensavdragProcentAvVeckoSjuklon);
	// Avdraget kan aldrig överstiga sjuklönen det dras från.
	const karensavdragOre = -Math.min(fulltKarensavdrag, sjuklonOre);

	const bas = { fromDatum: rad.fromDatum, tomDatum: rad.tomDatum, genereradAv: rad.id, notering: null };

	return [
		{
			...bas,
			id: `${rad.id}__sjukavdrag`,
			loneartKod: GENERERADE.sjukavdrag,
			benamning: 'Sjukavdrag',
			antal: dagar,
			aPrisOre: -lonPerDag,
			beloppOre: sjukavdragOre,
			beloppLast: true
		},
		{
			...bas,
			id: `${rad.id}__sjuklon`,
			loneartKod: GENERERADE.sjuklon,
			benamning: `Sjuklön ${parametrar.sjuklon.sjuklonProcent} %`,
			antal: dagar,
			aPrisOre: avrundaTillOre(sjuklonOre / dagar),
			beloppOre: sjuklonOre,
			beloppLast: true
		},
		{
			...bas,
			id: `${rad.id}__karens`,
			loneartKod: GENERERADE.karensavdrag,
			benamning: 'Karensavdrag',
			antal: null,
			aPrisOre: null,
			beloppOre: karensavdragOre,
			beloppLast: true
		}
	];
}

/**
 * Semestertillägg ur antal betalda dagar.
 *
 * Sammalöneregeln: procentsatsen gånger månadslönen, per dag. Procentregeln hanteras inte som
 * makro — den räknas på förfallen lön under hela intjänandeåret och hör hemma i saldot.
 */
export function semestertillaggsrad(
	rad: Lonerad,
	anstalld: Anstalld,
	semestertillaggProcent: number
): Lonerad {
	if (rad.beloppLast) return rad;
	const dagar = rad.antal ?? 0;
	const manadslon = anstalld.lon.manadslonOre;
	if (manadslon === null) return rad;

	const perDag = mulProcent(manadslon, semestertillaggProcent);
	return { ...rad, aPrisOre: perDag, beloppOre: avrundaTillOre(perDag * dagar) };
}
