import { error, fail } from '@sveltejs/kit';
import { formatAmount, formatSource } from '#lib/format.ts';
import { addDays, periodAround } from '#lib/day.ts';
import { fellDay, isLateStep } from '#lib/goal.ts';
import {
	budgetProgress,
	daysDone,
	goalProgress,
	isActive,
	isDone,
	type Entries
} from '#lib/progress.ts';
import { isMissing } from '#lib/missing.ts';
import type { LabelKind } from '#lib/mood.ts';
import { onTrack } from '#lib/review.ts';
import { targetOn, type Tracker } from '#lib/tracker.ts';
import { changeEntry, listEntries, listSources } from '#lib/server/db/entry.ts';
import { db } from '#lib/server/db/index.ts';
import { firstMoodDay, listChoices, listMoods, removeMood, setMood } from '#lib/server/db/mood.ts';
import { addSuggestion, declineSuggestion, openSuggestions } from '#lib/server/db/suggestion.ts';
import {
	createTodo,
	finishTodo,
	listPostponed,
	listTodos,
	moveTodo,
	postponeStep,
	reopenTodo
} from '#lib/server/db/todo.ts';
import { getTracker, listTrackers } from '#lib/server/db/tracker.ts';
import { parseMood, saveLabels } from '#lib/server/mood-form.ts';
import { explain, formDay, step, undo } from '#lib/server/day-actions.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { chosenDay, usableDay } from '#lib/server/chosen-day.ts';
import { parseTodo } from '#lib/server/todo-form.ts';
import { inOrder, type StepTodo } from '#lib/todo.ts';
import { parseAmount, text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

/** At once. The next one comes after an answer. */
const suggestionsShown = 2;

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today, timeZone } = signedIn(locals);
	const day = chosenDay(url, today);
	const sources = listSources(db(), userId, day);
	/** `from iPhone at 7:05`, for an amount that a key sent. */
	const sourceOf = (id: number) => {
		const source = sources.get(id);
		return source && formatSource(source, day, timeZone);
	};
	const entries = listEntries(db(), userId, day);
	const active = listTrackers(db(), userId)
		.filter((tracker) => isActive(tracker, day))
		.map((tracker) => ({ tracker, days: entries.get(tracker.id) ?? new Map<string, number>() }));

	const [monthStart, monthEnd] = periodAround(day, 'month');
	const moods = listMoods(db(), userId, monthStart, monthEnd < today ? monthEnd : today);
	const choices = {
		feeling: listChoices(db(), userId, 'feeling', day),
		tag: listChoices(db(), userId, 'tag', day)
	};
	const mood = moods.get(day);
	const isToday = day === today;
	const todos = listTodos(db(), userId, day);
	const later = listPostponed(db(), userId, day);
	/** The next step of each goal, those that are late, and those finished that day. */
	const steps = active.flatMap(({ tracker, days }): StepTodo[] => {
		const { daysLeft, nextStep } = goalProgress(tracker, days, day);
		const goal = { id: tracker.id, name: tracker.name, daysLeft };
		// Nothing can be done for a fallen goal until it's rebuilt.
		const canFinish = isToday && !fellDay(tracker, today);
		return tracker.steps
			.filter((step) => {
				if (step.finishedDay) return step.finishedDay === day;
				return canFinish && !later.has(step.id) && (step === nextStep || isLateStep(step, today));
			})
			.map((step) => ({ ...step, goal }));
	});
	return {
		day,
		today,
		/** Null where there's nothing to open: `chosenDay` has the same limits. */
		dayBefore: usableDay(addDays(day, -1), today) ?? null,
		dayAfter: usableDay(addDays(day, 1), today) ?? null,
		habits: active
			.filter(({ tracker }) => tracker.rule === 'at_least')
			.map(({ tracker, days }) => ({
				id: tracker.id,
				name: tracker.name,
				unit: tracker.unit,
				weekly: tracker.period === 'week',
				/** Otherwise it's only done or not. */
				hasAmount:
					tracker.period !== 'week' && (targetOn(tracker, day) !== 1 || tracker.unit !== ''),
				target: targetOn(tracker, day),
				/** Null when nothing was logged, which isn't the same as 0. */
				amount: days.get(day) ?? null,
				source: sourceOf(tracker.id),
				done: isDone(tracker, days, day),
				doneThisWeek: daysDone(tracker, days, periodAround(day, 'week')[0], day),
				onTrack: onTrack({ tracker, entries: days }, day)
			})),
		budgets: active
			.filter(({ tracker }) => tracker.rule === 'under')
			.map(({ tracker, days }) => {
				const { id, name, unit, period } = tracker;
				const { used, limit, pace } = budgetProgress(tracker, days, day);
				return {
					id,
					name,
					unit,
					period,
					value: used,
					target: limit,
					pace,
					/** What was logged on this day alone, or null. */
					amount: days.get(day) ?? null,
					source: sourceOf(id)
				};
			}),
		mood: mood ? { value: mood.value, note: mood.note } : null,
		/** On an earlier day only what was finished then, because the list and the backlog are about now. */
		todos: inOrder(
			[
				...todos.filter(({ inBacklog, finishedDay }) => finishedDay ?? (isToday && !inBacklog)),
				...steps
			],
			today
		),
		backlog: todos.filter(({ inBacklog, finishedDay }) => inBacklog && !finishedDay),
		suggestions: isToday
			? openSuggestions(db(), userId, today, Date.now()).slice(0, suggestionsShown)
			: [],
		timeZone,
		yesterday: isToday ? missingYesterday(userId, active, today) : null,
		choices,
		monthEnd,
		monthMoods: Object.fromEntries([...moods].map(([day, { value }]) => [day, value]))
	};
};

/** What today's page asks for because it wasn't logged yesterday. */
function missingYesterday(
	userId: number,
	tracked: { tracker: Tracker; days: Entries }[],
	today: string
) {
	const day = addDays(today, -1);
	const firstMood = firstMoodDay(db(), userId);
	return {
		day,
		trackers: tracked
			.filter(({ tracker, days }) => isMissing(tracker, days, today))
			.map(({ tracker, days }) => {
				const { id, name, unit, rule, period } = tracker;
				const target = targetOn(tracker, day);
				return {
					...{ id, name, unit, rule, period, target },
					/** Otherwise it's only done or not. */
					hasAmount: rule === 'under' || (period !== 'week' && (target !== 1 || unit !== '')),
					daysDone: daysDone(tracker, days, periodAround(day, 'week')[0], day)
				};
			}),
		/** Only for someone who has used it before. */
		isMoodMissing: !!firstMood && firstMood < day && !listMoods(db(), userId, day, day).size
	};
}

/** Replaces the day's total, and tells the page what happened and how to undo it. Without an amount it removes the entry. */
async function setTotal({ locals, request, url }: RequestEvent) {
	const { id: userId, today } = signedIn(locals);
	const form = await request.formData();
	const day = formDay(form, url, today);
	const typed = text(form, 'amount');
	let amount: number | null;
	try {
		amount = typed === '' ? null : parseAmount(typed);
	} catch (error) {
		return explain(error);
	}
	const trackerId = Number(text(form, 'tracker'));
	const undo = changeEntry(db(), userId, trackerId, day, () => amount);
	if (!undo) error(404, 'There is no such tracker on that day.');

	const { name, unit, rule } = getTracker(db(), userId, trackerId)!;
	if (undo.after === null) return { message: `${name}: cleared`, undo };
	const done = rule === 'at_least' && !unit && undo.after > 0;
	return { message: `${name}: ${done ? 'done' : formatAmount(undo.after, unit)}`, undo };
}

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
	addTodo: async ({ locals, request }) => {
		const { id: userId, today } = signedIn(locals);
		try {
			const todo = parseTodo(await request.formData());
			createTodo(db(), userId, todo, today);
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
