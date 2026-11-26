import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/session.ts';
import { saveLesson } from '#lib/server/lessons.ts';
import { normalizeLesson } from '#lib/lesson/defaults.ts';

export const PUT: RequestHandler = async ({ params, request }) => {
	const user = requireUser('api');
	const text = await request.text();
	if (text.length > 2_000_000) error(413, 'Lektion ist zu gross');
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		error(400, 'Ungültiges JSON');
	}
	const ok = saveLesson(user.id, params.id, normalizeLesson(body));
	if (!ok) error(404, 'Lektion nicht gefunden');
	return json({ ok: true, savedAt: Date.now() });
};
