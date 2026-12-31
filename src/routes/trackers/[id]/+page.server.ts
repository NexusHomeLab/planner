import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { getTracker, listTrackers, updateTracker } from '#lib/server/db/tracker.ts';
import { areasOf } from '#lib/tracker.ts';
import { onceFrom } from '#lib/server/once-from.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { FormError, parseChanges } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad } from './$types';

/** Someone else's tracker gives the same answer as one that doesn't exist. */
function find(locals: App.Locals, params: { id: string }) {
	const { id: userId, today } = signedIn(locals);
	const tracker = getTracker(db(), userId, Number(params.id));
	if (!tracker) error(404, 'There is no such tracker.');
	return { userId, today, tracker };
}

export const load: PageServerLoad = ({ locals, params }) => {
	const { userId, tracker, today } = find(locals, params);
	return { tracker, today, areas: areasOf(listTrackers(db(), userId)) };
};

export const actions: Actions = {
	save: async ({ request, locals, params, url }) => {
		const { userId, today, tracker } = find(locals, params);
		const form = await request.formData();
		try {
			onceFrom(userId, url, form, () =>
				updateTracker(db(), userId, tracker.id, parseChanges(form, tracker), today)
			);
		} catch (problem) {
			if (problem instanceof FormError) return fail(400, { message: problem.message });
			throw problem;
		}
		redirect(303, '/trackers');
	}
};
