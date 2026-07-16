/**
 * Bygger renderings-DTO:n. Ren funktion — samma resultat i editorns förhandsvisning som i
 * utskriftsvyn, för att det är samma anrop.
 *
 * Siffrorna lämnas som tal. `format.ts` gör om dem till text i komponenten, så att layouten kan
 * välja hur mycket som ska visas utan att DTO:n behöver veta det.
 */
import type { Anstalld } from '../schema/anstalld';
import type { Foretag } from '../schema/foretag';
import { GRUPPRUBRIK, type LoneartGrupp } from '../schema/loneart';
import type { BeraknatResultat, Lonerad, LonespecInput } from '../schema/lonespec';
import { slug } from './format';
import type { Ore } from './money';

export interface Vyrad {
	readonly rad: Lonerad;
	readonly visaAntal: boolean;
	readonly visaAPris: boolean;
	readonly visaDatumintervall: boolean;
}

export interface Vygrupp {
	readonly grupp: LoneartGrupp;
	readonly rubrik: string;
	readonly rader: readonly Vyrad[];
	/** Understruken summeringsrad per grupp, enligt Srf. */
	readonly summaOre: Ore;
}

export interface LonespecVy {
	readonly foretag: Foretag;
	readonly anstalld: Anstalld;
	readonly period: string;
	readonly utbetalningsdatum: string;
	readonly avserPeriodFran: string;
	readonly avserPeriodTom: string;
	readonly grupper: readonly Vygrupp[];
	readonly resultat: BeraknatResultat;
}

export function byggVy(
	input: Pick<LonespecInput, 'period' | 'utbetalningsdatum' | 'avserPeriodFran' | 'avserPeriodTom'>,
	resultat: BeraknatResultat,
	foretag: Foretag,
	anstalld: Anstalld
): LonespecVy {
	// resultat.rader är redan sorterade i löneartsplanens ordning, 10000 → 90000.
	const grupper: Vygrupp[] = [];
	for (const r of resultat.rader) {
		const sista = grupper.at(-1);
		const vyrad: Vyrad = {
			rad: r.rad,
			visaAntal: r.visaAntal,
			visaAPris: r.visaAPris,
			visaDatumintervall: r.visaDatumintervall
		};
		if (sista && sista.grupp === r.grupp) {
			(sista.rader as Vyrad[]).push(vyrad);
		} else {
			grupper.push({ grupp: r.grupp, rubrik: GRUPPRUBRIK[r.grupp], rader: [vyrad], summaOre: 0 });
		}
	}

	const medSummor = grupper.map((g) => ({
		...g,
		summaOre: g.rader.reduce((s, v) => s + v.rad.beloppOre, 0)
	}));

	return {
		foretag,
		anstalld,
		period: input.period,
		utbetalningsdatum: input.utbetalningsdatum,
		avserPeriodFran: input.avserPeriodFran,
		avserPeriodTom: input.avserPeriodTom,
		grupper: medSummor,
		resultat
	};
}

/**
 * Webbläsaren härleder PDF-filnamnet ur `document.title`. Lägg inte på `.pdf` — Chrome gör det,
 * och man får `.pdf.pdf`.
 */
export const filnamn = (vy: LonespecVy): string =>
	`Lonespecifikation_${vy.period}_${slug(vy.anstalld.fornamn)}_${slug(vy.anstalld.efternamn)}`;
