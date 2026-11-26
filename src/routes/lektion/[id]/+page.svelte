<script lang="ts">
	import { untrack } from 'svelte';
	import { STEPS } from '#lib/lesson/defaults.ts';
	import { LessonStore, setLesson } from '#lib/lesson/store.svelte.ts';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import Stepper from '#lib/components/Stepper.svelte';
	import SaveIndicator from '#lib/components/SaveIndicator.svelte';
	import Step1Thema from '#lib/steps/Step1Thema.svelte';
	import Step2Brainstorm from '#lib/steps/Step2Brainstorm.svelte';
	import Step3Selektion from '#lib/steps/Step3Selektion.svelte';
	import Step4Grobziel from '#lib/steps/Step4Grobziel.svelte';
	import Step5Zeitstrahl from '#lib/steps/Step5Zeitstrahl.svelte';
	import Step6Planung from '#lib/steps/Step6Planung.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The store is created once per lesson; navigating between lessons remounts via {#key}.
	const store = untrack(() => new LessonStore(data.id, data.lesson, data.aiReady));
	setLesson(store);

	// Autosave: serialize the whole document whenever any part of it changes.
	$effect(() => {
		store.touch(JSON.stringify(store.data));
	});

	const step = $derived(STEPS[store.data.currentStep - 1] ?? STEPS[0]);
	const next = $derived(STEPS.find((s) => s.n === step.n + 1));

	function go(n: number) {
		store.data.currentStep = Math.min(6, Math.max(1, n));
		window.scrollTo({ top: 0 });
	}

	function onbeforeunload(e: BeforeUnloadEvent) {
		if (store.pending) {
			store.save();
			e.preventDefault();
		}
	}

	function onkeydown(e: KeyboardEvent) {
		// Alt + ←/→ to move between steps without leaving the keyboard.
		if (!e.altKey) return;
		if (e.key === 'ArrowRight') go(store.data.currentStep + 1);
		if (e.key === 'ArrowLeft') go(store.data.currentStep - 1);
	}
</script>

<svelte:window {onbeforeunload} {onkeydown} />
<svelte:head>
	<title>{store.data.topic.title || 'Neue Lektion'} · Schritt {step.n} · Lektionsplanung</title>
</svelte:head>

<AppHeader user={data.user}>
	<div class="flex items-center gap-3">
		<span class="hand truncate text-lg">{store.data.topic.title || 'Neue Lektion'}</span>
		<SaveIndicator />
	</div>
</AppHeader>

<Stepper current={store.data.currentStep} onselect={go} />

<div class="editor grid min-h-[calc(100vh-57px-88px)]" style:--step={step.color}>
	<aside class="margin no-print">
		<div class="sticky top-[150px]">
			<p class="hand text-sm font-bold" style:color={step.color}>Schritt {step.n} von 6</p>
			<h1 class="hand mt-1 text-3xl leading-tight font-bold">{step.title}</h1>
			<span class="mt-1 block h-[3px] w-24 rounded-full" style:background={step.color} aria-hidden="true"></span>
			<p class="mt-4 leading-snug font-semibold">{step.lead}</p>
			<p class="mt-2 text-sm leading-snug text-ink-soft">{step.hint}</p>

			<div class="mt-8 flex gap-2">
				<button class="btn" disabled={step.n === 1} onclick={() => go(step.n - 1)}>Zurück</button>
				{#if next}
					<button class="btn btn-primary" onclick={() => go(step.n + 1)}>Weiter</button>
				{/if}
			</div>		</div>
	</aside>

	<main class="work paper min-w-0">
		{#key step.n}
			{#if step.n === 1}<Step1Thema />
			{:else if step.n === 2}<Step2Brainstorm />
			{:else if step.n === 3}<Step3Selektion />
			{:else if step.n === 4}<Step4Grobziel />
			{:else if step.n === 5}<Step5Zeitstrahl />
			{:else}<Step6Planung />
			{/if}
		{/key}
	</main>
</div>

<style>
	.editor {
		grid-template-columns: minmax(240px, 300px) 1fr;
	}
	/* The red margin line of a school notebook separates instructions from work. */
	.margin {
		padding: 2rem 1.5rem 2rem 1.75rem;
		background: var(--color-paper);
		border-right: 2px solid var(--color-margin);
		box-shadow: 4px 0 0 -2px var(--color-paper), 6px 0 0 -2px var(--color-margin);
	}
	.work {
		position: relative;
	}
	@media (max-width: 860px) {
		.editor {
			grid-template-columns: 1fr;
		}
		.margin {
			border-right: none;
			border-bottom: 2px solid var(--color-margin);
			box-shadow: none;
			padding: 1.25rem;
		}
		.margin > div {
			position: static;
		}
	}
	@media print {
		.editor {
			display: block;
		}
	}
</style>
