<script lang="ts">
	import { getLesson } from '#lib/lesson/store.svelte.ts';

	const store = getLesson();
	const text = $derived(
		{
			saved: 'Gespeichert',
			dirty: 'Änderungen …',
			saving: 'Speichert …',
			error: 'Nicht gespeichert, neuer Versuch …'
		}[store.saveState]
	);
</script>

<span
	class="hidden shrink-0 items-center gap-1.5 text-xs sm:flex"
	class:text-ink-faint={store.saveState !== 'error'}
	class:text-s6={store.saveState === 'error'}
	role="status"
>
	<span
		class="size-1.5 rounded-full"
		style:background={store.saveState === 'saved' ? 'var(--color-s1)' : store.saveState === 'error' ? 'var(--color-s6)' : 'var(--color-s3)'}
	></span>
	{text}
</span>
