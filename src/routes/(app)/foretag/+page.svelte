<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { Foretag } from '$lib/schema/foretag';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Separator } from '$lib/components/ui/separator';
	import IconDeviceFloppy from '@tabler/icons-svelte/icons/device-floppy';
	import IconUpload from '@tabler/icons-svelte/icons/upload';
	import IconTrash from '@tabler/icons-svelte/icons/trash';
	import IconAlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';

	let { data, form } = $props();

	let f = $state<Foretag>(untrack(() => structuredClone(data.foretag)));

	// Ny URL efter uppladdning så att webbläsaren inte visar den gamla logotypen.
	let logoVersion = $state(0);
	$effect(() => {
		if (form?.sparad) logoVersion++;
	});
</script>

<svelte:head><title>Företag · Lönespecifikation</title></svelte:head>

<main class="mx-auto max-w-3xl px-6 py-8">
	<h1 class="mb-6 text-xl font-semibold tracking-tight">Företag</h1>

	{#if form?.fel}
		<div
			class="mb-4 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
		>
			<IconAlertTriangle size={15} class="mt-0.5 shrink-0" />
			<span>{form.fel}</span>
		</div>
	{:else if form?.sparad}
		<p class="mb-4 text-sm text-primary">Sparad.</p>
	{/if}

	<form method="POST" action="?/spara" use:enhance class="flex flex-col gap-6">
		<input type="hidden" name="foretag" value={JSON.stringify(f)} />

		<section class="grid gap-3">
			<h2 class="text-sm font-medium">Uppgifter</h2>
			<div class="grid grid-cols-[1fr_180px] gap-3">
				<div class="grid gap-1.5">
					<Label for="namn" class="text-xs">Företagsnamn</Label>
					<Input id="namn" bind:value={f.namn} required />
				</div>
				<div class="grid gap-1.5">
					<Label for="orgnr" class="text-xs">Organisationsnummer</Label>
					<Input id="orgnr" bind:value={f.organisationsnummer} placeholder="556677-8899" class="tabular-nums" />
				</div>
			</div>
			<p class="text-xs text-muted-foreground">
				Org.nr står på specifikationen — det är så den anställda kan se vem som betalat ut lönen.
			</p>

			<div class="grid gap-1.5">
				<Label for="gata" class="text-xs">Adress</Label>
				<Input id="gata" bind:value={f.adress.gata} />
			</div>
			<div class="grid grid-cols-[120px_1fr] gap-3">
				<div class="grid gap-1.5">
					<Label for="postnr" class="text-xs">Postnummer</Label>
					<Input id="postnr" bind:value={f.adress.postnummer} placeholder="111 51" class="tabular-nums" />
				</div>
				<div class="grid gap-1.5">
					<Label for="ort" class="text-xs">Ort</Label>
					<Input id="ort" bind:value={f.adress.ort} />
				</div>
			</div>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-1.5">
					<Label for="epost" class="text-xs">E-post</Label>
					<Input
						id="epost"
						type="email"
						value={f.kontakt.epost ?? ''}
						oninput={(e) => (f.kontakt.epost = e.currentTarget.value || null)}
					/>
				</div>
				<div class="grid gap-1.5">
					<Label for="tel" class="text-xs">Telefon</Label>
					<Input
						id="tel"
						value={f.kontakt.telefon ?? ''}
						oninput={(e) => (f.kontakt.telefon = e.currentTarget.value || null)}
					/>
				</div>
			</div>
		</section>

		<Separator />

		<section class="grid gap-3">
			<h2 class="text-sm font-medium">Utseende</h2>
			<div class="grid gap-1.5">
				<Label for="accent" class="text-xs">Accentfärg</Label>
				<div class="flex items-center gap-3">
					<input
						id="accent"
						type="color"
						bind:value={f.branding.accentFarg}
						class="h-9 w-14 cursor-pointer rounded-md border border-input bg-transparent"
					/>
					<Input bind:value={f.branding.accentFarg} class="w-32 tabular-nums" />
					<span class="text-xs text-muted-foreground">
						Färgar företagsnamn, linjer, rubriker och summan på specifikationen.
					</span>
				</div>
			</div>

			<label class="flex items-center gap-2 text-sm">
				<input type="checkbox" bind:checked={f.visaArbetsgivarkostnad} class="accent-primary" />
				Visa arbetsgivarkostnad på specifikationen
			</label>
			<p class="text-xs text-muted-foreground">
				Arbetsgivaravgifter dras aldrig från den anställda. Srf utesluter dem ur standarden —
				total kostnad rymmer även pension och försäkring som inte går att räkna fram enkelt.
			</p>
		</section>

		<div>
			<Button type="submit"><IconDeviceFloppy size={15} /> Spara</Button>
		</div>
	</form>

	<Separator class="my-6" />

	<section class="grid gap-3">
		<h2 class="text-sm font-medium">Logotyp</h2>

		{#if data.foretag.branding.logoFil}
			<div class="flex items-center gap-4">
				<div class="rounded-lg border border-border bg-white p-3">
					<img
						src="/assets/{data.foretag.branding.logoFil}?v={logoVersion}"
						alt="Logotyp"
						class="max-h-14 max-w-[200px]"
					/>
				</div>
				<form method="POST" action="?/taBortLogotyp" use:enhance>
					<Button type="submit" variant="ghost" size="sm" class="text-muted-foreground hover:text-destructive">
						<IconTrash size={14} /> Ta bort
					</Button>
				</form>
			</div>
			<p class="text-xs text-muted-foreground">
				Visas mot vitt på specifikationen — testa att den håller.
			</p>
		{/if}

		<form method="POST" action="?/logotyp" enctype="multipart/form-data" use:enhance class="flex items-end gap-3">
			<div class="grid gap-1.5">
				<Label for="logo" class="text-xs">Ladda upp</Label>
				<Input
					id="logo"
					name="logo"
					type="file"
					accept="image/png,image/jpeg,image/svg+xml,image/webp"
					class="w-80"
				/>
			</div>
			<Button type="submit" variant="secondary"><IconUpload size={15} /> Ladda upp</Button>
		</form>
		<p class="text-xs text-muted-foreground">PNG, JPEG, SVG eller WebP. Högst 2 MB.</p>
	</section>
</main>
