<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import Credit from '#lib/components/landing/Credit.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Lektionsplanung in 6 Schritten</title>
</svelte:head>

{@render children()}

<footer class="no-print border-t border-line bg-white px-4 py-3 text-center text-xs text-ink-faint">
	<Credit />
</footer>
