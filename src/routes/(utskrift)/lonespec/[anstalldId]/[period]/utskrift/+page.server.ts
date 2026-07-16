import { laddaVy } from '$lib/server/lonespec';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	return { vy: await laddaVy(params.anstalldId, params.period) };
};
