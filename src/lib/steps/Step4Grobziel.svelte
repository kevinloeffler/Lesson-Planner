<script lang="ts">
	import { getLesson } from '#lib/lesson/store.svelte.ts';
	import { askAi } from '#lib/lesson/ai.ts';

	const store = getLesson();
	const goal = store.data.goal;
	const mains = $derived(store.data.selection.mainTopics.filter((m) => m.title.trim()));

	const STARTER = 'Am Ende der Lektion können die Schülerinnen und Schüler';

	// Observable verbs ("Operatoren"), grouped from simple to complex.
	const VERBS: { level: string; verbs: string[] }[] = [
		{ level: 'Wiedergeben', verbs: ['nennen', 'aufzählen', 'beschriften', 'benennen'] },
		{ level: 'Verstehen', verbs: ['beschreiben', 'erklären', 'zusammenfassen', 'einordnen'] },
		{ level: 'Anwenden', verbs: ['anwenden', 'berechnen', 'durchführen', 'darstellen'] },
		{ level: 'Analysieren', verbs: ['vergleichen', 'unterscheiden', 'begründen', 'untersuchen'] },
		{ level: 'Beurteilen & Gestalten', verbs: ['beurteilen', 'Stellung nehmen', 'entwickeln', 'gestalten'] }
	];
	const ALL_VERBS = VERBS.flatMap((v) => v.verbs);

	let ta: HTMLTextAreaElement;

	if (!goal.text) goal.text = `${STARTER} `;

	function insert(word: string) {
		const start = ta?.selectionStart ?? goal.text.length;
		const end = ta?.selectionEnd ?? goal.text.length;
		const before = goal.text.slice(0, start).replace(/\s*$/, ' ');
		goal.text = before + word + goal.text.slice(end);
		const pos = before.length + word.length;
		requestAnimationFrame(() => {
			ta?.focus();
			ta?.setSelectionRange(pos, pos);
		});
	}

	// Light-weight checks, phrased as prompts rather than errors.
	const body = $derived(goal.text.replace(STARTER, '').trim());
	const checks = $derived([
		{ ok: body.length > 8, text: 'Das Ziel beschreibt, was die Klasse am Schluss kann.' },
		{ ok: ALL_VERBS.some((v) => goal.text.toLowerCase().includes(v.toLowerCase())), text: 'Es enthält ein beobachtbares Verb (z. B. erklären, vergleichen).' },
		{ ok: !/\b(wissen|kennen|verstehen|lernen)\b/i.test(body), text: 'Es vermeidet schwer überprüfbare Wörter wie «wissen», «kennen», «verstehen».' },
		{ ok: goal.text.split(/[.!?]/).filter((s) => s.trim()).length <= 1, text: 'Es ist ein einziger Satz.' }
	]);

	let suggestions = $state<string[]>([]);
	let loading = $state(false);
	let aiError = $state('');
	async function suggest() {
		loading = true;
		aiError = '';
		try {
			const { items } = await askAi({
				task: 'goal',
				topic: store.data.topic.title,
				subject: store.data.topic.subject,
				level: store.data.topic.level,
				durationMin: store.data.topic.durationMin,
				mainTopics: mains.map((m) => ({ title: m.title, subtopics: m.subtopics.map((s) => s.text) }))
			});
			suggestions = items;
		} catch (e) {
			aiError = (e as Error).message;
		} finally {
			loading = false;
		}
	}
</script>

<div class="mx-auto grid max-w-5xl gap-8 px-6 py-10 lg:grid-cols-[1fr_17rem] lg:px-10">
	<div>
		<div class="flex items-start gap-6">
			<svg class="hidden shrink-0 sm:block" width="96" height="96" viewBox="0 0 100 100" aria-hidden="true">
				<circle cx="46" cy="54" r="40" fill="#fff" stroke="var(--color-s6)" stroke-width="9" />
				<circle cx="46" cy="54" r="24" fill="#fff" stroke="var(--color-s6)" stroke-width="9" />
				<circle cx="46" cy="54" r="8" fill="var(--color-s6)" />
				<path d="M48 52 88 12" stroke="var(--color-ink)" stroke-width="3.5" stroke-linecap="round" />
				<path d="M80 8l10 2 2 10-6-1-5-5z" fill="var(--color-s4)" stroke="var(--color-ink)" stroke-width="2" />
			</svg>

			<!-- The goal card from the infographic -->
			<div class="card relative flex-1 rotate-[-0.6deg] bg-white px-6 pt-5 pb-4">
				<label for="goal" class="sr-only">Grobziel</label>
				<textarea
					id="goal"
					bind:this={ta}
					bind:value={goal.text}
					rows="4"
					class="hand w-full resize-none bg-transparent text-[1.75rem] leading-snug focus:outline-none"
				></textarea>
				<div class="mt-1 flex items-center justify-between gap-3 border-t border-dashed border-line pt-2">
					<button class="text-xs text-ink-faint underline underline-offset-2" onclick={() => (goal.text = `${STARTER} `)}>Satzanfang zurücksetzen</button>
					{#if store.aiReady}
						<button class="btn px-3 py-1 text-xs" onclick={suggest} disabled={loading}>{loading ? 'Formuliert …' : 'Formulierungen vorschlagen'}</button>
					{/if}
				</div>
			</div>
		</div>

		{#if aiError}<p class="mt-3 text-sm text-s6" role="alert">{aiError}</p>{/if}
		{#if suggestions.length}
			<ul class="mt-4 space-y-2 sm:ml-[120px]">
				{#each suggestions as s (s)}
					<li>
						<button
							class="hand w-full rounded-md border-[1.5px] border-dashed border-s4 bg-s4-wash/60 px-4 py-2 text-left text-lg leading-snug hover:border-solid"
							onclick={() => {
								goal.text = s;
								suggestions = [];
							}}
						>
							{s}
						</button>
					</li>
				{/each}
			</ul>
		{/if}

		<ul class="mt-6 space-y-1.5 sm:ml-[120px]" aria-label="Checkliste Grobziel">
			{#each checks as c (c.text)}
				<li class="flex items-start gap-2 text-sm" class:text-ink-soft={!c.ok}>
					<span class="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] text-white" style:background={c.ok ? 'var(--color-s1)' : 'var(--color-line)'}>✓</span>
					{c.text}
				</li>
			{/each}
		</ul>

		<div class="mt-8 sm:ml-[120px]">
			<label class="label" for="details">Feinziele und Notizen (optional)</label>
			<textarea id="details" class="field min-h-24" bind:value={goal.details} placeholder="Was soll konkret beobachtbar sein? Woran erkennst du, dass das Ziel erreicht ist?"></textarea>
		</div>
	</div>

	<aside class="space-y-6">
		<div>
			<h2 class="hand text-xl font-bold">Verben zum Einfügen</h2>
			<p class="mb-2 text-xs text-ink-soft">Von einfach bis anspruchsvoll. Klick fügt das Verb an der Cursorposition ein.</p>
			{#each VERBS as g (g.level)}
				<p class="mt-2 text-xs font-semibold text-ink-soft">{g.level}</p>
				<div class="mt-1 flex flex-wrap gap-1">
					{#each g.verbs as v (v)}
						<button class="rounded-full border border-line bg-white px-2 py-0.5 text-sm hover:border-s4 hover:bg-s4-wash" onclick={() => insert(v)}>{v}</button>
					{/each}
				</div>
			{/each}
		</div>
		{#if mains.length}
			<div>
				<h2 class="hand text-xl font-bold">Deine Hauptthemen</h2>
				<ul class="mt-1 space-y-1 text-sm">
					{#each mains as m (m.id)}
						<li>
							<span class="font-semibold">{m.title}</span>
							{#if m.subtopics.length}<span class="text-ink-soft"> – {m.subtopics.map((s) => s.text).join(', ')}</span>{/if}
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</aside>
</div>

<style>
	.card {
		border: 1.5px solid var(--color-ink);
		box-shadow: 5px 6px 0 -1px rgb(29 42 53 / 0.12);
	}
</style>
