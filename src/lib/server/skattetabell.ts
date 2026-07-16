/**
 * Laddar och tolkar skattetabellerna. Ligger under `$lib/server` — SvelteKit vägrar bygga om
 * någon klientkod importerar härifrån.
 *
 * Filerna importeras med `?raw` i stället för att läsas med fs: de är versionerade
 * byggartefakter, inte användardata. De kan inte försvinna, kräver ingen sökvägsupplösning och
 * beter sig likadant under `vite dev` som under adapter-node.
 */
import { createHash } from 'node:crypto';
import { parseSkattetabell, type SkattetabellIndex } from '$lib/domain/skatt/parser';
import tabell2024 from '$lib/data/skattetabeller/allmanna-tabeller-manad-2024.txt?raw';
import tabell2025 from '$lib/data/skattetabeller/allmanna-tabeller-manad-2025.txt?raw';
import tabell2026 from '$lib/data/skattetabeller/allmanna-tabeller-manad-2026.txt?raw';

/** Ett år, en fil. Vilken som används styrs av `parametrar/{år}.json`. */
const FILER: Readonly<Record<string, string>> = {
	'allmanna-tabeller-manad-2024.txt': tabell2024,
	'allmanna-tabeller-manad-2025.txt': tabell2025,
	'allmanna-tabeller-manad-2026.txt': tabell2026
};

const cache = new Map<string, SkattetabellIndex>();
const shaCache = new Map<string, string>();

export class OkandSkattetabellFilError extends Error {
	constructor(fil: string) {
		super(`Skattetabellsfilen ${JSON.stringify(fil)} finns inte. Kända filer: ${Object.keys(FILER).join(', ')}.`);
		this.name = 'OkandSkattetabellFilError';
	}
}

const raIndata = (fil: string): string => {
	const ra = FILER[fil];
	if (ra === undefined) throw new OkandSkattetabellFilError(fil);
	return ra;
};

/** Tolkas en gång per process. */
export function hamtaSkattetabell(fil: string): SkattetabellIndex {
	const cachad = cache.get(fil);
	if (cachad) return cachad;

	const index = parseSkattetabell(raIndata(fil));
	cache.set(fil, index);
	return index;
}

/** Stämplas in i varje lönespecifikation så att gamla siffror alltid går att spåra till sin tabell. */
export function skattetabellSha256(fil: string): string {
	const cachad = shaCache.get(fil);
	if (cachad) return cachad;

	const sha = createHash('sha256').update(Buffer.from(raIndata(fil), 'utf8')).digest('hex');
	shaCache.set(fil, sha);
	return sha;
}
