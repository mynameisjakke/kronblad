<script lang="ts">
	/**
	 * Appens ram. Bor i `(app)`-gruppen så att utskriftsvyn aldrig går igenom den — den gömmer sig
	 * inte med utskrifts-CSS, den renderas helt enkelt inte där.
	 */
	import { page } from '$app/state';
	import IconFileInvoice from '@tabler/icons-svelte/icons/file-invoice';
	import IconUsers from '@tabler/icons-svelte/icons/users';

	let { children } = $props();
</script>

<div class="min-h-screen bg-background text-foreground">
	<header class="border-b border-border">
		<div class="mx-auto flex h-14 max-w-[1600px] items-center gap-6 px-6">
			<a href="/" class="flex items-center gap-2 font-semibold tracking-tight">
				<IconFileInvoice size={18} class="text-primary" />
				Lönespecifikation
			</a>
			<nav class="flex items-center gap-1 text-sm">
				<a
					href="/"
					class="rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground
						{page.url.pathname === '/' ? 'bg-accent text-foreground' : ''}"
				>
					<span class="flex items-center gap-1.5"><IconUsers size={15} /> Anställda</span>
				</a>
			</nav>
		</div>
	</header>

	{@render children()}
</div>
