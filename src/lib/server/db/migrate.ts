import { migrate } from 'drizzle-orm/node-sqlite/migrator';
import { db } from './index';

/**
 * Apply pending SQL migrations from ./drizzle (generated with `npm run db:generate`).
 * Runs once at server start (see hooks.server.ts `init`), in dev and in the container.
 * MIGRATIONS_DIR can override the folder location.
 */
export function runMigrations() {
	const migrationsFolder = process.env.MIGRATIONS_DIR ?? 'drizzle';
	const res = migrate(db, { migrationsFolder });
	if (res && typeof res === 'object' && 'exitCode' in res) {
		throw new Error(`Datenbank-Migration fehlgeschlagen: ${JSON.stringify(res)}`);
	}
}
