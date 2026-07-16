<script lang="ts">
	/**
	 * Belopp matas in i kronor och lagras i öre.
	 *
	 * Texten normaliseras först när fältet lämnas, så att man kan skriva klart i lugn och ro utan
	 * att fältet formaterar om under fingrarna. Tolkningen sitter i `domain/tolka.ts` och är testad.
	 */
	import { formateraOre } from '$lib/domain/format';
	import { tolkaKronor } from '$lib/domain/tolka';
	import type { Ore } from '$lib/domain/money';
	import { cn } from '$lib/utils';

	let {
		value = $bindable(),
		placeholder = '0,00',
		class: klass = '',
		...rest
	}: {
		value: Ore | null;
		placeholder?: string;
		class?: string;
		[key: string]: unknown;
	} = $props();

	let text = $state(value === null ? '' : formateraOre(value));
	let fokus = $state(false);

	// Följ med när värdet ändras utifrån — men skriv aldrig över det någon just skriver.
	$effect(() => {
		if (!fokus) text = value === null ? '' : formateraOre(value);
	});
</script>

<input
	type="text"
	inputmode="decimal"
	bind:value={text}
	oninput={() => (value = tolkaKronor(text))}
	onfocus={() => (fokus = true)}
	onblur={() => {
		fokus = false;
		text = value === null ? '' : formateraOre(value);
	}}
	{placeholder}
	class={cn(
		'h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-right text-sm tabular-nums shadow-xs transition-[color,box-shadow] outline-none',
		'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50',
		'placeholder:text-muted-foreground',
		klass
	)}
	{...rest}
/>
