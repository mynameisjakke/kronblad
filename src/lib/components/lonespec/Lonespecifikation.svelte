<script lang="ts">
	/**
	 * Renderar en lönespecifikation. Helt presentationell: inga stores, ingen fetch, ingen $page.
	 * Editorns förhandsvisning skalar den i en ram; utskriftsvyn renderar den i 1:1.
	 *
	 * Blocket är 210 mm brett även på skärm, så att förhandsvisningen är sann mot papperet.
	 */
	import {
		formateraAntal,
		formateraDatumintervall,
		formateraKronor,
		formateraOre,
		formateraPeriod,
		formateraProcent
	} from '$lib/domain/format';
	import { heltNamn } from '$lib/schema/anstalld';
	import type { LonespecVy } from '$lib/domain/vy';

	let { vy }: { vy: LonespecVy } = $props();

	const r = $derived(vy.resultat);
	const ack = $derived(r.ackumulator.utgaende);
	const bruttoPeriod = $derived(r.underlag.kontantbruttoOre + r.underlag.engangsUnderlagOre);

	const sem = $derived(r.semester);
	const sparadeDagar = $derived(sem.utgaende.sparade.reduce((n, s) => n + s.dagar, 0));
	const uttagnaIPerioden = $derived(sem.uttag.betald + sem.uttag.obetald + sem.uttag.sparad);
	const visaSemester = $derived(
		sem.utgaende.betaldaDagar !== 0 ||
			sem.utgaende.obetaldaDagar !== 0 ||
			sparadeDagar !== 0 ||
			uttagnaIPerioden !== 0
	);

	/** Halva semesterdagar förekommer. Heltal skrivs utan decimaler. */
	const formateraDagar = (dagar: number) =>
		Number.isInteger(dagar) ? String(dagar) : formateraAntal(dagar);
</script>

<article class="lonespec" style="--accent: {vy.foretag.branding.accentFarg}">
	<header class="topp">
		<div class="avsandare">
			{#if vy.foretag.branding.logoFil}
				<img class="logo" src="/assets/{vy.foretag.branding.logoFil}" alt={vy.foretag.namn} />
			{:else}
				<div class="ordmarke">{vy.foretag.namn}</div>
			{/if}
			<div class="finstilt">
				{vy.foretag.adress.gata}<br />
				{vy.foretag.adress.postnummer}
				{vy.foretag.adress.ort}<br />
				Org.nr {vy.foretag.organisationsnummer}
			</div>
		</div>

		<div class="titel">
			<h1>Lönespecifikation</h1>
			<div class="period">{formateraPeriod(vy.period)}</div>
		</div>
	</header>

	<section class="parter">
		<div class="part">
			<h2>Anställd</h2>
			<div class="namn">{heltNamn(vy.anstalld)}</div>
			<dl>
				<dt>Personnummer</dt>
				<dd>{vy.anstalld.personnummer}</dd>
				<dt>Anställningsnr</dt>
				<dd>{vy.anstalld.anstallningsnummer}</dd>
				{#if vy.anstalld.befattning}
					<dt>Befattning</dt>
					<dd>{vy.anstalld.befattning}</dd>
				{/if}
			</dl>
		</div>

		<div class="part">
			<h2>Utbetalning</h2>
			<div class="namn">{formateraKronor(r.attUtbetalaOre)}</div>
			<dl>
				<dt>Utbetalas</dt>
				<dd>{vy.utbetalningsdatum}</dd>
				<dt>Avser</dt>
				<dd>{formateraDatumintervall(vy.avserPeriodFran, vy.avserPeriodTom)}</dd>
				{#if vy.anstalld.bank}
					<dt>Till konto</dt>
					<dd>{vy.anstalld.bank.clearing}-{vy.anstalld.bank.konto}</dd>
				{/if}
			</dl>
		</div>
	</section>

	<table class="rader">
		<thead>
			<tr>
				<th class="kol-datum">Period</th>
				<th class="kol-benamning">Benämning</th>
				<th class="kol-antal">Antal</th>
				<th class="kol-apris">À-pris</th>
				<th class="kol-belopp">Belopp</th>
			</tr>
		</thead>
		{#each vy.grupper as grupp (grupp.grupp)}
			<tbody>
				<tr class="gruppnamn">
					<th colspan="5">{grupp.rubrik}</th>
				</tr>
				{#each grupp.rader as v (v.rad.id)}
					<tr>
						<td class="kol-datum siffror">
							{v.visaDatumintervall ? formateraDatumintervall(v.rad.fromDatum, v.rad.tomDatum) : ''}
						</td>
						<td class="kol-benamning">
							{v.rad.benamning}
							{#if v.rad.notering}<span class="notering">{v.rad.notering}</span>{/if}
						</td>
						<td class="kol-antal tabular">
							{v.visaAntal && v.rad.antal !== null ? formateraAntal(v.rad.antal) : ''}
						</td>
						<td class="kol-apris tabular">
							{v.visaAPris && v.rad.aPrisOre !== null ? formateraOre(v.rad.aPrisOre) : ''}
						</td>
						<td class="kol-belopp tabular">{formateraOre(v.rad.beloppOre)}</td>
					</tr>
				{/each}
				<tr class="gruppsumma">
					<td colspan="4">Summa {grupp.rubrik.toLowerCase()}</td>
					<td class="kol-belopp tabular">{formateraOre(grupp.summaOre)}</td>
				</tr>
			</tbody>
		{/each}
	</table>

	<section class="underlag">
		<!--
			Vismas uppdelning: förmåner räknas IN i skatteunderlaget och UT ur utbetalningen.
			Att visa båda underlagen är det som gör förmånsmekaniken begriplig för mottagaren.
		-->
		<div class="block">
			<h2>Underlag skatt</h2>
			<dl>
				<dt>Bruttolön</dt>
				<dd class="tabular">{formateraOre(r.underlag.kontantbruttoOre)}</dd>
				{#if r.underlag.formansbruttoOre !== 0}
					<dt>Skattepliktiga förmåner</dt>
					<dd class="tabular">{formateraOre(r.underlag.formansbruttoOre)}</dd>
				{/if}
				<dt class="summa">Underlag tabellskatt</dt>
				<dd class="summa tabular">{formateraOre(r.underlag.underlagSkattOre)}</dd>

				<!--
					Engångsbelopp står UNDER summan, inte över. Det ingår inte i tabellunderlaget —
					det beskattas separat med engångsskatt. Låg det ovanför skulle kolumnen se ut
					att påstå att 45 000 + 20 000 = 45 000, och den som inte litar på en siffra
					litar inte på dokumentet.
				-->
				{#if r.underlag.engangsUnderlagOre !== 0}
					<dt class="efter-summa">
						Engångsbelopp <span class="finstilt">beskattas separat</span>
					</dt>
					<dd class="efter-summa tabular">{formateraOre(r.underlag.engangsUnderlagOre)}</dd>
				{/if}
			</dl>
		</div>

		<div class="block">
			<h2>Underlag utbetalning</h2>
			<dl>
				<dt>Bruttolön</dt>
				<dd class="tabular">{formateraOre(r.underlag.underlagUtbetalningOre)}</dd>
				<dt>
					Preliminärskatt
					{#if r.skatt.metod === 'tabell'}
						<span class="finstilt">tabell {vy.anstalld.skatt.tabell}, kolumn {vy.anstalld.skatt.kolumn}</span>
					{:else if r.skatt.metod === 'jamkning'}
						<span class="finstilt">jämkning</span>
					{:else}
						<span class="finstilt">schablon</span>
					{/if}
				</dt>
				<dd class="tabular">{formateraOre(-r.skatt.tabellskattOre)}</dd>
				{#if r.skatt.engangsskattOre !== 0}
					<dt>
						Engångsskatt
						{#if r.skatt.engangsskattProcent !== null}
							<span class="finstilt">{formateraProcent(r.skatt.engangsskattProcent)}</span>
						{/if}
					</dt>
					<dd class="tabular">{formateraOre(-r.skatt.engangsskattOre)}</dd>
				{/if}
				{#if r.skatt.extraSkatteavdragOre !== 0}
					<dt>Extra skatteavdrag</dt>
					<dd class="tabular">{formateraOre(-r.skatt.extraSkatteavdragOre)}</dd>
				{/if}
				{#if r.underlag.formansbruttoOre !== 0}
					<dt>Avdrag förmånsvärde</dt>
					<dd class="tabular">{formateraOre(-r.underlag.formansbruttoOre)}</dd>
				{/if}
				{#if r.underlag.skattefriaErsattningarOre !== 0}
					<dt>Skattefria ersättningar</dt>
					<dd class="tabular">{formateraOre(r.underlag.skattefriaErsattningarOre)}</dd>
				{/if}
				{#if r.underlag.nettohandelserOre !== 0}
					<dt>Nettolönehändelser</dt>
					<dd class="tabular">{formateraOre(r.underlag.nettohandelserOre)}</dd>
				{/if}
				{#if r.avrundningOre !== 0}
					<dt>Öresavrundning</dt>
					<dd class="tabular">{formateraOre(r.avrundningOre)}</dd>
				{/if}
				<dt class="summa">Att utbetala</dt>
				<dd class="summa tabular">{formateraOre(r.attUtbetalaOre)}</dd>
			</dl>
		</div>
	</section>

	<section class="ackumulatorer">
		<!-- Srf: två parallella kolumner, och årets värden ska gå att stämma av mot Mina sidor. -->
		<table>
			<thead>
				<tr>
					<th></th>
					<th class="tal">Periodens värden</th>
					<th class="tal">Årets värden</th>
				</tr>
			</thead>
			<tbody>
				<tr>
					<td>Bruttolön</td>
					<td class="tal tabular">{formateraOre(bruttoPeriod)}</td>
					<td class="tal tabular">{formateraOre(ack.bruttolonOre)}</td>
				</tr>
				<tr>
					<td>Förmåner</td>
					<td class="tal tabular">{formateraOre(r.underlag.formansbruttoOre)}</td>
					<td class="tal tabular">{formateraOre(ack.formanerOre)}</td>
				</tr>
				<tr>
					<td>Avdragen skatt</td>
					<td class="tal tabular">{formateraOre(r.skatt.totalOre)}</td>
					<td class="tal tabular">{formateraOre(ack.avdragenSkattOre)}</td>
				</tr>
				<tr>
					<td>Nettolön</td>
					<td class="tal tabular">{formateraOre(r.attUtbetalaOre)}</td>
					<td class="tal tabular">{formateraOre(ack.nettolonOre)}</td>
				</tr>
			</tbody>
		</table>
	</section>

	{#if visaSemester}
		<!--
			Srf menar att saldon hör hemma i en portal, för att de hinner bli inaktuella. Vi har
			ingen portal, och en anställd som inte ser sina dagar någonstans frågar lönekontoret.
		-->
		<section class="semester">
			<h2>Semesterdagar</h2>
			<div class="saldon">
				<div class="saldo">
					<span class="antal tabular">{formateraDagar(sem.utgaende.betaldaDagar)}</span>
					<span class="finstilt">betalda kvar</span>
				</div>
				{#if sem.utgaende.obetaldaDagar > 0}
					<div class="saldo">
						<span class="antal tabular">{formateraDagar(sem.utgaende.obetaldaDagar)}</span>
						<span class="finstilt">obetalda</span>
					</div>
				{/if}
				{#if sparadeDagar > 0}
					<div class="saldo">
						<span class="antal tabular">{formateraDagar(sparadeDagar)}</span>
						<span class="finstilt">sparade</span>
					</div>
				{/if}
				{#if uttagnaIPerioden > 0}
					<div class="saldo">
						<span class="antal tabular">{formateraDagar(uttagnaIPerioden)}</span>
						<span class="finstilt">uttagna i perioden</span>
					</div>
				{/if}
			</div>
			<div class="finstilt">Semesteråret {sem.utgaende.semesterar} löper 1 april–31 mars.</div>
		</section>
	{/if}

	<section class="slutsumma">
		<div class="etikett">
			Att utbetala <span class="finstilt">{vy.utbetalningsdatum}</span>
		</div>
		<div class="belopp tabular">{formateraKronor(r.attUtbetalaOre)}</div>
	</section>

	{#if vy.foretag.visaArbetsgivarkostnad}
		<section class="arbetsgivarkostnad finstilt">
			Arbetsgivaravgifter {formateraOre(r.arbetsgivarkostnad.avgiftOre)} kr. Total lönekostnad
			{formateraOre(r.arbetsgivarkostnad.totalkostnadOre)} kr. Avgifterna dras inte från din lön och
			ingår inte i beloppet ovan. Utöver dessa tillkommer pension och försäkringar.
		</section>
	{/if}

	<footer class="fot finstilt">
		{vy.foretag.namn} · Org.nr {vy.foretag.organisationsnummer}
		{#if vy.foretag.kontakt.epost}· {vy.foretag.kontakt.epost}{/if}
		{#if vy.foretag.kontakt.telefon}· {vy.foretag.kontakt.telefon}{/if}
	</footer>
</article>

<style>
	.lonespec {
		--regel: #d8d5cf;
		--dov: #6b6862;
		--text: #1c1b19;

		width: 210mm;
		box-sizing: border-box;
		padding: 16mm 15mm;
		background: #fff;
		color: var(--text);
		font-size: 9pt;
		line-height: 1.45;
		font-variant-numeric: tabular-nums;
	}

	/* Siffror som ska linjera i sidled. Datum vill ha jämnbreda siffror men vänsterkant. */
	.siffror {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	/* Belopp linjerar i kolumn. Utan högerställning dansar de. */
	.tabular {
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}

	.finstilt {
		color: var(--dov);
		font-size: 7.5pt;
		font-weight: 400;
	}

	/* ── topp ── */
	.topp {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 10mm;
		padding-bottom: 4mm;
		border-bottom: 2px solid var(--accent);
	}
	.logo {
		max-height: 14mm;
		max-width: 60mm;
		margin-bottom: 2mm;
	}
	.ordmarke {
		font-size: 13pt;
		font-weight: 600;
		letter-spacing: -0.01em;
		color: var(--accent);
		margin-bottom: 1.5mm;
	}
	.titel {
		text-align: right;
	}
	.titel h1 {
		margin: 0;
		font-size: 11pt;
		font-weight: 600;
		letter-spacing: 0.02em;
	}
	.period {
		color: var(--dov);
		font-size: 9pt;
	}

	/* ── parter ── */
	.parter {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8mm;
		margin: 5mm 0 6mm;
	}
	.part h2 {
		margin: 0 0 1mm;
		font-size: 7pt;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.09em;
		color: var(--dov);
	}
	.namn {
		font-size: 11pt;
		font-weight: 600;
		margin-bottom: 1.5mm;
	}
	.part dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0 4mm;
		margin: 0;
	}
	.part dt {
		color: var(--dov);
	}
	.part dd {
		margin: 0;
	}

	/* ── rader ── */
	.rader {
		width: 100%;
		border-collapse: collapse;
		margin-bottom: 5mm;
	}
	/* Kolumnerna får aldrig gå ihop: siffror och text ska ha luft emellan. */
	.rader th,
	.rader td {
		padding-right: 4mm;
	}
	.rader th:last-child,
	.rader td:last-child {
		padding-right: 0;
	}
	.rader thead th {
		font-size: 7pt;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.07em;
		color: var(--dov);
		text-align: left;
		padding-bottom: 1mm;
		border-bottom: 1px solid var(--regel);
	}
	.rader .kol-antal,
	.rader .kol-apris,
	.rader .kol-belopp {
		text-align: right;
	}
	.kol-datum {
		width: 30mm;
	}
	.kol-antal,
	.kol-apris {
		width: 18mm;
	}
	.kol-belopp {
		width: 24mm;
	}

	/* Srf: varje grupp summeras i en understruken rubrikrad med färgkontrast. */
	.gruppnamn th {
		text-align: left;
		font-size: 8pt;
		font-weight: 600;
		color: var(--accent);
		padding: 2.5mm 0 0.5mm;
	}
	.rader td {
		padding: 0.6mm 0;
		vertical-align: baseline;
	}
	.notering {
		color: var(--dov);
		font-size: 7.5pt;
		margin-left: 2mm;
	}
	.gruppsumma td {
		border-top: 1px solid var(--regel);
		padding-top: 0.8mm;
		font-weight: 500;
		color: var(--dov);
	}
	.gruppsumma .kol-belopp {
		color: var(--text);
	}

	/* ── underlag ── */
	.underlag {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8mm;
		margin-bottom: 5mm;
	}
	.block h2 {
		margin: 0 0 1.5mm;
		font-size: 7pt;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.09em;
		color: var(--dov);
		padding-bottom: 1mm;
		border-bottom: 1px solid var(--regel);
	}
	.block dl {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.8mm 4mm;
		margin: 0;
	}
	.block dt {
		color: var(--text);
	}
	.block dd {
		margin: 0;
	}
	.block .summa {
		font-weight: 600;
		border-top: 1px solid var(--regel);
		padding-top: 1mm;
		margin-top: 0.5mm;
	}
	/* Står utanför summeringen och ska se ut att göra det. */
	.block .efter-summa {
		color: var(--dov);
		padding-top: 1mm;
	}

	/* ── ackumulatorer ── */
	.ackumulatorer table {
		width: 100%;
		border-collapse: collapse;
		margin-bottom: 5mm;
	}
	.ackumulatorer th {
		font-size: 7pt;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.07em;
		color: var(--dov);
		text-align: left;
		padding-bottom: 1mm;
		border-bottom: 1px solid var(--regel);
	}
	.ackumulatorer .tal {
		text-align: right;
		width: 30mm;
	}
	.ackumulatorer td {
		padding: 0.7mm 0;
	}

	/* ── slutsumma ── */
	.slutsumma {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		padding: 3mm 4mm;
		background: color-mix(in srgb, var(--accent) 8%, #fff);
		border-left: 3px solid var(--accent);
	}
	.etikett {
		font-size: 9pt;
		font-weight: 600;
	}
	.belopp {
		font-size: 14pt;
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	/* ── semester ── */
	.semester {
		margin-bottom: 5mm;
		padding-bottom: 3mm;
		border-bottom: 1px solid var(--regel);
	}
	.semester h2 {
		margin: 0 0 1.5mm;
		font-size: 7pt;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.09em;
		color: var(--dov);
	}
	.saldon {
		display: flex;
		gap: 10mm;
		margin-bottom: 1mm;
	}
	.saldo {
		display: flex;
		align-items: baseline;
		gap: 1.5mm;
	}
	.saldo .antal {
		font-size: 11pt;
		font-weight: 600;
	}

	.arbetsgivarkostnad {
		margin-top: 4mm;
		padding-top: 2mm;
		border-top: 1px solid var(--regel);
	}

	.fot {
		margin-top: 6mm;
		padding-top: 2mm;
		border-top: 1px solid var(--regel);
		text-align: center;
	}

	/* Håll ihop det som ska läsas ihop när sidan bryts. */
	@media print {
		.lonespec {
			width: auto;
			padding: 0;
		}
		.parter,
		.underlag,
		.slutsumma,
		.ackumulatorer,
		tbody {
			break-inside: avoid;
		}
		.gruppnamn {
			break-after: avoid;
		}
		tr {
			break-inside: avoid;
		}
	}
</style>
