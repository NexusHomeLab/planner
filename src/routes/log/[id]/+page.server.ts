import { error, redirect } from '@sveltejs/kit';
import { explain } from '#lib/server/day-actions.ts';
import { db } from '#lib/server/db/index.ts';
import { deleteLogEntry, getLogEntry, updateLogEntry } from '#lib/server/db/log.ts';
import { parseLogEntry } from '#lib/server/log-form.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

/** Someone else's entry gives the same answer as one that doesn't exist, and so does a to-do, which has its own page. */
function entryOf({ locals, params }: Pick<RequestEvent, 'locals' | 'params'>) {
	const { id: userId, today } = signedIn(locals);
	const entry = getLogEntry(db(), userId, Number(params.id));
	if (!entry || entry.todo) error(404, 'There is no such entry.');
	/** The day it's on. */
	const address = entry.day === today ? '/log' : `/log?day=${entry.day}`;
	return { userId, entry, address };
}

export const load: PageServerLoad = (event) => {
	const { entry, address } = entryOf(event);
	return { entry, address };
};

export const actions: Actions = {
	save: async (event) => {
		const { userId, entry, address } = entryOf(event);
		try {
			updateLogEntry(db(), userId, entry.id, parseLogEntry(await event.request.formData()));
		} catch (problem) {
			return explain(problem);
		}
		redirect(303, address);
	},
	delete: (event) => {
		const { userId, entry, address } = entryOf(event);
		deleteLogEntry(db(), userId, entry.id);
		redirect(303, address);
	}
};
