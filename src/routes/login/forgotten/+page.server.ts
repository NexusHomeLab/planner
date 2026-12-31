import { fail, redirect } from '@sveltejs/kit';
import { setSessionCookie } from '#lib/server/cookie.ts';
import { db } from '#lib/server/db/index.ts';
import { choosePassword, isPasswordCode, offerNewPassword } from '#lib/server/forgotten.ts';
import { field, newPasswordProblem } from '#lib/server/new-account.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/');
};

const wrong = {
	code: 'That code doesn’t work, or no longer. Ask for a new one.',
	username: 'Nobody has that username. The names are in the logs, next to the code.'
};

export const actions: Actions = {
	ask: ({ locals }) => {
		if (locals.user) redirect(303, '/');
		offerNewPassword(db(), new Date());
		return { asked: true };
	},
	choose: async ({ request, cookies, url, locals }) => {
		if (locals.user) redirect(303, '/');
		const form = await request.formData();
		const [code, username] = ['code', 'username'].map((name) => field(form, name).trim());
		const refuse = (message: string) => fail(400, { code, username, message });
		// First, so that nobody without the code finds out more.
		if (!isPasswordCode(code, new Date())) return refuse(wrong.code);
		const problem = newPasswordProblem(form);
		if (problem) return refuse(problem);

		const result = await choosePassword(db(), code, username, field(form, 'password'), new Date());
		if ('wrong' in result) return refuse(wrong[result.wrong]);
		setSessionCookie(cookies, url, result.token);
		redirect(303, '/');
	}
};
