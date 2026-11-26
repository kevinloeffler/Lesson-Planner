import { and, desc, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { lesson, aiSettings } from '#lib/server/db/schema.ts';
import { emptyLesson, normalizeLesson } from '#lib/lesson/defaults.ts';
import type { LessonData, LessonSummary, AiSettings } from '#lib/lesson/types.ts';

export function listLessons(userId: string): LessonSummary[] {
	const rows = db
		.select()
		.from(lesson)
		.where(eq(lesson.userId, userId))
		.orderBy(desc(lesson.updatedAt))
		.all();
	return rows.map((r) => {
		const d = normalizeLesson(JSON.parse(r.data));
		return {
			id: r.id,
			title: d.topic.title,
			subject: d.topic.subject,
			level: d.topic.level,
			updatedAt: r.updatedAt,
			currentStep: d.currentStep
		};
	});
}

export function getLesson(userId: string, id: string): LessonData | null {
	const row = db
		.select()
		.from(lesson)
		.where(and(eq(lesson.id, id), eq(lesson.userId, userId)))
		.get();
	return row ? normalizeLesson(JSON.parse(row.data)) : null;
}

export function createLesson(userId: string, data: LessonData = emptyLesson()): string {
	const id = crypto.randomUUID();
	const now = Date.now();
	db.insert(lesson)
		.values({ id, userId, title: data.topic.title, data: JSON.stringify(data), createdAt: now, updatedAt: now })
		.run();
	return id;
}

export function saveLesson(userId: string, id: string, data: LessonData): boolean {
	const res = db
		.update(lesson)
		.set({ data: JSON.stringify(data), title: data.topic.title, updatedAt: Date.now() })
		.where(and(eq(lesson.id, id), eq(lesson.userId, userId)))
		.run();
	return res.changes > 0;
}

export function deleteLesson(userId: string, id: string) {
	db.delete(lesson)
		.where(and(eq(lesson.id, id), eq(lesson.userId, userId)))
		.run();
}

export function getAiSettingsRaw(userId: string) {
	return db.select().from(aiSettings).where(eq(aiSettings.userId, userId)).get() ?? null;
}

export function getAiSettings(userId: string): AiSettings {
	const s = getAiSettingsRaw(userId);
	return {
		baseUrl: s?.baseUrl ?? 'https://api.openai.com/v1',
		model: s?.model ?? '',
		reasoningEffort: s?.reasoningEffort ?? '',
		hasKey: !!s?.apiKey
	};
}

export function saveAiSettings(
	userId: string,
	v: { baseUrl: string; model: string; reasoningEffort: string; apiKey?: string | null }
) {
	const existing = getAiSettingsRaw(userId);
	// An empty apiKey field means "keep the existing key"; null clears it.
	const apiKey = v.apiKey === undefined || v.apiKey === '' ? (existing?.apiKey ?? '') : (v.apiKey ?? '');
	db.insert(aiSettings)
		.values({ userId, baseUrl: v.baseUrl, model: v.model, reasoningEffort: v.reasoningEffort, apiKey })
		.onConflictDoUpdate({
			target: aiSettings.userId,
			set: { baseUrl: v.baseUrl, model: v.model, reasoningEffort: v.reasoningEffort, apiKey }
		})
		.run();
}
