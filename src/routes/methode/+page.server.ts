import type { PageServerLoad } from './$types';
import { publicUser } from '#lib/server/session.ts';

/** Public page describing the method; shows the app header for logged-in users. */
export const load: PageServerLoad = ({ locals }) => ({
	user: locals.user && !locals.user.banned ? publicUser(locals.user) : null
});
