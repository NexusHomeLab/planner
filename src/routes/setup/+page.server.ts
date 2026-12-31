import { error, fail, redirect } from '@sveltejs/kit';
import { setSessionCookie } from '#lib/server/cookie.ts';
import { db } from '#lib/server/db/index.ts';
import { addFirstUser, hasUsers } from '#lib/server/db/user.ts';
import { logIn } from '#lib/server/login.ts';
import { passwordProblem, usernameProblem } from '#lib/server/new-account.ts';
import { hashPassword } from '#lib/server/password.ts';
import { isSetupCode } from '#lib/server/setup.ts';
import { timeZones } from '#lib/server/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';

/** The page is gone once anyone has an account. */
function onlyAtFirst() {
	if (hasUsers(db())) error(404, 'Not Found');
}

export const load: PageServerLoad = () => {
	onlyAtFirst();
	return { timeZones: timeZones('UTC') };
};

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		onlyAtFirst();
		const form = await request.formData();
		const field = (name: string) => {
			const value = form.get(name);
			return typeof value === 'string' ? value.slice(0, 1001) : '';
		};
		const [code, username, timeZone] = ['code', 'username', 'timeZone'].map((name) =>
			field(name).trim()
		);
		const password = field('password');
		const problem = !isSetupCode(code)
			? 'That isn’t the code from the logs. After a restart there is a new one.'
			: (usernameProblem(username) ??
				passwordProblem(password) ??
				(password.length > 1000 ? 'A password has up to 1000 characters.' : undefined) ??
				(password !== field('again') ? 'The passwords are different.' : undefined) ??
				(timeZones('UTC').includes(timeZone) ? undefined : 'Choose a time zone from the list.'));
		if (problem) return fail(400, { code, username, timeZone, message: problem });

		if (!addFirstUser(db(), username, await hashPassword(password), timeZone)) onlyAtFirst();
		const result = await logIn(db(), username, password);
		if ('token' in result) setSessionCookie(cookies, url, result.token);
		redirect(303, '/');
	}
};
