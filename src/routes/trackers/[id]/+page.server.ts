import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import {
	archiveTracker,
	countEntries,
	deleteTracker,
	getTracker,
	updateTracker
} from '#lib/server/db/tracker.ts';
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
	return { tracker, today, daysLogged: countEntries(db(), userId, tracker.id) };
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const { userId, today, tracker } = find(locals, params);
		const form = await request.formData();
		try {
			updateTracker(db(), userId, tracker.id, parseChanges(form, tracker), today);
		} catch (problem) {
			if (problem instanceof FormError) return fail(400, { message: problem.message });
			throw problem;
		}
		redirect(303, '/trackers');
	},
	archive: ({ locals, params }) => {
		const { userId, today, tracker } = find(locals, params);
		archiveTracker(db(), userId, tracker.id, today);
		redirect(303, '/trackers');
	},
	restore: ({ locals, params }) => {
		const { userId, tracker } = find(locals, params);
		try {
			archiveTracker(db(), userId, tracker.id, null);
		} catch (problem) {
			if (problem instanceof FormError) return fail(400, { message: problem.message });
			throw problem;
		}
		redirect(303, '/trackers');
	},
	delete: ({ locals, params }) => {
		const { userId, tracker } = find(locals, params);
		deleteTracker(db(), userId, tracker.id);
		redirect(303, '/trackers');
	}
};
