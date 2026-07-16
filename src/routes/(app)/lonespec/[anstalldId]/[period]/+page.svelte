<script lang="ts">
	/**
	 * Panelen: fyll i till vänster, se resultatet till höger, generera PDF.
	 *
	 * Förhandsvisningen räknar om i webbläsaren via `$derived`. Det går för att motorn är ett rent
	 * bibliotek — samma funktion körs på servern vid sparning. Ingen dubblerad logik, ingen väntan
	 * på nätverket mellan tangenttryckningarna.
	 */
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { beraknaLonespec } from '$lib/domain/berakna';
	import { byggVy } from '$lib/domain/vy';
	import { formateraKronor, formateraPeriod } from '$lib/domain/format';
	import { skattetabellIndexAv } from '$lib/domain/skatt/parser';
	import { tolkaAntal } from '$lib/domain/tolka';
	import { heltNamn } from '$lib/schema/anstalld';
	import { GRUPPRUBRIK, type Loneart } from '$lib/schema/loneart';
	import type { Lonerad, LonespecInput } from '$lib/schema/lonespec';
	import Lonespecifikation from '$lib/components/lonespec/Lonespecifikation.svelte';
	import KronorInput from '$lib/components/editor/KronorInput.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Separator } from '$lib/components/ui/separator';
	import IconArrowLeft from '@tabler/icons-svelte/icons/arrow-left';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import IconPrinter from '@tabler/icons-svelte/icons/printer';
	import IconAlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';
	import IconCheck from '@tabler/icons-svelte/icons/check';
	import IconLoader from '@tabler/icons-svelte/icons/loader-2';

	let { data } = $props();

	/**
	 * Lokal, redigerbar kopia. Servern äger filen; det här är arbetsytan.
	 *
	 * Vid navigering mellan perioder återanvänder SvelteKit komponenten och `data` byts ut under
	 * fötterna på oss — utan omladdningen nedan skulle januaris rader ligga kvar när man öppnar
	 * februari.
	 */
	let spec = $state<LonespecInput>(untrack(() => structuredClone(data.lonespec)));
	let laddadId = $state(untrack(() => data.lonespec.id));
	let sparstatus = $state<'orord' | 'sparar' | 'sparad' | 'fel'>('orord');

	$effect(() => {
		if (data.lonespec.id === laddadId) return;
		laddadId = data.lonespec.id;
		spec = structuredClone(data.lonespec);
		sparstatus = 'orord';
		orordSedanStart = true;
	});

	const loneartsplan = $derived(new Map<number, Loneart>(data.lonearter.map((l) => [l.kod, l])));
	const skattetabell = $derived(skattetabellIndexAv(data.skattetabeller));

	/**
	 * Samma beräkning som servern gör, med samma historik — annars visar förhandsvisningen årets
	 * värden som om varje månad vore årets första. Kastar vid okänd löneart; fångas och visas.
	 */
	const berakning = $derived.by(() => {
		try {
			const resultat = beraknaLonespec({
				lonespec: spec,
				anstalld: data.anstalld,
				foretag: data.foretag,
				parametrar: data.parametrar,
				loneartsplan,
				skattetabell,
				historik: data.historik
			});
			return { resultat, fel: null };
		} catch (e) {
			return { resultat: null, fel: e instanceof Error ? e.message : String(e) };
		}
	});

	const vy = $derived(
		berakning.resultat ? byggVy(spec, berakning.resultat, data.foretag, data.anstalld) : null
	);

	// ── autospar ────────────────────────────────────────────────────────────────────────────
	let sparaForm: HTMLFormElement;
	let timer: ReturnType<typeof setTimeout>;
	let orordSedanStart = true;

	$effect(() => {
		// Läs spec djupt så att effekten triggas på varje ändring.
		JSON.stringify(spec);

		if (orordSedanStart) {
			orordSedanStart = false;
			return;
		}
		clearTimeout(timer);
		timer = setTimeout(() => sparaForm?.requestSubmit(), 600);
		return () => clearTimeout(timer);
	});

	// ── radhantering ────────────────────────────────────────────────────────────────────────
	const nyttId = () => crypto.randomUUID();

	function laggTillRad(kod: number) {
		const loneart = loneartsplan.get(kod);
		if (!loneart) return;

		const rad: Lonerad = {
			id: nyttId(),
			loneartKod: kod,
			benamning: loneart.benamning,
			fromDatum: loneart.visning.visaDatumintervall ? spec.avserPeriodFran : null,
			tomDatum: loneart.visning.visaDatumintervall ? spec.avserPeriodTom : null,
			antal: loneart.visning.visaAntal ? 1 : null,
			aPrisOre: loneart.standardAPrisOre,
			beloppOre: 0,
			// Går beloppet att räkna fram ur antal × à-pris ska motorn göra det.
			beloppLast: !(loneart.visning.visaAntal && loneart.visning.visaAPris),
			genereradAv: null,
			notering: null
		};
		spec.rader.push(rad);
	}

	const taBort = (id: string) => (spec.rader = spec.rader.filter((r) => r.id !== id));

	/** Fyller i månadslönen från den anställdas avtal — det vanligaste första draget. */
	function fyllManadslon() {
		const kod = 10010;
		const belopp = data.anstalld.lon.manadslonOre;
		if (belopp === null) return;
		laggTillRad(kod);
		const rad = spec.rader.at(-1);
		if (rad) rad.beloppOre = belopp;
	}

	const grupperadeLonearter = $derived.by(() => {
		const grupper = new Map<string, Loneart[]>();
		for (const l of data.lonearter) {
			const lista = grupper.get(l.grupp);
			if (lista) lista.push(l);
			else grupper.set(l.grupp, [l]);
		}
		return [...grupper.entries()];
	});

	const utskriftsUrl = $derived(`/lonespec/${spec.anstalldId}/${spec.period}/utskrift`);
	const harRader = $derived(spec.rader.length > 0);
</script>

<svelte:head>
	<title>{heltNamn(data.anstalld)} · {formateraPeriod(spec.period)}</title>
</svelte:head>

<!-- Sparformuläret: ett fält med hela specifikationen som JSON. Servern validerar med Zod. -->
<form
	bind:this={sparaForm}
	method="POST"
	action="?/spara"
	class="hidden"
	use:enhance={() => {
		sparstatus = 'sparar';
		return async ({ result, update }) => {
			sparstatus = result.type === 'success' ? 'sparad' : 'fel';
			await update({ reset: false, invalidateAll: false });
		};
	}}
>
	<input type="hidden" name="lonespec" value={JSON.stringify(spec)} />
</form>

<!--
	minmax(0,1fr) och inte 1fr: förhandsvisningen är 210 mm bred i layouten även när den är
	nedskalad, och ett vanligt 1fr vägrar krympa under barnets min-content — då trycks knappraden
	ut ur vyn.
-->
<main
	class="mx-auto grid max-w-[1600px] gap-6 px-6 py-6 lg:grid-cols-[minmax(420px,480px)_minmax(0,1fr)]"
>
	<!-- ── vänster: inmatning ───────────────────────────────────────────────────────────── -->
	<div class="flex flex-col gap-5">
		<div>
			<a
				href="/"
				class="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
			>
				<IconArrowLeft size={13} /> Alla anställda
			</a>
			<h1 class="text-xl font-semibold tracking-tight">{heltNamn(data.anstalld)}</h1>
			<p class="text-sm text-muted-foreground">
				{formateraPeriod(spec.period)} · anst.nr {data.anstalld.anstallningsnummer}
			</p>
		</div>

		<!-- utbetalning -->
		<section class="grid grid-cols-3 gap-3">
			<div class="grid gap-1.5">
				<Label for="utbet" class="text-xs">Utbetalas</Label>
				<Input id="utbet" type="date" bind:value={spec.utbetalningsdatum} class="tabular-nums" />
			</div>
			<div class="grid gap-1.5">
				<Label for="fran" class="text-xs">Avser från</Label>
				<Input id="fran" type="date" bind:value={spec.avserPeriodFran} class="tabular-nums" />
			</div>
			<div class="grid gap-1.5">
				<Label for="tom" class="text-xs">Avser till</Label>
				<Input id="tom" type="date" bind:value={spec.avserPeriodTom} class="tabular-nums" />
			</div>
		</section>

		<Separator />

		<!-- rader -->
		<section class="flex flex-col gap-3">
			<div class="flex items-center justify-between">
				<h2 class="text-sm font-medium">Lönerader</h2>
				{#if !harRader && data.anstalld.lon.manadslonOre !== null}
					<Button variant="secondary" size="sm" onclick={fyllManadslon}>
						Fyll i månadslön ({formateraKronor(data.anstalld.lon.manadslonOre)})
					</Button>
				{/if}
			</div>

			{#if !harRader}
				<p
					class="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground"
				>
					Inga rader än. Lägg till en löneart nedan.
				</p>
			{/if}

			{#each spec.rader as rad, i (rad.id)}
				{@const loneart = loneartsplan.get(rad.loneartKod)}
				<div class="rounded-lg border border-border bg-card p-3">
					<div class="mb-2 flex items-center justify-between gap-2">
						<div class="min-w-0">
							<div class="truncate text-sm font-medium">{rad.benamning}</div>
							<div class="text-xs text-muted-foreground">
								{rad.loneartKod} · {loneart ? GRUPPRUBRIK[loneart.grupp] : 'okänd löneart'}
							</div>
						</div>
						<Button
							variant="ghost"
							size="icon"
							class="size-7 shrink-0 text-muted-foreground hover:text-destructive"
							onclick={() => taBort(rad.id)}
							aria-label="Ta bort {rad.benamning}"
						>
							<IconTrash size={14} />
						</Button>
					</div>

					{#if loneart?.visning.visaDatumintervall}
						<div class="mb-2 grid grid-cols-2 gap-2">
							<Input type="date" bind:value={rad.fromDatum} class="h-8 text-xs tabular-nums" />
							<Input type="date" bind:value={rad.tomDatum} class="h-8 text-xs tabular-nums" />
						</div>
					{/if}

					<div class="grid grid-cols-3 gap-2">
						{#if loneart?.visning.visaAntal}
							<div class="grid gap-1">
								<Label class="text-[10px] text-muted-foreground">
									Antal{loneart.visning.enhet ? ` (${loneart.visning.enhet})` : ''}
								</Label>
								<Input
									value={rad.antal ?? ''}
									oninput={(e) => (rad.antal = tolkaAntal(e.currentTarget.value))}
									inputmode="decimal"
									class="h-9 text-right tabular-nums"
								/>
							</div>
						{/if}
						{#if loneart?.visning.visaAPris}
							<div class="grid gap-1">
								<Label class="text-[10px] text-muted-foreground">À-pris</Label>
								<KronorInput bind:value={rad.aPrisOre} />
							</div>
						{/if}
						<!--
							Makrorader har inget belopp att mata in — de vecklar ut sig till flera rader som
							motorn räknar fram. Ett fält som ändå visas skulle vara en lögn.
						-->
						{#if !loneart?.makro}
							<div class="grid gap-1 {loneart?.visning.visaAntal ? '' : 'col-span-3'}">
								<Label class="text-[10px] text-muted-foreground">
									Belopp{rad.beloppLast ? '' : ' (beräknas)'}
								</Label>
								{#if rad.beloppLast}
									<KronorInput bind:value={rad.beloppOre as number} />
								{:else}
									{@const beraknad = berakning.resultat?.rader.find((r) => r.rad.id === rad.id)}
									<!-- Räknas ur antal × à-pris. Skrivskyddat så att de två inte kan säga emot varandra. -->
									<div
										class="flex h-9 items-center justify-end rounded-md border border-transparent bg-muted px-3 text-sm tabular-nums text-muted-foreground"
									>
										{beraknad ? formateraKronor(beraknad.rad.beloppOre) : '—'}
									</div>
								{/if}
							</div>
						{/if}
					</div>

					{#if loneart?.makro}
						{@const genererade = berakning.resultat?.rader.filter((r) => r.rad.genereradAv === rad.id) ?? []}
						{#if genererade.length > 0}
							<div class="mt-2 rounded-md bg-muted/50 px-2 py-1.5">
								<div class="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
									Ger {genererade.length} rader
								</div>
								{#each genererade as g (g.rad.id)}
									<div class="flex justify-between gap-2 text-xs">
										<span class="text-muted-foreground">{g.rad.benamning}</span>
										<span class="tabular-nums">{formateraKronor(g.rad.beloppOre)}</span>
									</div>
								{/each}
							</div>
						{/if}
					{:else if loneart?.visning.visaAntal && loneart?.visning.visaAPris}
						<label class="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
							<input type="checkbox" bind:checked={rad.beloppLast} class="accent-primary" />
							Skriv beloppet för hand i stället för antal × à-pris
						</label>
					{/if}
				</div>
			{/each}

			<!-- lägg till -->
			<div class="rounded-lg border border-border p-3">
				<div class="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
					<IconPlus size={13} /> Lägg till löneart
				</div>
				<div class="flex flex-col gap-2">
					{#each grupperadeLonearter as [grupp, lonearter] (grupp)}
						<div>
							<div class="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
								{GRUPPRUBRIK[grupp as keyof typeof GRUPPRUBRIK]}
							</div>
							<div class="flex flex-wrap gap-1">
								{#each lonearter as l (l.kod)}
									<Button
										variant="outline"
										size="sm"
										class="h-7 text-xs font-normal"
										onclick={() => laggTillRad(l.kod)}
									>
										{l.benamning}
									</Button>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</div>
		</section>

		<Separator />

		<!-- skatt -->
		<section class="flex flex-col gap-3">
			<h2 class="text-sm font-medium">Skatt</h2>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label for="tabell" class="text-xs">Skattetabell</Label>
					<Input
						id="tabell"
						type="number"
						min="29"
						max="42"
						placeholder={String(data.anstalld.skatt.tabell ?? '—')}
						value={spec.skattInput.tabell ?? ''}
						oninput={(e) =>
							(spec.skattInput.tabell = e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
						class="tabular-nums"
					/>
				</div>
				<div class="grid gap-1.5">
					<Label for="jamkning" class="text-xs">Jämkning (%)</Label>
					<Input
						id="jamkning"
						type="number"
						min="0"
						max="100"
						placeholder="—"
						value={spec.skattInput.jamkningProcent ?? ''}
						oninput={(e) =>
							(spec.skattInput.jamkningProcent =
								e.currentTarget.value === '' ? null : Number(e.currentTarget.value))}
						class="tabular-nums"
					/>
				</div>
			</div>
			<p class="text-xs text-muted-foreground">
				Tomt = ärvs från den anställda (tabell {data.anstalld.skatt.tabell ?? '—'}, kolumn
				{data.anstalld.skatt.kolumn}). Jämkning ersätter tabellen helt.
			</p>
		</section>
	</div>

	<!-- ── höger: förhandsvisning ───────────────────────────────────────────────────────── -->
	<div class="flex flex-col gap-3">
		<div class="sticky top-4 flex flex-col gap-3">
			<div class="flex items-center justify-between gap-3">
				<div class="flex items-center gap-2 text-xs text-muted-foreground">
					{#if sparstatus === 'sparar'}
						<IconLoader size={13} class="animate-spin" /> Sparar…
					{:else if sparstatus === 'sparad'}
						<IconCheck size={13} class="text-primary" /> Sparad
					{:else if sparstatus === 'fel'}
						<IconAlertTriangle size={13} class="text-destructive" /> Kunde inte spara
					{:else}
						Förhandsvisning
					{/if}
				</div>
				<Button href={utskriftsUrl} target="_blank" disabled={!harRader || !vy}>
					<IconPrinter size={15} />
					Generera lönespecifikation
				</Button>
			</div>

			{#if berakning.fel}
				<div
					class="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
				>
					<IconAlertTriangle size={15} class="mt-0.5 shrink-0" />
					<span>{berakning.fel}</span>
				</div>
			{/if}

			{#each berakning.resultat?.varningar ?? [] as varning (varning.text)}
				<div
					class="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
				>
					<IconAlertTriangle size={15} class="mt-0.5 shrink-0" />
					<span>{varning.text}</span>
				</div>
			{/each}

			{#if vy}
				<!--
					Arket renderas i 210 mm och skalas ner. Det är samma komponent som utskriftsvyn
					använder, så förhandsvisningen är sann mot papperet.
				-->
				<div class="overflow-hidden rounded-lg border border-border bg-[#f4f3f1] p-4">
					<div class="mx-auto w-[210mm] origin-top scale-[0.78]">
						<div class="shadow-lg">
							<Lonespecifikation {vy} />
						</div>
					</div>
				</div>
			{/if}
		</div>
	</div>
</main>

<style>
	/* Skalningen lämnar tomrum efter sig i flödet; klipp bort det. */
	:global(.origin-top.scale-\[0\.78\]) {
		margin-bottom: -22%;
	}
</style>
