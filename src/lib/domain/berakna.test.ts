import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { beraknaLonespec, OkandLoneartError } from './berakna';
import { anstalld, input, rad } from './testfixtur';

const kor = (...args: Parameters<typeof input>) => beraknaLonespec(input(...args));

describe('beraknaLonespec — grunden', () => {
	it('månadslön 45 000 på tabell 33 ger 10 052 i skatt och 34 948 att utbetala', () => {
		const r = kor([rad()]);
		expect(r.skatt.metod).toBe('tabell');
		expect(r.skatt.totalOre).toBe(10_052_00);
		expect(r.attUtbetalaOre).toBe(34_948_00);
	});

	it('kastar på okänd löneart i stället för att tyst tappa raden', () => {
		// Att tyst tappa en rad vore att tyst ändra någons lön.
		expect(() => kor([rad({ loneartKod: 99999 })])).toThrow(OkandLoneartError);
	});

	it('räknar belopp ur antal × à-pris när raden inte är handskriven', () => {
		const r = kor([
			rad({ loneartKod: 10020, benamning: 'Timlön', antal: 160, aPrisOre: 250_00, beloppOre: 0, beloppLast: false })
		]);
		expect(r.underlag.kontantbruttoOre).toBe(40_000_00);
	});

	it('rör inte ett handskrivet belopp', () => {
		const r = kor([
			rad({ loneartKod: 10020, benamning: 'Timlön', antal: 160, aPrisOre: 250_00, beloppOre: 12_345_00, beloppLast: true })
		]);
		expect(r.underlag.kontantbruttoOre).toBe(12_345_00);
	});
});

describe('skattens turordning', () => {
	it('jämkning ersätter tabellen — den justerar den inte', () => {
		const r = kor([rad()], { lonespec: { skattInput: { tabell: null, kolumn: null, jamkningProcent: 20, engangsskattArslonOre: null, extraSkatteavdragOre: null } } });
		expect(r.skatt.metod).toBe('jamkning');
		expect(r.skatt.tabellskattOre).toBe(9_000_00); // 20 % av 45 000, inte tabellens 10 052
	});

	it('faller tillbaka på 30 % schablon när varken tabell eller jämkning finns — och varnar', () => {
		const utanTabell = anstalld({
			skatt: { tabell: null, kolumn: 1, jamkningProcent: null, jamkningGiltigTom: null, extraSkatteavdragOre: null }
		});
		const r = kor([rad()], { anstalld: utanTabell });
		expect(r.skatt.metod).toBe('schablon30');
		expect(r.skatt.tabellskattOre).toBe(13_500_00);
		expect(r.varningar.some((v) => v.text.includes('30 %'))).toBe(true);
	});

	it('lägger extra skatteavdrag ovanpå', () => {
		const medExtra = anstalld({
			skatt: { tabell: 33, kolumn: 1, jamkningProcent: null, jamkningGiltigTom: null, extraSkatteavdragOre: 1_000_00 }
		});
		const r = kor([rad()], { anstalld: medExtra });
		expect(r.skatt.totalOre).toBe(10_052_00 + 1_000_00);
	});
});

describe('engångsskatt', () => {
	const bonus = rad({ loneartKod: 10310, benamning: 'Bonus', beloppOre: 20_000_00, fromDatum: null, tomDatum: null });

	it('håller engångsbeloppet utanför tabellunderlaget', () => {
		const r = kor([rad(), bonus]);
		// Tabellskatten slås upp på enbart månadslönen.
		expect(r.underlag.underlagSkattOre).toBe(45_000_00);
		expect(r.skatt.tabellskattOre).toBe(10_052_00);
	});

	it('beskattar engångsbeloppet separat enligt årslönens skikt', () => {
		const r = kor([rad(), bonus]);
		// Årslön 45 000 × 12 = 540 000 → skiktet upp till 660 000 → 34 %.
		expect(r.skatt.engangsskattProcent).toBe(34);
		expect(r.skatt.engangsskattOre).toBe(6_800_00);
		expect(r.attUtbetalaOre).toBe(48_148_00); // 45 000 + 20 000 − 10 052 − 6 800
	});

	it('följer trappan när årslönen anges explicit', () => {
		const r = kor([rad(), bonus], {
			lonespec: { skattInput: { tabell: null, kolumn: null, jamkningProcent: null, engangsskattArslonOre: 100_000_00, extraSkatteavdragOre: null } }
		});
		expect(r.skatt.engangsskattProcent).toBe(21); // 100 000 kr → skiktet upp till 192 000
	});
});

describe('förmåner — mekaniken som brukar bli fel', () => {
	const bilforman = rad({ loneartKod: 20010, benamning: 'Bilförmån', beloppOre: 3_000_00 });

	it('lägger förmånsvärdet till skatteunderlaget', () => {
		const r = kor([rad(), bilforman]);
		expect(r.underlag.underlagSkattOre).toBe(48_000_00);
		expect(r.underlag.formansbruttoOre).toBe(3_000_00);
	});

	it('drar av samma värde före utbetalning — den anställda får inga pengar för förmånen', () => {
		const utan = kor([rad()]);
		const med = kor([rad(), bilforman]);
		const okadSkatt = med.skatt.totalOre - utan.skatt.totalOre;

		// Nettoeffekten på utbetalningen är exakt den ökade skatten. Inget mer.
		expect(med.attUtbetalaOre).toBe(utan.attUtbetalaOre - okadSkatt);
		expect(okadSkatt).toBeGreaterThan(0);
	});

	it('nettolöneavdrag minskar förmånsvärdet krona för krona', () => {
		const avdrag = rad({ loneartKod: 20900, benamning: 'Nettolöneavdrag förmån', beloppOre: 1_000_00 });
		const r = kor([rad(), bilforman, avdrag]);
		expect(r.underlag.formansbruttoOre).toBe(2_000_00);
	});

	it('ett nettolöneavdrag som är större än förmånen nollar den — den blir inte negativ', () => {
		const avdrag = rad({ loneartKod: 20900, benamning: 'Nettolöneavdrag förmån', beloppOre: 9_999_00 });
		const r = kor([rad(), bilforman, avdrag]);
		expect(r.underlag.formansbruttoOre).toBe(0);
		expect(r.underlag.underlagSkattOre).toBe(45_000_00);
	});

	it('bruttolöneavdrag sänker bruttolönen men rör INTE förmånsvärdet', () => {
		// Skillnaden mot nettolöneavdrag. Att blanda ihop dem ger fel skatt.
		const brutto = rad({ loneartKod: 80010, benamning: 'Bruttolöneavdrag', beloppOre: -1_000_00 });
		const r = kor([rad(), bilforman, brutto]);
		expect(r.underlag.kontantbruttoOre).toBe(44_000_00);
		expect(r.underlag.formansbruttoOre).toBe(3_000_00); // orört
	});
});

describe('kostnadsersättningar — schablonuppdelning', () => {
	it('milersättning på schablonnivå är helt skattefri', () => {
		const r = kor([rad({ loneartKod: 50010, benamning: 'Milersättning, egen bil', antal: 14, aPrisOre: 25_00, beloppOre: 0, beloppLast: false })]);
		expect(r.underlag.skattefriaErsattningarOre).toBe(350_00);
		expect(r.underlag.kontantbruttoOre).toBe(0);
	});

	it('delar upp ersättning över schablonen i skattefri del och lön', () => {
		// 14 mil à 30 kr = 420 kr. Skattefritt: 14 × 25 = 350 kr. Lön: 70 kr.
		const r = kor([rad({ loneartKod: 50010, benamning: 'Milersättning, egen bil', antal: 14, aPrisOre: 30_00, beloppOre: 0, beloppLast: false })]);
		expect(r.underlag.skattefriaErsattningarOre).toBe(350_00);
		expect(r.underlag.kontantbruttoOre).toBe(70_00);
		expect(r.rader.some((x) => x.rad.benamning.includes('del över schablon'))).toBe(true);
	});

	it('ersättning under schablonen ger ingen extrarad', () => {
		const r = kor([rad({ loneartKod: 50010, benamning: 'Milersättning, egen bil', antal: 10, aPrisOre: 20_00, beloppOre: 0, beloppLast: false })]);
		expect(r.underlag.skattefriaErsattningarOre).toBe(200_00);
		expect(r.underlag.kontantbruttoOre).toBe(0);
		expect(r.rader).toHaveLength(1);
	});

	it('traktamente följer 2026 års schablon: 300 kr hel dag', () => {
		const r = kor([rad({ loneartKod: 50020, benamning: 'Traktamente, hel dag', antal: 3, aPrisOre: 300_00, beloppOre: 0, beloppLast: false })]);
		expect(r.underlag.skattefriaErsattningarOre).toBe(900_00);
	});
});

describe('karensavdrag — 2019 års modell', () => {
	const sjuk = rad({ loneartKod: 40001, benamning: 'Sjukfrånvaro', antal: 2, aPrisOre: null, beloppOre: 0, beloppLast: false });

	it('vecklar ut en sjukperiod till exakt tre rader', () => {
		const r = kor([rad(), sjuk]);
		const genererade = r.rader.filter((x) => x.rad.genereradAv !== null);
		expect(genererade.map((x) => x.rad.benamning)).toEqual([
			'Sjukavdrag',
			'Sjuklön 80 %',
			'Karensavdrag'
		]);
	});

	it('ger sjukavdrag −100 %, sjuklön +80 % och karensavdrag −20 % av en veckas sjuklön', () => {
		const r = kor([rad(), sjuk]);
		const belopp = (namn: string) => r.rader.find((x) => x.rad.benamning.startsWith(namn))!.rad.beloppOre;

		// Lön per dag: 45 000 / (5 × 52 / 12) = 45 000 / 21,667 = 2 076,92 kr.
		const lonPerDag = Math.floor((45_000_00 / ((5 * 52) / 12)) + 0.5);
		expect(belopp('Sjukavdrag')).toBe(-lonPerDag * 2);
		expect(belopp('Sjuklön')).toBe(Math.floor(lonPerDag * 2 * 0.8 + 0.5));

		// Karens: 20 % av 80 % av en genomsnittlig vecka (45 000 × 12 / 52 = 10 384,62 kr).
		const veckoinkomst = Math.floor((45_000_00 * 12) / 52 + 0.5);
		const veckoSjuklon = Math.floor(veckoinkomst * 0.8 + 0.5);
		expect(belopp('Karensavdrag')).toBe(-Math.floor(veckoSjuklon * 0.2 + 0.5));
	});

	it('drar aldrig mer karens än den sjuklön som finns', () => {
		// En halv sjukdag ger mindre sjuklön än ett fullt karensavdrag.
		const halvdag = rad({ loneartKod: 40001, benamning: 'Sjukfrånvaro', antal: 0.5, aPrisOre: null, beloppOre: 0, beloppLast: false });
		const r = kor([rad(), halvdag]);
		const sjuklon = r.rader.find((x) => x.rad.benamning.startsWith('Sjuklön'))!.rad.beloppOre;
		const karens = r.rader.find((x) => x.rad.benamning === 'Karensavdrag')!.rad.beloppOre;
		expect(Math.abs(karens)).toBeLessThanOrEqual(sjuklon);
	});

	it('tar hänsyn till fyradagarsvecka', () => {
		const deltid = anstalld({
			lon: { typ: 'manadslon', manadslonOre: 45_000_00, timlonOre: null, sysselsattningsgrad: 80, arbetstidPerVeckaTimmar: 32, arbetsdagarPerVecka: 4 }
		});
		const r = kor([rad(), sjuk], { anstalld: deltid });
		const sjukavdrag = r.rader.find((x) => x.rad.benamning === 'Sjukavdrag')!.rad.beloppOre;
		// Färre arbetsdagar per månad → högre lön per dag → större avdrag per sjukdag.
		const heltid = kor([rad(), sjuk]);
		const heltidsAvdrag = heltid.rader.find((x) => x.rad.benamning === 'Sjukavdrag')!.rad.beloppOre;
		expect(Math.abs(sjukavdrag)).toBeGreaterThan(Math.abs(heltidsAvdrag));
	});
});

describe('semestertillägg', () => {
	it('räknar 0,43 % av månadslönen per betald dag enligt lagen', () => {
		const r = kor([rad(), rad({ loneartKod: 30020, benamning: 'Semestertillägg', antal: 5, aPrisOre: null, beloppOre: 0, beloppLast: false })]);
		// 0,43 % av 45 000 = 193,50 kr per dag × 5 = 967,50 kr.
		const tillagg = r.rader.find((x) => x.rad.loneartKod === 30020)!.rad;
		expect(tillagg.aPrisOre).toBe(193_50);
		expect(tillagg.beloppOre).toBe(967_50);
	});

	it('använder kollektivavtalets 0,8 % när den anställda har en override', () => {
		// Procentsatsen får aldrig vara en konstant — kollektivavtal höjer den rutinmässigt.
		const avtal = anstalld({
			semester: { dagarPerAr: 25, regel: 'sammalone', semestertillaggProcentOverride: 0.8, rorligSemesterlonProcentOverride: 13 }
		});
		const r = kor([rad(), rad({ loneartKod: 30020, benamning: 'Semestertillägg', antal: 5, aPrisOre: null, beloppOre: 0, beloppLast: false })], { anstalld: avtal });
		expect(r.rader.find((x) => x.rad.loneartKod === 30020)!.rad.aPrisOre).toBe(360_00); // 0,8 % av 45 000
	});
});

describe('öresavrundning', () => {
	it('att utbetala slutar alltid på hela kronor', () => {
		const r = kor([rad({ beloppOre: 45_000_37 })]);
		expect(r.attUtbetalaOre % 100).toBe(0);
	});

	it('redovisar avrundningen så att specifikationen summerar', () => {
		const r = kor([rad({ beloppOre: 45_000_37 })]);
		expect(r.nettoOre + r.avrundningOre).toBe(r.attUtbetalaOre);
		expect(Math.abs(r.avrundningOre)).toBeLessThanOrEqual(50);
	});
});

describe('varningar', () => {
	it('varnar för negativ nettolön', () => {
		const r = kor([rad({ loneartKod: 80010, benamning: 'Bruttolöneavdrag', beloppOre: -5_000_00 })]);
		expect(r.attUtbetalaOre).toBeLessThan(0);
		expect(r.varningar.some((v) => v.text.includes('negativ'))).toBe(true);
	});

	it('flaggar när rörliga lönedelar gör sammalöneregeln olämplig', () => {
		// Semesterlagen 16 §: minst 10 % rörligt kan kräva procentregeln. Motorn byter aldrig
		// regel i tysthet — den säger till.
		const r = kor([
			rad({ beloppOre: 30_000_00 }),
			rad({ loneartKod: 10110, benamning: 'Övertid, enkel', antal: 40, aPrisOre: 300_00, beloppOre: 12_000_00, beloppLast: true })
		]);
		expect(r.varningar.some((v) => v.text.includes('16 §'))).toBe(true);
	});
});

describe('invarianter (fast-check)', () => {
	it('att utbetala slutar alltid på hela kronor, oavsett belopp', () => {
		fc.assert(
			fc.property(fc.integer({ min: -50_000_00, max: 200_000_00 }), (belopp) => {
				const r = kor([rad({ beloppOre: belopp })]);
				expect(Math.abs(r.attUtbetalaOre % 100)).toBe(0);
			}),
			{ numRuns: 200 }
		);
	});

	/**
	 * Kärninvarianten för förmåner: en förmån flyttar bara skatten. Kontanteffekten är exakt noll.
	 * Går den här sönder är förmånsmekaniken fel, och det är den som brukar vara det.
	 *
	 * Jämförelsen görs på nettot före öresavrundning. Avrundningen sker en gång, på slutbeloppet,
	 * och kan förskjuta de två specifikationerna upp till 99 öre åt olika håll — det är
	 * avrundningens fel, inte förmånens.
	 */
	it('en förmån ändrar nettot med exakt den ökade skatten — aldrig mer', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 10_000_00, max: 70_000_00 }),
				fc.integer({ min: 1_00, max: 15_000_00 }),
				(lon, formansvarde) => {
					const utan = kor([rad({ beloppOre: lon })]);
					const med = kor([
						rad({ beloppOre: lon }),
						rad({ loneartKod: 20010, benamning: 'Bilförmån', beloppOre: formansvarde })
					]);
					const skatteokning = med.skatt.totalOre - utan.skatt.totalOre;
					expect(med.nettoOre).toBe(utan.nettoOre - skatteokning);
				}
			),
			{ numRuns: 200 }
		);
	});

	it('förmånen kostar aldrig den anställda mer än skatten på den', () => {
		// Samma sak sett på utbetalningen: skillnaden är skatteökningen, plus/minus avrundning.
		fc.assert(
			fc.property(
				fc.integer({ min: 10_000_00, max: 70_000_00 }),
				fc.integer({ min: 1_00, max: 15_000_00 }),
				(lon, formansvarde) => {
					const utan = kor([rad({ beloppOre: lon })]);
					const med = kor([
						rad({ beloppOre: lon }),
						rad({ loneartKod: 20010, benamning: 'Bilförmån', beloppOre: formansvarde })
					]);
					const skatteokning = med.skatt.totalOre - utan.skatt.totalOre;
					const avvikelse = Math.abs(med.attUtbetalaOre - (utan.attUtbetalaOre - skatteokning));
					expect(avvikelse).toBeLessThan(100);
				}
			),
			{ numRuns: 200 }
		);
	});

	it('specifikationen summerar: brutto − skatt − förmån + skattefritt + netto + avrundning', () => {
		fc.assert(
			fc.property(
				fc.integer({ min: 0, max: 90_000_00 }),
				fc.integer({ min: 0, max: 5_000_00 }),
				(lon, utlagg) => {
					const r = kor([
						rad({ beloppOre: lon }),
						rad({ loneartKod: 70010, benamning: 'Utlägg', beloppOre: utlagg })
					]);
					const summa =
						r.underlag.underlagUtbetalningOre -
						r.skatt.totalOre -
						r.underlag.formansbruttoOre +
						r.underlag.skattefriaErsattningarOre +
						r.underlag.nettohandelserOre +
						r.avrundningOre;
					expect(summa).toBe(r.attUtbetalaOre);
				}
			),
			{ numRuns: 200 }
		);
	});
});
