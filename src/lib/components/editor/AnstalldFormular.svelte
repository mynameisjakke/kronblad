<script lang="ts">
	/**
	 * Formulär för en anställd. Delas av "ny" och "redigera" — samma fält, samma validering.
	 *
	 * Skickas som JSON i ett fält och valideras med Zod på servern. Ett lönesystem har för många
	 * fält med för snäva format för att förlita sig på HTML-validering.
	 */
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { luhnOk } from '$lib/schema/primitives';
	import type { Anstalld } from '$lib/schema/anstalld';
	import KronorInput from './KronorInput.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Separator } from '$lib/components/ui/separator';
	import IconDeviceFloppy from '@tabler/icons-svelte/icons/device-floppy';
	import IconAlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';

	let {
		anstalld,
		rubrik,
		spara = 'Spara',
		fel = null
	}: { anstalld: Anstalld; rubrik: string; spara?: string; fel?: string | null } = $props();

	let a = $state<Anstalld>(untrack(() => structuredClone(anstalld)));
	let sparar = $state(false);

	// Kontrollsiffran fångar skrivfel, inte påhittade nummer. Visas som varning medan man skriver
	// och blockerar först vid sparning — ingen ska få rött efter första siffran.
	const pnrKlart = $derived(/^(19|20)\d{6}-\d{4}$/.test(a.personnummer));
	const pnrOk = $derived(pnrKlart && luhnOk(a.personnummer));

	const talFalt = (v: string) => (v === '' ? null : Number(v));
</script>

<form
	method="POST"
	use:enhance={() => {
		sparar = true;
		return async ({ update }) => {
			sparar = false;
			await update();
		};
	}}
	class="mx-auto max-w-3xl px-6 py-8"
>
	<input type="hidden" name="anstalld" value={JSON.stringify(a)} />

	<div class="mb-6 flex items-center justify-between gap-4">
		<h1 class="text-xl font-semibold tracking-tight">{rubrik}</h1>
		<Button type="submit" disabled={sparar || !pnrOk}>
			<IconDeviceFloppy size={15} />
			{sparar ? 'Sparar…' : spara}
		</Button>
	</div>

	{#if fel}
		<div
			class="mb-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
		>
			<IconAlertTriangle size={15} class="mt-0.5 shrink-0" />
			<span>{fel}</span>
		</div>
	{/if}

	<div class="flex flex-col gap-6">
		<section class="grid gap-3">
			<h2 class="text-sm font-medium">Person</h2>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label for="fornamn" class="text-xs">Förnamn</Label>
					<Input id="fornamn" bind:value={a.fornamn} required />
				</div>
				<div class="grid gap-1.5">
					<Label for="efternamn" class="text-xs">Efternamn</Label>
					<Input id="efternamn" bind:value={a.efternamn} required />
				</div>
			</div>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label for="pnr" class="text-xs">Personnummer</Label>
					<Input
						id="pnr"
						bind:value={a.personnummer}
						placeholder="ÅÅÅÅMMDD-NNNN"
						class="tabular-nums {pnrKlart && !pnrOk ? 'border-destructive' : ''}"
					/>
					{#if pnrKlart && !pnrOk}
						<p class="text-xs text-destructive">Kontrollsiffran stämmer inte.</p>
					{:else}
						<p class="text-xs text-muted-foreground">Visas på lönespecifikationen.</p>
					{/if}
				</div>
				<div class="grid gap-1.5">
					<Label for="anstnr" class="text-xs">Anställningsnummer</Label>
					<Input id="anstnr" bind:value={a.anstallningsnummer} required />
				</div>
			</div>
			<div class="grid gap-1.5">
				<Label for="gata" class="text-xs">Adress</Label>
				<Input id="gata" bind:value={a.adress.gata} />
			</div>
			<div class="grid grid-cols-[120px_1fr] gap-3">
				<div class="grid gap-1.5">
					<Label for="postnr" class="text-xs">Postnummer</Label>
					<Input id="postnr" bind:value={a.adress.postnummer} placeholder="111 51" class="tabular-nums" />
				</div>
				<div class="grid gap-1.5">
					<Label for="ort" class="text-xs">Ort</Label>
					<Input id="ort" bind:value={a.adress.ort} />
				</div>
			</div>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label for="epost" class="text-xs">E-post</Label>
					<Input
						id="epost"
						type="email"
						value={a.epost ?? ''}
						oninput={(e) => (a.epost = e.currentTarget.value || null)}
					/>
				</div>
				<div class="grid gap-1.5">
					<Label for="befattning" class="text-xs">Befattning</Label>
					<Input
						id="befattning"
						value={a.befattning ?? ''}
						oninput={(e) => (a.befattning = e.currentTarget.value || null)}
					/>
				</div>
			</div>
		</section>

		<Separator />

		<section class="grid gap-3">
			<h2 class="text-sm font-medium">Anställning och lön</h2>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label for="anstdatum" class="text-xs">Anställd från</Label>
					<Input id="anstdatum" type="date" bind:value={a.anstallningsdatum} class="tabular-nums" />
				</div>
				<div class="grid gap-1.5">
					<Label for="slutdatum" class="text-xs">Slutdatum</Label>
					<Input
						id="slutdatum"
						type="date"
						value={a.slutdatum ?? ''}
						oninput={(e) => (a.slutdatum = e.currentTarget.value || null)}
						class="tabular-nums"
					/>
				</div>
			</div>

			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label class="text-xs">Löneform</Label>
					<select
						bind:value={a.lon.typ}
						class="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
					>
						<option value="manadslon">Månadslön</option>
						<option value="timlon">Timlön</option>
					</select>
				</div>
				<div class="grid gap-1.5">
					<Label class="text-xs">
						{a.lon.typ === 'manadslon' ? 'Månadslön' : 'Timlön'}
					</Label>
					{#if a.lon.typ === 'manadslon'}
						<KronorInput bind:value={a.lon.manadslonOre} />
					{:else}
						<KronorInput bind:value={a.lon.timlonOre} />
					{/if}
				</div>
			</div>

			<div class="grid grid-cols-3 gap-3">
				<div class="grid gap-1.5">
					<Label for="grad" class="text-xs">Sysselsättningsgrad (%)</Label>
					<Input
						id="grad"
						type="number"
						min="0"
						max="100"
						bind:value={a.lon.sysselsattningsgrad}
						class="tabular-nums"
					/>
				</div>
				<div class="grid gap-1.5">
					<Label for="timmar" class="text-xs">Timmar/vecka</Label>
					<Input
						id="timmar"
						type="number"
						min="1"
						bind:value={a.lon.arbetstidPerVeckaTimmar}
						class="tabular-nums"
					/>
				</div>
				<div class="grid gap-1.5">
					<Label for="dagar" class="text-xs">Arbetsdagar/vecka</Label>
					<Input
						id="dagar"
						type="number"
						min="1"
						max="7"
						bind:value={a.lon.arbetsdagarPerVecka}
						class="tabular-nums"
					/>
				</div>
			</div>
			<p class="text-xs text-muted-foreground">
				Arbetsdagar per vecka styr karensavdraget — 20 % av en genomsnittlig veckas sjuklön.
			</p>
		</section>

		<Separator />

		<section class="grid gap-3">
			<h2 class="text-sm font-medium">Skatt</h2>
			<div class="grid grid-cols-3 gap-3">
				<div class="grid gap-1.5">
					<Label for="tabell" class="text-xs">Skattetabell (29–42)</Label>
					<Input
						id="tabell"
						type="number"
						min="29"
						max="42"
						value={a.skatt.tabell ?? ''}
						oninput={(e) => (a.skatt.tabell = talFalt(e.currentTarget.value))}
						class="tabular-nums"
					/>
				</div>
				<div class="grid gap-1.5">
					<Label class="text-xs">Kolumn</Label>
					<select
						bind:value={a.skatt.kolumn}
						class="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
					>
						<option value={1}>1 — lön, under 66 år</option>
						<option value={2}>2 — pension, 66+</option>
						<option value={3}>3 — lön, 66+</option>
						<option value={4}>4 — sjuk-/aktivitetsersättning</option>
						<option value={5}>5 — övrig pensionsgrundande</option>
						<option value={6}>6 — pension, under 66 år</option>
					</select>
				</div>
				<div class="grid gap-1.5">
					<Label for="jamk" class="text-xs">Jämkning (%)</Label>
					<Input
						id="jamk"
						type="number"
						min="0"
						max="100"
						value={a.skatt.jamkningProcent ?? ''}
						oninput={(e) => (a.skatt.jamkningProcent = talFalt(e.currentTarget.value))}
						class="tabular-nums"
					/>
				</div>
			</div>
			<p class="text-xs text-muted-foreground">
				Tabellnumret står på skattsedeln. Härled det aldrig ur kommunen — det missar
				församlings- och trossamfundsavgift. Jämkning ersätter tabellen helt.
			</p>
		</section>

		<Separator />

		<section class="grid gap-3">
			<h2 class="text-sm font-medium">Semester</h2>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label for="semdagar" class="text-xs">Dagar per år</Label>
					<Input id="semdagar" type="number" min="0" bind:value={a.semester.dagarPerAr} class="tabular-nums" />
				</div>
				<div class="grid gap-1.5">
					<Label class="text-xs">Regel</Label>
					<select
						bind:value={a.semester.regel}
						class="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
					>
						<option value="sammalone">Sammalöneregeln (16 a §)</option>
						<option value="procent">Procentregeln (16 b §)</option>
					</select>
				</div>
			</div>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label for="tillagg" class="text-xs">Semestertillägg (%)</Label>
					<Input
						id="tillagg"
						type="number"
						step="0.01"
						placeholder="0,43 enligt lag"
						value={a.semester.semestertillaggProcentOverride ?? ''}
						oninput={(e) => (a.semester.semestertillaggProcentOverride = talFalt(e.currentTarget.value))}
						class="tabular-nums"
					/>
				</div>
				<div class="grid gap-1.5">
					<Label for="rorlig" class="text-xs">Rörlig semesterlön (%)</Label>
					<Input
						id="rorlig"
						type="number"
						step="0.1"
						placeholder="12 enligt lag"
						value={a.semester.rorligSemesterlonProcentOverride ?? ''}
						oninput={(e) => (a.semester.rorligSemesterlonProcentOverride = talFalt(e.currentTarget.value))}
						class="tabular-nums"
					/>
				</div>
			</div>
			<p class="text-xs text-muted-foreground">
				Tomt = lagens nivåer. Fyll i bara om kollektivavtalet höjer dem — vanliga påslag är
				0,8 % respektive 13 %.
			</p>
		</section>

		<Separator />

		<section class="grid gap-3">
			<h2 class="text-sm font-medium">Ingående semestersaldo</h2>
			<p class="text-xs text-muted-foreground">
				Vad som gällde när systemet tog över. Utan detta blir saldot fel för alla som anställdes
				före första lönekörningen här.
			</p>
			{#if a.ingaendeBalanser.semester}
				<div class="grid grid-cols-3 gap-3">
					<div class="grid gap-1.5">
						<Label for="betalda" class="text-xs">Betalda dagar</Label>
						<Input
							id="betalda"
							type="number"
							step="0.5"
							bind:value={a.ingaendeBalanser.semester.betaldaDagar}
							class="tabular-nums"
						/>
					</div>
					<div class="grid gap-1.5">
						<Label for="obetalda" class="text-xs">Obetalda dagar</Label>
						<Input
							id="obetalda"
							type="number"
							step="0.5"
							bind:value={a.ingaendeBalanser.semester.obetaldaDagar}
							class="tabular-nums"
						/>
					</div>
					<div class="grid gap-1.5">
						<Label for="semar" class="text-xs">Semesterår</Label>
						<Input
							id="semar"
							bind:value={a.ingaendeBalanser.semester.semesterar}
							placeholder="2025/2026"
							class="tabular-nums"
						/>
					</div>
				</div>
			{:else}
				<Button
					variant="secondary"
					size="sm"
					class="w-fit"
					onclick={() =>
						(a.ingaendeBalanser.semester = {
							semesterar: '2025/2026',
							betaldaDagar: 25,
							obetaldaDagar: 0,
							forskottsDagar: 0,
							sparade: [],
							semesterlonegrundandeRorligOre: 0
						})}
				>
					Lägg till ingående saldo
				</Button>
			{/if}
		</section>

		<Separator />

		<section class="grid gap-3">
			<h2 class="text-sm font-medium">Bankkonto</h2>
			{#if a.bank}
				<div class="grid grid-cols-[120px_1fr] gap-3">
					<div class="grid gap-1.5">
						<Label for="clearing" class="text-xs">Clearing</Label>
						<Input id="clearing" bind:value={a.bank.clearing} class="tabular-nums" />
					</div>
					<div class="grid gap-1.5">
						<Label for="konto" class="text-xs">Kontonummer</Label>
						<Input id="konto" bind:value={a.bank.konto} class="tabular-nums" />
					</div>
				</div>
			{:else}
				<Button
					variant="secondary"
					size="sm"
					class="w-fit"
					onclick={() => (a.bank = { clearing: '', konto: '' })}
				>
					Lägg till bankkonto
				</Button>
			{/if}
		</section>
	</div>
</form>
