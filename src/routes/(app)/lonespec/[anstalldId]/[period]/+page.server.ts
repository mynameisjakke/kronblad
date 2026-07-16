import { error, fail } from '@sveltejs/kit';
import { LonespecInput } from '$lib/schema/lonespec';
import { hamtaSkattetabell } from '$lib/server/skattetabell';
import {
	hamtaAnstalld,
	hamtaForetag,
	hamtaLonespec,
	hamtaLoneartsplan,
	hamtaParametrar,
	nyLonespec,
	sparaLonespec
} from '$lib/server/repo';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const { anstalldId, period } = params;
	if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) error(400, `Ogiltig period: ${period}`);

	const [foretag, anstalld, loneartsplan, parametrar] = await Promise.all([
		hamtaForetag(),
		hamtaAnstalld(anstalldId),
		hamtaLoneartsplan(),
		hamtaParametrar(period.slice(0, 4))
	]);

	const lonespec = (await hamtaLonespec(anstalldId, period)) ?? nyLonespec(anstalldId, period);

	/**
	 * Bara den anställdas egen tabell — 1 av 14, ca 10 kB — i stället för hela filen på 400 kB.
	 * Klienten bygger tillbaka indexet och kör samma motor i förhandsvisningen.
	 */
	const tabellnummer = lonespec.skattInput.tabell ?? anstalld.skatt.tabell;
	const index = hamtaSkattetabell(parametrar.skattetabellFil);
	const skattetabeller = tabellnummer !== null ? [index.tabeller.get(tabellnummer)!] : [];

	return {
		foretag,
		anstalld,
		lonespec,
		parametrar,
		lonearter: [...loneartsplan.values()],
		skattetabeller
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

		await sparaLonespec(spec);
		return { sparad: true };
	}
};
