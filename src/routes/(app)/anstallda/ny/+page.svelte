<script lang="ts">
	import AnstalldFormular from '$lib/components/editor/AnstalldFormular.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>Ny anställd · Lönespecifikation</title></svelte:head>

<AnstalldFormular
	anstalld={form?.anstalld ?? data.anstalld}
	rubrik="Ny anställd"
	spara="Skapa anställd"
	fel={form?.fel ?? null}
/>
