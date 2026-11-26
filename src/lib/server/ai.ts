import { and, eq, gte, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { aiAccess, aiRequest, aiSettings, appSetting } from '#lib/server/db/schema.ts';

/**
 * Which LLM a user's request goes to:
 *  1. the user's own OpenAI-compatible key (unlimited), else
 *  2. the global LLM configured by admins, subject to rate limits, else
 *  3. none.
 */

export interface GlobalAiConfig {
	enabled: boolean;
	baseUrl: string;
	model: string;
	apiKey: string;
	/** Optional reasoning_effort ('' = omit). */
	reasoningEffort: string;
	/** Requests per person and day (0 = unlimited). */
	dailyPerUser: number;
	/** Requests per person and minute (0 = unlimited). */
	perMinute: number;
	/** Requests per day for all users together (0 = unlimited). */
	dailyTotal: number;
}

const GLOBAL_DEFAULTS: GlobalAiConfig = {
	enabled: false,
	baseUrl: 'https://api.openai.com/v1',
	model: '',
	apiKey: '',
	reasoningEffort: '',
	dailyPerUser: 30,
	perMinute: 6,
	dailyTotal: 500
};

export function getGlobalAi(): GlobalAiConfig {
	const row = db.select().from(appSetting).where(eq(appSetting.key, 'globalAi')).get();
	if (!row) return { ...GLOBAL_DEFAULTS };
	try {
		return { ...GLOBAL_DEFAULTS, ...JSON.parse(row.value) };
	} catch {
		return { ...GLOBAL_DEFAULTS };
	}
}

export function saveGlobalAi(cfg: GlobalAiConfig) {
	const value = JSON.stringify(cfg);
	db.insert(appSetting)
		.values({ key: 'globalAi', value })
		.onConflictDoUpdate({ target: appSetting.key, set: { value } })
		.run();
}

/** Global config without the key, safe to send to the browser. */
export function publicGlobalAi() {
	const { apiKey, ...rest } = getGlobalAi();
	return { ...rest, hasKey: !!apiKey };
}

export const globalAiUsable = (g = getGlobalAi()) => g.enabled && !!g.apiKey && !!g.model;

export function getAccess(userId: string) {
	const row = db.select().from(aiAccess).where(eq(aiAccess.userId, userId)).get();
	return { blocked: row?.blocked ?? false, dailyLimit: row?.dailyLimit ?? null };
}

export function setAccess(userId: string, v: { blocked: boolean; dailyLimit: number | null }) {
	db.insert(aiAccess)
		.values({ userId, ...v })
		.onConflictDoUpdate({ target: aiAccess.userId, set: v })
		.run();
}

// ── time & counting ────────────────────────────────────────────

/** Midnight in Europe/Zurich as epoch ms, so daily limits reset at local midnight. */
export function startOfDayZurich(now = Date.now()): number {
	const parts = Object.fromEntries(
		new Intl.DateTimeFormat('en-GB', {
			timeZone: 'Europe/Zurich',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hourCycle: 'h23'
		})
			.formatToParts(now)
			.map((p) => [p.type, p.value])
	);
	const sinceMidnight = (+parts.hour * 3600 + +parts.minute * 60 + +parts.second) * 1000 + (now % 1000);
	return now - sinceMidnight;
}

/** Count global-LLM requests since `since`; quotas count successful ones, the burst limit all attempts. */
function countGlobal(since: number, userId?: string, okOnly = true): number {
	const where = and(
		eq(aiRequest.source, 'global'),
		gte(aiRequest.createdAt, since),
		userId ? eq(aiRequest.userId, userId) : undefined,
		okOnly ? eq(aiRequest.ok, true) : undefined
	);
	return db.select({ n: sql<number>`count(*)` }).from(aiRequest).where(where).get()?.n ?? 0;
}

/** Today's global-LLM requests per user id. */
export function globalUsageToday(): Map<string, number> {
	const rows = db
		.select({ userId: aiRequest.userId, n: sql<number>`count(*)` })
		.from(aiRequest)
		.where(and(eq(aiRequest.source, 'global'), eq(aiRequest.ok, true), gte(aiRequest.createdAt, startOfDayZurich())))
		.groupBy(aiRequest.userId)
		.all();
	return new Map(rows.map((r) => [r.userId, r.n]));
}

export const globalTotalToday = () => countGlobal(startOfDayZurich());

/**
 * Record a request *before* calling the model, so parallel requests already count
 * against the limits. Call `markFailed` with the returned id if the call fails.
 */
export function logRequest(userId: string, task: string, source: 'global' | 'own'): number {
	const row = db
		.insert(aiRequest)
		.values({ userId, task, source, ok: true, createdAt: Date.now() })
		.returning({ id: aiRequest.id })
		.get();
	// Keep the log small: drop entries older than 60 days now and then.
	if (Math.random() < 0.02) {
		db.delete(aiRequest)
			.where(sql`${aiRequest.createdAt} < ${Date.now() - 60 * 86_400_000}`)
			.run();
	}
	return row.id;
}

export function markFailed(id: number) {
	db.update(aiRequest).set({ ok: false }).where(eq(aiRequest.id, id)).run();
}

// ── resolution ─────────────────────────────────────────────────

export interface Endpoint {
	baseUrl: string;
	model: string;
	apiKey: string;
	reasoningEffort?: string;
}

export type AiStatus =
	| { kind: 'own'; endpoint: Endpoint }
	| {
			kind: 'global';
			endpoint: Endpoint;
			usedToday: number;
			dailyLimit: number;
			perMinute: number;
	  }
	| { kind: 'none'; reason: 'not-configured' | 'blocked' };

export function resolveAi(userId: string): AiStatus {
	const own = db.select().from(aiSettings).where(eq(aiSettings.userId, userId)).get();
	if (own?.apiKey && own.model) {
		return { kind: 'own', endpoint: { baseUrl: own.baseUrl, model: own.model, apiKey: own.apiKey, reasoningEffort: own.reasoningEffort } };
	}
	const g = getGlobalAi();
	if (!globalAiUsable(g)) return { kind: 'none', reason: 'not-configured' };
	const access = getAccess(userId);
	if (access.blocked) return { kind: 'none', reason: 'blocked' };
	return {
		kind: 'global',
		endpoint: { baseUrl: g.baseUrl, model: g.model, apiKey: g.apiKey, reasoningEffort: g.reasoningEffort },
		usedToday: countGlobal(startOfDayZurich(), userId),
		dailyLimit: access.dailyLimit ?? g.dailyPerUser,
		perMinute: g.perMinute
	};
}

/** Returns a German message if the user may not send another global request now. */
export function checkGlobalLimits(userId: string, status: Extract<AiStatus, { kind: 'global' }>): string | null {
	const g = getGlobalAi();
	if (status.dailyLimit > 0 && status.usedToday >= status.dailyLimit) {
		return `Du hast heute alle ${status.dailyLimit} KI-Anfragen der Schul-KI verbraucht. Morgen geht es weiter, oder hinterlege in den Einstellungen einen eigenen API-Key.`;
	}
	if (status.perMinute > 0 && countGlobal(Date.now() - 60_000, userId, false) >= status.perMinute) {
		return 'Zu viele KI-Anfragen in kurzer Zeit. Warte eine Minute und versuche es dann nochmals.';
	}
	if (g.dailyTotal > 0 && globalTotalToday() >= g.dailyTotal) {
		return 'Die Schul-KI hat ihr Tageskontingent erreicht. Morgen geht es weiter.';
	}
	return null;
}

// ── model call ─────────────────────────────────────────────────

export class AiCallError extends Error {
	constructor(
		message: string,
		public status = 502
	) {
		super(message);
	}
}

/** POST /chat/completions on an OpenAI-compatible endpoint; returns the message text. */
export async function chat(
	ep: Endpoint,
	messages: { role: 'system' | 'user'; content: string }[],
	opts: { temperature?: number; fetch?: typeof fetch; timeoutMs?: number } = {}
): Promise<string> {
	let url: URL;
	try {
		url = new URL(ep.baseUrl.replace(/\/+$/, '') + '/chat/completions');
		if (!/^https?:$/.test(url.protocol)) throw new Error();
	} catch {
		throw new AiCallError('Der KI-Endpunkt ist keine gültige URL.', 400);
	}

	let res: Response;
	try {
		res = await (opts.fetch ?? fetch)(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json', authorization: `Bearer ${ep.apiKey}` },
			body: JSON.stringify(
				ep.reasoningEffort
					? // Reasoning models (o-series, GPT-5) reject a custom temperature.
						{ model: ep.model, reasoning_effort: ep.reasoningEffort, messages }
					: { model: ep.model, temperature: opts.temperature ?? 0.8, messages }
			),
			signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000)
		});
	} catch (e) {
		throw new AiCallError(`KI-Endpunkt nicht erreichbar: ${(e as Error).message}`);
	}
	if (!res.ok) {
		const detail = (await res.text()).slice(0, 300);
		throw new AiCallError(`Der KI-Endpunkt antwortete mit ${res.status}. ${detail}`);
	}
	const data = await res.json().catch(() => null);
	return data?.choices?.[0]?.message?.content ?? '';
}
