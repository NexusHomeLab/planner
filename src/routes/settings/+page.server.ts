import { fail } from '@sveltejs/kit';
import { localDay } from '#lib/day.ts';
import { sheets } from '#lib/server/db/export.ts';
import { db } from '#lib/server/db/index.ts';
import { setScoreSet, setTimeZone } from '#lib/server/db/user.ts';
import { isScoreSet } from '#lib/scores.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { text } from '#lib/server/tracker-form.ts';
import { timeZones } from '#lib/server/time-zone.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const { timeZone } = signedIn(locals);
	return {
		timeZone,
		timeZones: timeZones(timeZone),
		now: Date.now(),
		sheets: Object.entries(sheets).map(([sheet, { title }]) => ({ sheet, title }))
	};
};

export const actions: Actions = {
	setScoreSet: async ({ request, locals }) => {
		const set = text(await request.formData(), 'set');
		if (!isScoreSet(set)) return fail(400, { message: 'Choose one of the colours.' });
		setScoreSet(db(), signedIn(locals).id, set);
		return { colours: true };
	},
	setTimeZone: async ({ request, locals }) => {
		const user = signedIn(locals);
		const timeZone = text(await request.formData(), 'timeZone');
		if (!timeZones(user.timeZone).includes(timeZone)) {
			return fail(400, { message: 'Choose a time zone from the list.' });
		}
		setTimeZone(db(), user.id, timeZone, localDay(new Date(), timeZone));
		// Without JavaScript the page is made in this same request.
		locals.user = { id: user.id, username: user.username, timeZone };
		return { saved: true };
	}
};
