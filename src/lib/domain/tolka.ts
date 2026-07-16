/**
 * Tolkning av handinmatade tal. Ren funktion, testad — den sitter mellan tangentbordet och
 * någons lön.
 */
import { kronorTillOre, type Ore } from './money';

/**
 * Kronor som text → öre.
 *
 * Avsiktligt förlåtande: `"45000"`, `"45 000"`, `"45000,50"`, `"45.000,50"` och `"45 000.50"` ger
 * alla samma svar. Den som knappar in en lönekörning ska inte behöva tänka på formatering.
 *
 * `null` betyder tomt fält, inte noll — skillnaden spelar roll för ett à-pris som saknas.
 */
export function tolkaKronor(text: string): Ore | null {
	// Bort med vanliga mellanslag, hårda mellanslag och smala mellanslag. U+2212 → vanligt minus.
	const rensad = text.replace(/[\s   ]/g, '').replace(/−/g, '-');
	if (rensad === '' || rensad === '-') return null;

	// Sista kommat eller punkten är decimaltecknet; allt före är tusentalsavgränsare.
	const skilje = Math.max(rensad.lastIndexOf(','), rensad.lastIndexOf('.'));

	let heltal = rensad;
	let decimaler = '';

	if (skilje !== -1) {
		const efter = rensad.slice(skilje + 1);
		// Exakt tre siffror efter en punkt är en tusentalsavgränsare, inte decimaler: "45.000".
		const arTusental = efter.length === 3 && rensad[skilje] === '.';
		if (!arTusental) {
			heltal = rensad.slice(0, skilje);
			decimaler = efter;
		}
	}

	const negativ = heltal.startsWith('-');
	const heltalSiffror = heltal.replace(/\D/g, '');
	const decimalSiffror = decimaler.replace(/\D/g, '').padEnd(2, '0').slice(0, 2);

	if (heltalSiffror === '' && decimalSiffror === '00' && decimaler === '') return null;

	const belopp = kronorTillOre(Number(`${heltalSiffror || '0'}.${decimalSiffror}`));
	return negativ ? -belopp : belopp;
}

/** `"12,5"`, `"12.5"` → 12.5. `null` när fältet är tomt. */
export function tolkaAntal(text: string): number | null {
	const rensad = text.replace(/[\s   ]/g, '').replace(/−/g, '-').replace(',', '.');
	if (rensad === '' || rensad === '-') return null;
	const tal = Number(rensad);
	return Number.isFinite(tal) ? tal : null;
}
