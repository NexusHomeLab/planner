import { fail } from '@sveltejs/kit';
import type { LabelKind } from '#lib/mood.ts';
import { db } from '#lib/server/db/index.ts';
import { listChoices, listMoods, removeMood, setMood } from '#lib/server/db/mood.ts';
import { addSuggestion, declineSuggestion } from '#lib/server/db/suggestion.ts';
import { createTodo, finishTodo, moveTodo, postponeStep, reopenTodo } from '#lib/server/db/todo.ts';
import { parseMood, saveLabels } from '#lib/server/mood-form.ts';
import { explain, formDay, setTotal, step, undo } from '#lib/server/day-actions.ts';
import { onceFrom } from '#lib/server/once-from.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { parseTodo } from '#lib/server/todo-form.ts';
import { text } from '#lib/server/tracker-form.ts';
import type { Actions, RequestEvent } from './$types';

/** Says what happened to a to-do. Someone else's gives the same answer as one that's gone. */
const changed = (saved: boolean, message: string) =>
	saved ? { message } : fail(409, { message: 'That to-do has changed since. Nothing was saved.' });

async function answer(
	{ locals, request }: RequestEvent,
	save: typeof addSuggestion,
	message: string
) {
	const { id: userId, today } = signedIn(locals);
	const id = Number(text(await request.formData(), 'suggestion'));
	if (save(db(), userId, id, today)) return { message };
	return fail(409, { message: 'That suggestion has changed since. Nothing was saved.' });
}

export const actions: Actions = {
	addTodo: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		try {
			const form = await request.formData();
			const todo = parseTodo(form);
			onceFrom(userId, url, form, () => createTodo(db(), userId, todo, today));
			return { message: `Added: ${todo.name}` };
		} catch (error) {
			return explain(error);
		}
	},
	finishTodo: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		const day = formDay(form, url, today);
		return changed(finishTodo(db(), userId, Number(text(form, 'todo')), day), 'To-do finished.');
	},
	reopenTodo: async ({ locals, request }) => {
		const { id: userId } = signedIn(locals);
		const id = Number(text(await request.formData(), 'todo'));
		return changed(reopenTodo(db(), userId, id), 'To-do marked as not finished.');
	},
	moveTodo: async ({ locals, request }) => {
		const { id: userId } = signedIn(locals);
		const form = await request.formData();
		const toBacklog = text(form, 'to') === 'backlog';
		return changed(
			moveTodo(db(), userId, Number(text(form, 'todo')), toBacklog),
			toBacklog ? 'Moved to the backlog.' : 'Moved to today.'
		);
	},
	addSuggestion: (event) => answer(event, addSuggestion, 'Added to today.'),
	declineSuggestion: (event) => answer(event, declineSuggestion, 'Not suggested again today.'),
	set: setTotal,
	postponeStep: async ({ locals, request }) => {
		const { id: userId, today } = signedIn(locals);
		const stepId = Number(text(await request.formData(), 'step'));
		if (postponeStep(db(), userId, stepId, today)) return { message: 'Back on the list tomorrow.' };
		return fail(409, { message: 'That step has changed since. Nothing was saved.' });
	},
	finishStep: (event) => step(event, true),
	reopenStep: (event) => step(event, false),
	undo,
	setMood: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		const day = formDay(form, url, today);
		try {
			const names = (kind: LabelKind) =>
				listChoices(db(), userId, kind, day).map(({ name }) => name);
			const mood = parseMood(form, { feelings: names('feeling'), tags: names('tag') });
			setMood(db(), userId, day, mood);
			return { message: 'Mood saved.' };
		} catch (error) {
			return explain(error);
		}
	},
	/** Only the score, for yesterday. Anything else that's there stays. */
	setScore: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		const day = formDay(form, url, today);
		try {
			const { value } = parseMood(form, { feelings: [], tags: [] });
			const rest = listMoods(db(), userId, day, day).get(day) ?? {
				note: '',
				feelings: [],
				tags: []
			};
			setMood(db(), userId, day, { ...rest, value });
			return { message: 'Mood saved.' };
		} catch (error) {
			return explain(error);
		}
	},
	removeMood: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		removeMood(db(), userId, formDay(await request.formData(), url, today));
		return { message: 'Mood removed.' };
	},
	setLabels: async ({ locals, request }) => {
		const { id: userId } = signedIn(locals);
		const form = await request.formData();
		const kind = text(form, 'kind') === 'feeling' ? 'feeling' : 'tag';
		try {
			saveLabels(db(), userId, kind, form);
			return { message: kind === 'feeling' ? 'Feelings saved.' : 'Tags saved.' };
		} catch (error) {
			return explain(error);
		}
	}
};
