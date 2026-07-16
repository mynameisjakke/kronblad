/**
 * Laddar allt motorn behöver och kör den. Enda stället som binder ihop lagret på disk med den
 * rena beräkningen.
 */
import { error } from '@sveltejs/kit';
import { beraknaLonespec, MOTOR_VERSION, type BeraknaInput } from '$lib/domain/berakna';
import { byggVy, type LonespecVy } from '$lib/domain/vy';
import { Anstalld } from '$lib/schema/anstalld';
import { Foretag } from '$lib/schema/foretag';
import { Loneart, Loneartsplan } from '$lib/schema/loneart';
import { Parametrar } from '$lib/schema/parametrar';
import { LonespecInput, type Lonespec } from '$lib/schema/lonespec';
import { lasFil } from './store';
import { hamtaSkattetabell, skattetabellSha256 } from './skattetabell';

const kravFil = async <T>(sokvag: string, schema: Parameters<typeof lasFil<T>>[1]): Promise<T> => {
	const v = await lasFil(sokvag, schema);
	if (v === null) error(404, `Hittar inte ${sokvag}. Kör \`pnpm seed\` för att lägga upp exempeldata.`);
	return v;
};

export async function laddaVy(anstalldId: string, period: string): Promise<LonespecVy> {
	const [foretag, anstalld, input, lonearter] = await Promise.all([
		kravFil('foretag.json', Foretag),
		kravFil(`anstallda/${anstalldId}.json`, Anstalld),
		kravFil(`lonespecar/${anstalldId}/${period}.json`, LonespecInput),
		kravFil('lonearter.json', Loneartsplan)
	]);

	const parametrar = await kravFil(`parametrar/${period.slice(0, 4)}.json`, Parametrar);
	const skattetabell = hamtaSkattetabell(parametrar.skattetabellFil);

	const loneartsplan = new Map<number, Loneart>(lonearter.map((l) => [l.kod, l]));

	// Historiken används för ackumulatorerna. Fylls i när persistensen finns på plats (fas 2).
	const historik: Lonespec[] = [];

	const beraknaInput: BeraknaInput = {
		lonespec: input,
		anstalld,
		foretag,
		parametrar,
		loneartsplan,
		skattetabell,
		historik
	};

	const resultat = beraknaLonespec(beraknaInput);
	return byggVy(input, resultat, foretag, anstalld);
}

export const harkomst = (skattetabellFil: string) => ({
	motorVersion: MOTOR_VERSION,
	skattetabellFil,
	skattetabellSha256: skattetabellSha256(skattetabellFil),
	skapad: new Date().toISOString(),
	senastAndrad: new Date().toISOString()
});
