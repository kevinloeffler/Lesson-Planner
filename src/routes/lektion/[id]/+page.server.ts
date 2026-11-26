import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { publicUser, requireUser } from '#lib/server/session.ts';
import { getLesson } from '#lib/server/lessons.ts';
import { resolveAi } from '#lib/server/ai.ts';

export const load: PageServerLoad = ({ params }) => {
	const user = requireUser();
	const lesson = getLesson(user.id, params.id);
	if (!lesson) error(404, 'Diese Lektion gibt es nicht oder sie gehört dir nicht.');
	return {
		id: params.id,
		lesson,
		user: publicUser(user),
		aiReady: resolveAi(user.id).kind !== 'none'
	};
};
