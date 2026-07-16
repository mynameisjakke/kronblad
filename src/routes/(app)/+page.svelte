<script lang="ts">
	import { formateraPeriod } from '$lib/domain/format';
	import { heltNamn } from '$lib/schema/anstalld';
	import * as Card from '$lib/components/ui/card';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconArrowRight from '@tabler/icons-svelte/icons/arrow-right';
	import IconUserPlus from '@tabler/icons-svelte/icons/user-plus';
	import IconSettings from '@tabler/icons-svelte/icons/settings';

	let { data } = $props();
</script>

<svelte:head><title>Anställda · Lönespecifikation</title></svelte:head>

<main class="mx-auto max-w-[1600px] px-6 py-8">
	<div class="mb-6 flex items-end justify-between gap-4">
		<div>
			<h1 class="text-xl font-semibold tracking-tight">Anställda</h1>
			<p class="text-sm text-muted-foreground">
				Välj en period för att fylla i och generera en lönespecifikation.
			</p>
		</div>
		<Button href="/anstallda/ny" variant="secondary">
			<IconUserPlus size={15} />
			Ny anställd
		</Button>
	</div>

	{#if data.rader.length === 0}
		<Card.Root>
			<Card.Content class="flex flex-col items-center gap-3 py-12 text-center">
				<p class="text-sm text-muted-foreground">Inga anställda upplagda än.</p>
				<Button href="/anstallda/ny"><IconUserPlus size={15} /> Lägg till den första</Button>
			</Card.Content>
		</Card.Root>
	{/if}

	<div class="grid gap-4">
		{#each data.rader as { anstalld, perioder } (anstalld.id)}
			<Card.Root>
				<Card.Header class="flex-row items-center justify-between gap-4 space-y-0">
					<div>
						<Card.Title class="text-base">{heltNamn(anstalld)}</Card.Title>
						<Card.Description>
							Anst.nr {anstalld.anstallningsnummer}
							{#if anstalld.befattning}· {anstalld.befattning}{/if}
							{#if anstalld.skatt.tabell}· tabell {anstalld.skatt.tabell}, kolumn {anstalld.skatt.kolumn}{/if}
						</Card.Description>
					</div>
					<div class="flex shrink-0 items-center gap-2">
						<Button href="/anstallda/{anstalld.id}" variant="ghost" size="icon" class="size-8 text-muted-foreground" aria-label="Redigera {heltNamn(anstalld)}">
							<IconSettings size={15} />
						</Button>
						<Button href="/lonespec/{anstalld.id}/{data.nuPeriod}" size="sm">
							<IconPlus size={15} />
							{formateraPeriod(data.nuPeriod)}
						</Button>
					</div>
				</Card.Header>

				{#if perioder.length > 0}
					<Card.Content class="flex flex-wrap gap-2 pt-0">
						{#each perioder as period (period)}
							<a href="/lonespec/{anstalld.id}/{period}" class="group">
								<Badge
									variant="secondary"
									class="gap-1 font-normal transition-colors group-hover:bg-accent"
								>
									{formateraPeriod(period)}
									<IconArrowRight size={12} class="opacity-40" />
								</Badge>
							</a>
						{/each}
					</Card.Content>
				{/if}
			</Card.Root>
		{/each}
	</div>
</main>
