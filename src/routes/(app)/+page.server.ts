import { listaAnstallda, listaPerioder } from '$lib/server/repo';
import type { PageServerLoad } from './$types';

/** Innevarande månad enligt servern. Det är den period man nästan alltid vill åt. */
const nuPeriod = () => new Date().toISOString().slice(0, 7);

export const load: PageServerLoad = async () => {
	const anstallda = await listaAnstallda();

	const rader = await Promise.all(
		anstallda.map(async (a) => ({
			anstalld: a,
			perioder: (await listaPerioder(a.id)).reverse()
		}))
	);

	return { rader, nuPeriod: nuPeriod() };
};
