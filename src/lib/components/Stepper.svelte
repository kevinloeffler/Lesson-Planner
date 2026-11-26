<script lang="ts">
	import { STEPS } from '#lib/lesson/defaults.ts';

	let { current, onselect }: { current: number; onselect: (n: number) => void } = $props();
</script>

<nav class="no-print sticky top-[57px] z-30 h-[88px] border-b border-line bg-white/95 backdrop-blur" aria-label="Schritte">
	<ol class="mx-auto flex h-full max-w-6xl items-center gap-1 overflow-x-auto px-4">
		{#each STEPS as s, i (s.n)}
			<li class="flex shrink-0 items-center">
				<button
					class="step flex items-center gap-2.5 rounded-full py-1.5 pr-3.5 pl-1.5"
					class:active={s.n === current}
					aria-current={s.n === current ? 'step' : undefined}
					onclick={() => onselect(s.n)}
					style:--c={s.color}
				>
					<span class="num hand grid size-10 place-items-center rounded-full text-xl font-bold">{s.n}</span>
					<span class="text-left text-[0.95rem] leading-tight font-semibold whitespace-nowrap">{s.title.replace(' definieren', '').replace(' erstellen', '').replace('Lektionsplanung übertragen', 'Übertragen')}</span>
				</button>
				{#if i < STEPS.length - 1}
					<svg class="mx-1 shrink-0 text-ink-faint" width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
						<path d="M1 7h18m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
					</svg>
				{/if}
			</li>
		{/each}
	</ol>
</nav>

<style>
	.num {
		border: 2px solid var(--c);
		color: var(--c);
		background: white;
		transition: background 0.15s, color 0.15s;
	}
	.step {
		color: var(--color-ink-soft);
	}
	.step:hover .num {
		background: color-mix(in srgb, var(--c) 12%, white);
	}
	.step.active {
		color: var(--color-ink);
		background: color-mix(in srgb, var(--c) 12%, white);
	}
	.step.active .num {
		background: var(--c);
		color: white;
	}
</style>
