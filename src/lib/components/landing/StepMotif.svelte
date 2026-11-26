<script lang="ts">
	/** Small hand-drawn motifs echoing the infographic, one per step. */
	let { n, color }: { n: number; color: string } = $props();
</script>

<svg viewBox="0 0 80 64" width="80" height="64" aria-hidden="true" class="shrink-0" style:color={color}>
	<g fill="none" stroke="var(--color-ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		{#if n === 1}
			<!-- notepad with "Thema" scribble and a pen -->
			<g transform="rotate(-6 34 34)">
				<rect x="12" y="12" width="40" height="42" rx="2" fill="white" />
				{#each [18, 24, 30, 36, 42, 48] as x (x)}<circle cx={x} cy="12" r="2" fill="white" />{/each}
				<path d="M19 33c4-3 8 2 12-1s7 1 13-1" stroke="currentColor" stroke-width="3" />
				<path d="M19 42h18" stroke="var(--color-grid)" />
			</g>
			<path d="M60 14l8 4-14 32-6 3 0-7z" fill="white" />
			<path d="M58 18l8 4" stroke="currentColor" stroke-width="3" />
		{:else if n === 2}
			<!-- brain with post-its -->
			<path d="M40 10c-6-4-15-1-15 6-6 1-8 8-4 12-3 5 1 11 7 10 2 4 8 5 12 1 4 4 10 3 12-1 6 1 10-5 7-10 4-4 2-11-4-12 0-7-9-10-15-6z" fill="#f3ecfb" />
			<path d="M40 11v26M33 18c3 2 3 6 0 8M47 18c-3 2-3 6 0 8" />
			<rect x="8" y="44" width="14" height="13" fill="var(--color-note-yellow)" transform="rotate(-8 15 50)" />
			<rect x="33" y="47" width="14" height="13" fill="var(--color-note-green)" />
			<rect x="58" y="44" width="14" height="13" fill="var(--color-note-blue)" transform="rotate(7 65 50)" />
		{:else if n === 3}
			<!-- post-its falling into a funnel -->
			<rect x="18" y="4" width="11" height="10" fill="var(--color-note-yellow)" transform="rotate(-8 23 9)" />
			<rect x="34" y="3" width="11" height="10" fill="var(--color-note-green)" />
			<rect x="50" y="4" width="11" height="10" fill="var(--color-note-blue)" transform="rotate(8 55 9)" />
			<path d="M14 20h52L46 40v12l-12 6V40z" fill="white" />
			<path d="M14 20h52" stroke="currentColor" stroke-width="3" />
		{:else if n === 4}
			<!-- target with arrow -->
			<circle cx="32" cy="36" r="22" fill="white" stroke="#cf4c47" stroke-width="5" />
			<circle cx="32" cy="36" r="12" fill="white" stroke="#cf4c47" stroke-width="5" />
			<circle cx="32" cy="36" r="3.5" fill="#cf4c47" stroke="none" />
			<path d="M33 35L70 8" />
			<path d="M64 6l8 1 0 8-5-1z" fill="currentColor" />
		{:else if n === 5}
			<!-- timeline bar between start and end -->
			<rect x="8" y="22" width="13" height="14" fill="var(--color-note-yellow)" />
			<rect x="21" y="22" width="16" height="14" fill="var(--color-note-green)" />
			<rect x="37" y="22" width="14" height="14" fill="var(--color-note-blue)" />
			<rect x="51" y="22" width="12" height="14" fill="var(--color-note-violet)" />
			<rect x="63" y="22" width="9" height="14" fill="var(--color-note-pink)" />
			<circle cx="8" cy="29" r="3" fill="var(--color-ink)" />
			<circle cx="72" cy="29" r="3" fill="var(--color-ink)" />
			<path d="M8 52V42m-3 3 3-3 3 3M72 52V42m-3 3 3-3 3 3" />
		{:else}
			<!-- plan sheet with coloured rows -->
			<rect x="14" y="6" width="44" height="54" rx="2" fill="white" transform="rotate(-4 36 33)" />
			<g transform="rotate(-4 36 33)">
				<path d="M20 14h32" stroke="currentColor" stroke-width="3" />
				<rect x="20" y="22" width="9" height="6" fill="var(--color-note-yellow)" />
				<rect x="20" y="33" width="9" height="6" fill="var(--color-note-green)" />
				<rect x="20" y="44" width="9" height="6" fill="var(--color-note-blue)" />
				<path d="M33 25h18M33 36h15M33 47h17" stroke="var(--color-ink-faint)" />
			</g>
			<path d="M66 18l6 3-10 30-5 3 0-6z" fill="white" />
		{/if}
	</g>
</svg>
