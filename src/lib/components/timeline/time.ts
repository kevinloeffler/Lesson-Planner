import type { LessonData, TimelineBlock } from '#lib/lesson/types.ts';

/**
 * The lesson start time (e.g. "08:20") is stored as an extra field on
 * `timeline`. normalizeLesson() spreads the saved timeline object, so the
 * field survives a reload without a schema change.
 */
type TimelineWithStart = LessonData['timeline'] & { startTime?: string };

export const getStartTime = (d: LessonData) => (d.timeline as TimelineWithStart).startTime ?? '';
export const setStartTime = (d: LessonData, v: string) => {
	(d.timeline as TimelineWithStart).startTime = v;
};

/** "08:20" + 25 min → "08:45"; null when no valid start time. */
export function clock(start: string, offsetMin: number): string | null {
	const m = /^(\d{1,2}):(\d{2})/.exec(start);
	if (!m) return null;
	const t = (((+m[1] * 60 + +m[2] + offsetMin) % 1440) + 1440) % 1440;
	return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** Label for a range: real clock times if a start time is set, else minute offsets. */
export function rangeLabel(start: string, from: number, to: number): string {
	const a = clock(start, from);
	const b = clock(start, to);
	return a && b ? `${a}–${b}` : `${from}'–${to}'`;
}

/** Start offset in minutes of every block, in order. */
export function offsets(blocks: TimelineBlock[]): number[] {
	let cum = 0;
	return blocks.map((b) => {
		const s = cum;
		cum += b.minutes;
		return s;
	});
}

/** Clamp an insertion index so a leading 'start' and trailing 'end' block stay pinned. */
export function clampIndex(list: { kind: string }[], idx: number): number {
	const min = list[0]?.kind === 'start' ? 1 : 0;
	const max = list.at(-1)?.kind === 'end' ? list.length - 1 : list.length;
	return Math.max(min, Math.min(Math.max(min, max), idx));
}

/**
 * Where should an item of `size` minutes whose centre is at `centerMin` be
 * inserted among `list` (laid out without it)? The swap boundary for item i
 * is its own midpoint shifted by half the dragged item's size.
 */
export function insertionIndex(
	list: { minutes: number; kind: string }[],
	centerMin: number,
	size: number
): number {
	let cum = 0;
	let idx = list.length;
	for (let i = 0; i < list.length; i++) {
		if (centerMin < cum + list[i].minutes / 2 + size / 2) {
			idx = i;
			break;
		}
		cum += list[i].minutes;
	}
	return clampIndex(list, idx);
}
