import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { createTracker, listTrackers } from '#lib/server/db/tracker.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { FormError, isKind, parseNewTracker } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id, today } = signedIn(locals);
	const kind = url.searchParams.get('kind');
	return { trackers: listTrackers(db(), id), today, kind: isKind(kind) ? kind : 'habit' };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const { id, today } = signedIn(locals);
		const form = await request.formData();
		try {
			createTracker(db(), id, parseNewTracker(form), today);
		} catch (error) {
			if (error instanceof FormError) return fail(400, { message: error.message });
			throw error;
		}
		redirect(303, '/trackers');
	}
};
