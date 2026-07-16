import { fail } from '@sveltejs/kit';
import { Foretag } from '$lib/schema/foretag';
import { hamtaForetag, sparaForetag } from '$lib/server/repo';
import { skrivBinar } from '$lib/server/store';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ foretag: await hamtaForetag() });

/** Vitlista, inte svartlista. Filen serveras tillbaka till en webbläsare. */
const TILLATNA = new Map([
	['image/png', '.png'],
	['image/jpeg', '.jpg'],
	['image/svg+xml', '.svg'],
	['image/webp', '.webp']
]);
const MAX_BYTE = 2 * 1024 * 1024;

export const actions: Actions = {
	spara: async ({ request }) => {
		const data = await request.formData();
		const raw = data.get('foretag');
		if (typeof raw !== 'string') return fail(400, { fel: 'Formuläret saknar data.' });

		const resultat = Foretag.safeParse(JSON.parse(raw));
		if (!resultat.success) {
			const forsta = resultat.error.issues[0];
			return fail(400, { fel: `${forsta.path.join('.')}: ${forsta.message}` });
		}

		await sparaForetag(resultat.data);
		return { sparad: true };
	},

	logotyp: async ({ request }) => {
		const data = await request.formData();
		const fil = data.get('logo');
		if (!(fil instanceof File) || fil.size === 0) return fail(400, { fel: 'Ingen fil vald.' });

		const andelse = TILLATNA.get(fil.type);
		if (!andelse) {
			return fail(400, { fel: `Filtypen ${fil.type || 'okänd'} stöds inte. Använd PNG, JPEG, SVG eller WebP.` });
		}
		if (fil.size > MAX_BYTE) {
			return fail(400, { fel: `Filen är ${Math.round(fil.size / 1024)} kB. Högst 2 MB.` });
		}

		// Fast filnamn: en logotyp per företag, och den gamla ska inte ligga kvar och skräpa.
		const filnamn = `logo${andelse}`;
		await skrivBinar(`assets/${filnamn}`, Buffer.from(await fil.arrayBuffer()));

		const foretag = await hamtaForetag();
		await sparaForetag({ ...foretag, branding: { ...foretag.branding, logoFil: filnamn } });
		return { sparad: true };
	},

	taBortLogotyp: async () => {
		const foretag = await hamtaForetag();
		await sparaForetag({ ...foretag, branding: { ...foretag.branding, logoFil: null } });
		return { sparad: true };
	}
};
