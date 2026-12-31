import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { isStar } from '#lib/goal.ts';
import { listReached } from '#lib/server/db/goal.ts';
import { db } from '#lib/server/db/index.ts';
import {
	archiveTracker,
	countEntries,
	createTracker,
	deleteTracker,
	getTracker,
	listTrackers,
	restoreTracker
} from '#lib/server/db/tracker.ts';
import { onceFrom } from '#lib/server/once-from.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { FormError, isKind, parseNewTracker, text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id, today } = signedIn(locals);
	const kind = url.searchParams.get('kind');
	return {
		trackers: listTrackers(db(), id),
		/** The goals that are stars, which leave room for another one. */
		stars: [...listReached(db(), id, today)]
			.filter(([, day]) => isStar(day, today))
			.map(([goal]) => goal),
		today,
		kind: isKind(kind) ? kind : 'habit',
		asked: whatGoes(id, Number(url.searchParams.get('delete')))
	};
};

/** The tracker that would be deleted, with what was logged for it. Null if the person has no such tracker. */
function whatGoes(userId: number, trackerId: number) {
	const tracker = getTracker(db(), userId, trackerId);
	if (!tracker) return null;
	return {
		id: trackerId,
		archived: tracker.archivedDay !== null,
		days: countEntries(db(), userId, trackerId),
		steps: tracker.steps.filter((step) => step.finishedDay).length
	};
}

/** Changes something and opens the page again, or says what the person can put right. */
async function save(
	{ request, locals }: RequestEvent,
	change: (form: FormData, person: ReturnType<typeof signedIn>) => boolean
) {
	const person = signedIn(locals);
	const form = await request.formData();
	try {
		// Someone else's tracker gives the same answer as one that doesn't exist.
		if (!change(form, person)) error(404, 'There is no such tracker.');
	} catch (problem) {
		if (problem instanceof FormError) return fail(400, { message: problem.message });
		throw problem;
	}
	redirect(303, '/trackers');
}

const idIn = (form: FormData) => Number(text(form, 'tracker'));

export const actions: Actions = {
	create: (event) =>
		save(event, (form, { id, today }) => {
			onceFrom(id, event.url, form, () => createTracker(db(), id, parseNewTracker(form), today));
			return true;
		}),
	archive: (event) =>
		save(event, (form, { id, today }) => archiveTracker(db(), id, idIn(form), today)),
	restore: (event) =>
		save(event, (form, { id, today }) => restoreTracker(db(), id, idIn(form), today)),
	delete: (event) => save(event, (form, { id }) => deleteTracker(db(), id, idIn(form)))
};
