import { fail } from '@sveltejs/kit';
import { parseReasoningEffort } from '#lib/reasoning.ts';
import { sql } from 'drizzle-orm';
import { APIError } from 'better-auth/api';
import type { Actions, PageServerLoad } from './$types';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { aiAccess, aiSettings, lesson, passkey } from '#lib/server/db/schema.ts';
import { publicUser, requireAdmin } from '#lib/server/session.ts';
import { isSignupOpen, setSignupOpen } from '#lib/server/settings.ts';
import {
	AiCallError,
	chat,
	getGlobalAi,
	globalTotalToday,
	globalUsageToday,
	publicGlobalAi,
	saveGlobalAi,
	setAccess
} from '#lib/server/ai.ts';

const str = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v.trim() : '');

function countBy(table: typeof lesson | typeof passkey) {
	const rows = db
		.select({ userId: table.userId, n: sql<number>`count(*)` })
		.from(table)
		.groupBy(table.userId)
		.all();
	return new Map(rows.map((r) => [r.userId, r.n]));
}

export const load: PageServerLoad = async ({ request }) => {
	const me = requireAdmin();
	const { users } = await auth.api.listUsers({
		query: { limit: 1000, sortBy: 'createdAt', sortDirection: 'asc' },
		headers: request.headers
	});
	const lessons = countBy(lesson);
	const passkeys = countBy(passkey);
	const usage = globalUsageToday();
	const access = new Map(db.select().from(aiAccess).all().map((a) => [a.userId, a]));
	const ownKey = new Set(
		db.select({ userId: aiSettings.userId, apiKey: aiSettings.apiKey, model: aiSettings.model }).from(aiSettings).all()
			.filter((r) => r.apiKey && r.model)
			.map((r) => r.userId)
	);
	const globalAi = publicGlobalAi();
	return {
		user: publicUser(me),
		meId: me.id,
		signupOpen: isSignupOpen(),
		globalAi,
		aiTotalToday: globalTotalToday(),
		users: users.map((u) => ({
			id: u.id,
			name: u.name,
			email: u.email,
			role: (u.role as string | undefined) ?? 'user',
			banned: !!u.banned,
			banReason: (u.banReason as string | undefined) ?? '',
			createdAt: new Date(u.createdAt).getTime(),
			lessons: lessons.get(u.id) ?? 0,
			passkeys: passkeys.get(u.id) ?? 0,
			ai: {
				usedToday: usage.get(u.id) ?? 0,
				blocked: access.get(u.id)?.blocked ?? false,
				dailyLimit: access.get(u.id)?.dailyLimit ?? null,
				ownKey: ownKey.has(u.id)
			}
		}))
	};
};

/** Run a better-auth admin call and turn its errors into a form failure. */
async function run(action: string, fn: () => Promise<unknown>, done: string) {
	try {
		await fn();
		return { ok: true, action, message: done };
	} catch (e) {
		const message = e instanceof APIError ? e.message : 'Unerwarteter Fehler.';
		return fail(400, { ok: false, action, message });
	}
}

/** Admins can't lock themselves out: no self-demotion, self-ban or self-removal. */
function notSelf(meId: string, userId: string, action: string) {
	return meId === userId ? fail(400, { ok: false, action, message: 'Das geht nicht mit deinem eigenen Konto.' }) : null;
}

const int = (v: FormDataEntryValue | null, fallback: number) => {
	const n = Number.parseInt(String(v ?? ''), 10);
	return Number.isFinite(n) && n >= 0 ? Math.min(n, 100_000) : fallback;
};

export const actions: Actions = {
	globalAi: async ({ request }) => {
		requireAdmin();
		const f = await request.formData();
		const current = getGlobalAi();
		const baseUrl = str(f.get('baseUrl'));
		const model = str(f.get('model'));
		const apiKey = str(f.get('apiKey'));
		const enabled = f.get('enabled') === 'on';
		try {
			if (!/^https?:$/.test(new URL(baseUrl).protocol)) throw new Error();
		} catch {
			return fail(400, { ok: false, action: 'globalAi', message: 'Gib eine gültige Endpunkt-URL an, z. B. https://api.openai.com/v1' });
		}
		const next = {
			enabled,
			baseUrl,
			model,
			reasoningEffort: parseReasoningEffort(f.get('reasoningEffort')),
			// Empty field keeps the stored key; the checkbox removes it.
			apiKey: f.get('clearKey') === 'on' ? '' : apiKey || current.apiKey,
			dailyPerUser: int(f.get('dailyPerUser'), current.dailyPerUser),
			perMinute: int(f.get('perMinute'), current.perMinute),
			dailyTotal: int(f.get('dailyTotal'), current.dailyTotal)
		};
		if (enabled && (!next.model || !next.apiKey)) {
			return fail(400, { ok: false, action: 'globalAi', message: 'Zum Einschalten braucht es Modell und API-Key.' });
		}
		saveGlobalAi(next);
		return { ok: true, action: 'globalAi', message: enabled ? 'Schul-KI gespeichert und eingeschaltet.' : 'Schul-KI gespeichert (ausgeschaltet).' };
	},

	testGlobalAi: async ({ fetch }) => {
		requireAdmin();
		const g = getGlobalAi();
		if (!g.apiKey || !g.model) return fail(400, { ok: false, action: 'globalAi', message: 'Speichere zuerst Endpunkt, Modell und API-Key.' });
		try {
			const t0 = Date.now();
			const answer = await chat(g, [{ role: 'user', content: 'Antworte nur mit: OK' }], { temperature: 0, fetch, timeoutMs: 20_000 });
			return { ok: true, action: 'globalAi', message: `Verbindung klappt (${Date.now() - t0} ms). Antwort: «${answer.trim().slice(0, 60)}»` };
		} catch (e) {
			return fail(400, { ok: false, action: 'globalAi', message: e instanceof AiCallError ? e.message : 'Test fehlgeschlagen.' });
		}
	},

	aiAccess: async ({ request }) => {
		requireAdmin();
		const f = await request.formData();
		const userId = str(f.get('userId'));
		const limitRaw = str(f.get('dailyLimit'));
		setAccess(userId, {
			blocked: f.get('blocked') === 'on',
			dailyLimit: limitRaw === '' ? null : int(limitRaw, 0)
		});
		return { ok: true, action: 'aiAccess', message: 'KI-Zugang gespeichert.' };
	},

	signup: async ({ request }) => {
		requireAdmin();
		const open = (await request.formData()).get('open') === 'true';
		setSignupOpen(open);
		return { ok: true, action: 'signup', message: open ? 'Registrierung geöffnet.' : 'Registrierung geschlossen.' };
	},

	create: async ({ request }) => {
		requireAdmin();
		const f = await request.formData();
		const email = str(f.get('email'));
		const name = str(f.get('name')) || email.split('@')[0];
		const password = str(f.get('password'));
		const role = f.get('role') === 'admin' ? 'admin' : 'user';
		if (!email) return fail(400, { ok: false, action: 'create', message: 'Gib eine E-Mail-Adresse an.' });
		if (password.length < 8) return fail(400, { ok: false, action: 'create', message: 'Das Startpasswort braucht mindestens 8 Zeichen.' });
		return run('create', () => auth.api.createUser({ body: { email, name, password, role }, headers: request.headers }), `Konto für ${email} erstellt.`);
	},

	role: async ({ request }) => {
		const me = requireAdmin();
		const f = await request.formData();
		const userId = str(f.get('userId'));
		const role = f.get('role') === 'admin' ? 'admin' : 'user';
		return notSelf(me.id, userId, 'role') ?? run('role', () => auth.api.setRole({ body: { userId, role }, headers: request.headers }), role === 'admin' ? 'Ist jetzt Admin.' : 'Ist jetzt Benutzer:in.');
	},

	ban: async ({ request }) => {
		const me = requireAdmin();
		const f = await request.formData();
		const userId = str(f.get('userId'));
		const banReason = str(f.get('reason')) || undefined;
		return notSelf(me.id, userId, 'ban') ?? run('ban', () => auth.api.banUser({ body: { userId, banReason }, headers: request.headers }), 'Konto gesperrt und abgemeldet.');
	},

	unban: async ({ request }) => {
		requireAdmin();
		const userId = str((await request.formData()).get('userId'));
		return run('unban', () => auth.api.unbanUser({ body: { userId }, headers: request.headers }), 'Konto entsperrt.');
	},

	password: async ({ request }) => {
		requireAdmin();
		const f = await request.formData();
		const userId = str(f.get('userId'));
		const newPassword = str(f.get('password'));
		if (newPassword.length < 8) return fail(400, { ok: false, action: 'password', message: 'Das Passwort braucht mindestens 8 Zeichen.' });
		return run('password', () => auth.api.setUserPassword({ body: { userId, newPassword }, headers: request.headers }), 'Passwort gesetzt.');
	},

	remove: async ({ request }) => {
		const me = requireAdmin();
		const userId = str((await request.formData()).get('userId'));
		return notSelf(me.id, userId, 'remove') ?? run('remove', () => auth.api.removeUser({ body: { userId }, headers: request.headers }), 'Konto und alle Lektionen gelöscht.');
	}
};
