import { ORIGIN, BETTER_AUTH_SECRET } from '$app/env/private';
import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { admin } from 'better-auth/plugins/admin';
import { passkey } from '@better-auth/passkey';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';
import { canSignUp, userCount } from '#lib/server/settings.ts';
import { createLesson } from '#lib/server/lessons.ts';
import { demoLesson } from '#lib/lesson/demo.ts';

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'sqlite' }),
	emailAndPassword: { enabled: true, minPasswordLength: 8 },
	hooks: {
		// Self-registration is only allowed while an admin has it switched on
		// (or for the very first account). Admins create users via /admin/create-user.
		before: createAuthMiddleware(async (ctx) => {
			if (ctx.path === '/sign-up/email' && !canSignUp()) {
				throw new APIError('FORBIDDEN', { message: 'Die Registrierung ist geschlossen.' });
			}
		})
	},
	databaseHooks: {
		user: {
			create: {
				// The first account ever created becomes admin.
				before: async (data) => (userCount() === 0 ? { data: { ...data, role: 'admin' } } : { data }),
				// Every new account starts with a worked example lesson.
				after: async (user) => {
					try {
						createLesson(user.id, demoLesson());
					} catch (e) {
						console.error('Could not create demo lesson', e);
					}
				}
			}
		}
	},
	plugins: [
		admin({ defaultRole: 'user', adminRoles: ['admin'], bannedUserMessage: 'Dieses Konto ist gesperrt.' }),
		passkey({ rpName: 'Lektionsplanung' }),
		sveltekitCookies(getRequestEvent) // make sure this is the last plugin in the array
	]
});

export type SessionUser = typeof auth.$Infer.Session.user;
