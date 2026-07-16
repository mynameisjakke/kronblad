import { error, fail } from '@sveltejs/kit';
import type { Historikpost } from '$lib/domain/berakna';
import { LonespecInput } from '$lib/schema/lonespec';
import { beraknaOchSpara } from '$lib/server/lonespec';
import { hamtaSkattetabell } from '$lib/server/skattetabell';
import {
	hamtaAnstalld,
	hamtaForetag,
	hamtaLonespec,
	hamtaLoneartsplan,
	hamtaParametrar,
	listaLonespecar,
	listaPerioder,
	nyLonespec
} from '$lib/server/repo';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const { anstalldId, period } = params;
	if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) error(400, `Ogiltig period: ${period}`);

	const [foretag, anstalld, loneartsplan, parametrar, sparad, perioder, tidigare] = await Promise.all([
		hamtaForetag(),
		hamtaAnstalld(anstalldId),
		hamtaLoneartsplan(),
		hamtaParametrar(period.slice(0, 4)),
		hamtaLonespec(anstalldId, period),
		listaPerioder(anstalldId),
		listaLonespecar(anstalldId)
	]);

	// Editorn redigerar indata. Resultatet på den sparade specifikationen är serverns ord.
	const lonespec: LonespecInput = sparad
		? {
				schemaVersion: sparad.schemaVersion,
				id: sparad.id,
				anstalldId: sparad.anstalldId,
				period: sparad.period,
				utbetalningsdatum: sparad.utbetalningsdatum,
				avserPeriodFran: sparad.avserPeriodFran,
				avserPeriodTom: sparad.avserPeriodTom,
				rader: sparad.rader,
				skattInput: sparad.skattInput
			}
		: nyLonespec(anstalldId, period);

	/**
	 * Bara den anställdas egen tabell — 1 av 14, ca 10 kB — i stället för hela filen på 400 kB.
	 * Klienten bygger tillbaka indexet och kör samma motor i förhandsvisningen.
	 */
	const tabellnummer = lonespec.skattInput.tabell ?? anstalld.skatt.tabell;
	const index = hamtaSkattetabell(parametrar.skattetabellFil);
	const skattetabeller = tabellnummer !== null ? [index.tabeller.get(tabellnummer)!] : [];

	/**
	 * Historiken förhandsvisningen behöver för att räkna årets värden rätt.
	 *
	 * Bara de fält motorn faktiskt läser. En hel `Lonespec` bär ögonblicksbilder av parametrar,
	 * företag och anställd — nitton av dem vore hundratals kilobyte över tråden för att kunna
	 * summera fyra tal.
	 */
	const historik: Historikpost[] = tidigare
		.filter((l) => l.period !== period)
		.map((l) => ({
			period: l.period,
			resultat: {
				underlag: {
					kontantbruttoOre: l.resultat.underlag.kontantbruttoOre,
					engangsUnderlagOre: l.resultat.underlag.engangsUnderlagOre,
					formansbruttoOre: l.resultat.underlag.formansbruttoOre,
					skattefriaErsattningarOre: l.resultat.underlag.skattefriaErsattningarOre
				},
				skatt: { totalOre: l.resultat.skatt.totalOre },
				attUtbetalaOre: l.resultat.attUtbetalaOre,
				semester: { uttag: l.resultat.semester.uttag }
			}
		}));

	return {
		foretag,
		anstalld,
		lonespec,
		parametrar,
		lonearter: [...loneartsplan.values()],
		skattetabeller,
		historik,
		finnsSparad: sparad !== null,
		perioder
	};
};

export const actions: Actions = {
	spara: async ({ request, params }) => {
		const data = await request.formData();
		const rawJson = data.get('lonespec');
		if (typeof rawJson !== 'string') return fail(400, { message: 'lonespec saknas' });

		const resultat = LonespecInput.safeParse(JSON.parse(rawJson));
		if (!resultat.success) {
			return fail(400, { message: 'Ogiltig lönespecifikation', issues: resultat.error.issues });
		}

		const spec = resultat.data;
		if (spec.anstalldId !== params.anstalldId || spec.period !== params.period) {
			return fail(400, { message: 'Specifikationen hör inte till den här adressen' });
		}

		// Servern räknar om från grunden och litar aldrig på klientens siffror. Det som sparas är
		// serverns resultat, tillsammans med de förutsättningar det räknades fram ur.
		try {
			await beraknaOchSpara(spec);
			return { sparad: true };
		} catch (e) {
			return fail(400, { message: e instanceof Error ? e.message : 'Kunde inte beräkna' });
		}
	}
};
