import { fail } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { setTimeZone } from '#lib/server/db/user.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { text } from '#lib/server/tracker-form.ts';
import { timeZones } from '#lib/server/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const { timeZone } = signedIn(locals);
	return { timeZone, timeZones: timeZones(timeZone), now: Date.now() };
};

export const actions: Actions = {
	setTimeZone: async ({ request, locals }) => {
		const user = signedIn(locals);
		const timeZone = text(await request.formData(), 'timeZone');
		if (!timeZones(user.timeZone).includes(timeZone)) {
			return fail(400, { message: 'Choose a time zone from the list.' });
		}
		setTimeZone(db(), user.id, timeZone);
		// Without JavaScript the page is made in this same request.
		locals.user = { id: user.id, username: user.username, timeZone };
		return { saved: true };
	}
};
