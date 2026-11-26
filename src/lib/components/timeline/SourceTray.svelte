<script lang="ts" module>
	export type ChipPayload =
		| { type: 'main'; mainTopicId: string }
		| { type: 'sub'; mainTopicId: string; subtopicId: string }
		| { type: 'preset'; title: string; minutes: number; kind: 'start' | 'main' | 'end' | 'break'; color: string };

	export const PRESETS: { title: string; minutes: number; kind: 'start' | 'main' | 'end' | 'break'; color: string }[] = [
		{ title: 'Einstieg', minutes: 5, kind: 'start', color: '#f4d35e' },
		{ title: 'Input', minutes: 10, kind: 'main', color: '#8ec5ea' },
		{ title: 'Übung', minutes: 10, kind: 'main', color: '#8fd19e' },
		{ title: 'Gruppenarbeit', minutes: 15, kind: 'main', color: '#7fd1c9' },
		{ title: 'Diskussion', minutes: 8, kind: 'main', color: '#f2a7a0' },
		{ title: 'Lernkontrolle', minutes: 5, kind: 'main', color: '#b9a3e3' },
		{ title: 'Pause', minutes: 5, kind: 'break', color: '#e4e9ee' },
		{ title: 'Abschluss', minutes: 5, kind: 'end', color: '#b9a3e3' }
	];
</script>

<script lang="ts">
	import { getLesson } from '#lib/lesson/store.svelte.ts';
	import { BLOCK_COLORS } from '#lib/lesson/defaults.ts';

	let {
		onpick,
		onadd
	}: {
		onpick: (p: ChipPayload, e: PointerEvent, label: string, color: string) => void;
		onadd: (p: ChipPayload) => void;
	} = $props();

	const store = getLesson();
	const mainTopics = $derived(store.data.selection.mainTopics);
	const used = $derived(
		new Set(store.data.timeline.blocks.flatMap((b) => [...b.subtopicIds, b.mainTopicId ?? '']))
	);

	const colorOf = (i: number) => BLOCK_COLORS[(i + 1) % BLOCK_COLORS.length];

	function down(e: PointerEvent, p: ChipPayload, label: string, color: string) {
		if (e.button !== 0) return;
		e.preventDefault();
		onpick(p, e, label, color);
	}
	function key(e: KeyboardEvent, p: ChipPayload) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			onadd(p);
		}
	}
</script>

<section class="tray mt-8" aria-label="Bausteine für den Zeitstrahl">
	<div class="flex flex-wrap items-baseline justify-between gap-2">
		<h2 class="hand text-2xl font-bold">Deine Themen</h2>
		<p class="text-sm text-ink-soft">Ziehe ein Post-it auf den Zeitstrahl oder tippe es an, um es vor dem Abschluss einzufügen.</p>
	</div>

	{#if mainTopics.length === 0}
		<p class="mt-3 text-sm text-ink-soft">
			In Schritt 3 hast du noch keine Hauptthemen gewählt. Du kannst trotzdem mit den Bausteinen unten planen.
		</p>
	{:else}
		<div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each mainTopics as mt, i (mt.id)}
				{@const c = colorOf(i)}
				<div class="rounded-md border border-line bg-white/80 p-3">
					<button
						type="button"
						class="chip main postit"
						class:used={used.has(mt.id)}
						style:background={c}
						onpointerdown={(e) => down(e, { type: 'main', mainTopicId: mt.id }, mt.title, c)}
						onkeydown={(e) => key(e, { type: 'main', mainTopicId: mt.id })}
						title="Ganzes Hauptthema als Block"
					>
						{mt.title || 'Hauptthema'}
					</button>
					<div class="mt-2 flex flex-wrap gap-1.5 pl-3">
						{#each mt.subtopics as s (s.id)}
							<button
								type="button"
								class="chip sub postit"
								class:used={used.has(s.id)}
								style:background="color-mix(in srgb, {c} 55%, white)"
								onpointerdown={(e) => down(e, { type: 'sub', mainTopicId: mt.id, subtopicId: s.id }, s.text, c)}
								onkeydown={(e) => key(e, { type: 'sub', mainTopicId: mt.id, subtopicId: s.id })}
							>
								{s.text || 'Unterthema'}
							</button>
						{/each}
					</div>
				</div>
			{/each}
		</div>
	{/if}

	<h3 class="mt-6 text-sm font-semibold text-ink-soft">Weitere Bausteine</h3>
	<div class="mt-2 flex flex-wrap gap-2">
		{#each PRESETS as p (p.title)}
			<button
				type="button"
				class="chip preset postit"
				style:background={p.color}
				onpointerdown={(e) => down(e, { type: 'preset', ...p }, p.title, p.color)}
				onkeydown={(e) => key(e, { type: 'preset', ...p })}
			>
				+ {p.title} <span class="text-xs opacity-70">{p.minutes}'</span>
			</button>
		{/each}
	</div>
</section>

<style>
	.chip {
		touch-action: none;
		cursor: grab;
		border-radius: 3px;
		padding: 0.3rem 0.7rem;
		font-size: 1.05rem;
		line-height: 1.2;
		text-align: left;
		transition: transform 0.12s ease;
		user-select: none;
	}
	.chip:hover {
		transform: rotate(-1.5deg) translateY(-1px);
	}
	.chip.main {
		font-weight: 700;
		font-size: 1.2rem;
	}
	.chip.sub {
		font-size: 0.98rem;
	}
	.chip.used {
		opacity: 0.6;
	}
	.chip.used::after {
		content: ' ✓';
	}
</style>
