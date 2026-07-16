import { fail } from '@sveltejs/kit';
import { Anstalld } from '$lib/schema/anstalld';
import { hamtaAnstalld, sparaAnstalld } from '$lib/server/repo';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => ({
	anstalld: await hamtaAnstalld(params.id)
});

export const actions: Actions = {
	default: async ({ request, params }) => {
		const data = await request.formData();
		const raw = data.get('anstalld');
		if (typeof raw !== 'string') {
			return fail(400, { fel: 'Formuläret saknar data.', anstalld: null });
		}

		const utkast = JSON.parse(raw);
		// Id:t är adressen. Den byter vi inte bara för att namnet stavas om.
		utkast.id = params.id;

		const resultat = Anstalld.safeParse(utkast);
		if (!resultat.success) {
			const forsta = resultat.error.issues[0];
			return fail(400, { fel: `${forsta.path.join('.')}: ${forsta.message}`, anstalld: utkast });
		}

		await sparaAnstalld(resultat.data);
		return { sparad: true, fel: null, anstalld: null };
	}
};
