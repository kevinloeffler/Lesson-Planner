import { fail } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import type { Actions, PageServerLoad } from './$types';
import { auth } from '#lib/server/auth.ts';
import { publicUser, requireUser } from '#lib/server/session.ts';
import { getAiSettings, saveAiSettings } from '#lib/server/lessons.ts';
import { parseReasoningEffort } from '#lib/reasoning.ts';
import { globalAiUsable, resolveAi } from '#lib/server/ai.ts';

const str = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v.trim() : '');
const apiMessage = (e: unknown, fallback: string) => (e instanceof APIError && e.message ? e.message : fallback);

export const load: PageServerLoad = async ({ request }) => {
	const user = requireUser();
	const passkeys = await auth.api.listPasskeys({ headers: request.headers });
	return {
		user: publicUser(user),
		ai: getAiSettings(user.id),
		aiStatus: aiStatus(user.id),
		passkeys: passkeys.map((p) => ({
			id: p.id,
			name: p.name ?? '',
			createdAt: p.createdAt ? new Date(p.createdAt).getTime() : null,
			deviceType: p.deviceType
		}))
	};
};

/** What the user's AI requests currently go to, for the status line. */
function aiStatus(userId: string) {
	const s = resolveAi(userId);
	if (s.kind === 'global') return { kind: 'global' as const, usedToday: s.usedToday, dailyLimit: s.dailyLimit };
	if (s.kind === 'own') return { kind: 'own' as const, globalAvailable: globalAiUsable() };
	return { kind: 'none' as const, reason: s.reason };
}

export const actions: Actions = {
	name: async ({ request }) => {
		requireUser();
		const name = str((await request.formData()).get('name'));
		if (!name) return fail(400, { section: 'account', message: 'Gib einen Namen an.' });
		await auth.api.updateUser({ body: { name }, headers: request.headers });
		return { section: 'account', saved: 'Name gespeichert.' };
	},

	password: async ({ request }) => {
		requireUser();
		const f = await request.formData();
		const currentPassword = str(f.get('current'));
		const newPassword = str(f.get('new'));
		if (newPassword.length < 8) return fail(400, { section: 'password', message: 'Das neue Passwort braucht mindestens 8 Zeichen.' });
		try {
			await auth.api.changePassword({ body: { currentPassword, newPassword, revokeOtherSessions: true }, headers: request.headers });
		} catch (e) {
			return fail(400, { section: 'password', message: apiMessage(e, 'Das aktuelle Passwort stimmt nicht.') });
		}
		return { section: 'password', saved: 'Passwort geändert. Andere Geräte wurden abgemeldet.' };
	},

	renamePasskey: async ({ request }) => {
		requireUser();
		const f = await request.formData();
		try {
			await auth.api.updatePasskey({ body: { id: str(f.get('id')), name: str(f.get('name')) || 'Passkey' }, headers: request.headers });
		} catch (e) {
			return fail(400, { section: 'passkeys', message: apiMessage(e, 'Umbenennen fehlgeschlagen.') });
		}
		return { section: 'passkeys', saved: 'Passkey umbenannt.' };
	},

	deletePasskey: async ({ request }) => {
		requireUser();
		try {
			await auth.api.deletePasskey({ body: { id: str((await request.formData()).get('id')) }, headers: request.headers });
		} catch (e) {
			return fail(400, { section: 'passkeys', message: apiMessage(e, 'Entfernen fehlgeschlagen.') });
		}
		return { section: 'passkeys', saved: 'Passkey entfernt.' };
	},

	save: async ({ request }) => {
		const user = requireUser();
		const f = await request.formData();
		const baseUrl = String(f.get('baseUrl') ?? '').trim();
		const model = String(f.get('model') ?? '').trim();
		const apiKey = String(f.get('apiKey') ?? '').trim();
		const clear = f.get('clearKey') === 'on';
		try {
			const u = new URL(baseUrl);
			if (!/^https?:$/.test(u.protocol)) throw new Error();
		} catch {
			return fail(400, { section: 'ai', message: 'Gib eine gültige URL an, z. B. https://api.openai.com/v1' });
		}
		if (!model) return fail(400, { section: 'ai', message: 'Gib den Namen des Modells an.' });
		saveAiSettings(user.id, { baseUrl, model, reasoningEffort: parseReasoningEffort(f.get('reasoningEffort')), apiKey: clear ? null : apiKey });
		return { section: 'ai', saved: 'Gespeichert.' };
	}
};
