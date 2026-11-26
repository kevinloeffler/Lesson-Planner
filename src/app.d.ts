import type { Session } from 'better-auth';
import type { SessionUser } from '#lib/server/auth.ts';

// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
	namespace App {
		interface Locals {
			user?: SessionUser;
			session?: Session;
		}
	}
}

export {};
