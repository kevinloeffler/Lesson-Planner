import { eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { appSetting, user } from '#lib/server/db/schema.ts';

/** Whether anyone may register themselves. Admins toggle this in /admin. Default: closed. */
export function isSignupOpen(): boolean {
	const row = db.select().from(appSetting).where(eq(appSetting.key, 'signupOpen')).get();
	return row?.value === 'true';
}

export function setSignupOpen(open: boolean) {
	db.insert(appSetting)
		.values({ key: 'signupOpen', value: String(open) })
		.onConflictDoUpdate({ target: appSetting.key, set: { value: String(open) } })
		.run();
}

export function userCount(): number {
	return db.select({ n: sql<number>`count(*)` }).from(user).get()?.n ?? 0;
}

/** Sign-up is possible if it's open, or if there's no user yet (the first one becomes admin). */
export const canSignUp = () => userCount() === 0 || isSignupOpen();
