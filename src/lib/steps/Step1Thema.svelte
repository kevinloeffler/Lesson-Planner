<script lang="ts">
	import { getLesson } from '#lib/lesson/store.svelte.ts';

	const store = getLesson();
	const t = store.data.topic;

	let titleEl: HTMLTextAreaElement;
	$effect(() => {
		if (!t.title) titleEl?.focus();
	});

</script>

<div class="mx-auto flex max-w-4xl flex-col items-start gap-10 px-6 py-10 lg:flex-row lg:px-10">
	<!-- The notepad from the infographic: the topic is written by hand. -->
	<div class="pad relative w-full max-w-md shrink-0 -rotate-2 bg-white px-7 pt-10 pb-8">
		<div class="rings" aria-hidden="true"></div>
		<label for="topic" class="hand text-lg text-ink-soft">Um was geht es?</label>
		<textarea
			id="topic"
			bind:this={titleEl}
			bind:value={t.title}
			rows="3"
			placeholder="Thema …"
			class="hand mt-1 w-full resize-none bg-transparent text-[2.6rem] leading-[1.15] font-bold placeholder:text-ink-faint/60 focus:outline-none"
			onkeydown={(e) => {
				if (e.key === 'Enter' && !e.shiftKey) {
					e.preventDefault();
					(document.getElementById('level') as HTMLInputElement)?.focus();
				}
			}}
		></textarea>
		<svg class="mt-1 text-s1" height="10" width="70%" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden="true">
			<path d="M2 6 C 50 2, 120 9, 198 4" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" />
		</svg>
	</div>

	<div class="w-full max-w-md space-y-5 rounded-md border-[1.5px] border-line bg-white/90 p-6">
		<div class="grid grid-cols-2 gap-4">
			<div class="col-span-2">
				<label class="label" for="level">Klasse / Gruppe</label>
				<input id="level" class="field" bind:value={t.level} placeholder="z. B. 5a, Halbklasse" />
			</div>
			<div class="col-span-2 sm:col-span-1">
				<label class="label" for="date">Datum</label>
				<input id="date" type="date" class="field" bind:value={t.date} />
			</div>
			<div class="col-span-2 sm:col-span-1">
				<label class="label" for="duration">Dauer</label>
				<div class="flex items-center gap-2">
					<input
						id="duration"
						type="number"
						min="5"
						max="480"
						step="5"
						class="field w-24"
						bind:value={t.durationMin}
					/>
					<span class="text-sm text-ink-soft">Min.</span>
				</div>
			</div>
		</div>
		<div>
			<label class="label" for="notes">Erste Gedanken (optional)</label>
			<textarea
				id="notes"
				class="field min-h-28"
				bind:value={t.notes}
				placeholder="Was weiss die Klasse schon? Gibt es einen Anlass, eine Leitfrage, Vorgaben aus dem Lehrplan?"
			></textarea>
		</div>
	</div>
</div>

<style>
	.pad {
		border: 1.5px solid var(--color-ink);
		box-shadow: 6px 8px 0 -1px rgb(29 42 53 / 0.12);
		background-image: repeating-linear-gradient(
			transparent 0 2.95rem,
			var(--color-grid) 2.95rem calc(2.95rem + 1px)
		);
		background-position: 0 4.6rem;
	}
	/* Spiral binding */
	.rings {
		position: absolute;
		top: -12px;
		left: 22px;
		right: 22px;
		height: 24px;
		background: radial-gradient(circle at 50% 60%, white 4px, var(--color-ink) 5px, var(--color-ink) 6.5px, transparent 7px) 0 0 / 26px 24px repeat-x;
	}
</style>
