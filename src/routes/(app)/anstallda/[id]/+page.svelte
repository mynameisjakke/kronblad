<script lang="ts">
	import AnstalldFormular from '$lib/components/editor/AnstalldFormular.svelte';
	import { heltNamn } from '$lib/schema/anstalld';

	let { data, form } = $props();
</script>

<svelte:head><title>{heltNamn(data.anstalld)} · Anställd</title></svelte:head>

{#if form?.sparad}
	<p class="mx-auto max-w-3xl px-6 pt-6 text-sm text-primary">Sparad.</p>
{/if}

<AnstalldFormular
	anstalld={form?.anstalld ?? data.anstalld}
	rubrik={heltNamn(data.anstalld)}
	fel={form?.fel ?? null}
/>
