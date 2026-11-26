<script lang="ts">
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Landing from '#lib/components/landing/Landing.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Die Methode · In 6 Schritten zur Lektionsplanung</title></svelte:head>

<AppHeader user={data.user ?? undefined} />
<Landing loggedIn={!!data.user} />
