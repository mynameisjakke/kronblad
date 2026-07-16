import { z } from 'zod';

/**
 * Pengar i heltal öre. `42350_00` = 42 350,00 kr. Aldrig flyttal.
 */
export const Ore = z.number().int();

export const IsoDatum = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Datum ska skrivas YYYY-MM-DD');

/** Utbetalningsmånad, `"2026-01"`. */
export const Period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Period ska skrivas YYYY-MM');

/** Semesterår, `"2026/2027"` = 2026-04-01–2027-03-31. Annan klocka än kalenderåret. */
export const Semesterar = z.string().regex(/^\d{4}\/\d{4}$/, 'Semesterår ska skrivas YYYY/YYYY');

export const Organisationsnummer = z
	.string()
	.regex(/^\d{6}-\d{4}$/, 'Organisationsnummer ska skrivas NNNNNN-NNNN');

/**
 * Luhn-kontroll (modulus 10) över de tio siffrorna efter sekelskiftet.
 * Skyddar mot skrivfel, inte mot påhittade nummer.
 */
export function luhnOk(personnummer: string): boolean {
	const siffror = personnummer.replace(/\D/g, '').slice(-10);
	if (siffror.length !== 10) return false;

	let summa = 0;
	for (let i = 0; i < 10; i++) {
		let n = Number(siffror[i]) * (i % 2 === 0 ? 2 : 1);
		if (n > 9) n -= 9;
		summa += n;
	}
	return summa % 10 === 0;
}

/**
 * Personnummer på formen `YYYYMMDD-NNNN`.
 *
 * Srf LUT 2 avråder från att sätta personnummer på lönespecifikationen och från att använda det
 * som anställningsid — det har en särskilt skyddad ställning. Vi visar det ändå, medvetet, för
 * att det är vad anställda förväntar sig. Det får aldrig lämna maskinen: `data/` är gitignorerad.
 */
export const Personnummer = z
	.string()
	.regex(/^(19|20)\d{6}-\d{4}$/, 'Personnummer ska skrivas YYYYMMDD-NNNN')
	.refine(luhnOk, 'Kontrollsiffran stämmer inte');

export const Hexfarg = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Färg ska skrivas #RRGGBB');

/** 30 = 30 %. */
export const Procent = z.number().min(0).max(100);

/** Skattetabell 29–42. Tabellnumret är kommunal- + regionskatt + begravningsavgift, i hela kronor. */
export const Skattetabellnummer = z.number().int().min(29).max(42);

/** Skattekolumn 1–6 enligt SKV 433 § 3. 1 = lön, under 66 år vid årets ingång. */
export const Skattekolumn = z.union([
	z.literal(1), z.literal(2), z.literal(3),
	z.literal(4), z.literal(5), z.literal(6)
]);
