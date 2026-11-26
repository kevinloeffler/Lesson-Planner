import { error, redirect } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';

/** Return the logged-in user or redirect to /login (pages) / 401 (API). */
export function requireUser(kind: 'page' | 'api' = 'page') {
	const { locals, url } = getRequestEvent();
	if (!locals.user || locals.user.banned) {
		if (kind === 'api') error(401, 'Nicht angemeldet');
		redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	}
	return locals.user;
}

export const isAdmin = (u: { role?: string | null } | undefined) => u?.role === 'admin';

/** Like requireUser, but only for admins (403 otherwise). */
export function requireAdmin() {
	const user = requireUser();
	if (!isAdmin(user)) error(403, 'Nur für Administratorinnen und Administratoren.');
	return user;
}

/** Minimal user info for page data (header etc.). */
export const publicUser = (u: { name: string; email: string; role?: string | null }) => ({
	name: u.name,
	email: u.email,
	isAdmin: isAdmin(u)
});
