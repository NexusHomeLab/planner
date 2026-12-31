import { fail, redirect } from '@sveltejs/kit';
import { setSessionCookie } from '#lib/server/cookie.ts';
import { acceptInvitation, isInvitation } from '#lib/server/db/invitation.ts';
import { db } from '#lib/server/db/index.ts';
import { startSession } from '#lib/server/db/session.ts';
import { readAccount } from '#lib/server/new-account.ts';
import { hashPassword } from '#lib/server/password.ts';
import { timeZones } from '#lib/server/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';

// Opening the page never uses the invitation up: apps for messages open links too, to show a preview.
export const load: PageServerLoad = ({ params }) => ({
	works: isInvitation(db(), params.token, new Date()),
	timeZones: timeZones('UTC')
});

export const actions: Actions = {
	default: async ({ request, cookies, url, params, locals }) => {
		// The page says why there's no form for them.
		if (locals.user || !isInvitation(db(), params.token, new Date())) redirect(303, url.pathname);
		const { username, timeZone, password, problem } = readAccount(await request.formData());
		const refuse = (message: string) => fail(400, { username, timeZone, message });
		if (problem) return refuse(problem);

		const passwordHash = await hashPassword(password);
		const now = new Date();
		const result = acceptInvitation(db(), params.token, now, username, passwordHash, timeZone);
		if ('problem' in result) {
			if (result.problem === 'username') return refuse('Someone has that username already.');
			redirect(303, url.pathname);
		}
		setSessionCookie(cookies, url, startSession(db(), result.userId, now));
		redirect(303, '/');
	}
};
