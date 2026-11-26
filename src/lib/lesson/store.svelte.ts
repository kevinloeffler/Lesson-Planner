import { getContext, setContext } from 'svelte';
import type { LessonData } from './types';

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

const KEY = Symbol('lesson');

/**
 * Reactive lesson document with debounced autosave to /api/lessons/[id].
 * Components mutate `lesson.data` directly (deep $state); an $effect in the
 * editor layout calls `touch()` whenever the serialized document changes.
 */
export class LessonStore {
	id: string;
	data: LessonData = $state()!;
	saveState: SaveState = $state('saved');
	lastSavedAt: number | null = $state(null);

	#timer: ReturnType<typeof setTimeout> | null = null;
	#lastJson = '';

	/** Whether the user has configured an AI endpoint (shows "Vorschläge" buttons). */
	aiReady: boolean;

	constructor(id: string, data: LessonData, aiReady = false) {
		this.id = id;
		this.aiReady = aiReady;
		this.data = data;
		this.#lastJson = JSON.stringify(data);
	}

	/** Schedule a save if the document changed since the last save. */
	touch(json: string) {
		if (json === this.#lastJson) return;
		this.saveState = 'dirty';
		if (this.#timer) clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.save(), 700);
	}

	async save() {
		if (this.#timer) {
			clearTimeout(this.#timer);
			this.#timer = null;
		}
		const json = JSON.stringify(this.data);
		if (json === this.#lastJson) {
			this.saveState = 'saved';
			return;
		}
		this.saveState = 'saving';
		try {
			const res = await fetch(`/api/lessons/${this.id}`, {
				method: 'PUT',
				headers: { 'content-type': 'application/json' },
				body: json,
				keepalive: json.length < 60_000
			});
			if (!res.ok) throw new Error(String(res.status));
			this.#lastJson = json;
			this.lastSavedAt = Date.now();
			// Something may have changed while the request was in flight.
			this.saveState = JSON.stringify(this.data) === json ? 'saved' : 'dirty';
			if (this.saveState === 'dirty') this.touch(JSON.stringify(this.data));
		} catch {
			this.saveState = 'error';
			this.#timer = setTimeout(() => this.save(), 4000);
		}
	}

	get pending() {
		return this.saveState === 'dirty' || this.saveState === 'saving';
	}
}

export const setLesson = (s: LessonStore) => setContext(KEY, s);
export const getLesson = () => getContext<LessonStore>(KEY);
