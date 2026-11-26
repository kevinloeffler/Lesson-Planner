<script lang="ts">
	import { scale } from 'svelte/transition';
	import { backOut } from 'svelte/easing';
	import { getLesson } from '#lib/lesson/store.svelte.ts';

	const store = getLesson();
	const review = $derived(store.data.review);

	const CRITERIA = [
		{
			key: 'correctness',
			title: 'Fachliche Richtigkeit',
			question: 'Stimmen Inhalte, Begriffe und Beispiele? Hast du unsichere Punkte nachgeprüft?'
		},
		{
			key: 'didactics',
			title: 'Didaktische Angemessenheit',
			question: 'Passen Grobziel, Inhalt und Umfang zur Klasse, zu ihrem Vorwissen und zur verfügbaren Zeit?'
		},
		{
			key: 'methods',
			title: 'Methodische Vielfalt',
			question: 'Wechseln Sozialformen, Medien und Aktivitäten? Sind die Lernenden selbst aktiv?'
		}
	] as const;

	const allDone = $derived(CRITERIA.every((c) => review[c.key].checked));

	// Help for "Methodische Vielfalt": which social forms / media does the plan use?
	const variety = $derived.by(() => {
		const out: { label: string; values: string[] }[] = [];
		for (const col of store.data.plan.columns) {
			if (!/sozial|medi|methode/i.test(col.label)) continue;
			const values = [
				...new Set(
					store.data.plan.rows
						.flatMap((r) => (r.cells[col.id] ?? '').split(/[,;\n/]+/))
						.map((v) => v.trim())
						.filter(Boolean)
				)
			];
			out.push({ label: col.label, values });
		}
		return out;
	});
</script>

<section class="review no-print relative mt-12 rounded-md border-[1.5px] border-ink bg-white p-6 shadow-[3px_3px_0_var(--color-ink)]">
	<div class="flex items-center gap-3">
		<svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
			<circle cx="16" cy="16" r="11" fill="var(--color-s2-wash)" stroke="var(--color-s5)" stroke-width="3.5" />
			<path d="M24.5 24.5 36 36" stroke="var(--color-s5)" stroke-width="5" stroke-linecap="round" />
		</svg>
		<div>
			<h2 class="hand text-3xl leading-tight font-bold">Überprüfe deine Lektion</h2>
			<p class="text-sm text-ink-soft">anhand dieser drei Hauptkriterien.</p>
		</div>
	</div>

	<ul class="mt-5 space-y-4">
		{#each CRITERIA as c (c.key)}
			{@const item = review[c.key]}
			<li class="grid gap-x-3 sm:grid-cols-[auto_1fr]">
				<label class="flex cursor-pointer items-start gap-3 sm:contents">
					<input type="checkbox" class="sr-only" bind:checked={item.checked} />
					<span class="check" class:on={item.checked} aria-hidden="true">
						{#if item.checked}
							<svg viewBox="0 0 20 20" width="18" height="18"><path d="M4.5 10.5l3.5 3.5 7.5-8" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
						{/if}
					</span>
					<span>
						<span class="block font-bold">{c.title}</span>
						<span class="block text-sm text-ink-soft">{c.question}</span>
					</span>
				</label>
				<textarea
					class="field mt-2 text-sm sm:col-start-2"
					rows="2"
					placeholder="Notizen, offene Punkte …"
					aria-label="Notizen zu {c.title}"
					bind:value={item.note}
				></textarea>
				{#if c.key === 'methods' && variety.length}
					<div class="mt-2 text-sm text-ink-soft sm:col-start-2">
						{#each variety as v (v.label)}
							<p>
								<span class="font-semibold">{v.label}:</span>
								{#if v.values.length}
									{#each v.values as val (val)}<span class="mr-1 mb-1 inline-block rounded-full bg-s5-wash px-2 py-0.5 text-xs text-ink">{val}</span>{/each}
								{:else}
									noch nichts eingetragen
								{/if}
							</p>
						{/each}
					</div>
				{/if}
			</li>
		{/each}
	</ul>

	{#if allDone}
		<div class="stamp hand" in:scale={{ start: 1.6, duration: 380, easing: backOut }} role="status">
			Lektion überprüft
		</div>
	{/if}
</section>

<style>
	.check {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		border: 2px solid var(--color-s1);
		background: white;
		flex-shrink: 0;
		transition: background 0.15s;
	}
	.check.on {
		background: var(--color-s1);
	}
	label:focus-within .check {
		outline: 2.5px solid var(--color-s2);
		outline-offset: 2px;
	}
	.stamp {
		position: absolute;
		right: 1.5rem;
		top: 1.25rem;
		padding: 0.2rem 0.9rem;
		border: 3px solid var(--color-s1);
		border-radius: 8px;
		color: var(--color-s1);
		font-size: 1.4rem;
		font-weight: 700;
		transform: rotate(-8deg);
		background: rgb(255 255 255 / 0.85);
		pointer-events: none;
	}
</style>
