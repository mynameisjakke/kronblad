/**
 * Genererar parameterfilerna. Ett år per fil.
 *
 * Siffrorna är verifierade mot Skatteverkets "Belopp och procent" för respektive år och mot
 * engångsskatteföreskrifterna. Skriv dem inte för hand — det är så en felaktig procentsats
 * smyger in i ett år men inte i ett annat.
 *
 * Källor:
 *   2024  https://www.skatteverket.se/privat/skatter/beloppochprocent/2024.4.7da1d2e118be03f8e4f4a88.html
 *   2025  https://www.skatteverket.se/privat/skatter/beloppochprocent/2025.4.262c54c219391f2e96342eb.html
 *   engångsskatt 2024  SKVFS 2023:18
 *   engångsskatt 2025  SKVFS 2024:20
 *   engångsskatt 2026  SKVFS 2025:20 (allmänna tabeller)
 */
import { writeFileSync } from 'node:fs';

const kr = (kronor) => Math.round(kronor * 100);

/**
 * Engångsskatt, kolumn 1. Skiktet väljs på uppskattad årslön.
 *
 * Notera att formen skiljer sig mellan åren: 2024 har sju skikt och toppar på 57 %, medan 2025
 * och 2026 har sex och toppar på 54 %. Fjärde skiktet är 28 % 2024–2025 men 26 % 2026. Att
 * generalisera ett års trappa till ett annat under­beskattar höga inkomster.
 */
const engangs = (steg) => [{ kolumn: 1, steg: steg.map(([tom, procent]) => ({ tomArslonOre: tom === null ? null : kr(tom), procent })) }];

const ENGANGSSKATT = {
	2024: engangs([
		[24_237, 0],
		[80_900, 10],
		[185_700, 21],
		[463_000, 28],
		[598_500, 34],
		[775_900, 54],
		[null, 57]
	]),
	2025: engangs([
		[24_872, 0],
		[83_100, 10],
		[190_600, 21],
		[475_200, 28],
		[643_100, 34],
		[null, 54]
	]),
	2026: engangs([
		[25_041, 0],
		[82_800, 10],
		[192_000, 21],
		[477_600, 26],
		[660_000, 34],
		[null, 54]
	])
};

/** Traktamente höjdes till 300/150/150 först 2026. */
const TRAKTAMENTE = {
	2024: [290, 145, 145],
	2025: [290, 145, 145],
	2026: [300, 150, 150]
};

const parametrar = (ar) => {
	const [hel, halv, natt] = TRAKTAMENTE[ar];
	return {
		schemaVersion: 1,
		ar,
		skattetabellFil: `allmanna-tabeller-manad-${ar}.txt`,
		schablonskattProcent: 30,
		// 31,42 % — oförändrad sedan 2009. Åldersreducering är inte implementerad.
		arbetsgivaravgiftProcent: 31.42,
		engangsskattTrappa: ENGANGSSKATT[ar],
		ersattningar: {
			// 25 kr/mil sedan 2023.
			milOreEgenBil: kr(25),
			// El eller inte el. Uppdelningen diesel/övrigt avskaffades 2023.
			milOreFormansbilEldriven: kr(9.5),
			milOreFormansbilOvrigt: kr(12),
			traktamenteHelDagOre: kr(hel),
			traktamenteHalvDagOre: kr(halv),
			traktamenteNattOre: kr(natt)
		},
		semester: {
			standardDagarPerAr: 25,
			// Lagens nivåer. Kollektivavtal höjer ofta till 0,8 respektive 13 — sätts per anställd.
			semestertillaggProcentAvManadslon: 0.43,
			rorligSemesterlonProcent: 12,
			sparadeTroskelDagar: 20,
			sparadeGiltighetAr: 5
		},
		sjuklon: {
			sjuklonProcent: 80,
			karensavdragProcentAvVeckoSjuklon: 20,
			sjuklonPeriodDagar: 14
		}
	};
};

for (const ar of [2024, 2025, 2026]) {
	const sokvag = new URL(`../data.example/parametrar/${ar}.json`, import.meta.url).pathname;
	writeFileSync(sokvag, JSON.stringify(parametrar(ar), null, '\t') + '\n');
	console.log(`Skrev parametrar för ${ar}`);
}
