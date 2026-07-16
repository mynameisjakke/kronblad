<script lang="ts">
	/**
	 * Löneartsplanen. Kraftanvändarskärm: flaggorna här styr hela skattelogiken, och en felsatt
	 * flagga ger fel lön. Därför är varje kolumn förklarad, inte bara namngiven.
	 */
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { GRUPPRUBRIK, type Loneart, type LoneartGrupp } from '$lib/schema/loneart';
	import { formateraOre } from '$lib/domain/format';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import IconDeviceFloppy from '@tabler/icons-svelte/icons/device-floppy';
	import IconAlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';

	let { data, form } = $props();

	let lonearter = $state<Loneart[]>(untrack(() => structuredClone(data.lonearter)));

	const grupper = $derived.by(() => {
		const m = new Map<LoneartGrupp, Loneart[]>();
		for (const l of lonearter) {
			const lista = m.get(l.grupp);
			if (lista) lista.push(l);
			else m.set(l.grupp, [l]);
		}
		return [...m.entries()];
	});

	const FLAGGOR = [
		{ nyckel: 'kontantunderlag', rubrik: 'Kontant', hjalp: 'Ökar det kontanta skatteunderlaget. Får vara negativt.' },
		{ nyckel: 'formansunderlag', rubrik: 'Förmån', hjalp: 'Läggs till skatteunderlaget och dras av igen före utbetalning.' },
		{ nyckel: 'reducerarFormansvarde', rubrik: 'Nettoavdrag', hjalp: 'Minskar förmånsvärdet krona för krona.' },
		{ nyckel: 'engangsskatt', rubrik: 'Engångs', hjalp: 'Beskattas separat och hålls utanför tabelluppslaget.' },
		{ nyckel: 'nettoutbetalning', rubrik: 'Netto', hjalp: 'Påverkar utbetalningen utan att röra något skatteunderlag.' }
	] as const;
</script>

<svelte:head><title>Lönearter · Lönespecifikation</title></svelte:head>

<main class="mx-auto max-w-[1400px] px-6 py-8">
	<div class="mb-2 flex items-center justify-between gap-4">
		<h1 class="text-xl font-semibold tracking-tight">Lönearter</h1>
		<form method="POST" use:enhance>
			<input type="hidden" name="lonearter" value={JSON.stringify(lonearter)} />
			<Button type="submit"><IconDeviceFloppy size={15} /> Spara</Button>
		</form>
	</div>
	<p class="mb-6 max-w-3xl text-sm text-muted-foreground">
		Flaggorna här styr hela skattelogiken — motorn läser dem och innehåller ingen inbyggd
		kunskap om enskilda lönearter. En felsatt flagga ger fel lön.
	</p>

	{#if form?.fel}
		<div
			class="mb-4 flex items-start gap-2 whitespace-pre-line rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
		>
			<IconAlertTriangle size={15} class="mt-0.5 shrink-0" />
			<span>{form.fel}</span>
		</div>
	{:else if form?.sparad}
		<p class="mb-4 text-sm text-primary">Sparad.</p>
	{/if}

	<div class="flex flex-col gap-6">
		{#each grupper as [grupp, lista] (grupp)}
			<section>
				<h2 class="mb-2 text-sm font-medium">
					{GRUPPRUBRIK[grupp]}
					<span class="ml-1 text-xs font-normal text-muted-foreground">{lista.length} st</span>
				</h2>
				<div class="overflow-x-auto rounded-lg border border-border">
					<table class="w-full text-sm">
						<thead class="bg-muted/50 text-xs text-muted-foreground">
							<tr>
								<th class="p-2 text-left font-medium">Kod</th>
								<th class="p-2 text-left font-medium">Benämning</th>
								<th class="p-2 text-right font-medium">À-pris</th>
								{#each FLAGGOR as f (f.nyckel)}
									<th class="p-2 text-center font-medium" title={f.hjalp}>{f.rubrik}</th>
								{/each}
								<th class="p-2 text-center font-medium" title="Schablonbelopp som delas i skattefri och skattepliktig del.">Schablon</th>
								<th class="p-2 text-center font-medium" title="Raden vecklar ut sig till flera rader.">Makro</th>
								<th class="p-2 text-center font-medium" title="Räknas in i semesterlöneunderlaget.">Sem.</th>
								<th class="p-2 text-center font-medium">Aktiv</th>
							</tr>
						</thead>
						<tbody>
							{#each lista as l (l.kod)}
								<tr class="border-t border-border">
									<td class="p-2 tabular-nums text-muted-foreground">{l.kod}</td>
									<td class="p-2">
										<input
											bind:value={l.benamning}
											class="w-full rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-input focus:border-ring focus:outline-none"
										/>
									</td>
									<td class="p-2 text-right tabular-nums text-muted-foreground">
										{l.standardAPrisOre === null ? '—' : formateraOre(l.standardAPrisOre)}
									</td>
									{#each FLAGGOR as f (f.nyckel)}
										<td class="p-2 text-center">
											<input type="checkbox" bind:checked={l.effekt[f.nyckel]} class="accent-primary" />
										</td>
									{/each}
									<td class="p-2 text-center text-xs text-muted-foreground">
										{l.effekt.schablon ?? '—'}
									</td>
									<td class="p-2 text-center">
										{#if l.makro}
											<Badge variant="secondary" class="font-normal">{l.makro}</Badge>
										{:else}
											<span class="text-xs text-muted-foreground">—</span>
										{/if}
									</td>
									<td class="p-2 text-center">
										<input
											type="checkbox"
											bind:checked={l.semesterpaverkan.semestergrundande}
											class="accent-primary"
										/>
									</td>
									<td class="p-2 text-center">
										<input type="checkbox" bind:checked={l.aktiv} class="accent-primary" />
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{/each}
	</div>
</main>
