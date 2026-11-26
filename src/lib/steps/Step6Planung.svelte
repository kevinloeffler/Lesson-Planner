<script lang="ts">
	import { onMount } from 'svelte';
	import { getLesson } from '#lib/lesson/store.svelte.ts';
	import { DEFAULT_COLUMNS } from '#lib/lesson/defaults.ts';
	import PlanTable from '#lib/components/plan/PlanTable.svelte';
	import ReviewPanel from '#lib/components/plan/ReviewPanel.svelte';
	import { changeStartTime, isOutOfSync, syncFromTimeline, toMarkdown } from '#lib/components/plan/sync.ts';
	import { getStartTime, clock } from '#lib/components/timeline/time.ts';

	const store = getLesson();
	const t = $derived(store.data.topic);
	const total = $derived(store.data.timeline.blocks.reduce((s, b) => s + b.minutes, 0));
	const outOfSync = $derived(store.data.timeline.blocks.length > 0 && isOutOfSync(store.data));
	const startTime = $derived(getStartTime(store.data));

	onMount(() => {
		// First visit: transfer the timeline automatically.
		if (store.data.plan.rows.length === 0 && store.data.timeline.blocks.length > 0) {
			syncFromTimeline(store.data);
		}
	});

	let justSynced = $state(false);
	function sync() {
		syncFromTimeline(store.data);
		justSynced = true;
		setTimeout(() => (justSynced = false), 1600);
	}

	let confirmReset = $state(false);
	function resetColumns() {
		if (!confirmReset) {
			confirmReset = true;
			return;
		}
		store.data.plan.columns = DEFAULT_COLUMNS();
		syncFromTimeline(store.data);
		confirmReset = false;
	}

	let copied = $state<'ok' | 'fail' | null>(null);
	async function copyMarkdown() {
		try {
			await navigator.clipboard.writeText(toMarkdown(store.data));
			copied = 'ok';
		} catch {
			copied = 'fail';
		}
		setTimeout(() => (copied = null), 2000);
	}

	const fmtDate = (iso: string) => {
		if (!iso) return '';
		const d = new Date(iso + 'T00:00:00');
		return isNaN(+d) ? iso : new Intl.DateTimeFormat('de-CH', { dateStyle: 'long' }).format(d);
	};

	function fitGoal(el: HTMLTextAreaElement, _v: string) {
		const fit = () => {
			el.style.height = 'auto';
			el.style.height = `${el.scrollHeight + 2}px`;
		};
		fit();
		el.addEventListener('input', fit);
		return { update: fit, destroy: () => el.removeEventListener('input', fit) };
	}
</script>

<svelte:head>
	{@html '<style>@page { size: A4 landscape; margin: 12mm; }</style>'}
</svelte:head>

<div class="step6 mx-auto max-w-6xl px-4 py-8 sm:px-8">
	<!-- Toolbar -->
	<div class="no-print mb-6 flex flex-wrap items-center gap-2">
		<button class="btn" class:btn-primary={outOfSync} onclick={sync}>
			{#if outOfSync}<span class="size-2 rounded-full bg-s3"></span>{/if}
			{justSynced ? 'Übernommen' : 'Aus Zeitstrahl übernehmen'}
		</button>
		{#if outOfSync}
			<span class="text-sm text-ink-soft">Der Zeitstrahl hat sich geändert.</span>
		{/if}
		<div class="ml-auto flex flex-wrap gap-2">
			<button class="btn btn-ghost text-sm" onclick={resetColumns} onblur={() => (confirmReset = false)}>
				{confirmReset ? 'Wirklich Standardspalten?' : 'Standardspalten'}
			</button>
			<button class="btn text-sm" onclick={copyMarkdown}>
				{copied === 'ok' ? 'Kopiert' : copied === 'fail' ? 'Kopieren nicht möglich' : 'Als Markdown kopieren'}
			</button>
			<button class="btn btn-primary text-sm" onclick={() => window.print()}>Drucken / PDF</button>
		</div>
	</div>

	<!-- Sheet header, like a printed Unterrichtsplanung -->
	<header class="sheet-head mb-6">
		<h2 class="hand pen-underline inline text-3xl font-bold" style:color="var(--color-s6)">
			<span class="text-ink">Unterrichtsplanung</span>
		</h2>
		<dl class="meta mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
			<div class="lg:col-span-2">
				<dt>Thema</dt>
				<dd><input class="sheet-input hand text-xl font-bold" bind:value={store.data.topic.title} placeholder="Thema" aria-label="Thema" /></dd>
			</div>
			<div>
				<dt>Fach</dt>
				<dd><input class="sheet-input" bind:value={store.data.topic.subject} placeholder="z. B. NMG" aria-label="Fach" /></dd>
			</div>
			<div>
				<dt>Stufe / Klasse</dt>
				<dd><input class="sheet-input" bind:value={store.data.topic.level} placeholder="z. B. 5. Klasse" aria-label="Stufe oder Klasse" /></dd>
			</div>
			<div>
				<dt>Datum <span class="font-normal">/ Beginn (optional)</span></dt>
				<dd class="flex gap-2">
					<input class="sheet-input no-print min-w-0 flex-[3]" type="date" bind:value={store.data.topic.date} aria-label="Datum" />
					<input
						class="sheet-input no-print min-w-0 flex-[2]"
						type="time"
						value={startTime}
						oninput={(e) => changeStartTime(store.data, e.currentTarget.value)}
						aria-label="Beginn der Lektion (optional)"
					/>
					<span class="print-only">{fmtDate(t.date)}{#if clock(startTime, 0)}{t.date ? ', ' : ''}{clock(startTime, 0)} Uhr{/if}</span>
				</dd>
			</div>
			<div>
				<dt>Dauer</dt>
				<dd class="pt-1">
					{t.durationMin} Min.{#if clock(startTime, 0)}, {clock(startTime, 0)}–{clock(startTime, t.durationMin)}{/if}
					{#if total !== t.durationMin}
						<span class="text-sm" class:text-s6={total > t.durationMin} class:text-ink-faint={total < t.durationMin}>
							(geplant {total} Min.)
						</span>
					{/if}
				</dd>
			</div>
			<div class="sm:col-span-2">
				<dt>Grobziel</dt>
				<dd>
					<textarea
						class="sheet-input goal no-print"
						rows="1"
						bind:value={store.data.goal.text}
						use:fitGoal={store.data.goal.text}
						placeholder="Am Ende der Lektion können die Schülerinnen und Schüler …"
						aria-label="Grobziel"
					></textarea>
					<span class="print-only whitespace-pre-wrap">{store.data.goal.text}</span>
				</dd>
			</div>
		</dl>
	</header>

	{#if store.data.plan.rows.length === 0 && store.data.timeline.blocks.length === 0}
		<p class="no-print mb-4 rounded-md border border-dashed border-ink-faint bg-white/80 p-4 text-sm text-ink-soft">
			Dein Zeitstrahl ist noch leer. Plane ihn in Schritt 5 oder füge hier direkt Zeilen hinzu.
		</p>
	{/if}

	<PlanTable />

	<p class="no-print mt-2 text-xs text-ink-faint">
		Spaltentitel antippen zum Umbenennen, ziehen zum Verschieben, Rand ziehen für die Breite. Zeilen am Griff ⋮⋮ verschieben.
	</p>

	<ReviewPanel />
</div>

<style>
	.sheet-head dt {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--color-ink-soft);
	}
	.sheet-input {
		width: 100%;
		background: transparent;
		border-bottom: 1.5px solid var(--color-line);
		padding: 0.15rem 0;
		resize: none;
		overflow: hidden;
		line-height: 1.4;
	}
	.sheet-input:focus {
		outline: none;
		border-bottom-color: var(--color-s2);
	}
	.print-only {
		display: none;
	}

	@media print {
		.step6 {
			max-width: none;
			padding: 0;
		}
		.print-only {
			display: inline;
		}
		.sheet-input {
			border-bottom: none;
		}
		.sheet-head {
			margin-bottom: 4mm;
		}
		.sheet-head .meta {
			grid-template-columns: repeat(4, 1fr);
			font-size: 10pt;
		}
	}
</style>
