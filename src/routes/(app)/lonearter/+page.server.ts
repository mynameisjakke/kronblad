import { fail } from '@sveltejs/kit';
import { Loneartsplan } from '$lib/schema/loneart';
import { hamtaAllaLonearter, sparaLoneartsplan } from '$lib/server/repo';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ lonearter: await hamtaAllaLonearter() });

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const raw = data.get('lonearter');
		if (typeof raw !== 'string') return fail(400, { fel: 'Formuläret saknar data.' });

		// superRefine stoppar inkoherenta flaggkombinationer — en förmån kan inte samtidigt vara
		// en nettoutbetalning. Det är priset för att lönearter är redigerbar data och inte kod.
		const resultat = Loneartsplan.safeParse(JSON.parse(raw));
		if (!resultat.success) {
			return fail(400, {
				fel: resultat.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n')
			});
		}

		await sparaLoneartsplan(resultat.data);
		return { sparad: true };
	}
};
