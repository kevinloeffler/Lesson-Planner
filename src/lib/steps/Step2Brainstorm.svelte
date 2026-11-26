<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { getLesson } from '#lib/lesson/store.svelte.ts';
	import { uid, NOTE_COLORS } from '#lib/lesson/defaults.ts';
	import { askAi } from '#lib/lesson/ai.ts';
	import type { Note, NoteColor, NoteSource } from '#lib/lesson/types.ts';
	import Timer from '#lib/components/brainstorm/Timer.svelte';

	const store = getLesson();
	const bs = $derived(store.data.brainstorm);
	const topic = $derived(store.data.topic.title.trim());

	// Board geometry in board pixels (before zoom).
	const BOARD_W = 2400;
	const BOARD_H = 1600;
	const NOTE_W = 150;
	const NOTE_H = 112;

	const COLOR_LABELS: Record<NoteColor, string> = {
		yellow: 'Gelb',
		green: 'Grün',
		blue: 'Blau',
		pink: 'Rosa',
		orange: 'Orange',
		violet: 'Violett'
	};

	let color = $state<NoteColor>('yellow');
	let zoom = $state(1);
	let quick = $state('');
	let tidying = $state(false);
	let spaceDown = $state(false);
	let panning = $state(false);

	const selected = new SvelteSet<string>();
	const dragging = new SvelteSet<string>();
	const fresh = new SvelteSet<string>();

	let editingId = $state<string | null>(null);
	let draft = $state('');

	// Local stacking order (not persisted): last touched note on top.
	let z = $state<Record<string, number>>({});
	let topZ = untrack(() => store.data.brainstorm.notes.length);

	let band = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

	let suggestions = $state<string[]>([]);
	let aiLoading = $state(false);
	let aiError = $state('');

	let viewport: HTMLDivElement;
	let board: HTMLDivElement;
	let quickInput: HTMLInputElement;

	const counts = $derived({
		all: bs.notes.length,
		research: bs.notes.filter((n) => n.source === 'research').length,
		ai: bs.notes.filter((n) => n.source === 'ai').length
	});

	$effect(() => {
		quickInput?.focus({ preventScroll: true });
	});

	// ---------- helpers ----------

	const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
	const jitter = (n = 8) => Math.round(Math.random() * n * 2 - n);
	const randomRot = () => Math.round((Math.random() * 6 - 3) * 10) / 10;
	const find = (id: string) => bs.notes.find((n) => n.id === id);

	function toBoard(clientX: number, clientY: number) {
		const r = board.getBoundingClientRect();
		return { x: (clientX - r.left) / zoom, y: (clientY - r.top) / zoom };
	}

	function visibleRect() {
		return {
			x: viewport.scrollLeft / zoom,
			y: viewport.scrollTop / zoom,
			w: viewport.clientWidth / zoom,
			h: viewport.clientHeight / zoom
		};
	}

	/** First free grid slot inside the visible part of the board. */
	/** First grid slot that doesn't overlap any note: visible area first, then further down the board. */
	function freeSpot() {
		const v = visibleRect();
		const stepX = NOTE_W + 22;
		const stepY = NOTE_H + 22;
		const isFree = (x: number, y: number) =>
			!bs.notes.some((n) => Math.abs(n.x - x) < NOTE_W + 6 && Math.abs(n.y - y) < NOTE_H + 6);
		const scan = (x0: number, y0: number, x1: number, y1: number) => {
			for (let y = y0; y + NOTE_H <= y1; y += stepY) {
				for (let x = x0; x + NOTE_W <= x1; x += stepX) {
					if (isFree(x, y)) return { x: x + jitter(), y: y + jitter() };
				}
			}
			return null;
		};
		const x0 = Math.max(0, v.x + 24);
		const x1 = Math.min(v.x + v.w, BOARD_W);
		return (
			scan(x0, Math.max(0, v.y + 24), x1, Math.min(v.y + v.h, BOARD_H)) ??
			scan(x0, Math.max(0, v.y + 24), x1, BOARD_H) ??
			scan(24, 24, BOARD_W, BOARD_H) ?? {
				x: clamp(v.x + 40 + Math.random() * Math.max(0, v.w - NOTE_W - 80), 0, BOARD_W - NOTE_W),
				y: clamp(v.y + 40 + Math.random() * Math.max(0, v.h - NOTE_H - 80), 0, BOARD_H - NOTE_H)
			}
		);
	}

	function addNote(text: string, pos: { x: number; y: number }, source?: NoteSource) {
		const note: Note = {
			id: uid(),
			text,
			x: Math.round(clamp(pos.x, 0, BOARD_W - NOTE_W)),
			y: Math.round(clamp(pos.y, 0, BOARD_H - NOTE_H)),
			rot: randomRot(),
			color,
			source: source ?? 'self'
		};
		bs.notes.push(note);
		z[note.id] = ++topZ;
		fresh.add(note.id);
		setTimeout(() => fresh.delete(note.id), 450);
		return note.id;
	}

	function deleteNotes(ids: Iterable<string>) {
		const gone = new Set(ids);
		if (!gone.size) return;
		bs.notes = bs.notes.filter((n) => !gone.has(n.id));
		for (const id of gone) selected.delete(id);
	}

	function selectOnly(id: string) {
		selected.clear();
		selected.add(id);
	}

	function focusNote(id: string) {
		requestAnimationFrame(() =>
			document.querySelector<HTMLElement>(`[data-note="${id}"]`)?.focus({ preventScroll: true })
		);
	}

	const isEditable = (t: EventTarget | null) =>
		t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"]');

	// ---------- quick capture ----------

	function onQuickKey(e: KeyboardEvent) {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		const text = quick.trim();
		if (!text) return;
		addNote(text, freeSpot());
		quick = '';
	}

	// ---------- editing ----------

	function startEdit(id: string) {
		const n = find(id);
		if (!n) return;
		selectOnly(id);
		draft = n.text;
		editingId = id;
	}

	function commitEdit() {
		const id = editingId;
		if (!id) return;
		editingId = null;
		const n = find(id);
		if (!n) return;
		const text = draft.trim();
		if (!text) {
			deleteNotes([id]);
			return;
		}
		n.text = text;
		focusNote(id);
	}

	function focusSelect(node: HTMLTextAreaElement) {
		node.focus({ preventScroll: true });
		node.select();
	}

	function onEditKey(e: KeyboardEvent) {
		e.stopPropagation();
		if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') {
			e.preventDefault();
			commitEdit();
		}
	}

	// ---------- dragging notes ----------

	let drag: {
		pointerId: number;
		id: string;
		start: { x: number; y: number };
		client: { x: number; y: number };
		origins: Map<string, { x: number; y: number }>;
		moved: boolean;
		shift: boolean;
	} | null = null;
	let pointerFocusing = false;

	function noteDown(e: PointerEvent, n: Note) {
		if (editingId === n.id) return;
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		if (spaceDown) return; // let the viewport pan
		e.stopPropagation();
		if (editingId) commitEdit();

		if (e.shiftKey) {
			if (selected.has(n.id)) selected.delete(n.id);
			else selected.add(n.id);
		} else if (!selected.has(n.id)) {
			selectOnly(n.id);
		}
		for (const id of selected) z[id] = ++topZ;
		z[n.id] = ++topZ;

		const el = e.currentTarget as HTMLElement;
		el.setPointerCapture(e.pointerId);
		pointerFocusing = true;
		el.focus({ preventScroll: true });
		pointerFocusing = false;

		const moving = selected.has(n.id) ? bs.notes.filter((m) => selected.has(m.id)) : [n];
		drag = {
			pointerId: e.pointerId,
			id: n.id,
			start: toBoard(e.clientX, e.clientY),
			client: { x: e.clientX, y: e.clientY },
			origins: new Map(moving.map((m) => [m.id, { x: m.x, y: m.y }])),
			moved: false,
			shift: e.shiftKey
		};
	}

	function noteMove(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointerId) return;
		if (!drag.moved) {
			if (Math.hypot(e.clientX - drag.client.x, e.clientY - drag.client.y) < 4) return;
			drag.moved = true;
			for (const id of drag.origins.keys()) dragging.add(id);
		}
		const p = toBoard(e.clientX, e.clientY);
		const dx = p.x - drag.start.x;
		const dy = p.y - drag.start.y;
		for (const [id, o] of drag.origins) {
			const m = find(id);
			if (!m) continue;
			m.x = Math.round(clamp(o.x + dx, 0, BOARD_W - NOTE_W));
			m.y = Math.round(clamp(o.y + dy, 0, BOARD_H - NOTE_H));
		}
		autoScroll(e.clientX, e.clientY);
	}

	function noteUp(e: PointerEvent) {
		if (!drag || e.pointerId !== drag.pointerId) return;
		if (!drag.moved && !drag.shift) selectOnly(drag.id);
		drag = null;
		dragging.clear();
	}

	/** Nudge the viewport when dragging close to its edge. */
	function autoScroll(cx: number, cy: number) {
		const r = viewport.getBoundingClientRect();
		const edge = 40;
		const speed = 14;
		if (cx < r.left + edge) viewport.scrollLeft -= speed;
		else if (cx > r.right - edge) viewport.scrollLeft += speed;
		if (cy < r.top + edge) viewport.scrollTop -= speed;
		else if (cy > r.bottom - edge) viewport.scrollTop += speed;
	}

	function noteKey(e: KeyboardEvent, n: Note) {
		if (editingId === n.id) return;
		const targets = selected.has(n.id) ? bs.notes.filter((m) => selected.has(m.id)) : [n];
		const step = e.shiftKey ? 24 : 6;
		const arrows: Record<string, [number, number]> = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step]
		};
		if (e.key in arrows) {
			e.preventDefault();
			const [dx, dy] = arrows[e.key];
			for (const m of targets) {
				m.x = clamp(m.x + dx, 0, BOARD_W - NOTE_W);
				m.y = clamp(m.y + dy, 0, BOARD_H - NOTE_H);
			}
		} else if (e.key === 'Enter' || e.key === 'F2') {
			e.preventDefault();
			startEdit(n.id);
		} else if (e.key === 'Delete' || e.key === 'Backspace') {
			e.preventDefault();
			e.stopPropagation();
			deleteNotes(targets.map((m) => m.id));
			viewport.focus({ preventScroll: true });
		} else if (e.key === 'Escape') {
			selected.clear();
			(e.currentTarget as HTMLElement).blur();
		}
	}

	function noteFocus(n: Note) {
		if (pointerFocusing || selected.has(n.id)) return;
		selectOnly(n.id);
	}

	// ---------- board: pan, rubber band, double click ----------

	let gesture:
		| { kind: 'pan'; pointerId: number; sx: number; sy: number; sl: number; st: number; moved: boolean }
		| { kind: 'band'; pointerId: number; base: Set<string> }
		| null = null;

	function viewportDown(e: PointerEvent) {
		const target = e.target as Element;
		if (target.closest('.note') && !spaceDown) return;
		if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
		// Ignore clicks on the native scrollbars.
		if (target === viewport && (e.offsetX > viewport.clientWidth || e.offsetY > viewport.clientHeight)) return;
		if (editingId) commitEdit();

		viewport.setPointerCapture(e.pointerId);
		if (e.shiftKey && !spaceDown && e.button === 0) {
			const p = toBoard(e.clientX, e.clientY);
			band = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
			gesture = { kind: 'band', pointerId: e.pointerId, base: new Set(selected) };
		} else {
			gesture = {
				kind: 'pan',
				pointerId: e.pointerId,
				sx: e.clientX,
				sy: e.clientY,
				sl: viewport.scrollLeft,
				st: viewport.scrollTop,
				moved: false
			};
		}
	}

	function viewportMove(e: PointerEvent) {
		if (!gesture || e.pointerId !== gesture.pointerId) return;
		if (gesture.kind === 'pan') {
			const dx = e.clientX - gesture.sx;
			const dy = e.clientY - gesture.sy;
			if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
			gesture.moved = true;
			panning = true;
			viewport.scrollLeft = gesture.sl - dx;
			viewport.scrollTop = gesture.st - dy;
		} else if (band) {
			const p = toBoard(e.clientX, e.clientY);
			band.x1 = p.x;
			band.y1 = p.y;
			const x0 = Math.min(band.x0, band.x1);
			const x1 = Math.max(band.x0, band.x1);
			const y0 = Math.min(band.y0, band.y1);
			const y1 = Math.max(band.y0, band.y1);
			selected.clear();
			for (const id of gesture.base) selected.add(id);
			for (const n of bs.notes) {
				if (n.x < x1 && n.x + NOTE_W > x0 && n.y < y1 && n.y + NOTE_H > y0) selected.add(n.id);
			}
		}
	}

	function viewportUp(e: PointerEvent) {
		if (!gesture || e.pointerId !== gesture.pointerId) return;
		if (gesture.kind === 'pan' && !gesture.moved) selected.clear();
		gesture = null;
		band = null;
		panning = false;
	}

	function viewportDblClick(e: MouseEvent) {
		if ((e.target as Element).closest('.note')) return;
		const p = toBoard(e.clientX, e.clientY);
		const id = addNote('', { x: p.x - NOTE_W / 2, y: p.y - 30 });
		startEdit(id);
	}

	// ---------- keyboard on window ----------

	function onWindowKey(e: KeyboardEvent) {
		if (isEditable(e.target)) return;
		const t = e.target as HTMLElement;
		const onBoard = t === document.body || viewport.contains(t);
		if (e.key === ' ' && onBoard && !t.closest('button, a')) {
			e.preventDefault();
			spaceDown = true;
		} else if ((e.key === 'Delete' || e.key === 'Backspace') && onBoard && selected.size) {
			e.preventDefault();
			deleteNotes([...selected]);
		} else if (e.key === 'Escape' && onBoard) {
			selected.clear();
		}
	}
	function onWindowKeyUp(e: KeyboardEvent) {
		if (e.key === ' ') spaceDown = false;
	}

	// ---------- zoom ----------

	async function setZoom(next: number, anchor?: { x: number; y: number }) {
		const r = viewport.getBoundingClientRect();
		const a = anchor ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 };
		const p = toBoard(a.x, a.y);
		zoom = Math.round(clamp(next, 0.4, 1.6) * 100) / 100;
		await tick();
		viewport.scrollLeft = p.x * zoom - (a.x - r.left);
		viewport.scrollTop = p.y * zoom - (a.y - r.top);
	}

	$effect(() => {
		const onWheel = (e: WheelEvent) => {
			if (!(e.ctrlKey || e.metaKey)) return;
			e.preventDefault();
			setZoom(zoom * (1 - e.deltaY * 0.0025), { x: e.clientX, y: e.clientY });
		};
		viewport.addEventListener('wheel', onWheel, { passive: false });
		return () => viewport.removeEventListener('wheel', onWheel);
	});

	// ---------- colours, tidy ----------

	function pickColor(c: NoteColor) {
		color = c;
		for (const n of bs.notes) if (selected.has(n.id)) n.color = c;
	}

	/** Arrange notes in rows, grouped by colour. */
	function tidy() {
		const v = visibleRect();
		const gapX = NOTE_W + 20;
		const gapY = NOTE_H + 20;
		const cols = Math.max(3, Math.floor((Math.min(v.w, BOARD_W) - 48) / gapX));
		let row = 0;
		tidying = true;
		for (const c of NOTE_COLORS) {
			const group = bs.notes.filter((n) => n.color === c).sort((a, b) => a.y - b.y || a.x - b.x);
			if (!group.length) continue;
			group.forEach((n, i) => {
				n.x = 32 + (i % cols) * gapX;
				n.y = Math.min(BOARD_H - NOTE_H, 32 + (row + Math.floor(i / cols)) * gapY);
			});
			row += Math.ceil(group.length / cols);
		}
		viewport.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
		setTimeout(() => (tidying = false), 600);
	}

	// ---------- AI ----------

	async function fetchSuggestions() {
		aiLoading = true;
		aiError = '';
		try {
			const res = await askAi({
				task: 'brainstorm',
				topic,
				subject: store.data.topic.subject,
				level: store.data.topic.level,
				existing: bs.notes.map((n) => n.text)
			});
			const known = new Set(bs.notes.map((n) => n.text.toLowerCase()));
			const fresh = [...new Set(res.items.map((s) => s.trim()))].filter(
				(s) => s && !known.has(s.toLowerCase())
			);
			suggestions = fresh;
			if (!fresh.length) aiError = 'Keine neuen Vorschläge erhalten. Versuche es nochmals.';
		} catch (e) {
			aiError = (e as Error).message;
		} finally {
			aiLoading = false;
		}
	}

	function adopt(text: string, pos = freeSpot()) {
		addNote(text, pos, 'ai');
		suggestions = suggestions.filter((s) => s !== text);
	}

	function adoptAll() {
		for (const s of [...suggestions]) adopt(s);
	}

	// Drag a suggestion from the tray onto the board.
	let trayDrag = $state<{
		text: string;
		pointerId: number;
		sx: number;
		sy: number;
		x: number;
		y: number;
		moved: boolean;
	} | null>(null);

	function trayDown(e: PointerEvent, text: string) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		trayDrag = { text, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, moved: false };
	}
	function trayMove(e: PointerEvent) {
		if (!trayDrag || e.pointerId !== trayDrag.pointerId) return;
		trayDrag.x = e.clientX;
		trayDrag.y = e.clientY;
		if (Math.hypot(e.clientX - trayDrag.sx, e.clientY - trayDrag.sy) > 4) trayDrag.moved = true;
	}
	function trayUp(e: PointerEvent) {
		if (!trayDrag || e.pointerId !== trayDrag.pointerId) return;
		const d = trayDrag;
		trayDrag = null;
		if (!d.moved) {
			adopt(d.text);
			return;
		}
		const r = viewport.getBoundingClientRect();
		if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
		const p = toBoard(e.clientX, e.clientY);
		adopt(d.text, { x: p.x - NOTE_W / 2, y: p.y - 24 });
	}
</script>

<svelte:window onkeydown={onWindowKey} onkeyup={onWindowKeyUp} onblur={() => (spaceDown = false)} />

<div class="flex h-[calc(100vh-145px)] min-h-[540px] flex-col">
	<!-- Toolbar -->
	<div class="shrink-0 space-y-3 border-b border-line bg-white/90 px-4 py-3 backdrop-blur-sm">
		<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
			<Timer />

			<div class="ml-auto flex items-center gap-3">
				{#if store.aiReady}
					<button class="btn px-3 py-1 text-xs" onclick={fetchSuggestions} disabled={aiLoading}>
						<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.3L20 10l-5.8 1.7L12 18l-2.2-6.3L4 10l5.8-1.7z" fill="currentColor" /></svg>
						{aiLoading ? 'Denkt nach …' : 'KI-Vorschläge holen'}
					</button>
				{:else}
					<a href="/einstellungen" class="text-xs text-ink-faint underline underline-offset-2">KI-Vorschläge einrichten</a>
				{/if}
				<span class="text-sm text-ink-faint" title="{counts.ai} von der KI">
					{counts.all} {counts.all === 1 ? 'Begriff' : 'Begriffe'}
				</span>
			</div>
		</div>

		<div class="flex flex-wrap items-center gap-3">
			<input
				bind:this={quickInput}
				bind:value={quick}
				onkeydown={onQuickKey}
				class="field hand quick min-w-[220px] flex-1"
				placeholder="Begriff eintippen und Enter"
				aria-label="Neuer Begriff"
				maxlength="120"
			/>

			<div class="flex items-center gap-1" role="group" aria-label="Farbe">
				{#each NOTE_COLORS as c (c)}
					<button
						class="swatch postit size-7 rounded-sm"
						data-color={c}
						class:active={color === c}
						aria-pressed={color === c}
						aria-label={selected.size ? `Farbe ${COLOR_LABELS[c]} (auch für Auswahl)` : `Farbe ${COLOR_LABELS[c]}`}
						title={COLOR_LABELS[c]}
						onclick={() => pickColor(c)}
					></button>
				{/each}
			</div>

			{#if selected.size}
				<button class="btn px-3 py-1 text-xs" onclick={() => deleteNotes([...selected])}>
					{selected.size === 1 ? 'Post-it löschen' : `${selected.size} Post-its löschen`}
				</button>
			{/if}

			<div class="flex items-center gap-1">
				<button class="btn btn-ghost px-2 py-1 text-sm" onclick={() => setZoom(zoom - 0.1)} aria-label="Verkleinern">−</button>
				<button class="w-12 text-center text-xs text-ink-soft tabular-nums" onclick={() => setZoom(1)} title="Auf 100 % zurücksetzen">
					{Math.round(zoom * 100)} %
				</button>
				<button class="btn btn-ghost px-2 py-1 text-sm" onclick={() => setZoom(zoom + 0.1)} aria-label="Vergrössern">+</button>
				<button class="btn btn-ghost px-3 py-1 text-xs" onclick={tidy} disabled={!bs.notes.length}>Aufräumen</button>
			</div>
		</div>

		{#if suggestions.length || aiError}
			<div class="flex flex-wrap items-center gap-2 rounded-md bg-s2-wash px-3 py-2">
				{#if aiError}
					<span class="text-sm font-semibold text-s6" role="alert">{aiError}</span>
				{/if}
				{#if suggestions.length}
					<span class="text-sm text-ink-soft">Anklicken oder aufs Papier ziehen:</span>
					{#each suggestions as s (s)}
						<button
							class="ghost hand postit px-2.5 py-1 text-base"
							data-color={color}
							onpointerdown={(e) => trayDown(e, s)}
							onpointermove={trayMove}
							onpointerup={trayUp}
							onpointercancel={() => (trayDrag = null)}
							onclick={(e) => e.detail === 0 && adopt(s)}
						>
							{s}
						</button>
					{/each}
					<button class="btn px-3 py-1 text-xs" onclick={adoptAll}>Alle übernehmen</button>
					<button class="btn btn-ghost px-3 py-1 text-xs" onclick={() => (suggestions = [])}>Verwerfen</button>
				{/if}
			</div>
		{/if}
	</div>

	<!-- Board -->
	<div class="relative min-h-0 flex-1">
		<div
			bind:this={viewport}
			class="viewport absolute inset-0 overflow-auto"
			class:space={spaceDown}
			class:panning
			tabindex="-1"
			role="application"
			aria-label="Brainstorming-Wand. Doppelklick erstellt ein Post-it, ziehen verschiebt das Papier, Shift und ziehen wählt mehrere aus."
			onpointerdown={viewportDown}
			onpointermove={viewportMove}
			onpointerup={viewportUp}
			onpointercancel={viewportUp}
			ondblclick={viewportDblClick}
		>
			<div class="relative" style:width="{BOARD_W * zoom}px" style:height="{BOARD_H * zoom}px">
				<div
					bind:this={board}
					class="board paper absolute top-0 left-0 origin-top-left"
					class:tidy={tidying}
					style:width="{BOARD_W}px"
					style:height="{BOARD_H}px"
					style:transform="scale({zoom})"
				>
					{#each bs.notes as n, i (n.id)}
						<div
							class="note postit"
							data-color={n.color}
							data-note={n.id}
							class:selected={selected.has(n.id)}
							class:dragging={dragging.has(n.id)}
							class:fresh={fresh.has(n.id)}
							class:editing={editingId === n.id}
							style:left="{n.x}px"
							style:top="{n.y}px"
							style:--rot="{n.rot}deg"
							style:z-index={dragging.has(n.id) || editingId === n.id ? 100000 : (z[n.id] ?? i)}
							role="button"
							tabindex="0"
							aria-label={n.text || 'Leeres Post-it'}
							aria-pressed={selected.has(n.id)}
							onpointerdown={(e) => noteDown(e, n)}
							onpointermove={noteMove}
							onpointerup={noteUp}
							onpointercancel={noteUp}
							ondblclick={(e) => {
								e.stopPropagation();
								startEdit(n.id);
							}}
							onkeydown={(e) => noteKey(e, n)}
							onfocus={() => noteFocus(n)}
						>
							{#if editingId === n.id}
								<textarea
									class="edit hand"
									bind:value={draft}
									{@attach focusSelect}
									onkeydown={onEditKey}
									onblur={commitEdit}
									onpointerdown={(e) => e.stopPropagation()}
									ondblclick={(e) => e.stopPropagation()}
									maxlength="120"
									rows="3"
									aria-label="Begriff bearbeiten"
								></textarea>
							{:else}
								<span class="text">{n.text}</span>
							{/if}
							{#if n.source === 'research'}
								<span class="src" title="Aus der Recherche">
									<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2.5" /><path d="m15 15 5 5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" /></svg>
								</span>
							{:else if n.source === 'ai'}
								<span class="src" title="KI-Vorschlag">
									<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.3L20 10l-5.8 1.7L12 18l-2.2-6.3L4 10l5.8-1.7z" fill="currentColor" /></svg>
								</span>
							{/if}
						</div>
					{/each}

					{#if band}
						<div
							class="band"
							style:left="{Math.min(band.x0, band.x1)}px"
							style:top="{Math.min(band.y0, band.y1)}px"
							style:width="{Math.abs(band.x1 - band.x0)}px"
							style:height="{Math.abs(band.y1 - band.y0)}px"
						></div>
					{/if}
				</div>
			</div>
		</div>

		{#if !bs.notes.length}
			<div class="pointer-events-none absolute inset-0 grid place-items-center p-6">
				<p class="hand max-w-md -rotate-1 text-center text-2xl leading-snug text-ink-faint">
					{#if topic}Was kommt dir zu «{topic}» in den Sinn?<br />{/if}
					Tippe oben einen Begriff ein und drücke Enter, oder doppelklicke irgendwo aufs Papier.
				</p>
			</div>
		{/if}
	</div>
</div>

{#if trayDrag?.moved}
	<div
		class="postit hand pointer-events-none fixed z-[1000] grid place-items-center p-3 text-center text-lg"
		data-color={color}
		style:left="{trayDrag.x - (NOTE_W * zoom) / 2}px"
		style:top="{trayDrag.y - 24 * zoom}px"
		style:width="{NOTE_W * zoom}px"
		style:min-height="{NOTE_H * zoom}px"
		style:transform="rotate(-2deg) scale(1.05)"
	>
		{trayDrag.text}
	</div>
{/if}

<style>

	.quick {
		font-size: 1.35rem;
		padding: 0.35rem 0.9rem;
		border-width: 2px;
		border-color: var(--color-ink);
	}

	.swatch {
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
		transition: transform 0.1s;
	}
	.swatch.active {
		outline: 2.5px solid var(--color-ink);
		outline-offset: 2px;
		transform: rotate(-6deg);
	}

	.ghost {
		opacity: 0.75;
		outline: 1.5px dashed rgb(0 0 0 / 0.35);
		outline-offset: -1px;
		box-shadow: none;
		cursor: grab;
		touch-action: none;
		transition: opacity 0.1s, transform 0.1s;
	}
	.ghost:hover {
		opacity: 1;
		transform: rotate(-2deg);
	}

	.viewport {
		cursor: grab;
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}
	.viewport:focus {
		outline: none;
	}
	.viewport.panning,
	.viewport.space {
		cursor: grabbing;
	}
	.viewport.space .note {
		cursor: grabbing;
	}

	.board {
		box-shadow:
			0 0 0 1px var(--color-line),
			0 10px 30px -18px rgb(0 0 0 / 0.35);
	}

	.note {
		position: absolute;
		width: 150px;
		min-height: 112px;
		padding: 14px 14px 18px;
		display: flex;
		align-items: center;
		justify-content: center;
		text-align: center;
		font-size: 1.3rem;
		line-height: 1.15;
		overflow-wrap: anywhere;
		hyphens: auto;
		cursor: grab;
		touch-action: none;
		transform: rotate(var(--rot));
		background-image: linear-gradient(rgb(0 0 0 / 0.045), transparent 16px);
		transition:
			transform 0.14s ease,
			box-shadow 0.14s ease;
	}
	.note:focus-visible {
		outline: 2.5px solid var(--color-s2);
		outline-offset: 3px;
	}
	.note.selected {
		outline: 2.5px solid var(--color-s2);
		outline-offset: 3px;
	}
	.note.dragging {
		cursor: grabbing;
		transform: rotate(0deg) scale(1.07);
		box-shadow:
			0 2px 3px rgb(0 0 0 / 0.08),
			0 22px 34px -12px rgb(0 0 0 / 0.4);
	}
	.note.editing {
		transform: rotate(0deg);
		cursor: text;
	}
	.note.fresh {
		animation: stick 0.38s cubic-bezier(0.3, 1.5, 0.5, 1);
	}
	@keyframes stick {
		from {
			transform: rotate(calc(var(--rot) - 8deg)) scale(0.55) translateY(-18px);
			opacity: 0;
		}
	}
	.board.tidy .note {
		transition:
			left 0.5s cubic-bezier(0.3, 1.25, 0.5, 1),
			top 0.5s cubic-bezier(0.3, 1.25, 0.5, 1);
	}

	.edit {
		width: 100%;
		background: transparent;
		border: none;
		resize: none;
		text-align: center;
		font-size: 1.3rem;
		line-height: 1.15;
		color: inherit;
		field-sizing: content;
		min-height: 3.5em;
		user-select: text;
		-webkit-user-select: text;
	}
	.edit:focus {
		outline: none;
	}

	.src {
		position: absolute;
		right: 6px;
		bottom: 5px;
		opacity: 0.45;
	}

	.band {
		position: absolute;
		border: 1.5px dashed var(--color-s2);
		background: color-mix(in srgb, var(--color-s2) 10%, transparent);
		pointer-events: none;
		z-index: 200000;
	}
</style>
