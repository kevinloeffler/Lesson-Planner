<script lang="ts">
	import { getLesson } from '#lib/lesson/store.svelte.ts';
	import { BLOCK_COLORS } from '#lib/lesson/defaults.ts';
	import type { BlockKind } from '#lib/lesson/types.ts';
	import { rangeLabel } from './time.ts';

	let {
		blockId,
		startOffset,
		onclose,
		ondelete
	}: { blockId: string; startOffset: number; onclose: () => void; ondelete: (id: string) => void } = $props();

	const store = getLesson();
	const block = $derived(store.data.timeline.blocks.find((b) => b.id === blockId));
	const mainTopics = $derived(store.data.selection.mainTopics);
	const startTime = $derived((store.data.timeline as { startTime?: string }).startTime ?? '');

	const KINDS: { v: BlockKind; label: string }[] = [
		{ v: 'start', label: 'Einstieg' },
		{ v: 'main', label: 'Hauptteil' },
		{ v: 'break', label: 'Pause' },
		{ v: 'end', label: 'Abschluss' }
	];
	const EXTRA_COLORS = ['#e4e9ee', '#ffd8b0'];

	function toggleSub(id: string, mainId: string) {
		if (!block) return;
		const i = block.subtopicIds.indexOf(id);
		if (i >= 0) block.subtopicIds.splice(i, 1);
		else {
			block.subtopicIds.push(id);
			block.mainTopicId ??= mainId;
		}
	}
	const setMinutes = (m: number) => {
		if (block) block.minutes = Math.max(1, Math.min(240, Math.round(m) || 1));
	};
</script>

{#if block}
	<section
		class="inspector mt-6 rounded-md border-[1.5px] border-ink bg-white p-5 shadow-[3px_3px_0_var(--color-ink)]"
		aria-label="Block bearbeiten"
		style:--bc={block.color}
	>
		<div class="flex flex-wrap items-start gap-4">
			<div class="min-w-[220px] flex-1">
				<label class="label" for="blk-title">Titel</label>
				<input id="blk-title" class="field hand text-xl font-bold" bind:value={block.title} placeholder="Was passiert in diesem Abschnitt?" />
				<p class="mt-1 text-xs text-ink-faint">
					{rangeLabel(startTime, startOffset, startOffset + block.minutes)}
				</p>
			</div>

			<div>
				<span class="label">Dauer</span>
				<div class="flex items-center gap-1">
					<button class="btn size-9 justify-center p-0" aria-label="Eine Minute weniger" onclick={() => setMinutes(block.minutes - 1)}>−</button>
					<input
						type="number"
						min="1"
						max="240"
						class="field w-16 text-center"
						aria-label="Minuten"
						value={block.minutes}
						oninput={(e) => setMinutes(+e.currentTarget.value)}
					/>
					<button class="btn size-9 justify-center p-0" aria-label="Eine Minute mehr" onclick={() => setMinutes(block.minutes + 1)}>+</button>
					<span class="ml-1 text-sm text-ink-soft">Min.</span>
				</div>
			</div>

			<div class="ml-auto flex gap-1">
				<button class="btn btn-ghost px-3 py-1 text-sm" style="color: var(--color-s6)" onclick={() => ondelete(block.id)}>Block entfernen</button>
				<button class="btn btn-ghost px-3 py-1 text-sm" onclick={onclose}>Schliessen</button>
			</div>
		</div>

		<div class="mt-4 flex flex-wrap gap-6">
			<div>
				<span class="label">Art</span>
				<div class="flex gap-1">
					{#each KINDS as k (k.v)}
						<button
							class="rounded-full border-[1.5px] px-3 py-0.5 text-sm"
							class:border-ink={block.kind === k.v}
							class:bg-ink={block.kind === k.v}
							class:text-white={block.kind === k.v}
							class:border-line={block.kind !== k.v}
							aria-pressed={block.kind === k.v}
							onclick={() => (block.kind = k.v)}>{k.label}</button
						>
					{/each}
				</div>
			</div>
			<div>
				<span class="label">Farbe</span>
				<div class="flex gap-1.5">
					{#each [...BLOCK_COLORS, ...EXTRA_COLORS] as c (c)}
						<button
							class="swatch size-7 rounded-full border-[1.5px]"
							class:selected={block.color === c}
							style:background={c}
							aria-label="Farbe {c}"
							aria-pressed={block.color === c}
							onclick={() => (block.color = c)}
						></button>
					{/each}
				</div>
			</div>
		</div>

		{#if mainTopics.length}
			<div class="mt-4">
				<span class="label">Unterthemen in diesem Block</span>
				<div class="space-y-1.5">
					{#each mainTopics as mt (mt.id)}
						<div class="flex flex-wrap items-center gap-1.5">
							<span class="hand mr-1 text-sm font-bold text-ink-soft">{mt.title}:</span>
							{#each mt.subtopics as s (s.id)}
								{@const on = block.subtopicIds.includes(s.id)}
								<button
									class="rounded-full border-[1.5px] px-2.5 py-0.5 text-sm"
									class:on
									class:border-line={!on}
									aria-pressed={on}
									onclick={() => toggleSub(s.id, mt.id)}>{on ? '✓ ' : ''}{s.text}</button
								>
							{/each}
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<div class="mt-4">
			<label class="label" for="blk-note">Notiz</label>
			<textarea id="blk-note" class="field" rows="2" bind:value={block.note} placeholder="Methode, Material, Fragen an die Klasse …"></textarea>
		</div>
	</section>
{/if}

<style>
	.inspector {
		border-top: 8px solid var(--bc);
	}
	.swatch {
		border-color: rgb(29 42 53 / 0.25);
	}
	.swatch.selected {
		border-color: var(--color-ink);
		box-shadow: 0 0 0 2px white, 0 0 0 4px var(--color-ink);
	}
	button.on {
		background: color-mix(in srgb, var(--bc) 45%, white);
		border-color: var(--color-ink);
	}
</style>
