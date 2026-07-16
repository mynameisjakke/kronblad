<script lang="ts">
	/**
	 * Appens ram. Bor i `(app)`-gruppen så att utskriftsvyn aldrig går igenom den — den gömmer sig
	 * inte med utskrifts-CSS, den renderas helt enkelt inte där.
	 */
	import { page } from '$app/state';
	import IconFileInvoice from '@tabler/icons-svelte/icons/file-invoice';
	import IconUsers from '@tabler/icons-svelte/icons/users';
	import IconBuilding from '@tabler/icons-svelte/icons/building';
	import IconListDetails from '@tabler/icons-svelte/icons/list-details';

	let { children } = $props();

	const lankar = [
		{ href: '/', text: 'Anställda', ikon: IconUsers },
		{ href: '/foretag', text: 'Företag', ikon: IconBuilding },
		{ href: '/lonearter', text: 'Lönearter', ikon: IconListDetails }
	];

	const aktiv = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
</script>

<div class="min-h-screen bg-background text-foreground">
	<header class="border-b border-border">
		<div class="mx-auto flex h-14 max-w-[1600px] items-center gap-6 px-6">
			<a href="/" class="flex items-center gap-2 font-semibold tracking-tight">
				<IconFileInvoice size={18} class="text-primary" />
				Lönespecifikation
			</a>
			<nav class="flex items-center gap-1 text-sm">
				{#each lankar as l (l.href)}
					{@const Ikon = l.ikon}
					<a
						href={l.href}
						class="rounded-md px-3 py-1.5 transition-colors hover:bg-accent hover:text-foreground
							{aktiv(l.href) ? 'bg-accent text-foreground' : 'text-muted-foreground'}"
					>
						<span class="flex items-center gap-1.5"><Ikon size={15} /> {l.text}</span>
					</a>
				{/each}
			</nav>
		</div>
	</header>

	{@render children()}
</div>
