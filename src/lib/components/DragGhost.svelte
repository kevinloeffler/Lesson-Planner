<script lang="ts">
	import { drag } from '#lib/dnd.svelte.ts';
</script>

{#if drag.current}
	<div
		class="postit pointer-events-none fixed z-[100] max-w-56 -translate-x-1/2 -translate-y-1/2 rotate-3 px-3 py-2 text-lg leading-tight"
		data-color={drag.current.color ?? 'yellow'}
		style:left="{drag.current.x}px"
		style:top="{drag.current.y}px"
		style:box-shadow="0 18px 30px -10px rgb(0 0 0 / .4)"
		aria-hidden="true"
	>
		{drag.current.label}
	</div>
{/if}
