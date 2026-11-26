<script lang="ts">
	import { tick } from 'svelte';
	import { getLesson } from '#lib/lesson/store.svelte.ts';
	import { uid, BLOCK_COLORS } from '#lib/lesson/defaults.ts';
	import type { TimelineBlock } from '#lib/lesson/types.ts';
	import SourceTray, { type ChipPayload } from '#lib/components/timeline/SourceTray.svelte';
	import BlockInspector from '#lib/components/timeline/BlockInspector.svelte';
	import {
		clock,
		getStartTime,
		setStartTime,
		insertionIndex,
		clampIndex,
		rangeLabel
	} from '#lib/components/timeline/time.ts';

	const store = getLesson();

	const blocks = $derived(store.data.timeline.blocks);
	const duration = $derived(Math.max(1, store.data.topic.durationMin || 45));
	const total = $derived(blocks.reduce((s, b) => s + b.minutes, 0));
	const span = $derived(Math.max(duration, total));
	const startTime = $derived(getStartTime(store.data));

	// Pixel scale. Frozen while resizing so the bar doesn't rescale under the pointer.
	let trackW = $state(800);
	let frozenPpm = $state<number | null>(null);
	const ppm = $derived(frozenPpm ?? Math.max(1, trackW) / span);

	let selectedId = $state<string | null>(null);

	// ── Reorder drag ────────────────────────────────────────────────
	type Drag = { id: string; pointerId: number; startX: number; dx: number; origStart: number; active: boolean; order: string[] };
	let drag = $state<Drag | null>(null);

	// ── Resize drag ─────────────────────────────────────────────────
	type Resize = { id: string; pointerId: number; startX: number; startMin: number };
	let resize = $state<Resize | null>(null);

	const byId = $derived(new Map(blocks.map((b) => [b.id, b])));
	const order = $derived(drag?.active ? drag.order : blocks.map((b) => b.id));
	const starts = $derived.by(() => {
		const out = new Map<string, number>();
		let cum = 0;
		for (const id of order) {
			const b = byId.get(id);
			if (!b) continue;
			out.set(id, cum);
			cum += b.minutes;
		}
		return out;
	});
	const committedStarts = $derived.by(() => {
		const out = new Map<string, number>();
		let cum = 0;
		for (const b of blocks) {
			out.set(b.id, cum);
			cum += b.minutes;
		}
		return out;
	});

	const isPinned = (b: TimelineBlock, i: number) =>
		(b.kind === 'start' && i === 0) || (b.kind === 'end' && i === blocks.length - 1);

	function blockDown(e: PointerEvent, b: TimelineBlock) {
		if (e.button !== 0 || resize) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		drag = {
			id: b.id,
			pointerId: e.pointerId,
			startX: e.clientX,
			dx: 0,
			origStart: committedStarts.get(b.id) ?? 0,
			active: false,
			order: blocks.map((x) => x.id)
		};
	}

	function blockMove(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointerId) return;
		drag.dx = e.clientX - drag.startX;
		const idx = blocks.findIndex((b) => b.id === drag!.id);
		const b = blocks[idx];
		if (!drag.active) {
			if (Math.abs(drag.dx) < 5 || isPinned(b, idx)) return;
			drag.active = true;
			selectedId = b.id;
		}
		const others = blocks.filter((x) => x.id !== b.id);
		const center = drag.origStart + drag.dx / ppm + b.minutes / 2;
		const at = insertionIndex(others, center, b.minutes);
		const ids = others.map((x) => x.id);
		ids.splice(at, 0, b.id);
		drag.order = ids;
	}

	function blockUp(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointerId) return;
		if (drag.active) {
			const sorted = drag.order.map((id) => byId.get(id)!).filter(Boolean);
			store.data.timeline.blocks.splice(0, store.data.timeline.blocks.length, ...sorted);
		} else {
			selectedId = selectedId === drag.id ? null : drag.id;
		}
		drag = null;
	}

	function resizeDown(e: PointerEvent, b: TimelineBlock) {
		if (e.button !== 0) return;
		e.stopPropagation();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		frozenPpm = ppm;
		resize = { id: b.id, pointerId: e.pointerId, startX: e.clientX, startMin: b.minutes };
	}
	function resizeMove(e: PointerEvent) {
		if (!resize || e.pointerId !== resize.pointerId) return;
		const b = byId.get(resize.id);
		if (!b) return;
		const m = Math.max(1, Math.round(resize.startMin + (e.clientX - resize.startX) / (frozenPpm ?? ppm)));
		if (m !== b.minutes) b.minutes = m;
	}
	function resizeUp(e: PointerEvent) {
		if (!resize || e.pointerId !== resize.pointerId) return;
		resize = null;
		frozenPpm = null;
	}

	// ── Keyboard on blocks ─────────────────────────────────────────
	async function focusBlock(id: string | undefined) {
		if (!id) return;
		await tick();
		document.querySelector<HTMLElement>(`[data-block="${id}"]`)?.focus();
	}

	function moveBlock(i: number, dir: -1 | 1) {
		const list = store.data.timeline.blocks;
		const b = list[i];
		if (isPinned(b, i)) return;
		const others = list.filter((x) => x.id !== b.id);
		const target = clampIndex(others, i + dir);
		if (target === i) return;
		list.splice(i, 1);
		list.splice(target, 0, b);
		focusBlock(b.id);
	}

	function blockKey(e: KeyboardEvent, b: TimelineBlock, i: number) {
		if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
			// Stop the editor's global Alt+arrow step navigation.
			e.preventDefault();
			e.stopPropagation();
			moveBlock(i, e.key === 'ArrowLeft' ? -1 : 1);
		} else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
			e.preventDefault();
			focusBlock(blocks[i + (e.key === 'ArrowLeft' ? -1 : 1)]?.id);
		} else if (e.key === '+' || e.key === '=') {
			e.preventDefault();
			b.minutes = Math.min(240, b.minutes + 1);
		} else if (e.key === '-') {
			e.preventDefault();
			b.minutes = Math.max(1, b.minutes - 1);
		} else if (e.key === 'Delete' || e.key === 'Backspace') {
			e.preventDefault();
			const next = blocks[i + 1]?.id ?? blocks[i - 1]?.id;
			removeBlock(b.id);
			focusBlock(next);
		} else if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			selectedId = selectedId === b.id ? null : b.id;
		} else if (e.key === 'Escape') {
			selectedId = null;
		}
	}

	function removeBlock(id: string) {
		const list = store.data.timeline.blocks;
		const i = list.findIndex((b) => b.id === id);
		if (i >= 0) list.splice(i, 1);
		if (selectedId === id) selectedId = null;
	}

	// ── Creating blocks from the tray ──────────────────────────────
	function makeBlock(p: ChipPayload): TimelineBlock {
		const mts = store.data.selection.mainTopics;
		if (p.type === 'preset') {
			return { id: uid(), title: p.title, minutes: p.minutes, kind: p.kind, color: p.color, subtopicIds: [], note: '' };
		}
		const mi = mts.findIndex((m) => m.id === p.mainTopicId);
		const mt = mts[mi];
		const color = BLOCK_COLORS[(mi + 1) % BLOCK_COLORS.length];
		if (p.type === 'main') {
			return {
				id: uid(),
				title: mt?.title ?? 'Hauptthema',
				minutes: 10,
				kind: 'main',
				color,
				mainTopicId: p.mainTopicId,
				subtopicIds: mt?.subtopics.map((s) => s.id) ?? [],
				note: ''
			};
		}
		const s = mt?.subtopics.find((x) => x.id === p.subtopicId);
		return {
			id: uid(),
			title: s?.text ?? 'Unterthema',
			minutes: 5,
			kind: 'main',
			color,
			mainTopicId: p.mainTopicId,
			subtopicIds: [p.subtopicId],
			note: ''
		};
	}

	function insertBlock(p: ChipPayload, at?: number) {
		const list = store.data.timeline.blocks;
		const b = makeBlock(p);
		let idx: number;
		if (at !== undefined) idx = at;
		else if (b.kind === 'start') idx = 0;
		else if (b.kind === 'end') idx = list.length;
		else idx = clampIndex(list, list.length);
		// A start block always goes first, an end block last, whatever the drop position.
		if (b.kind === 'start' && list[0]?.kind !== 'start') idx = 0;
		if (b.kind === 'end' && list.at(-1)?.kind !== 'end') idx = list.length;
		list.splice(idx, 0, b);
		selectedId = b.id;
	}

	// Pointer-driven drag from the tray (works for mouse, pen and touch).
	type ChipDrag = { p: ChipPayload; label: string; color: string; x: number; y: number; sx: number; sy: number; moved: boolean; at: number | null };
	let chip = $state<ChipDrag | null>(null);
	let trackEl: HTMLDivElement | undefined = $state();

	function chipPick(p: ChipPayload, e: PointerEvent, label: string, color: string) {
		chip = { p, label, color, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, at: null };
		window.addEventListener('pointermove', chipMove);
		window.addEventListener('pointerup', chipUp, { once: true });
		window.addEventListener('pointercancel', chipCancel, { once: true });
	}
	function chipMove(e: PointerEvent) {
		if (!chip) return;
		chip.x = e.clientX;
		chip.y = e.clientY;
		if (!chip.moved && Math.hypot(e.clientX - chip.sx, e.clientY - chip.sy) > 5) chip.moved = true;
		const r = trackEl?.getBoundingClientRect();
		if (r && e.clientY > r.top - 50 && e.clientY < r.bottom + 50 && e.clientX > r.left - 30 && e.clientX < r.right + 60) {
			const min = (e.clientX - r.left) / ppm;
			chip.at = insertionIndex(blocks, min, 0);
		} else chip.at = null;
	}
	function chipUp() {
		window.removeEventListener('pointermove', chipMove);
		window.removeEventListener('pointercancel', chipCancel);
		if (chip) {
			if (!chip.moved) insertBlock(chip.p);
			else if (chip.at !== null) insertBlock(chip.p, chip.at);
		}
		chip = null;
	}
	function chipCancel() {
		window.removeEventListener('pointermove', chipMove);
		window.removeEventListener('pointerup', chipUp);
		chip = null;
	}
	const dropX = $derived.by(() => {
		if (chip?.at == null) return null;
		let cum = 0;
		for (let i = 0; i < chip.at; i++) cum += blocks[i]?.minutes ?? 0;
		return cum * ppm;
	});

	// ── Scale ──────────────────────────────────────────────────────
	const tickStep = $derived(span > 100 ? 10 : 5);
	const ticks = $derived(Array.from({ length: Math.floor(span / tickStep) + 1 }, (_, i) => i * tickStep));
	const tickLabel = (m: number) => clock(startTime, m) ?? `${m}'`;

	// ── Sticky timeline ────────────────────────────────────────────
	// Once scrolled past, the timeline sticks below the step bar as a compact strip,
	// so tray chips can be dropped on it however much is in between.
	const STICK_TOP = 145; // AppHeader 57px + Stepper 88px
	let sentinel: HTMLDivElement | undefined = $state();
	let stuck = $state(false);
	$effect(() => {
		if (!sentinel) return;
		const io = new IntersectionObserver(
			([e]) => (stuck = !e.isIntersecting && e.boundingClientRect.top < STICK_TOP),
			{ rootMargin: `-${STICK_TOP}px 0px 0px 0px` }
		);
		io.observe(sentinel);
		return () => io.disconnect();
	});

	const selectedStart = $derived(selectedId ? (committedStarts.get(selectedId) ?? 0) : 0);
	const free = $derived(duration - total);
</script>

<div class="mx-auto max-w-6xl px-4 py-8 sm:px-8">
	<!-- Lesson frame: duration and optional start time -->
	<div class="no-print flex flex-wrap items-end gap-x-6 gap-y-3">
		<div>
			<span class="label">Dauer der Lektion</span>
			<div class="flex items-center gap-1.5">
				{#each [45, 90] as d (d)}
					<button
						class="btn px-3 py-1 text-sm whitespace-nowrap"
						class:btn-primary={store.data.topic.durationMin === d}
						aria-pressed={store.data.topic.durationMin === d}
						onclick={() => (store.data.topic.durationMin = d)}>{d} Min.</button
					>
				{/each}
				<input
					type="number"
					min="5"
					max="480"
					class="field w-20 text-center"
					aria-label="Dauer in Minuten"
					bind:value={store.data.topic.durationMin}
				/>
			</div>
		</div>
		<div>
			<label class="label" for="tl-start">Beginn (optional)</label>
			<input
				id="tl-start"
				type="time"
				class="field w-32"
				value={startTime}
				oninput={(e) => setStartTime(store.data, e.currentTarget.value)}
			/>
		</div>
		<p class="ml-auto text-sm" class:text-s6={free < 0} class:text-ink-soft={free >= 0} aria-live="polite">
			Geplant: <strong>{total} Min.</strong> von {duration} Min.
			{#if free > 0}· noch {free} Min. frei{:else if free < 0}· {-free} Min. zu viel{:else}· passt genau{/if}
		</p>
	</div>

	<!-- The timeline -->
	<div bind:this={sentinel} class="mt-2 h-px" aria-hidden="true"></div>
	<div class="stick select-none" class:stuck style:top="{STICK_TOP}px">
		<div class="track" bind:this={trackEl} bind:clientWidth={trackW} style:--ppm={ppm}>
			<!-- spine with start/end dots -->
			<div class="spine" style:width="{span * ppm}px"></div>
			<span class="dot" style:left="0px"></span>
			<span class="dot" style:left="{duration * ppm}px"></span>

			{#if free > 0}
				<div class="free" style:left="{total * ppm}px" style:width="{free * ppm}px">
					<span class="hand">frei · {free}'</span>
				</div>
			{/if}

			{#each blocks as b, i (b.id)}
				{@const dragging = drag?.active && drag.id === b.id}
				{@const resizing = resize?.id === b.id}
				{@const left = dragging ? drag!.origStart * ppm + drag!.dx : (starts.get(b.id) ?? 0) * ppm}
				{@const w = b.minutes * ppm}
				<div
					class="block"
					class:dragging
					class:resizing
					class:selected={selectedId === b.id}
					class:pinned={isPinned(b, i)}
					class:narrow={w < 56}
					style:left="{left}px"
					style:width="{Math.max(2, w - 2)}px"
					style:--bc={b.color}
					data-block={b.id}
					role="button"
					tabindex="0"
					aria-label="{b.title || 'Block'}, {b.minutes} Minuten, {rangeLabel(startTime, committedStarts.get(b.id) ?? 0, (committedStarts.get(b.id) ?? 0) + b.minutes)}"
					aria-pressed={selectedId === b.id}
					onpointerdown={(e) => blockDown(e, b)}
					onpointermove={blockMove}
					onpointerup={blockUp}
					onpointercancel={() => (drag = null)}
					onkeydown={(e) => blockKey(e, b, i)}
				>
					<span class="title hand">{b.title || '…'}</span>
					<span class="mins">{b.minutes}'</span>
					{#if b.kind === 'break'}<span class="sr-only">Pause</span>{/if}
					<span
						class="handle"
						role="separator"
						aria-orientation="vertical"
						aria-label="Dauer ziehen"
						onpointerdown={(e) => resizeDown(e, b)}
						onpointermove={resizeMove}
						onpointerup={resizeUp}
						onpointercancel={resizeUp}
					></span>
					{#if resizing}
						<span class="bubble">{b.minutes} Min.</span>
					{/if}
				</div>
			{/each}

			{#if total > duration}
				<div class="over" style:left="{duration * ppm}px" style:width="{(total - duration) * ppm}px">
					<span>{total - duration} Min. zu viel</span>
				</div>
			{/if}

			{#if dropX !== null}
				<div class="drop" style:left="{dropX}px"></div>
			{/if}

			<!-- Start / Ende markers, as in the infographic -->
			<div class="marker" style:left="0px"><span class="arrow">↑</span><span class="hand">Start</span></div>
			<div class="marker" style:left="{duration * ppm}px"><span class="arrow">↑</span><span class="hand">Ende</span></div>

			<!-- Minute scale -->
			<div class="scale" aria-hidden="true">
				{#each ticks as m (m)}
					<span class="tick" class:major={m % (tickStep * 2) === 0} style:left="{m * ppm}px">
						{#if m % (tickStep * 2) === 0 || span <= 50}<span class="tl">{tickLabel(m)}</span>{/if}
					</span>
				{/each}
			</div>
		</div>
	</div>

	<p class="no-print mt-2 text-xs text-ink-faint">
		Block ziehen zum Verschieben, rechten Rand ziehen für die Dauer, antippen zum Bearbeiten.
		Tastatur: Pfeiltasten wählen, Alt + Pfeil verschiebt, + / − ändert die Dauer, Entf löscht.
	</p>

	{#if selectedId}
		<BlockInspector
			blockId={selectedId}
			startOffset={selectedStart}
			onclose={() => (selectedId = null)}
			ondelete={removeBlock}
		/>
	{/if}

	<!-- Chronological list -->
	{#if blocks.length}
		<ol class="mt-8 divide-y divide-line rounded-md border border-line bg-white/85">
			{#each blocks as b (b.id)}
				{@const s = committedStarts.get(b.id) ?? 0}
				<li>
					<button
						class="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-paper"
						class:font-semibold={selectedId === b.id}
						onclick={() => (selectedId = selectedId === b.id ? null : b.id)}
					>
						<span class="w-28 shrink-0 text-sm text-ink-soft tabular-nums">{rangeLabel(startTime, s, s + b.minutes)}</span>
						<span class="size-3 shrink-0 rounded-full border border-ink/30" style:background={b.color}></span>
						<span class="hand flex-1 truncate text-lg">{b.title || '…'}</span>
						{#if b.subtopicIds.length}
							<span class="text-xs text-ink-faint">{b.subtopicIds.length} Unterthema{b.subtopicIds.length > 1 ? 'en' : ''}</span>
						{/if}
						<span class="w-14 text-right text-sm tabular-nums">{b.minutes} Min.</span>
					</button>
				</li>
			{/each}
		</ol>
	{/if}

	<div class="no-print">
		<SourceTray onpick={chipPick} onadd={(p) => insertBlock(p)} />
	</div>
</div>

{#if chip?.moved}
	<div class="ghost postit hand" style:left="{chip.x}px" style:top="{chip.y}px" style:background={chip.color} aria-hidden="true">
		{chip.label}
	</div>
{/if}

<style>
	/* Full: 30 + 96 + 52 = 178px. Stuck: 28 + 56 + 8 = 92px, margin keeps the flow height. */
	.stick {
		position: sticky;
		z-index: 20;
		margin: 0 -1rem;
		padding: 30px 1rem 52px;
		transition:
			padding 0.2s ease,
			margin 0.2s ease,
			background-color 0.2s ease,
			box-shadow 0.2s ease;
	}
	@media (min-width: 640px) {
		.stick {
			margin: 0 -2rem;
			padding-left: 2rem;
			padding-right: 2rem;
		}
	}
	.stick.stuck {
		padding-top: 28px;
		padding-bottom: 8px;
		margin-bottom: 86px;
		background: rgb(255 255 255 / 0.94);
		backdrop-filter: blur(6px);
		box-shadow: 0 1px 0 var(--color-line), 0 10px 18px -14px rgb(0 0 0 / 0.35);
	}
	@media print {
		.stick,
		.stick.stuck {
			position: static;
			margin-bottom: 0;
			padding-bottom: 52px;
			background: none;
			box-shadow: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.stick,
		.track {
			transition: none;
		}
	}
	.track {
		position: relative;
		height: 96px;
		margin: 0 40px 0 8px;
		transition: height 0.2s ease;
	}
	.stuck .track {
		height: 56px;
	}
	.stuck .marker,
	.stuck .over span {
		display: none;
	}
	.stuck .block {
		top: 4px;
		bottom: 4px;
		padding-top: 3px;
		padding-bottom: 3px;
	}
	.stuck .title {
		font-size: 1rem;
		-webkit-line-clamp: 1;
		line-clamp: 1;
	}
	.stuck .free {
		top: 6px;
		bottom: 6px;
		font-size: 0.9rem;
	}
	.spine {
		position: absolute;
		top: 50%;
		left: 0;
		height: 2px;
		background: var(--color-ink);
		transform: translateY(-1px);
	}
	.dot {
		position: absolute;
		top: 50%;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: var(--color-ink);
		transform: translate(-50%, -50%);
		z-index: 3;
	}
	.free {
		position: absolute;
		top: 10px;
		bottom: 10px;
		border: 2px dashed var(--color-ink-faint);
		border-radius: 6px;
		background: rgb(255 255 255 / 0.6);
		display: grid;
		place-items: center;
		color: var(--color-ink-faint);
		font-size: 1.05rem;
		overflow: hidden;
		white-space: nowrap;
		transition: left 0.22s ease, width 0.22s ease;
	}
	.block {
		position: absolute;
		top: 6px;
		bottom: 6px;
		padding: 6px 12px 6px 9px;
		background: var(--bc);
		border: 1.5px solid var(--color-ink);
		border-radius: 5px;
		box-sizing: border-box;
		cursor: grab;
		touch-action: none;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		overflow: hidden;
		z-index: 2;
		transition:
			left 0.22s cubic-bezier(0.2, 0.8, 0.2, 1),
			width 0.22s cubic-bezier(0.2, 0.8, 0.2, 1),
			transform 0.15s ease,
			box-shadow 0.15s ease;
	}
	.block.pinned {
		cursor: default;
	}
	.block:hover {
		transform: translateY(-2px);
	}
	.block.selected {
		box-shadow: 0 0 0 3px white, 0 0 0 5.5px var(--color-ink);
		z-index: 4;
	}
	.block.dragging {
		transition: width 0.22s ease, box-shadow 0.15s ease;
		cursor: grabbing;
		transform: translateY(-8px) rotate(-1.5deg);
		box-shadow: 0 14px 22px -10px rgb(0 0 0 / 0.45);
		z-index: 10;
	}
	.block.resizing {
		transition: none;
		overflow: visible;
		z-index: 6;
	}
	.title {
		font-size: 1.15rem;
		font-weight: 700;
		line-height: 1.1;
		overflow: hidden;
		text-overflow: ellipsis;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		color: #2b2a24;
		pointer-events: none;
	}
	.mins {
		font-size: 0.78rem;
		font-weight: 700;
		color: rgb(43 42 36 / 0.7);
		pointer-events: none;
		font-variant-numeric: tabular-nums;
	}
	.block.narrow {
		padding: 6px 4px;
		align-items: center;
	}
	.block.narrow .title {
		display: none;
	}
	.handle {
		position: absolute;
		top: 0;
		right: 0;
		bottom: 0;
		width: 12px;
		cursor: ew-resize;
		touch-action: none;
	}
	.handle::after {
		content: '';
		position: absolute;
		top: 50%;
		right: 4px;
		width: 3px;
		height: 22px;
		transform: translateY(-50%);
		border-left: 1.5px solid rgb(29 42 53 / 0.45);
		border-right: 1.5px solid rgb(29 42 53 / 0.45);
		opacity: 0;
		transition: opacity 0.15s;
	}
	.block:hover .handle::after,
	.block:focus-visible .handle::after,
	.block.resizing .handle::after {
		opacity: 1;
	}
	.bubble {
		position: absolute;
		right: -8px;
		top: -34px;
		background: var(--color-ink);
		color: white;
		font-size: 0.8rem;
		font-weight: 700;
		padding: 2px 8px;
		border-radius: 999px;
		white-space: nowrap;
	}
	.over {
		position: absolute;
		top: 0;
		bottom: 0;
		z-index: 5;
		pointer-events: none;
		background: repeating-linear-gradient(-45deg, rgb(207 76 71 / 0.28) 0 6px, transparent 6px 12px);
		border-left: 2.5px solid var(--color-s6);
		transition: left 0.22s ease, width 0.22s ease;
	}
	.over span {
		position: absolute;
		top: -46px;
		left: 6px;
		white-space: nowrap;
		color: var(--color-s6);
		font-weight: 700;
		font-size: 0.85rem;
	}
	.drop {
		position: absolute;
		top: -10px;
		bottom: -10px;
		width: 4px;
		margin-left: -2px;
		background: var(--color-s5);
		border-radius: 2px;
		z-index: 12;
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-s5) 25%, transparent);
	}
	.marker {
		position: absolute;
		top: calc(100% + 4px);
		transform: translateX(-50%);
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: 1;
		font-size: 1.15rem;
		font-weight: 700;
		z-index: 1;
	}
	.marker .arrow {
		font-size: 1.3rem;
	}
	.scale {
		position: absolute;
		left: 0;
		right: 0;
		top: -22px;
		height: 18px;
		pointer-events: none;
	}
	.tick {
		position: absolute;
		bottom: 0;
		width: 1px;
		height: 5px;
		background: var(--color-ink-faint);
	}
	.tick.major {
		height: 8px;
	}
	.tl {
		position: absolute;
		bottom: 9px;
		left: 0;
		transform: translateX(-50%);
		font-size: 0.72rem;
		color: var(--color-ink-soft);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.ghost {
		position: fixed;
		z-index: 100;
		pointer-events: none;
		padding: 0.35rem 0.8rem;
		border-radius: 3px;
		font-size: 1.1rem;
		font-weight: 700;
		transform: translate(-50%, -60%) rotate(-3deg);
		white-space: nowrap;
	}
</style>
