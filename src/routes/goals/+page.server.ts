import { error } from '@sveltejs/kit';
import {
	cents,
	fellDay,
	highestTotal,
	isLateStep,
	isStar,
	milestones,
	steadyPace
} from '#lib/goal.ts';
import { formatAmount, formatNear } from '#lib/format.ts';
import { goalProgress, isActive } from '#lib/progress.ts';
import { explain, formDay, step, undo } from '#lib/server/day-actions.ts';
import { changeEntry, listEntries, setGoalTotal } from '#lib/server/db/entry.ts';
import { listReached, rebuildGoal } from '#lib/server/db/goal.ts';
import { db } from '#lib/server/db/index.ts';
import { getTracker, listTrackers } from '#lib/server/db/tracker.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { parseAmount, parseDate, text } from '#lib/server/tracker-form.ts';
import { byArea } from '#lib/stars.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const entries = listEntries(db(), userId, today);
	const trackers = listTrackers(db(), userId);
	const reachedOn = listReached(db(), userId, today);
	return {
		today,
		fromWeek: url.searchParams.get('from') === 'week',
		/** Archived ones too. */
		areas: byArea(
			trackers.flatMap(({ id, name, area }) => {
				const day = reachedOn.get(id);
				return day ? [{ id, name, area, day }] : [];
			})
		),
		goals: trackers
			.filter((tracker) => tracker.rule === 'reach' && isActive(tracker, today))
			.filter(({ id }) => !isStar(reachedOn.get(id), today))
			.map((goal) => {
				const { id, name, unit, area, startDay, dueDay, steps } = goal;
				const logged = entries.get(id) ?? new Map<string, number>();
				const progress = goalProgress(goal, logged, today);
				const { target, pace, daysLeft } = progress;
				// Rounded like the highest total, so they're only different when the total went down.
				const reached = cents(progress.reached);
				return {
					...{ id, name, unit, area, startDay, dueDay, daysLeft, reached, target, steps, pace },
					late: steps.filter((step) => isLateStep(step, today)).length,
					isReached: reachedOn.has(id),
					fell: fellDay(goal, today),
					highest: highestTotal(logged, startDay, today),
					/** Only for a goal with an amount. */
					milestones: steps.length ? [] : milestones(startDay, dueDay, target),
					steady: steps.length || pace === null ? null : steadyPace(reached, target, pace)
				};
			})
	};
};

export const actions: Actions = {
	setTotal: async (event) => {
		const { id: userId, today } = signedIn(event.locals);
		const form = await event.request.formData();
		const day = formDay(form, event.url, today);
		let total: number;
		try {
			total = parseAmount(text(form, 'amount'));
		} catch (problem) {
			return explain(problem);
		}
		const goalId = Number(text(form, 'tracker'));
		const undo = setGoalTotal(db(), userId, goalId, day, total);
		if (!undo) error(404, 'There is no such goal.');
		const { name, unit } = getTracker(db(), userId, goalId)!;
		const message = `${name}: ${formatAmount(total, unit)}`;
		return undo.before === undo.after ? { message } : { message, undo };
	},
	/** Adds to what an earlier day has, so the total goes up by as much. */
	addAmount: async (event) => {
		const { id: userId, today } = signedIn(event.locals);
		const form = await event.request.formData();
		const day = formDay(form, event.url, today);
		let amount: number;
		try {
			amount = parseAmount(text(form, 'amount'));
		} catch (problem) {
			return explain(problem);
		}
		const goal = getTracker(db(), userId, Number(text(form, 'tracker')));
		const undo =
			goal?.rule === 'reach' &&
			changeEntry(db(), userId, goal.id, day, (before) => cents((before ?? 0) + amount));
		if (!undo) error(404, 'There is no such goal on that day.');
		const added = `${formatAmount(amount, goal.unit)} added on ${formatNear(day, today)}`;
		return { message: `${goal.name}: ${added}`, undo };
	},
	rebuild: async ({ locals, request }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		try {
			const dueDay = parseDate(text(form, 'dueDay'), 'Enter the date as a real day.');
			if (rebuildGoal(db(), userId, Number(text(form, 'goal')), dueDay, today)) {
				return { message: 'Rebuilt.' };
			}
		} catch (problem) {
			return explain(problem);
		}
		error(404, 'There is no such goal.');
	},
	finishStep: (event) => step(event, true),
	reopenStep: (event) => step(event, false),
	undo
};
