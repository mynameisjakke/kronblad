import { error } from '@sveltejs/kit';
import { lasBinar } from '$lib/server/store';
import type { RequestHandler } from './$types';

/**
 * Serverar logotypen ur `data/assets/`.
 *
 * Inte ur `static/`: den katalogen är byggtid, och en logotyp som laddas upp i panelen ska synas
 * utan omstart.
 */
const MIMETYPER: Record<string, string> = {
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.svg': 'image/svg+xml',
	'.webp': 'image/webp'
};

export const GET: RequestHandler = async ({ params }) => {
	const { fil } = params;

	// Vitlista filnamnet i stället för att sanera sökvägen. Allt utanför [A-Za-z0-9_-] plus en
	// ändelse finns ingen anledning att servera, och då kan ingen ta sig ur katalogen.
	if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/.test(fil)) error(400, 'Ogiltigt filnamn');

	const andelse = fil.slice(fil.lastIndexOf('.')).toLowerCase();
	const mime = MIMETYPER[andelse];
	if (!mime) error(404, 'Filtypen serveras inte');

	const data = await lasBinar(`assets/${fil}`);
	if (!data) error(404, 'Filen finns inte');

	return new Response(new Uint8Array(data), {
		headers: {
			'content-type': mime,
			// Lokalt verktyg: logotypen byts sällan, men ska synas direkt när den byts.
			'cache-control': 'no-cache'
		}
	});
};
