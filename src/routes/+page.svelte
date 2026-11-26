<script lang="ts">
	import { enhance } from '$app/forms';
	import { STEPS } from '#lib/lesson/defaults.ts';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Landing from '#lib/components/landing/Landing.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const fmt = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium', timeStyle: 'short' });
	let confirmId = $state<string | null>(null);
</script>

<svelte:head>
	<title>{data.landing ? 'In 6 Schritten zur Lektionsplanung' : 'Meine Lektionen · Lektionsplanung'}</title>
</svelte:head>

{#if data.landing}
<AppHeader />
<Landing />
{:else}
<AppHeader user={data.user} />

<main class="paper min-h-[calc(100vh-57px)] px-4 py-10 sm:px-8">
	<div class="mx-auto max-w-5xl">
		<div class="mb-8 flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 class="hand text-4xl font-bold">Meine Lektionen</h1>
				<p class="text-ink-soft">Planen heisst Gestalten.</p>
			</div>
			<form method="post" action="?/create">
				<button class="btn btn-primary">+ Neue Lektion planen</button>
			</form>
		</div>

		{#if data.lessons.length === 0}
			<form method="post" action="?/create" class="max-w-md">
				<button
					class="postit hand block w-full -rotate-2 p-8 text-left text-2xl leading-snug transition-transform hover:rotate-0"
					data-color="yellow"
				>
					Noch keine Lektion.<br />Klick hier und benenne dein erstes Thema.
				</button>
			</form>
		{:else}
			<ul class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
				{#each data.lessons as l (l.id)}
					<li class="group relative rounded-md border-[1.5px] border-ink bg-white shadow-[3px_3px_0_var(--color-ink)]">
						<a href="/lektion/{l.id}" class="block p-5 pb-4">
							<h2 class="hand text-2xl leading-tight font-bold">{l.title || 'Ohne Thema'}</h2>
							<p class="mt-1 min-h-6 text-sm text-ink-soft">
								{[l.subject, l.level].filter(Boolean).join(', ')}
							</p>
							<div class="mt-4 flex items-center gap-1.5" aria-label="Schritt {l.currentStep} von 6">
								{#each STEPS as s (s.n)}
									<span
										class="h-2 flex-1 rounded-full"
										style:background={s.n <= l.currentStep ? s.color : 'var(--color-grid)'}
									></span>
								{/each}
							</div>
							<p class="mt-2 text-xs text-ink-faint">
								Schritt {l.currentStep}: {STEPS[l.currentStep - 1]?.title} · zuletzt {fmt.format(l.updatedAt)}
							</p>
						</a>
						<div class="flex justify-end gap-1 border-t border-line px-2 py-1.5">
							<form method="post" action="?/duplicate" use:enhance>
								<input type="hidden" name="id" value={l.id} />
								<button class="btn btn-ghost px-3 py-1 text-xs">Duplizieren</button>
							</form>
							{#if confirmId === l.id}
								<form method="post" action="?/delete" use:enhance={() => async ({ update }) => { confirmId = null; await update(); }}>
									<input type="hidden" name="id" value={l.id} />
									<button class="btn px-3 py-1 text-xs" style="border-color: var(--color-s6); color: var(--color-s6)">Endgültig löschen</button>
								</form>
								<button class="btn btn-ghost px-3 py-1 text-xs" onclick={() => (confirmId = null)}>Abbrechen</button>
							{:else}
								<button class="btn btn-ghost px-3 py-1 text-xs" onclick={() => (confirmId = l.id)}>Löschen</button>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</main>
{/if}
