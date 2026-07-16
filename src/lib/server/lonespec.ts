/**
 * Binder ihop lagret på disk med den rena beräkningen. Enda stället som gör det.
 */
import { error } from '@sveltejs/kit';
import { beraknaLonespec, MOTOR_VERSION, type BeraknaInput } from '$lib/domain/berakna';
import { byggVy, type LonespecVy } from '$lib/domain/vy';
import { Lonespec, type LonespecInput } from '$lib/schema/lonespec';
import {
	hamtaAnstalld,
	hamtaForetag,
	hamtaLoneartsplan,
	hamtaLonespec,
	hamtaParametrar,
	listaLonespecar,
	skrivLonespec
} from './repo';
import { hamtaSkattetabell, skattetabellSha256 } from './skattetabell';

const arAv = (period: string) => period.slice(0, 4);

/**
 * Räknar fram en specifikation och stoppar in allt den vilar på.
 *
 * Ögonblicksbilderna är inte redundans — de är skyddet mot att en ändrad parameter eller en fixad
 * motorbugg i efterhand skriver om en specifikation som redan skickats.
 */
export async function byggLonespec(input: LonespecInput): Promise<Lonespec> {
	const [foretag, anstalld, loneartsplan, parametrar] = await Promise.all([
		hamtaForetag(),
		hamtaAnstalld(input.anstalldId),
		hamtaLoneartsplan(),
		hamtaParametrar(arAv(input.period))
	]);

	// Ackumulatorerna viks fram ur strömmen av tidigare specifikationer, aldrig ur föregående
	// specifikations utgående värde — det kedjar fel.
	const historik = (await listaLonespecar(input.anstalldId)).filter((l) => l.period !== input.period);

	const beraknaInput: BeraknaInput = {
		lonespec: input,
		anstalld,
		foretag,
		parametrar,
		loneartsplan,
		skattetabell: hamtaSkattetabell(parametrar.skattetabellFil),
		historik
	};

	const resultat = beraknaLonespec(beraknaInput);
	const befintlig = await hamtaLonespec(input.anstalldId, input.period);
	const nu = new Date().toISOString();

	return {
		...input,
		resultat,
		parametrarSnapshot: parametrar,
		foretagSnapshot: foretag,
		anstalldSnapshot: anstalld,
		harkomst: {
			motorVersion: MOTOR_VERSION,
			skattetabellFil: parametrar.skattetabellFil,
			skattetabellSha256: skattetabellSha256(parametrar.skattetabellFil),
			skapad: befintlig?.harkomst.skapad ?? nu,
			senastAndrad: nu
		}
	};
}

export async function beraknaOchSpara(input: LonespecInput): Promise<Lonespec> {
	const spec = await byggLonespec(input);
	await skrivLonespec(spec);
	return spec;
}

/**
 * Vyn för utskrift. Kör INTE motorn — renderar de siffror specifikationen sparades med.
 * Det är hela poängen med ögonblicksbilderna.
 *
 * Med ett undantag: **utseendet hämtas alltid från nuvarande företag.** Ögonblicksbilderna finns
 * för att skydda siffror från att glida, och en logotyp är inte en siffra. Laddar man upp en
 * logotyp förväntar man sig att den hamnar på specifikationerna — inte bara på framtida.
 *
 * Organisationsnummer, namn och adress kommer däremot ur ögonblicksbilden: de är fakta om vem som
 * betalade ut lönen just då, och byter bolaget namn ska en gammal specifikation inte påstå något
 * annat än vad som gällde.
 */
export async function laddaUtskriftsvy(anstalldId: string, period: string): Promise<LonespecVy> {
	const spec = await hamtaLonespec(anstalldId, period);
	if (!spec) {
		error(404, `Ingen lönespecifikation för ${period}. Fyll i den först.`);
	}

	const nuvarande = await hamtaForetag();
	const foretag = {
		...spec.foretagSnapshot,
		branding: nuvarande.branding,
		visaArbetsgivarkostnad: nuvarande.visaArbetsgivarkostnad
	};

	return byggVy(spec, spec.resultat, foretag, spec.anstalldSnapshot);
}
