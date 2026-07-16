import { fail, redirect } from '@sveltejs/kit';
import { Anstalld } from '$lib/schema/anstalld';
import { ledigtAnstalldId, sparaAnstalld } from '$lib/server/repo';
import type { Actions, PageServerLoad } from './$types';

/** Tomt formulär. Id:t sätts först vid sparning, ur namnet. */
const tom: Anstalld = {
	schemaVersion: 1,
	id: 'ny',
	anstallningsnummer: '',
	personnummer: '',
	fornamn: '',
	efternamn: '',
	adress: { gata: '', postnummer: '', ort: '' },
	epost: null,
	befattning: null,
	anstallningsdatum: new Date().toISOString().slice(0, 10),
	slutdatum: null,
	lon: {
		typ: 'manadslon',
		manadslonOre: null,
		timlonOre: null,
		sysselsattningsgrad: 100,
		arbetstidPerVeckaTimmar: 40,
		arbetsdagarPerVecka: 5
	},
	skatt: {
		tabell: null,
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
	ingaendeBalanser: {
		galltFranOchMed: new Date().toISOString().slice(0, 10),
		kalenderar: [],
		semester: null
	}
};

export const load: PageServerLoad = async () => ({ anstalld: tom });

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const raw = data.get('anstalld');
		if (typeof raw !== 'string') {
			return fail(400, { fel: 'Formuläret saknar data.', anstalld: null });
		}

		const utkast = JSON.parse(raw);
		// Id:t härleds ur namnet — det är filnamn och URL, och får inte krocka.
		utkast.id = await ledigtAnstalldId(utkast.fornamn ?? '', utkast.efternamn ?? '');

		const resultat = Anstalld.safeParse(utkast);
		if (!resultat.success) {
			const forsta = resultat.error.issues[0];
			return fail(400, { fel: `${forsta.path.join('.')}: ${forsta.message}`, anstalld: utkast });
		}

		await sparaAnstalld(resultat.data);
		redirect(303, `/anstallda/${resultat.data.id}`);
	}
};
