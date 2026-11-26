<script lang="ts">
	import { getLesson } from '#lib/lesson/store.svelte.ts';
	import { uid } from '#lib/lesson/defaults.ts';
	import { askAi } from '#lib/lesson/ai.ts';
	import { draggable, dropzone, isOver, type DragPayload } from '#lib/dnd.svelte.ts';
	import DragGhost from '#lib/components/DragGhost.svelte';
	import type { MainTopic, NoteColor } from '#lib/lesson/types.ts';

	const store = getLesson();
	const sel = store.data.selection;
	const notes = $derived(store.data.brainstorm.notes.filter((n) => n.text.trim()));

	const MAIN_COLORS: NoteColor[] = ['yellow', 'green', 'blue', 'violet', 'pink', 'orange'];

	const usedNoteIds = $derived(
		new Set(sel.mainTopics.flatMap((m) => [m.noteId, ...m.subtopics.map((s) => s.noteId)]).filter(Boolean))
	);
	let hideUsed = $state(false);
	const visibleNotes = $derived(hideUsed ? notes.filter((n) => !usedNoteIds.has(n.id)) : notes);

	// ── mutations ──────────────────────────────────────────────
	function textOf(p: DragPayload): { text: string; noteId?: string } {
		if (p.type === 'note') {
			const n = notes.find((n) => n.id === p.id);
			return { text: n?.text ?? '', noteId: n?.id };
		}
		if (p.type === 'sub') {
			const m = sel.mainTopics.find((m) => m.id === p.main);
			const s = m?.subtopics.find((s) => s.id === p.id);
			return { text: s?.text ?? '', noteId: s?.noteId };
		}
		return { text: '' };
	}

	function removeSub(mainId: string, subId: string) {
		const m = sel.mainTopics.find((m) => m.id === mainId);
		if (!m) return;
		const i = m.subtopics.findIndex((s) => s.id === subId);
		if (i >= 0) return m.subtopics.splice(i, 1)[0];
	}

	function addMain(p: DragPayload | null) {
		const src = p ? textOf(p) : { text: '' };
		if (p?.type === 'sub') removeSub(p.main as string, p.id as string);
		const m: MainTopic = { id: uid(), title: src.text, noteId: src.noteId, subtopics: [] };
		sel.mainTopics.push(m);
		if (!p) editing = `main:${m.id}`;
	}

	/** Insert a dragged note/subtopic into `main` before index `at` (default: end). */
	function addSub(main: MainTopic, p: DragPayload, at = main.subtopics.length) {
		if (p.type === 'sub') {
			const fromMain = sel.mainTopics.find((m) => m.id === p.main);
			const fromIdx = fromMain?.subtopics.findIndex((s) => s.id === p.id) ?? -1;
			if (fromMain === main && fromIdx < at) at--;
			const moved = removeSub(p.main as string, p.id as string);
			if (moved) main.subtopics.splice(at, 0, moved);
			return;
		}
		if (p.type === 'main') {
			// Demote a whole main topic: its title becomes a subtopic, its children follow.
			const idx = sel.mainTopics.findIndex((m) => m.id === p.id);
			if (idx < 0 || sel.mainTopics[idx] === main) return;
			const [old] = sel.mainTopics.splice(idx, 1);
			const items = [{ id: uid(), text: old.title, noteId: old.noteId }, ...old.subtopics].filter((s) => s.text);
			main.subtopics.splice(at, 0, ...items);
			return;
		}
		const src = textOf(p);
		if (!src.text) return;
		main.subtopics.splice(at, 0, { id: uid(), text: src.text, noteId: src.noteId });
	}

	function moveMain(p: DragPayload, to: number) {
		const from = sel.mainTopics.findIndex((m) => m.id === p.id);
		if (from < 0) return;
		const [m] = sel.mainTopics.splice(from, 1);
		sel.mainTopics.splice(from < to ? to - 1 : to, 0, m);
	}

	function deleteMain(id: string) {
		const i = sel.mainTopics.findIndex((m) => m.id === id);
		if (i >= 0) sel.mainTopics.splice(i, 1);
	}

	// ── inline editing ─────────────────────────────────────────
	let editing = $state<string | null>(null);
	const focusSelect = (el: HTMLInputElement) => {
		el.focus();
		el.select();
	};

	let newSub = $state<Record<string, string>>({});
	function submitNewSub(m: MainTopic) {
		const text = (newSub[m.id] ?? '').trim();
		if (!text) return;
		m.subtopics.push({ id: uid(), text });
		newSub[m.id] = '';
	}

	// ── AI ─────────────────────────────────────────────────────
	let suggestions = $state<Record<string, string[]>>({});
	let loading = $state<string | null>(null);
	let aiError = $state('');
	async function suggest(m: MainTopic) {
		loading = m.id;
		aiError = '';
		try {
			const { items } = await askAi({
				task: 'subtopics',
				topic: store.data.topic.title,
				subject: store.data.topic.subject,
				level: store.data.topic.level,
				mainTopic: m.title,
				existing: m.subtopics.map((s) => s.text)
			});
			suggestions[m.id] = items;
		} catch (e) {
			aiError = (e as Error).message;
		} finally {
			loading = null;
		}
	}

	// ── AI selection: pick main topics (none named) or fill the named ones ──
	// As soon as one topic is named or filled, all cards (also blank ones) are kept and filled.
	const givenTopics = $derived(
		sel.mainTopics.some((m) => m.title.trim() || m.subtopics.length) ? sel.mainTopics : []
	);
	let selecting = $state(false);
	let undoSnapshot = $state<MainTopic[] | null>(null);

	async function aiSelect() {
		selecting = true;
		aiError = '';
		try {
			const given = givenTopics;
			const { mainTopics } = await askAi<{ mainTopics: { title: string; subtopics: string[] }[] }>({
				task: 'selection',
				topic: store.data.topic.title,
				subject: store.data.topic.subject,
				level: store.data.topic.level,
				notes: notes.map((n) => n.text),
				mainTopics: given.map((m) => ({ title: m.title, subtopics: m.subtopics.map((s) => s.text) }))
			});
			if (!mainTopics.length) throw new Error('Die KI hat keine Hauptthemen geliefert. Versuche es nochmals.');

			undoSnapshot = $state.snapshot(sel.mainTopics) as MainTopic[];
			const noteFor = (text: string) => notes.find((n) => n.text.trim().toLowerCase() === text.toLowerCase())?.id;
			const fill = (m: MainTopic, subs: string[]) => {
				const seen = new Set([m.title.toLowerCase(), ...m.subtopics.map((s) => s.text.toLowerCase())]);
				for (const text of subs) {
					if (m.subtopics.length >= 5) break;
					if (seen.has(text.toLowerCase())) continue;
					seen.add(text.toLowerCase());
					m.subtopics.push({ id: uid(), text, noteId: noteFor(text) });
				}
			};

			if (given.length) {
				// Keep the teacher's topics; only name empty ones and add subtopics.
				given.forEach((m, i) => {
					const r = mainTopics[i];
					if (!r) return;
					if (!m.title.trim() && r.title) {
						m.title = r.title;
						m.noteId = noteFor(r.title);
					}
					fill(m, r.subtopics);
				});
			} else {
				sel.mainTopics = mainTopics.slice(0, 3).map((r) => {
					const m: MainTopic = { id: uid(), title: r.title, noteId: noteFor(r.title), subtopics: [] };
					fill(m, r.subtopics);
					return m;
				});
			}
		} catch (e) {
			aiError = (e as Error).message;
		} finally {
			selecting = false;
		}
	}

	function undoAiSelect() {
		if (undoSnapshot) sel.mainTopics = undoSnapshot;
		undoSnapshot = null;
	}

	const countTone =(n: number) => (n >= 3 && n <= 5 ? 'ok' : n > 5 ? 'many' : 'few');
	const mainTone = $derived(sel.mainTopics.length > 3 ? 'many' : sel.mainTopics.length >= 2 ? 'ok' : 'few');

	const acceptsItem = (p: DragPayload) => p.type === 'note' || p.type === 'sub' || p.type === 'main';
</script>

<DragGhost />

<div class="flex flex-col gap-6 px-5 py-6 xl:flex-row xl:px-8">
	<!-- Brainstorm pile -->
	<section class="xl:w-80 xl:shrink-0" aria-labelledby="pile-h">
		<div class="mb-3 flex items-baseline justify-between gap-2">
			<h2 id="pile-h" class="hand text-xl font-bold">Aus dem Brainstorming</h2>
			<label class="flex items-center gap-1.5 text-xs text-ink-soft">
				<input type="checkbox" bind:checked={hideUsed} /> Verwendete ausblenden
			</label>
		</div>
		{#if notes.length === 0}
			<p class="rounded-md border-[1.5px] border-dashed border-line bg-white/80 p-4 text-sm text-ink-soft">
				Im Brainstorming gibt es noch keine Post-its.
				<button class="underline underline-offset-2" onclick={() => (store.data.currentStep = 2)}>Zurück zum Brainstorming</button>
				oder lege die Hauptthemen direkt rechts an.
			</p>
		{:else}
			<ul class="flex flex-wrap gap-2.5 xl:max-h-[calc(100vh-240px)] xl:overflow-y-auto xl:p-1">
				{#each visibleNotes as n, i (n.id)}
					{@const used = usedNoteIds.has(n.id)}
					<li
						class="postit cursor-grab px-2.5 py-1.5 text-[1.05rem] leading-tight transition-opacity active:cursor-grabbing data-[dragging]:opacity-30"
						class:opacity-45={used}
						data-color={n.color}
						style:rotate="{((i * 37) % 7) - 3}deg"
						title={used ? 'Bereits verwendet' : 'Auf ein Hauptthema ziehen'}
						{@attach draggable(() => ({ payload: { type: 'note', id: n.id }, label: n.text, color: n.color }))}
					>
						{#if used}<span class="mr-0.5 text-s1" aria-label="verwendet">✓</span>{/if}{n.text}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<!-- Funnel -->
	<div class="hidden shrink-0 flex-col items-center justify-start pt-24 text-s3 xl:flex" aria-hidden="true">
		<svg width="48" height="70" viewBox="0 0 48 70">
			<path d="M3 6h42L28 34v22l-8 6V34z" fill="var(--color-s3-wash)" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" />
			<path d="M24 64v4" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
		</svg>
	</div>

	<!-- Main topics -->
	<section class="min-w-0 flex-1" aria-labelledby="main-h">
		<div class="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
			<h2 id="main-h" class="hand text-xl font-bold">Hauptthemen</h2>
			<span class="text-sm" class:text-s1={mainTone === 'ok'} class:text-ink-soft={mainTone === 'few'} class:text-s6={mainTone === 'many'}>
				{sel.mainTopics.length} von 2–3{mainTone === 'many' ? ' – weniger ist oft mehr' : ''}
			</span>
			{#if aiError}<span class="text-sm text-s6" role="alert">{aiError}</span>{/if}
			{#if store.aiReady}
				<div class="ml-auto flex items-center gap-2">
					{#if undoSnapshot}
						<button class="btn btn-ghost px-3 py-1 text-xs" onclick={undoAiSelect}>Rückgängig</button>
					{/if}
					<button
						class="btn px-3 py-1 text-xs"
						onclick={aiSelect}
						disabled={selecting || (notes.length === 0 && givenTopics.length === 0)}
						title={givenTopics.length
							? 'Die KI ergänzt deine Hauptthemen mit passenden Unterthemen aus dem Brainstorming.'
							: 'Die KI wählt 2–3 Hauptthemen mit je 3–5 Unterthemen aus dem Brainstorming.'}
					>
						<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 6.3L20 10l-5.8 1.7L12 18l-2.2-6.3L4 10l5.8-1.7z" fill="currentColor" /></svg>
						{selecting ? 'Wählt aus …' : givenTopics.length ? 'Mit KI ergänzen' : 'Mit KI auswählen'}
					</button>
				</div>
			{/if}
		</div>

		<div class="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
			{#each sel.mainTopics as m, mi (m.id)}
				{@const n = m.subtopics.length}
				{@const tone = countTone(n)}
				{@const color = MAIN_COLORS[mi % MAIN_COLORS.length]}
				{@const zoneId = `main-${m.id}`}
				{@const beforeId = `before-${m.id}`}
				<article
					class="main-card relative flex flex-col rounded-md border-[1.5px] border-ink bg-white transition-shadow"
					class:over={isOver(zoneId)}
					{@attach dropzone(() => ({ id: zoneId, accepts: acceptsItem, ondrop: (p) => addSub(m, p) }))}
				>
					<!-- reorder main topics by dropping a main topic on the left edge -->
					<div
						class="absolute inset-y-0 -left-4 w-4"
						class:reorder-over={isOver(beforeId)}
						{@attach dropzone(() => ({ id: beforeId, accepts: (p) => p.type === 'main' && p.id !== m.id, ondrop: (p) => moveMain(p, mi) }))}
					></div>

					<header
						class="postit flex cursor-grab items-start gap-2 rounded-t-[5px] px-4 pt-3 pb-2.5 active:cursor-grabbing"
						data-color={color}
						style="box-shadow:none"
						{@attach draggable(() => ({ payload: { type: 'main', id: m.id }, label: m.title || 'Hauptthema', color, disabled: editing === `main:${m.id}` }))}
					>
						<span class="hand mt-1 text-sm text-ink-soft">{mi + 1}.</span>
						{#if editing === `main:${m.id}`}
							<input
								class="hand min-w-0 flex-1 rounded bg-white/70 px-1 text-2xl font-bold focus:outline-none"
								bind:value={m.title}
								placeholder="Hauptthema"
								{@attach focusSelect}
								onblur={() => (editing = null)}
								onkeydown={(e) => (e.key === 'Enter' || e.key === 'Escape') && (editing = null)}
							/>
						{:else}
							<button class="hand min-w-0 flex-1 text-left text-2xl leading-tight font-bold" onclick={() => (editing = `main:${m.id}`)} title="Klicken zum Bearbeiten">
								{m.title || 'Hauptthema benennen'}
							</button>
						{/if}
						<button class="btn-ghost -mr-2 rounded-full px-2 text-lg text-ink-soft" aria-label="Hauptthema {m.title} löschen" onclick={() => deleteMain(m.id)} data-nodrag>×</button>
					</header>

					<div class="flex items-center gap-1.5 border-b border-line px-4 py-1.5 text-xs" aria-label="{n} Unterthemen, empfohlen 3 bis 5">
						{#each [1, 2, 3, 4, 5] as d (d)}
							<span class="size-2 rounded-full {d <= n ? (tone === 'many' ? 'bg-s6' : 'bg-s3') : d >= 3 ? 'border border-s3' : 'border border-line'}"></span>
						{/each}
						<span class="ml-1" class:text-s1={tone === 'ok'} class:text-ink-faint={tone === 'few'} class:text-s6={tone === 'many'}>
							{n} {n === 1 ? 'Unterthema' : 'Unterthemen'}{tone === 'many' ? ' – eher zu viele' : ''}
						</span>
					</div>

					<ul class="flex-1 space-y-1 px-3 py-2">
						{#each m.subtopics as s, si (s.id)}
							{@const subZone = `sub-${s.id}`}
							<li
								class="sub group flex items-center gap-2 rounded px-1.5 py-1 data-[dragging]:opacity-30"
								class:insert-before={isOver(subZone)}
								{@attach dropzone(() => ({ id: subZone, accepts: (p) => acceptsItem(p) && p.id !== s.id, ondrop: (p) => addSub(m, p, si) }))}
								{@attach draggable(() => ({ payload: { type: 'sub', id: s.id, main: m.id }, label: s.text, color, disabled: editing === `sub:${s.id}` }))}
							>
								<span class="cursor-grab text-ink-faint select-none" aria-hidden="true">–</span>
								{#if editing === `sub:${s.id}`}
									<input
										class="hand min-w-0 flex-1 rounded border border-line bg-white px-1 text-lg focus:outline-none"
										bind:value={s.text}
										{@attach focusSelect}
										onblur={() => {
											editing = null;
											if (!s.text.trim()) removeSub(m.id, s.id);
										}}
										onkeydown={(e) => (e.key === 'Enter' || e.key === 'Escape') && (e.currentTarget as HTMLInputElement).blur()}
									/>
								{:else}
									<button class="hand min-w-0 flex-1 cursor-grab text-left text-lg leading-snug" onclick={() => (editing = `sub:${s.id}`)}>{s.text}</button>
								{/if}
								<button class="rounded-full px-1.5 text-ink-faint opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="{s.text} entfernen" onclick={() => removeSub(m.id, s.id)} data-nodrag>×</button>
							</li>
						{/each}
						{#if n === 0}
							<li class="rounded border-[1.5px] border-dashed border-line px-3 py-4 text-center text-sm text-ink-faint">
								Post-its hierher ziehen
							</li>
						{/if}
					</ul>

					<form class="flex gap-2 px-3 pb-3" onsubmit={(e) => { e.preventDefault(); submitNewSub(m); }}>
						<input class="field py-1 text-sm" placeholder="Unterthema eintippen" bind:value={newSub[m.id]} aria-label="Neues Unterthema für {m.title}" />
						{#if store.aiReady}
							<button type="button" class="btn shrink-0 px-2.5 py-1 text-xs" disabled={loading === m.id || !m.title} onclick={() => suggest(m)}>
								{loading === m.id ? '…' : 'Vorschläge'}
							</button>
						{/if}
					</form>
					{#if suggestions[m.id]?.length}
						<div class="flex flex-wrap gap-1.5 border-t border-dashed border-line px-3 py-2.5">
							{#each suggestions[m.id] as sug (sug)}
								<button
									class="rounded-full border border-dashed border-ink-faint px-2.5 py-0.5 text-sm hover:border-solid hover:bg-s3-wash"
									onclick={() => {
										m.subtopics.push({ id: uid(), text: sug });
										suggestions[m.id] = suggestions[m.id].filter((x) => x !== sug);
									}}>+ {sug}</button
								>
							{/each}
							<button class="px-1 text-xs text-ink-faint underline" onclick={() => (suggestions[m.id] = [])}>Ausblenden</button>
						</div>
					{/if}
				</article>
			{/each}

			<!-- New main topic: drop a note here or click -->
			<button
				class="new-main grid min-h-48 place-items-center rounded-md border-2 border-dashed border-ink-faint p-6 text-center text-ink-soft transition-colors hover:border-ink hover:text-ink"
				class:over={isOver('new-main')}
				onclick={() => addMain(null)}
				{@attach dropzone(() => ({ id: 'new-main', accepts: (p) => p.type === 'note' || p.type === 'sub', ondrop: (p) => addMain(p) }))}
			>
				<span>
					<span class="hand block text-2xl font-bold">+ Hauptthema</span>
					<span class="mt-1 block text-sm">Post-it hierher ziehen oder klicken</span>
				</span>
			</button>
		</div>
	</section>
</div>

<style>
	.main-card {
		box-shadow: 3px 3px 0 var(--color-ink);
	}
	.main-card.over {
		box-shadow: 0 0 0 4px var(--color-s3), 3px 3px 0 var(--color-ink);
	}
	.new-main.over {
		border-color: var(--color-s3);
		background: var(--color-s3-wash);
		color: var(--color-ink);
	}
	.sub.insert-before {
		box-shadow: inset 0 3px 0 var(--color-s3);
	}
	.sub:hover {
		background: var(--color-paper);
	}
	.reorder-over {
		background: linear-gradient(90deg, transparent 40%, var(--color-s3) 40% 70%, transparent 70%);
	}
</style>
