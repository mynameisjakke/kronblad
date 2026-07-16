<script lang="ts">
	/**
	 * Utskriftsvyns layout: renderar sitt innehåll och ingenting annat.
	 *
	 * Appens ram göms genom att inte renderas — inte med `@media print { display: none }`. Att
	 * gömma en `position: fixed`-sidebar med utskrifts-CSS är hur man hamnar i att felsöka varför
	 * det läcker fyra millimeter marginal på sida två. Rotlayouten håller därför bara i CSS:en;
	 * all navigation bor i `(app)`-gruppen, som utskriftsvyn aldrig går igenom.
	 */
	let { children } = $props();
</script>

{@render children()}
