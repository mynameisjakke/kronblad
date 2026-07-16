/**
 * Genererar löneartsplanen. Att skriva 20 lönearter för hand i JSON är hur man får en felstavad
 * flagga i rad 14 som ingen hittar förrän någon fått fel lön.
 *
 * Kodserierna följer Srf konsulternas löneartsplan (LAP), Srf LUT 2.
 */
import { writeFileSync } from 'node:fs';

const ingenEffekt = {
	kontantunderlag: false,
	formansunderlag: false,
	reducerarFormansvarde: false,
	engangsskatt: false,
	nettoutbetalning: false,
	schablon: null,
	arSkatt: false
};

const ingenSemester = { semestergrundande: false, rorligLonedel: false, forbrukarDagar: null };

const l = ({
	kod,
	benamning,
	grupp,
	sortering,
	enhet = null,
	visaAntal = false,
	visaAPris = false,
	visaDatum = false,
	effekt = {},
	semesterpaverkan = {},
	makro = null,
	standardAPrisOre = null
}) => ({
	kod,
	benamning,
	grupp,
	aktiv: true,
	visning: {
		visaAntal,
		visaAPris,
		visaDatumintervall: visaDatum,
		enhet,
		sortering
	},
	effekt: { ...ingenEffekt, ...effekt },
	semesterpaverkan: { ...ingenSemester, ...semesterpaverkan },
	makro,
	standardAPrisOre
});

const kontant = { kontantunderlag: true };
const grundande = { semestergrundande: true };
const rorligt = { semestergrundande: true, rorligLonedel: true };

const lonearter = [
	// ── 10000 Lön och lönetillägg ──
	l({ kod: 10010, benamning: 'Månadslön', grupp: 'lon', sortering: 10, enhet: 'manad', visaDatum: true,
		effekt: kontant, semesterpaverkan: grundande }),
	l({ kod: 10020, benamning: 'Timlön', grupp: 'lon', sortering: 20, enhet: 'tim', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: grundande }),
	l({ kod: 10110, benamning: 'Övertid, enkel', grupp: 'lon', sortering: 110, enhet: 'tim', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: rorligt }),
	l({ kod: 10120, benamning: 'Övertid, kvalificerad', grupp: 'lon', sortering: 120, enhet: 'tim', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: rorligt }),
	l({ kod: 10130, benamning: 'Mertid', grupp: 'lon', sortering: 130, enhet: 'tim', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: rorligt }),
	// OB delas per typ — Handels visar dem som separata rader, och det är rätt: den anställda ska
	// kunna se vilket tillägg som gäller vilken tid.
	l({ kod: 10210, benamning: 'OB-tillägg, kväll', grupp: 'lon', sortering: 210, enhet: 'tim', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: rorligt }),
	l({ kod: 10220, benamning: 'OB-tillägg, natt', grupp: 'lon', sortering: 220, enhet: 'tim', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: rorligt }),
	l({ kod: 10230, benamning: 'OB-tillägg, helg', grupp: 'lon', sortering: 230, enhet: 'tim', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: rorligt }),
	l({ kod: 10310, benamning: 'Bonus', grupp: 'lon', sortering: 310, effekt: { ...kontant, engangsskatt: true }, semesterpaverkan: rorligt }),
	l({ kod: 10320, benamning: 'Provision', grupp: 'lon', sortering: 320, effekt: { ...kontant, engangsskatt: true }, semesterpaverkan: rorligt }),
	l({ kod: 10330, benamning: 'Retroaktiv lön', grupp: 'lon', sortering: 330, visaDatum: true,
		effekt: { ...kontant, engangsskatt: true }, semesterpaverkan: grundande }),
	// Genereras av schablonuppdelningen: delen över skattefri schablon är vanlig lön.
	l({ kod: 10900, benamning: 'Skattepliktig del av ersättning', grupp: 'lon', sortering: 900, visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant }),

	// ── 20000 Förmåner ──
	l({ kod: 20010, benamning: 'Bilförmån', grupp: 'forman', sortering: 10, visaDatum: true, effekt: { formansunderlag: true } }),
	l({ kod: 20020, benamning: 'Kostförmån', grupp: 'forman', sortering: 20, visaAntal: true, visaAPris: true, enhet: 'styck', effekt: { formansunderlag: true } }),
	l({ kod: 20030, benamning: 'Drivmedelsförmån', grupp: 'forman', sortering: 30, visaDatum: true, effekt: { formansunderlag: true } }),
	l({ kod: 20040, benamning: 'Bostadsförmån', grupp: 'forman', sortering: 40, visaDatum: true, effekt: { formansunderlag: true } }),
	// Minskar förmånsvärdet krona för krona. Ej att förväxla med bruttolöneavdrag nedan.
	l({ kod: 20900, benamning: 'Nettolöneavdrag förmån', grupp: 'forman', sortering: 900, effekt: { reducerarFormansvarde: true } }),

	// ── 30000 Semester ──
	l({ kod: 30010, benamning: 'Semesterlön', grupp: 'semester', sortering: 10, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: { semestergrundande: true, forbrukarDagar: 'betald' } }),
	l({ kod: 30020, benamning: 'Semestertillägg', grupp: 'semester', sortering: 20, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, makro: 'semestertillagg' }),
	l({ kod: 30030, benamning: 'Semester, obetald', grupp: 'semester', sortering: 30, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: { forbrukarDagar: 'obetald' } }),
	l({ kod: 30040, benamning: 'Semester, sparad', grupp: 'semester', sortering: 40, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: kontant, semesterpaverkan: { forbrukarDagar: 'sparad' } }),
	// Semesterersättning är inte semestertillägg. Betalas vid anställningens slut.
	l({ kod: 30090, benamning: 'Semesterersättning', grupp: 'semester', sortering: 90, effekt: kontant }),

	// ── 40000 Frånvaro ──
	// En inmatad sjukperiod → tre rader. Se domain/expandera.ts.
	l({ kod: 40001, benamning: 'Sjukfrånvaro', grupp: 'franvaro', sortering: 1, enhet: 'dag', visaAntal: true, visaDatum: true,
		makro: 'karensavdrag' }),
	l({ kod: 40010, benamning: 'Sjukavdrag', grupp: 'franvaro', sortering: 10, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true, effekt: kontant }),
	l({ kod: 40020, benamning: 'Sjuklön', grupp: 'franvaro', sortering: 20, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true, effekt: kontant }),
	l({ kod: 40030, benamning: 'Karensavdrag', grupp: 'franvaro', sortering: 30, visaDatum: true, effekt: kontant }),
	l({ kod: 40100, benamning: 'Vård av barn (VAB)', grupp: 'franvaro', sortering: 100, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true, effekt: kontant }),
	l({ kod: 40200, benamning: 'Tjänstledighet', grupp: 'franvaro', sortering: 200, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true, effekt: kontant }),
	l({ kod: 40300, benamning: 'Föräldraledighet', grupp: 'franvaro', sortering: 300, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true, effekt: kontant }),

	// ── 50000 Kostnadsersättningar ──
	l({ kod: 50010, benamning: 'Milersättning, egen bil', grupp: 'kostnadsersattning', sortering: 10, enhet: 'mil', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: { ...kontant, schablon: 'mil_egen_bil' }, standardAPrisOre: 2500 }),
	l({ kod: 50020, benamning: 'Traktamente, hel dag', grupp: 'kostnadsersattning', sortering: 20, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: { ...kontant, schablon: 'traktamente_hel' }, standardAPrisOre: 30000 }),
	l({ kod: 50030, benamning: 'Traktamente, halv dag', grupp: 'kostnadsersattning', sortering: 30, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: { ...kontant, schablon: 'traktamente_halv' }, standardAPrisOre: 15000 }),
	l({ kod: 50040, benamning: 'Nattraktamente', grupp: 'kostnadsersattning', sortering: 40, enhet: 'dag', visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: { ...kontant, schablon: 'traktamente_natt' }, standardAPrisOre: 15000 }),
	// Genereras av schablonuppdelningen: den skattefria delen.
	l({ kod: 50900, benamning: 'Skattefri del av ersättning', grupp: 'kostnadsersattning', sortering: 900, visaAntal: true, visaAPris: true, visaDatum: true,
		effekt: { nettoutbetalning: true } }),

	// ── 70000 Nettolönehändelser ──
	l({ kod: 70010, benamning: 'Utlägg', grupp: 'nettolonehandelse', sortering: 10, effekt: { nettoutbetalning: true } }),
	l({ kod: 70020, benamning: 'Fackavgift', grupp: 'nettolonehandelse', sortering: 20, effekt: { nettoutbetalning: true } }),
	l({ kod: 70030, benamning: 'Löneförskott', grupp: 'nettolonehandelse', sortering: 30, effekt: { nettoutbetalning: true } }),

	// ── 80000 Övriga bruttolönehändelser ──
	// Sänker bruttolönen men minskar INTE förmånsvärdet — till skillnad från nettolöneavdrag.
	l({ kod: 80010, benamning: 'Bruttolöneavdrag', grupp: 'ovrigt_brutto', sortering: 10, effekt: kontant })
];

const sokvag = new URL('../data.example/lonearter.json', import.meta.url).pathname;
writeFileSync(sokvag, JSON.stringify(lonearter, null, '\t') + '\n');
console.log(`Skrev ${lonearter.length} lönearter till ${sokvag}`);
