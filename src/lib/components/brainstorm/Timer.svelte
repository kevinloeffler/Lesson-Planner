<script lang="ts">
	import { untrack } from 'svelte';
	import { getLesson } from '#lib/lesson/store.svelte.ts';

	/**
	 * Countdown for the quick first brainstorming round.
	 * Persisted in the lesson: `timerStartedAt` is set while running,
	 * `timerSeconds` holds the remaining seconds at that start (or while paused).
	 */

	const store = getLesson();
	const bs = $derived(store.data.brainstorm);
	const PRESETS = [3, 5, 10];

	let duration = $state(
		untrack(() => {
			const s = store.data.brainstorm.timerSeconds;
			return PRESETS.includes(s / 60) ? s / 60 : 5;
		})
	);
	let now = $state(Date.now());

	$effect(() => {
		if (!bs.timerStartedAt) return;
		now = Date.now();
		const t = setInterval(() => (now = Date.now()), 250);
		return () => clearInterval(t);
	});

	const remaining = $derived(
		Math.max(0, bs.timerStartedAt ? bs.timerSeconds - (now - bs.timerStartedAt) / 1000 : bs.timerSeconds)
	);
	const running = $derived(!!bs.timerStartedAt && remaining > 0);
	const done = $derived(remaining <= 0);
	const fraction = $derived(Math.min(1, remaining / (duration * 60)));
	const label = $derived(
		`${Math.floor(Math.ceil(remaining) / 60)}:${String(Math.ceil(remaining) % 60).padStart(2, '0')}`
	);

	const R = 13;
	const C = 2 * Math.PI * R;

	function start() {
		if (done) reset();
		now = Date.now();
		bs.timerStartedAt = Date.now();
	}
	function pause() {
		bs.timerSeconds = Math.ceil(remaining);
		bs.timerStartedAt = null;
	}
	function reset() {
		bs.timerStartedAt = null;
		bs.timerSeconds = duration * 60;
	}
	function choose(m: number) {
		duration = m;
		reset();
	}
</script>

<div class="flex flex-wrap items-center gap-2">
	<div class="timer flex items-center gap-2 rounded-full border-[1.5px] bg-white py-1 pr-3 pl-1" class:done>
		<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
			<circle cx="16" cy="16" r={R} fill="none" stroke="var(--color-grid)" stroke-width="3" />
			<circle
				cx="16"
				cy="16"
				r={R}
				fill="none"
				stroke={done ? 'var(--color-s6)' : 'var(--color-s2)'}
				stroke-width="3"
				stroke-linecap="round"
				stroke-dasharray={C}
				stroke-dashoffset={C * (1 - fraction)}
				transform="rotate(-90 16 16)"
				style="transition: stroke-dashoffset 0.25s linear"
			/>
		</svg>
		<span class="w-11 font-semibold tabular-nums" role="timer" aria-live="off">{label}</span>
		{#if running}
			<button class="btn btn-ghost px-2.5 py-0.5 text-xs" onclick={pause}>Pause</button>
		{:else}
			<button class="btn btn-ghost px-2.5 py-0.5 text-xs" onclick={start}>
				{done ? 'Neu starten' : bs.timerStartedAt === null && bs.timerSeconds < duration * 60 ? 'Weiter' : 'Start'}
			</button>
		{/if}
		{#if !running && bs.timerSeconds !== duration * 60}
			<button class="btn btn-ghost px-2.5 py-0.5 text-xs" onclick={reset}>Zurücksetzen</button>
		{/if}
	</div>

	{#if !running}
		<div class="flex gap-0.5" role="group" aria-label="Dauer">
			{#each PRESETS as m (m)}
				<button
					class="rounded-full px-2 py-0.5 text-xs font-semibold {duration === m ? 'bg-ink text-white' : 'text-ink-soft hover:bg-grid'}"
					aria-pressed={duration === m}
					onclick={() => choose(m)}>{m} Min.</button
				>
			{/each}
		</div>
	{/if}

	{#if done}
		<span class="hand text-lg font-bold text-s6">Zeit um!</span>
	{/if}
</div>

<style>
	.timer {
		border-color: var(--color-line);
	}
	.timer.done {
		border-color: var(--color-s6);
		animation: breathe 1.6s ease-in-out infinite;
	}
	@keyframes breathe {
		50% {
			box-shadow: 0 0 0 6px color-mix(in srgb, var(--color-s6) 18%, transparent);
		}
	}
</style>
