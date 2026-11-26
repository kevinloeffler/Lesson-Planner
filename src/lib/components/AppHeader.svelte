<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		user,
		children
	}: { user?: { name: string; email: string; isAdmin: boolean }; children?: Snippet } = $props();
</script>

<header class="no-print sticky top-0 z-40 flex h-[57px] items-center gap-4 border-b-[1.5px] border-ink bg-white px-4 sm:px-6">
	<a href="/" class="hand flex items-center gap-2 text-xl font-bold whitespace-nowrap">
		<svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true">
			<rect x="8" y="10" width="46" height="46" rx="3" fill="#fff1a8" stroke="#1d2a35" stroke-width="2.5" transform="rotate(-6 31 33)" />
			<path d="M20 30h22M20 39h16" stroke="#1d2a35" stroke-width="4" stroke-linecap="round" transform="rotate(-6 31 33)" />
		</svg>
		<span class="hidden sm:inline">Lektionsplanung</span>
	</a>
	<div class="min-w-0 flex-1">
		{@render children?.()}
	</div>
	{#if user}
		<nav class="flex items-center gap-1 text-sm">
			<a href="/" class="btn btn-ghost px-3 py-1">Lektionen</a>
			<a href="/methode" class="btn btn-ghost px-3 py-1">Methode</a>
			{#if user.isAdmin}
				<a href="/admin" class="btn btn-ghost px-3 py-1">Benutzer</a>
			{/if}
			<a href="/einstellungen" class="btn btn-ghost px-3 py-1">Einstellungen</a>
			<form method="post" action="/login?/logout">
				<button class="btn btn-ghost px-3 py-1" title="Angemeldet als {user.email}">Abmelden</button>
			</form>
		</nav>
	{:else}
		<nav class="flex items-center gap-1 text-sm">
			<a href="/methode" class="btn btn-ghost px-3 py-1">Methode</a>
			<a href="/login" class="btn btn-primary px-4 py-1">Anmelden</a>
		</nav>
	{/if}
</header>
