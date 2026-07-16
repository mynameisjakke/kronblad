/**
 * Kopierar data.example/ till data/ utan att skriva över befintliga filer.
 *
 * data/ innehåller personnummer och lönedata och är gitignorerad. data.example/ är committad och
 * innehåller bara påhittade uppgifter.
 */
import { cp, access } from 'node:fs/promises';
import { resolve } from 'node:path';

const KALLA = resolve('data.example');
const MAL = resolve('data');

const finns = async (p) => {
	try {
		await access(p);
		return true;
	} catch {
		return false;
	}
};

if (await finns(MAL)) {
	console.log('data/ finns redan — rör den inte. Ta bort katalogen först om du vill så om.');
	process.exit(0);
}

await cp(KALLA, MAL, { recursive: true });
console.log(`Kopierade ${KALLA} → ${MAL}`);
console.log('Öppna http://localhost:5173 och välj en period för Tolvan Tolvansson.');
