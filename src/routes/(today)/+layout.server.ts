import { formatSource } from '#lib/format.ts';
import { addDays, periodAround } from '#lib/day.ts';
import { fellDay, isLateStep } from '#lib/goal.ts';
import { budgetProgress, daysDone, goalProgress, isActive, type Entries } from '#lib/progress.ts';
import { habitOn } from '#lib/habit.ts';
import { isMissing } from '#lib/missing.ts';
import { targetOn, type Tracker } from '#lib/tracker.ts';
import { listEntries, listSources } from '#lib/server/db/entry.ts';
import { db } from '#lib/server/db/index.ts';
import { firstMoodDay, listChoices, listMoods } from '#lib/server/db/mood.ts';
import { openSuggestions } from '#lib/server/db/suggestion.ts';
import { listPostponed, listTodos } from '#lib/server/db/todo.ts';
import { listTrackers } from '#lib/server/db/tracker.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { chosenDay, usableDay } from '#lib/server/chosen-day.ts';
import { inOrder, type StepTodo } from '#lib/todo.ts';
import type { LayoutServerLoad } from './$types';

/** At once. The next one comes after an answer. */
const suggestionsShown = 2;

export const load: LayoutServerLoad = ({ locals, url }) => {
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
				...habitOn({ tracker, entries: days }, day, today),
				source: sourceOf(tracker.id)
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
