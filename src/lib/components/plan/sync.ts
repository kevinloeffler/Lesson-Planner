import { uid } from '#lib/lesson/defaults.ts';
import type { LessonData, PlanRow } from '#lib/lesson/types.ts';
import { getStartTime, offsets, rangeLabel, setStartTime } from '#lib/components/timeline/time.ts';

/** Text for the role columns of a block. */
export function roleCells(d: LessonData, blockId: string): Partial<Record<'time' | 'phase' | 'content', string>> {
	const blocks = d.timeline.blocks;
	const i = blocks.findIndex((b) => b.id === blockId);
	if (i < 0) return {};
	const b = blocks[i];
	const start = offsets(blocks)[i];
	const subs = d.selection.mainTopics.flatMap((m) => m.subtopics);
	const subTexts = b.subtopicIds.map((id) => subs.find((s) => s.id === id)?.text).filter(Boolean) as string[];
	const content = [...subTexts.map((t) => `– ${t}`), b.note.trim()].filter(Boolean).join('\n');
	return {
		time: `${rangeLabel(getStartTime(d), start, start + b.minutes)}\n${b.minutes} Min.`,
		phase: b.title,
		content
	};
}

const hasOwnContent = (d: LessonData, r: PlanRow) =>
	d.plan.columns.some((c) => !c.role && (r.cells[c.id] ?? '').trim());

/**
 * Rebuild rows from the timeline: one row per block (in timeline order).
 * Role columns are overwritten; the user's text in other columns is kept.
 * Free rows (not linked to a block) keep their position after the row they
 * followed. Rows of deleted blocks survive as free rows if they hold text.
 */
export function syncFromTimeline(d: LessonData) {
	const blockIds = new Set(d.timeline.blocks.map((b) => b.id));
	const existing = new Map(d.plan.rows.filter((r) => r.blockId && blockIds.has(r.blockId)).map((r) => [r.blockId!, r]));

	// Free rows, grouped by the linked row they followed.
	const after = new Map<string, PlanRow[]>();
	let prev = '__top';
	for (const r of d.plan.rows) {
		if (r.blockId && blockIds.has(r.blockId)) {
			prev = r.blockId;
			continue;
		}
		if (r.blockId && !hasOwnContent(d, r)) continue; // orphaned and empty → drop
		const free = { ...r, blockId: undefined };
		after.set(prev, [...(after.get(prev) ?? []), free]);
	}

	const rows: PlanRow[] = [...(after.get('__top') ?? [])];
	for (const b of d.timeline.blocks) {
		const r = existing.get(b.id) ?? { id: uid(), blockId: b.id, cells: {} };
		const roles = roleCells(d, b.id);
		for (const c of d.plan.columns) if (c.role) r.cells[c.id] = roles[c.role] ?? '';
		rows.push(r);
		rows.push(...(after.get(b.id) ?? []));
	}
	d.plan.rows = rows;
}

/** Is the table out of date compared to the timeline? */
export function isOutOfSync(d: LessonData): boolean {
	const linked = d.plan.rows.filter((r) => r.blockId).map((r) => r.blockId);
	const ids = d.timeline.blocks.map((b) => b.id);
	if (linked.join() !== ids.join()) return true;
	return d.plan.rows.some((r) => {
		if (!r.blockId) return false;
		const roles = roleCells(d, r.blockId);
		return d.plan.columns.some((c) => c.role && (r.cells[c.id] ?? '') !== (roles[c.role] ?? ''));
	});
}

export function toMarkdown(d: LessonData): string {
	const esc = (s: string) => (s ?? '').replace(/\|/g, '\\|').replace(/\n/g, '<br>');
	const t = d.topic;
	const head = [
		`# Unterrichtsplanung: ${t.title || 'Ohne Thema'}`,
		'',
		[t.level && `**Klasse/Gruppe:** ${t.level}`, t.date && `**Datum:** ${t.date}`, getStartTime(d) && `**Beginn:** ${getStartTime(d)}`, `**Dauer:** ${t.durationMin} Min.`]
			.filter(Boolean)
			.join('  \n'),
		'',
		d.goal.text ? `**Grobziel:** ${d.goal.text}` : null,
		''
	].filter((x): x is string => x !== null);
	const cols = d.plan.columns;
	const table = [
		`| ${cols.map((c) => esc(c.label)).join(' | ')} |`,
		`| ${cols.map(() => '---').join(' | ')} |`,
		...d.plan.rows.map((r) => `| ${cols.map((c) => esc(r.cells[c.id] ?? '')).join(' | ')} |`)
	];
	return [...head, ...table].join('\n');
}

/**
 * Change the lesson start time and refresh the time cells that still show the
 * generated text. Cells the user edited by hand are left alone.
 */
export function changeStartTime(d: LessonData, value: string) {
	const timeCols = d.plan.columns.filter((c) => c.role === 'time');
	const before = new Map(d.plan.rows.filter((r) => r.blockId).map((r) => [r.id, roleCells(d, r.blockId!).time ?? '']));
	setStartTime(d, value);
	for (const r of d.plan.rows) {
		if (!r.blockId || !before.has(r.id)) continue;
		const next = roleCells(d, r.blockId).time ?? '';
		for (const c of timeCols) if ((r.cells[c.id] ?? '') === before.get(r.id)) r.cells[c.id] = next;
	}
}
