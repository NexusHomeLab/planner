import { redirect } from '@sveltejs/kit';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { explain, formDay } from '#lib/server/day-actions.ts';
import { db } from '#lib/server/db/index.ts';
import { addLogEntry, addLogTodo, daysWithLog, listLog } from '#lib/server/db/log.ts';
import { listMoods } from '#lib/server/db/mood.ts';
import { parseLogEntry } from '#lib/server/log-form.ts';
import { onceFrom } from '#lib/server/once-from.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { parseTodo } from '#lib/server/todo-form.ts';
import { text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad } from './$types';

/** How many earlier days are on one page. */
const daysShown = 14;

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today, timeZone } = signedIn(locals);
	const day = chosenDay(url, today);
	// Today isn't in the address, or it would still be there tomorrow.
	if (url.searchParams.get('day') === today) redirect(303, '/log');

	const earlier = daysWithLog(db(), userId, day, daysShown + 1);
	const next = earlier.length > daysShown ? earlier.pop()! : null;
	const first = earlier.at(-1) ?? day;
	const entries = Map.groupBy(listLog(db(), userId, first, day), (entry) => entry.day);
	const moods = listMoods(db(), userId, first, day);
	return {
		day,
		today,
		timeZone,
		days: [day, ...earlier].map((day) => ({
			day,
			entries: entries.get(day) ?? [],
			/** The line from Mood. It's changed there. */
			moodNote: moods.get(day)?.note ?? ''
		})),
		/** Where the next page starts, or null if there's nothing older. */
		next
	};
};

export const actions: Actions = {
	add: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		const day = formDay(form, url, today);
		try {
			if (text(form, 'kind') === 'todo') {
				form.set('name', text(form, 'text'));
				const { name } = parseTodo(form);
				onceFrom(userId, url, form, () => addLogTodo(db(), userId, day, name, today, new Date()));
				return { message: 'Added, also to your to-do list.' };
			}
			const entry = parseLogEntry(form);
			onceFrom(userId, url, form, () => addLogEntry(db(), userId, day, entry, new Date()));
			return { message: 'Added.' };
		} catch (error) {
			return explain(error);
		}
	}
};
