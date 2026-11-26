<script lang="ts">
	import { tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { getLesson } from '#lib/lesson/store.svelte.ts';
	import { uid } from '#lib/lesson/defaults.ts';
	import { askAi } from '#lib/lesson/ai.ts';
	import type { PlanRow } from '#lib/lesson/types.ts';
	import { roleCells } from './sync.ts';

	const store = getLesson();
	const plan = $derived(store.data.plan);
	const cols = $derived(plan.columns);

	const colTemplate = $derived(cols.map((c) => `minmax(0, ${c.width}fr)`).join(' '));
	const template = $derived(`28px ${colTemplate} 64px`);

	const ROLE_HINT = { time: 'aus dem Zeitstrahl', phase: 'Blocktitel', content: 'Unterthemen' } as const;

	// ── Autosizing textareas ───────────────────────────────────────
	function autosize(el: HTMLTextAreaElement, _value: string) {
		const fit = () => {
			el.style.height = 'auto';
			el.style.height = `${el.scrollHeight + 2}px`;
		};
		fit();
		el.addEventListener('input', fit);
		const ro = new ResizeObserver(fit);
		ro.observe(el);
		return {
			update: () => fit(),
			destroy: () => {
				el.removeEventListener('input', fit);
				ro.disconnect();
			}
		};
	}

	// ── Column rename ──────────────────────────────────────────────
	let editingCol = $state<string | null>(null);
	let confirmDel = $state<string | null>(null);

	async function startRename(id: string) {
		editingCol = id;
		await tick();
		const el = document.querySelector<HTMLInputElement>(`[data-rename="${id}"]`);
		el?.focus();
		el?.select();
	}

	async function addColumn() {
		const id = uid();
		plan.columns.push({ id, label: 'Neue Spalte', width: 1 });
		await startRename(id);
	}

	function deleteColumn(id: string) {
		if (plan.columns.length <= 1) return;
		const hasText = plan.rows.some((r) => (r.cells[id] ?? '').trim());
		if (hasText && confirmDel !== id) {
			confirmDel = id;
			return;
		}
		const i = plan.columns.findIndex((c) => c.id === id);
		plan.columns.splice(i, 1);
		for (const r of plan.rows) delete r.cells[id];
		confirmDel = null;
	}

	// ── Column reorder (drag header) ──────────────────────────────
	type ColDrag = { id: string; pointerId: number; sx: number; moved: boolean };
	let colDrag = $state<ColDrag | null>(null);

	function colDown(e: PointerEvent, id: string) {
		if (e.button !== 0 || editingCol === id) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		colDrag = { id, pointerId: e.pointerId, sx: e.clientX, moved: false };
	}
	function colMove(e: PointerEvent) {
		if (!colDrag || e.pointerId !== colDrag.pointerId) return;
		if (!colDrag.moved && Math.abs(e.clientX - colDrag.sx) < 6) return;
		colDrag.moved = true;
		const heads = [...document.querySelectorAll<HTMLElement>('[data-colhead]')];
		const from = plan.columns.findIndex((c) => c.id === colDrag!.id);
		let to = heads.findIndex((h) => {
			const r = h.getBoundingClientRect();
			return e.clientX < r.left + r.width / 2;
		});
		if (to < 0) to = heads.length - 1;
		else if (to > from) to -= 1;
		if (to !== from) {
			const [c] = plan.columns.splice(from, 1);
			plan.columns.splice(to, 0, c);
		}
	}
	function colUp(e: PointerEvent) {
		if (!colDrag || e.pointerId !== colDrag.pointerId) return;
		const { id, moved } = colDrag;
		colDrag = null;
		if (!moved) startRename(id);
	}

	// ── Column resize ──────────────────────────────────────────────
	type ColResize = { id: string; pointerId: number; sx: number; startW: number; pxPerFr: number };
	let colResize = $state<ColResize | null>(null);
	let headEl: HTMLDivElement | undefined = $state();

	function resizeDown(e: PointerEvent, id: string) {
		e.stopPropagation();
		if (e.button !== 0 || !headEl) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		const width = headEl.getBoundingClientRect().width - 28 - 64;
		const sum = plan.columns.reduce((s, c) => s + c.width, 0);
		const c = plan.columns.find((x) => x.id === id)!;
		colResize = { id, pointerId: e.pointerId, sx: e.clientX, startW: c.width, pxPerFr: width / sum };
	}
	function resizeMove(e: PointerEvent) {
		if (!colResize || e.pointerId !== colResize.pointerId) return;
		const c = plan.columns.find((x) => x.id === colResize!.id);
		if (!c) return;
		const w = colResize.startW + (e.clientX - colResize.sx) / colResize.pxPerFr;
		c.width = Math.round(Math.max(0.35, Math.min(8, w)) * 100) / 100;
	}
	function resizeUp(e: PointerEvent) {
		if (colResize && e.pointerId === colResize.pointerId) colResize = null;
	}

	// ── Rows ───────────────────────────────────────────────────────
	async function addRow(afterIndex?: number) {
		const r: PlanRow = { id: uid(), cells: {} };
		const at = afterIndex === undefined ? plan.rows.length : afterIndex + 1;
		plan.rows.splice(at, 0, r);
		await tick();
		document.querySelector<HTMLTextAreaElement>(`[data-row="${r.id}"] textarea`)?.focus();
	}
	function deleteRow(id: string) {
		const i = plan.rows.findIndex((r) => r.id === id);
		if (i >= 0) plan.rows.splice(i, 1);
	}

	type RowDrag = { id: string; pointerId: number };
	let rowDrag = $state<RowDrag | null>(null);
	function rowDown(e: PointerEvent, id: string) {
		if (e.button !== 0) return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		rowDrag = { id, pointerId: e.pointerId };
	}
	function rowMove(e: PointerEvent) {
		if (!rowDrag || e.pointerId !== rowDrag.pointerId) return;
		const els = [...document.querySelectorAll<HTMLElement>('[data-row]')];
		const from = plan.rows.findIndex((r) => r.id === rowDrag!.id);
		let to = els.findIndex((el) => {
			const r = el.getBoundingClientRect();
			return e.clientY < r.top + r.height / 2;
		});
		if (to < 0) to = els.length - 1;
		else if (to > from) to -= 1;
		if (to !== from && to >= 0) {
			const [r] = plan.rows.splice(from, 1);
			plan.rows.splice(to, 0, r);
		}
	}
	function rowUp(e: PointerEvent) {
		if (rowDrag && e.pointerId === rowDrag.pointerId) rowDrag = null;
	}
	function rowKey(e: KeyboardEvent, i: number) {
		if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
		e.preventDefault();
		const to = i + (e.key === 'ArrowUp' ? -1 : 1);
		if (to < 0 || to >= plan.rows.length) return;
		const [r] = plan.rows.splice(i, 1);
		plan.rows.splice(to, 0, r);
		tick().then(() => document.querySelector<HTMLElement>(`[data-row="${r.id}"] [data-grip]`)?.focus());
	}

	// ── AI fill ────────────────────────────────────────────────────
	let aiBusy = $state<string | null>(null);
	let aiError = $state<{ row: string; msg: string } | null>(null);

	async function aiFill(r: PlanRow) {
		const free = plan.columns.filter((c) => !c.role);
		if (!free.length) return;
		aiBusy = r.id;
		aiError = null;
		const block = store.data.timeline.blocks.find((b) => b.id === r.blockId);
		const roles = r.blockId ? roleCells(store.data, r.blockId) : {};
		const roleText = (role: 'phase' | 'content') => {
			const c = plan.columns.find((x) => x.role === role);
			return (c && r.cells[c.id]) || roles[role] || '';
		};
		try {
			const t = store.data.topic;
			const res = await askAi<{ row: Record<string, string> }>({
				task: 'activities',
				topic: t.title,
				subject: t.subject,
				level: t.level,
				durationMin: t.durationMin,
				goal: store.data.goal.text,
				block: {
					title: roleText('phase') || block?.title || 'Abschnitt',
					minutes: block?.minutes ?? 5,
					content: roleText('content')
				},
				columns: free.map((c) => c.label)
			});
			const norm = (s: string) => s.toLowerCase().replace(/[^a-zäöü0-9]/g, '');
			for (const c of free) {
				if ((r.cells[c.id] ?? '').trim()) continue;
				const hit = Object.entries(res.row).find(([k]) => norm(k) === norm(c.label));
				if (hit) r.cells[c.id] = hit[1];
			}
		} catch (e) {
			aiError = { row: r.id, msg: (e as Error).message };
		} finally {
			aiBusy = null;
		}
	}
</script>

<div class="sheet-table" role="table" aria-label="Unterrichtsplanung" style:--tpl={template} style:--tpl-print={colTemplate}>
	<div class="row head" role="row" bind:this={headEl}>
		<span class="no-print" role="columnheader" aria-label="Verschieben"></span>
		{#each cols as c (c.id)}
			<div
				class="colhead"
				class:dragging={colDrag?.moved && colDrag.id === c.id}
				role="columnheader"
				data-colhead={c.id}
				animate:flip={{ duration: 160 }}
			>
				{#if editingCol === c.id}
					<input
						class="rename"
						data-rename={c.id}
						bind:value={c.label}
						onblur={() => (editingCol = null)}
						onkeydown={(e) => {
							if (e.key === 'Enter' || e.key === 'Escape') (e.currentTarget as HTMLInputElement).blur();
						}}
						aria-label="Spaltenname"
					/>
				{:else}
					<button
						class="label-btn"
						title="Klicken zum Umbenennen, ziehen zum Verschieben"
						onpointerdown={(e) => colDown(e, c.id)}
						onpointermove={colMove}
						onpointerup={colUp}
						onpointercancel={() => (colDrag = null)}
						onkeydown={(e) => {
							if (e.key === 'Enter') startRename(c.id);
							if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
								e.preventDefault();
								e.stopPropagation();
								const i = plan.columns.findIndex((x) => x.id === c.id);
								const to = i + (e.key === 'ArrowLeft' ? -1 : 1);
								if (to >= 0 && to < plan.columns.length) {
									const [m] = plan.columns.splice(i, 1);
									plan.columns.splice(to, 0, m);
								}
							}
						}}
					>
						<span class="truncate">{c.label || 'Ohne Namen'}</span>
						{#if c.role}<span class="role no-print">{ROLE_HINT[c.role]}</span>{/if}
					</button>
					<button
						class="del no-print"
						class:confirm={confirmDel === c.id}
						aria-label="Spalte {c.label} löschen"
						title="Spalte löschen"
						disabled={cols.length <= 1}
						onclick={() => deleteColumn(c.id)}
						onblur={() => confirmDel === c.id && (confirmDel = null)}>{confirmDel === c.id ? 'Löschen?' : '×'}</button
					>
				{/if}
				<span
					class="resize no-print"
					class:active={colResize?.id === c.id}
					role="separator"
					aria-orientation="vertical"
					aria-label="Spaltenbreite ziehen"
					onpointerdown={(e) => resizeDown(e, c.id)}
					onpointermove={resizeMove}
					onpointerup={resizeUp}
					onpointercancel={resizeUp}
				></span>
			</div>
		{/each}
		<div class="no-print grid place-items-center" role="columnheader">
			<button class="add-col" onclick={addColumn} title="Spalte hinzufügen" aria-label="Spalte hinzufügen">+</button>
		</div>
	</div>

	{#each plan.rows as r, i (r.id)}
		{@const block = r.blockId ? store.data.timeline.blocks.find((b) => b.id === r.blockId) : undefined}
		<div
			class="row body"
			class:dragging={rowDrag?.id === r.id}
			role="row"
			data-row={r.id}
			style:--bc={block?.color ?? 'transparent'}
			animate:flip={{ duration: 160 }}
		>
			<span
				class="grip no-print"
				data-grip
				role="button"
				tabindex="0"
				aria-label="Zeile verschieben (Alt + Pfeil hoch/runter)"
				onpointerdown={(e) => rowDown(e, r.id)}
				onpointermove={rowMove}
				onpointerup={rowUp}
				onpointercancel={rowUp}
				onkeydown={(e) => rowKey(e, i)}>⋮⋮</span
			>
			{#each cols as c (c.id)}
				<div class="cell" class:rolecell={!!c.role} role="cell" animate:flip={{ duration: 160 }}>
					<textarea
						class:hand={c.role === 'phase'}
						rows="1"
						aria-label={c.label}
						bind:value={() => r.cells[c.id] ?? '', (v) => (r.cells[c.id] = v)}
						use:autosize={r.cells[c.id] ?? ''}
					></textarea>
					<div class="print-only" class:hand={c.role === 'phase'}>{r.cells[c.id] ?? ''}</div>
				</div>
			{/each}
			<div class="actions no-print" role="cell">
				{#if store.aiReady && cols.some((c) => !c.role)}
					<button
						class="act"
						title="Leere Felder mit KI ausfüllen"
						aria-label="Leere Felder dieser Zeile mit KI ausfüllen"
						disabled={aiBusy !== null}
						onclick={() => aiFill(r)}
					>
						{#if aiBusy === r.id}<span class="spin">◌</span>{:else}✦{/if}
					</button>
				{/if}
				<button class="act" title="Zeile darunter einfügen" aria-label="Zeile darunter einfügen" onclick={() => addRow(i)}>+</button>
				<button class="act" title="Zeile löschen" aria-label="Zeile löschen" onclick={() => deleteRow(r.id)}>×</button>
			</div>
			{#if aiError?.row === r.id}
				<p class="ai-err no-print" role="alert">
					{aiError.msg}
					<button class="underline" onclick={() => (aiError = null)}>Ausblenden</button>
				</p>
			{/if}
		</div>
	{/each}
</div>

<div class="no-print mt-3 flex flex-wrap gap-2">
	<button class="btn px-3 py-1 text-sm" onclick={() => addRow()}>+ Zeile</button>
	<button class="btn px-3 py-1 text-sm" onclick={addColumn}>+ Spalte</button>
</div>

<style>
	.sheet-table {
		border: 1.5px solid var(--color-ink);
		border-radius: 6px;
		background: white;
		box-shadow: 3px 3px 0 var(--color-ink);
	}
	.row {
		display: grid;
		grid-template-columns: var(--tpl);
		position: relative;
	}
	.row + .row {
		border-top: 1px solid var(--color-line);
	}
	.head {
		border-bottom: 1.5px solid var(--color-ink);
		background: var(--color-s6-wash);
		border-radius: 5px 5px 0 0;
	}
	.colhead {
		position: relative;
		display: flex;
		align-items: stretch;
		min-width: 0;
		border-left: 1px solid var(--color-line);
	}
	.colhead.dragging {
		background: color-mix(in srgb, var(--color-s6) 18%, white);
		z-index: 2;
	}
	.label-btn {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding: 0.55rem 0.6rem;
		font-weight: 700;
		font-size: 0.9rem;
		text-align: left;
		cursor: grab;
		touch-action: none;
	}
	.label-btn:active {
		cursor: grabbing;
	}
	.role {
		font-weight: 400;
		font-size: 0.7rem;
		color: var(--color-ink-faint);
	}
	.rename {
		flex: 1;
		min-width: 0;
		margin: 0.3rem;
		padding: 0.25rem 0.4rem;
		font-weight: 700;
		font-size: 0.9rem;
		border: 1.5px solid var(--color-s2);
		border-radius: 4px;
	}
	.del {
		opacity: 0;
		padding: 0 0.45rem;
		color: var(--color-ink-soft);
		font-size: 1rem;
		white-space: nowrap;
	}
	.del.confirm {
		opacity: 1;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--color-s6);
	}
	.colhead:hover .del,
	.del:focus-visible {
		opacity: 1;
	}
	.del:disabled {
		display: none;
	}
	.resize {
		position: absolute;
		top: 0;
		right: -5px;
		width: 10px;
		height: 100%;
		cursor: col-resize;
		touch-action: none;
		z-index: 3;
	}
	.resize::after {
		content: '';
		position: absolute;
		left: 4px;
		top: 20%;
		bottom: 20%;
		width: 2px;
		border-radius: 1px;
		background: transparent;
	}
	.resize:hover::after,
	.resize.active::after {
		background: var(--color-s2);
	}
	.add-col {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		border: 1.5px dashed var(--color-ink-faint);
		color: var(--color-ink-soft);
		font-weight: 700;
	}
	.add-col:hover {
		border-style: solid;
		border-color: var(--color-ink);
		color: var(--color-ink);
	}
	.body {
		background: white;
	}
	.body::before {
		/* colour tab from the timeline block */
		content: '';
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		width: 5px;
		background: var(--bc);
	}
	.body:last-child {
		border-radius: 0 0 5px 5px;
	}
	.body.dragging {
		background: var(--color-paper);
		box-shadow: 0 8px 18px -8px rgb(0 0 0 / 0.35);
		z-index: 2;
	}
	.grip {
		display: grid;
		place-items: center;
		color: var(--color-ink-faint);
		cursor: grab;
		touch-action: none;
		letter-spacing: -3px;
		font-size: 0.9rem;
		user-select: none;
	}
	.grip:hover {
		color: var(--color-ink);
	}
	.cell {
		min-width: 0;
		border-left: 1px solid var(--color-line);
	}
	.cell textarea {
		display: block;
		width: 100%;
		resize: none;
		overflow: hidden;
		padding: 0.5rem 0.6rem;
		font-size: 0.92rem;
		line-height: 1.4;
		background: transparent;
		min-height: 2.6rem;
	}
	.cell textarea:focus {
		outline: none;
		background: var(--color-s2-wash);
	}
	.cell textarea.hand {
		font-size: 1.15rem;
		font-weight: 700;
		line-height: 1.2;
	}
	.rolecell textarea {
		color: var(--color-ink);
	}
	.print-only {
		display: none;
	}
	.actions {
		display: flex;
		align-items: flex-start;
		justify-content: center;
		gap: 1px;
		padding-top: 0.35rem;
		opacity: 0.35;
		transition: opacity 0.15s;
	}
	.row:hover .actions,
	.actions:focus-within {
		opacity: 1;
	}
	.act {
		width: 20px;
		height: 24px;
		border-radius: 4px;
		color: var(--color-ink-soft);
		font-size: 0.95rem;
	}
	.act:hover {
		background: var(--color-paper);
		color: var(--color-ink);
	}
	.act:disabled {
		opacity: 0.4;
	}
	.spin {
		display: inline-block;
		animation: spin 1s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.ai-err {
		grid-column: 1 / -1;
		padding: 0.3rem 0.6rem 0.5rem 2.2rem;
		font-size: 0.8rem;
		color: var(--color-s6);
	}

	@media print {
		.sheet-table {
			box-shadow: none;
			border-radius: 0;
			border-width: 1px;
		}
		.row {
			grid-template-columns: var(--tpl-print);
			break-inside: avoid;
		}
		.grip,
		.actions {
			display: none;
		}
		.head {
			background: #f3f3f3;
		}
		.cell textarea {
			display: none;
		}
		.print-only {
			display: block;
			white-space: pre-wrap;
			padding: 4px 6px;
			font-size: 9.5pt;
			line-height: 1.3;
		}
		.print-only.hand {
			font-size: 11pt;
			font-weight: 700;
		}
		.body::before {
			width: 3px;
			print-color-adjust: exact;
			-webkit-print-color-adjust: exact;
		}
	}
</style>
