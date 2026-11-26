import { integer, sqliteTable, text, index } from 'drizzle-orm/sqlite-core';
import { user } from './auth.schema';

/** One lesson plan; the full step data lives in `data` as JSON (see #lib/lesson/types). */
export const lesson = sqliteTable(
	'lesson',
	{
		id: text('id')
			.primaryKey()
			.$defaultFn(() => crypto.randomUUID()),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		title: text('title').notNull().default(''),
		data: text('data').notNull(),
		createdAt: integer('created_at').notNull(),
		updatedAt: integer('updated_at').notNull()
	},
	(t) => [index('lesson_user_idx').on(t.userId)]
);

/** Per-user AI settings (bring your own OpenAI-compatible key). */
export const aiSettings = sqliteTable('ai_settings', {
	userId: text('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' }),
	baseUrl: text('base_url').notNull().default('https://api.openai.com/v1'),
	model: text('model').notNull().default(''),
	apiKey: text('api_key').notNull().default(''),
	/** Optional reasoning_effort sent to the model ('' = omit). */
	reasoningEffort: text('reasoning_effort').notNull().default('')
});

/** Per-user access to the global (admin-provided) LLM. No row = default access. */
export const aiAccess = sqliteTable('ai_access', {
	userId: text('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' }),
	blocked: integer('blocked', { mode: 'boolean' }).notNull().default(false),
	/** Overrides the global per-person daily limit; null = use global default. */
	dailyLimit: integer('daily_limit')
});

/** One row per AI request, used for rate limits and usage statistics. */
export const aiRequest = sqliteTable(
	'ai_request',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		task: text('task').notNull(),
		/** 'global' = admin LLM (rate-limited), 'own' = user's own key. */
		source: text('source').notNull(),
		ok: integer('ok', { mode: 'boolean' }).notNull().default(true),
		createdAt: integer('created_at').notNull()
	},
	(t) => [index('ai_request_user_time_idx').on(t.userId, t.createdAt), index('ai_request_time_idx').on(t.createdAt)]
);

/** App-wide settings as key/value (e.g. `signupOpen`, `globalAi`). */
export const appSetting = sqliteTable('app_setting', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});

export * from './auth.schema';
