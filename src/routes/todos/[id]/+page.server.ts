import { error, redirect } from '@sveltejs/kit';
import { explain } from '#lib/server/day-actions.ts';
import { db } from '#lib/server/db/index.ts';
import { deleteTodo, getTodo, updateTodo } from '#lib/server/db/todo.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { parseTodo } from '#lib/server/todo-form.ts';
import type { Actions, PageServerLoad } from './$types';

/** Someone else's to-do gives the same answer as one that doesn't exist. */
const missing = () => error(404, 'There is no such to-do.');

export const load: PageServerLoad = ({ locals, params }) => {
	const { id: userId, today } = signedIn(locals);
	return { today, todo: getTodo(db(), userId, Number(params.id)) ?? missing() };
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const { id: userId } = signedIn(locals);
		const form = await request.formData();
		try {
			if (!updateTodo(db(), userId, Number(params.id), parseTodo(form))) missing();
		} catch (problem) {
			return explain(problem);
		}
		redirect(303, '/');
	},
	delete: ({ locals, params }) => {
		if (!deleteTodo(db(), signedIn(locals).id, Number(params.id))) missing();
		redirect(303, '/');
	}
};
