import { fail, redirect } from '@sveltejs/kit';
import { setSessionCookie } from '#lib/server/cookie.ts';
import { db } from '#lib/server/db/index.ts';
import { logIn } from '#lib/server/login.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/');
};

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		const form = await request.formData();
		const username = form.get('username');
		const password = form.get('password');
		const message = 'That username and password don’t match.';
		if (typeof username !== 'string' || typeof password !== 'string') {
			return fail(400, { username: '', message });
		}
		if (username.length > 100 || password.length > 1000) return fail(400, { username, message });

		// Phone keyboards like to add a space after a word.
		const result = await logIn(db(), username.trim(), password);
		if ('waitSeconds' in result) {
			const { waitSeconds } = result;
			return fail(429, {
				username,
				message: `Too many wrong passwords. Try again in ${waitSeconds} ${waitSeconds === 1 ? 'second' : 'seconds'}.`
			});
		}
		if ('wrong' in result) return fail(400, { username, message });
		setSessionCookie(cookies, url, result.token);
		redirect(303, '/');
	}
};
