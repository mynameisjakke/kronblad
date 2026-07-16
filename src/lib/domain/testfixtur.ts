/**
 * Fixturer för motortesterna. Läser den riktiga löneartsplanen och den riktiga skattetabellen —
 * ett test som kör mot påhittad data bevisar bara att den påhittade datan är konsekvent.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Anstalld } from '../schema/anstalld';
import type { Foretag } from '../schema/foretag';
import { Loneartsplan, type Loneart } from '../schema/loneart';
import { Parametrar } from '../schema/parametrar';
import type { Lonerad, LonespecInput, Lonespec } from '../schema/lonespec';
import { parseSkattetabell } from './skatt/parser';
import type { BeraknaInput } from './berakna';

const las = (relativ: string) =>
	readFileSync(fileURLToPath(new URL(relativ, import.meta.url)), 'utf8');

export const skattetabell = parseSkattetabell(
	las('../data/skattetabeller/allmanna-tabeller-manad-2026.txt')
);

export const parametrar = Parametrar.parse(JSON.parse(las('../../../data.example/parametrar/2026.json')));

export const loneartsplan: Map<number, Loneart> = new Map(
	Loneartsplan.parse(JSON.parse(las('../../../data.example/lonearter.json'))).map((l) => [l.kod, l])
);

export const foretag: Foretag = {
	schemaVersion: 1,
	organisationsnummer: '556677-8899',
	namn: 'Testbolaget AB',
	adress: { gata: 'Gatan 1', postnummer: '111 11', ort: 'Stockholm' },
	kontakt: { epost: null, telefon: null },
	branding: { logoFil: null, accentFarg: '#1f4d3d' },
	visaArbetsgivarkostnad: false
};

export const anstalld = (over: Partial<Anstalld> = {}): Anstalld => ({
	schemaVersion: 1,
	id: 'tolvan-tolvansson',
	anstallningsnummer: '1',
	// Sveriges kanoniska testpersonnummer. Luhn-giltigt, och ingen är född 1912 och i arbete.
	personnummer: '19121212-1212',
	fornamn: 'Tolvan',
	efternamn: 'Tolvansson',
	adress: { gata: 'Gatan 2', postnummer: '111 11', ort: 'Stockholm' },
	epost: null,
	befattning: null,
	anstallningsdatum: '2020-01-01',
	slutdatum: null,
	lon: {
		typ: 'manadslon',
		manadslonOre: 45_000_00,
		timlonOre: null,
		sysselsattningsgrad: 100,
		arbetstidPerVeckaTimmar: 40,
		arbetsdagarPerVecka: 5
	},
	skatt: {
		tabell: 33,
		kolumn: 1,
		jamkningProcent: null,
		jamkningGiltigTom: null,
		extraSkatteavdragOre: null
	},
	semester: {
		dagarPerAr: 25,
		regel: 'sammalone',
		semestertillaggProcentOverride: null,
		rorligSemesterlonProcentOverride: null
	},
	bank: null,
	ingaendeBalanser: { galltFranOchMed: '2026-01-01', kalenderar: [], semester: null },
	...over
});

let n = 0;
export const rad = (over: Partial<Lonerad> = {}): Lonerad => ({
	id: `r${++n}`,
	loneartKod: 10010,
	benamning: 'Månadslön',
	fromDatum: '2026-01-01',
	tomDatum: '2026-01-31',
	antal: null,
	aPrisOre: null,
	beloppOre: 45_000_00,
	beloppLast: true,
	genereradAv: null,
	notering: null,
	...over
});

export const lonespec = (rader: Lonerad[], over: Partial<LonespecInput> = {}): LonespecInput => ({
	schemaVersion: 1,
	id: 'tolvan-tolvansson__2026-01',
	anstalldId: 'tolvan-tolvansson',
	period: '2026-01',
	utbetalningsdatum: '2026-01-25',
	avserPeriodFran: '2026-01-01',
	avserPeriodTom: '2026-01-31',
	rader,
	skattInput: {
		tabell: null,
		kolumn: null,
		jamkningProcent: null,
		engangsskattArslonOre: null,
		extraSkatteavdragOre: null
	},
	...over
});

export const input = (
	rader: Lonerad[],
	over: { anstalld?: Anstalld; lonespec?: Partial<LonespecInput>; historik?: Lonespec[] } = {}
): BeraknaInput => ({
	lonespec: lonespec(rader, over.lonespec),
	anstalld: over.anstalld ?? anstalld(),
	foretag,
	parametrar,
	loneartsplan,
	skattetabell,
	historik: over.historik ?? []
});
