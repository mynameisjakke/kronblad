<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Lonespecifikation from '$lib/components/lonespec/Lonespecifikation.svelte';
	import { filnamn } from '$lib/domain/vy';

	let { data } = $props();

	const namn = $derived(filnamn(data.vy));

	onMount(() => {
		// ?auto=1 öppnar utskriftsdialogen direkt. Utan flaggan går sidan att bläddra i och
		// felsöka som vilken sida som helst.
		if (page.url.searchParams.get('auto') === '1') window.print();
	});
</script>

<svelte:head>
	<!-- Webbläsaren härleder PDF-filnamnet härifrån. Utan `.pdf` — Chrome lägger på det själv. -->
	<title>{namn}</title>
</svelte:head>

<div class="ark">
	<Lonespecifikation vy={data.vy} />
</div>

<p class="tips">
	Skriv ut med <kbd>⌘P</kbd> och välj <em>Spara som PDF</em>. Kryssa ur
	<em>Rubriker och sidfötter</em> i utskriftsdialogen — webbläsaren lägger annars på datum och
	adress överst på sidan, och det går inte att stänga av från CSS. Chrome minns valet.
</p>

<style>
	/* På skärm: lägg arket på en duk så att man ser papperets kant. I utskrift: bara arket. */
	.ark {
		display: flex;
		justify-content: center;
		padding: 8mm 0;
		background: #f4f3f1;
		min-height: 100vh;
	}
	.ark :global(.lonespec) {
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.06), 0 8px 24px rgb(0 0 0 / 0.08);
	}

	.tips {
		max-width: 210mm;
		margin: 0 auto 8mm;
		padding: 3mm 4mm;
		background: #fffbe8;
		border: 1px solid #e8dfae;
		border-radius: 4px;
		font-size: 8pt;
		color: #5b5433;
		line-height: 1.5;
	}
	kbd {
		font-family: inherit;
		font-weight: 600;
		background: #fff;
		border: 1px solid #ddd5b0;
		border-radius: 3px;
		padding: 0 3px;
	}

	@media print {
		.ark {
			display: block;
			padding: 0;
			background: none;
			min-height: 0;
		}
		.ark :global(.lonespec) {
			box-shadow: none;
		}
		.tips {
			display: none;
		}
	}
</style>
