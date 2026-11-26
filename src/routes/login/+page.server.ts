import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { auth } from '#lib/server/auth.ts';
import { APIError } from 'better-auth/api';
import { canSignUp, userCount } from '#lib/server/settings.ts';

const str = (v: FormDataEntryValue | null) => (typeof v === 'string' ? v.trim() : '');
const safeNext = (v: string | null) => (v && v.startsWith('/') && !v.startsWith('//') ? v : '/');

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(302, safeNext(url.searchParams.get('next')));
	return { signupOpen: canSignUp(), firstUser: userCount() === 0 };
};

export const actions: Actions = {
	login: async ({ request, url }) => {
		const f = await request.formData();
		const email = str(f.get('email'));
		try {
			await auth.api.signInEmail({ body: { email, password: str(f.get('password')) } });
		} catch (e) {
			if (e instanceof APIError && e.status === 'FORBIDDEN') return fail(403, { mode: 'login', email, name: '', message: 'Dieses Konto ist gesperrt. Wende dich an eine Administratorin oder einen Administrator.' });
			if (e instanceof APIError) return fail(400, { mode: 'login', email, name: '', message: 'E-Mail oder Passwort ist falsch.' });
			return fail(500, { mode: 'login', email, name: '', message: 'Anmelden fehlgeschlagen. Versuche es nochmals.' });
		}
		redirect(303, safeNext(url.searchParams.get('next')));
	},
	register: async ({ request, url }) => {
		const f = await request.formData();
		const email = str(f.get('email'));
		const name = str(f.get('name'));
		const password = str(f.get('password'));
		if (!canSignUp()) return fail(403, { mode: 'login', email, name: '', message: 'Die Registrierung ist geschlossen. Eine Administratorin oder ein Administrator kann dir ein Konto erstellen.' });
		if (password.length < 8) return fail(400, { mode: 'register', email, name, message: 'Das Passwort braucht mindestens 8 Zeichen.' });
		try {
			await auth.api.signUpEmail({ body: { email, password, name: name || email.split('@')[0] } });
		} catch (e) {
			const message = e instanceof APIError && /exist/i.test(e.message)
				? 'Für diese E-Mail gibt es schon ein Konto. Melde dich an.'
				: 'Registrieren fehlgeschlagen. Prüfe deine Angaben.';
			return fail(400, { mode: 'register', email, name, message });
		}
		redirect(303, safeNext(url.searchParams.get('next')));
	},
	logout: async ({ request }) => {
		await auth.api.signOut({ headers: request.headers });
		redirect(303, '/login');
	}
};
