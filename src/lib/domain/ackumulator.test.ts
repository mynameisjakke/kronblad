import { describe, it, expect } from 'vitest';
import { beraknaIngaendeAckumulator, beraknaLonespec } from './berakna';
import type { Lonespec } from '../schema/lonespec';
import { anstalld, foretag, input, lonespec, parametrar, rad } from './testfixtur';

/** En sparad specifikation: indata plus det resultat den räknades fram till. */
const sparad = (period: string, belopp: number): Lonespec => {
	const inp = input([rad({ beloppOre: belopp })], { lonespec: { period } });
	return {
		...lonespec([rad({ beloppOre: belopp })], { period }),
		resultat: beraknaLonespec(inp),
		parametrarSnapshot: parametrar,
		foretagSnapshot: foretag,
		anstalldSnapshot: anstalld(),
		harkomst: {
			motorVersion: 'motor@1',
			skattetabellFil: 'allmanna-tabeller-manad-2026.txt',
			skattetabellSha256: 'x',
			skapad: '2026-01-01T00:00:00.000Z',
			senastAndrad: '2026-01-01T00:00:00.000Z'
		}
	};
};

describe('ingående ackumulator', () => {
	it('är tom när ingen historik finns', () => {
		const ack = beraknaIngaendeAckumulator('2026-01', [], anstalld());
		expect(ack.bruttolonOre).toBe(0);
		expect(ack.avdragenSkattOre).toBe(0);
	});

	it('viker ihop tidigare perioder i samma kalenderår', () => {
		const historik = [sparad('2026-01', 45_000_00), sparad('2026-02', 45_000_00)];
		const ack = beraknaIngaendeAckumulator('2026-03', historik, anstalld());
		expect(ack.bruttolonOre).toBe(90_000_00);
		expect(ack.avdragenSkattOre).toBe(2 * 10_052_00);
	});

	it('räknar inte in perioder som ligger efter den vi räknar på', () => {
		const historik = [sparad('2026-01', 45_000_00), sparad('2026-03', 45_000_00)];
		const ack = beraknaIngaendeAckumulator('2026-02', historik, anstalld());
		expect(ack.bruttolonOre).toBe(45_000_00);
	});

	it('nollställs vid årsskiftet — pengaackumulatorn följer kalenderåret', () => {
		const historik = [sparad('2025-12', 45_000_00), sparad('2026-01', 45_000_00)];
		const ack = beraknaIngaendeAckumulator('2026-02', historik, anstalld());
		expect(ack.bruttolonOre).toBe(45_000_00); // bara januari
		expect(ack.kalenderar).toBe(2026);
	});

	it('börjar från ingående balanser — annars blir alla mitt-i-året-starter fel', () => {
		const medBalans = anstalld({
			ingaendeBalanser: {
				galltFranOchMed: '2026-07-01',
				kalenderar: [
					{
						ar: 2026,
						bruttolonOre: 270_000_00,
						formanerOre: 12_000_00,
						avdragenSkattOre: 60_000_00,
						nettolonOre: 210_000_00,
						skattefriaErsattningarOre: 0
					}
				],
				semester: null
			}
		});
		const ack = beraknaIngaendeAckumulator('2026-07', [], medBalans);
		expect(ack.bruttolonOre).toBe(270_000_00);
		expect(ack.avdragenSkattOre).toBe(60_000_00);
	});

	it('lägger historiken ovanpå de ingående balanserna', () => {
		const medBalans = anstalld({
			ingaendeBalanser: {
				galltFranOchMed: '2026-07-01',
				kalenderar: [
					{ ar: 2026, bruttolonOre: 270_000_00, formanerOre: 0, avdragenSkattOre: 60_000_00, nettolonOre: 210_000_00, skattefriaErsattningarOre: 0 }
				],
				semester: null
			}
		});
		const ack = beraknaIngaendeAckumulator('2026-09', [sparad('2026-08', 45_000_00)], medBalans);
		expect(ack.bruttolonOre).toBe(315_000_00);
	});
});

describe('utgående ackumulator', () => {
	it('inkluderar innevarande period — Srf: årets värden ska rymma perioden man tittar på', () => {
		const historik = [sparad('2026-01', 45_000_00)];
		const r = beraknaLonespec(input([rad({ beloppOre: 45_000_00 })], { lonespec: { period: '2026-02' }, historik }));
		expect(r.ackumulator.ingaende.bruttolonOre).toBe(45_000_00);
		expect(r.ackumulator.utgaende.bruttolonOre).toBe(90_000_00);
	});

	it('går att stämma av mot summan av perioderna', () => {
		const historik = [sparad('2026-01', 40_000_00), sparad('2026-02', 45_000_00)];
		const r = beraknaLonespec(input([rad({ beloppOre: 50_000_00 })], { lonespec: { period: '2026-03' }, historik }));
		expect(r.ackumulator.utgaende.bruttolonOre).toBe(135_000_00);
		expect(r.ackumulator.utgaende.avdragenSkattOre).toBe(
			historik[0].resultat.skatt.totalOre + historik[1].resultat.skatt.totalOre + r.skatt.totalOre
		);
	});
});

describe('historiken måste följa med hela vägen', () => {
	// Regressionsvakt. Panelens förhandsvisning körde motorn med historik: [] och visade därför
	// årets värden som om varje månad vore årets första — medan PDF:en, som läser sparat
	// resultat, visade rätt. Samma indata måste ge samma svar oavsett var motorn körs.
	const historik = Array.from({ length: 5 }, (_, i) => sparad(`2025-0${i + 1}`, 36_953_00));

	it('tom historik ger årets värden = periodens värden', () => {
		const r = beraknaLonespec(input([rad({ beloppOre: 36_953_00 })], { lonespec: { period: '2025-06' } }));
		expect(r.ackumulator.utgaende.bruttolonOre).toBe(36_953_00);
	});

	it('med historik ackumuleras året — och skillnaden är stor nog att synas', () => {
		const r = beraknaLonespec(
			input([rad({ beloppOre: 36_953_00 })], { lonespec: { period: '2025-06' }, historik })
		);
		expect(r.ackumulator.utgaende.bruttolonOre).toBe(6 * 36_953_00);
		// Fem gånger periodens värde i skillnad. Går det här testet sönder syns det.
		expect(r.ackumulator.utgaende.bruttolonOre).not.toBe(r.underlag.kontantbruttoOre);
	});

	it('räknar netto och skatt för året, inte bara för månaden', () => {
		const r = beraknaLonespec(
			input([rad({ beloppOre: 36_953_00 })], { lonespec: { period: '2025-06' }, historik })
		);
		expect(r.ackumulator.utgaende.avdragenSkattOre).toBe(6 * r.skatt.totalOre);
		expect(r.ackumulator.utgaende.nettolonOre).toBe(6 * r.attUtbetalaOre);
	});
});

describe('ackumulatorn härleds ur strömmen, aldrig ur föregående utgående värde', () => {
	it('en rättad tidigare period slår igenom automatiskt', () => {
		// Det är hela skälet till att inte kedja: rättar man mars ska april bli rätt av sig självt.
		const fel = [sparad('2026-01', 40_000_00)];
		const rattad = [sparad('2026-01', 45_000_00)];

		const foreRattning = beraknaLonespec(input([rad()], { lonespec: { period: '2026-02' }, historik: fel }));
		const efterRattning = beraknaLonespec(input([rad()], { lonespec: { period: '2026-02' }, historik: rattad }));

		expect(foreRattning.ackumulator.ingaende.bruttolonOre).toBe(40_000_00);
		expect(efterRattning.ackumulator.ingaende.bruttolonOre).toBe(45_000_00);
	});
});
