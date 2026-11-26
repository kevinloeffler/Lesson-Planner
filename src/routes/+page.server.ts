import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { publicUser, requireUser } from '#lib/server/session.ts';
import { createLesson, deleteLesson, getLesson, listLessons } from '#lib/server/lessons.ts';

export const load: PageServerLoad = ({ locals }) => {
	// Anonymous visitors get the landing page describing the method.
	if (!locals.user) return { landing: true as const };
	const user = requireUser();
	return { landing: false as const, user: publicUser(user), lessons: listLessons(user.id) };
};

export const actions: Actions = {
	create: () => {
		const user = requireUser();
		const id = createLesson(user.id);
		redirect(303, `/lektion/${id}`);
	},
	duplicate: async ({ request }) => {
		const user = requireUser();
		const id = String((await request.formData()).get('id'));
		const data = getLesson(user.id, id);
		if (data) {
			data.topic.title = data.topic.title ? `${data.topic.title} (Kopie)` : '';
			createLesson(user.id, data);
		}
	},
	delete: async ({ request }) => {
		const user = requireUser();
		deleteLesson(user.id, String((await request.formData()).get('id')));
	}
};
