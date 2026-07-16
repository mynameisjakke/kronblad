import { laddaUtskriftsvy } from '$lib/server/lonespec';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	return { vy: await laddaUtskriftsvy(params.anstalldId, params.period) };
};
