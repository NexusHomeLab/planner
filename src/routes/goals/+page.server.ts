import { error } from '@sveltejs/kit';
import {
	cents,
	fellDay,
	isLateStep,
	isStar,
	measurements,
	milestones,
	runningTotals,
	steadyPace
} from '#lib/goal.ts';
import { formatAmount, formatNear } from '#lib/format.ts';
import { goalProgress, isActive } from '#lib/progress.ts';
import { explain, formDay, setTotal, step, undo } from '#lib/server/day-actions.ts';
import { listEntries, setGoalTotal, type EntryChange } from '#lib/server/db/entry.ts';
import { listReached, rebuildGoal } from '#lib/server/db/goal.ts';
import { db } from '#lib/server/db/index.ts';
import { getTracker, listTrackers } from '#lib/server/db/tracker.ts';
import { onceFrom } from '#lib/server/once-from.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { parseChange, parseDate, text } from '#lib/server/tracker-form.ts';
import { reachedBy } from '#lib/tracker.ts';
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
				const { id, name, unit, area, startDay, dueDay, steps, start } = goal;
				const logged = entries.get(id) ?? new Map<string, number>();
				const progress = goalProgress(goal, logged, today);
				const { target, share, pace, daysLeft } = progress;
				// Rounded like the highest total, so they're only different when the total went down.
				const reached = progress.reached === null ? null : cents(progress.reached);
				const way = reachedBy(goal);
				const checkIns = way === 'total' ? runningTotals(logged, startDay, today) : [];
				return {
					...{
						id,
						name,
						unit,
						area,
						startDay,
						dueDay,
						daysLeft,
						reached,
						target,
						share,
						steps,
						pace
					},
					...{ start, reachedBy: way },
					late: steps.filter((step) => isLateStep(step, today)).length,
					isReached: reachedOn.has(id),
					fell: fellDay(goal, today),
					/** The rest is only for a goal with an amount. */
					checkIns,
					measured: way === 'number' ? measurements(logged, startDay, today) : [],
					highest: Math.max(0, ...checkIns.map(({ total }) => total)),
					milestones: way === 'steps' ? [] : milestones(startDay, dueDay, target, start),
					steady:
						way !== 'steps' && pace !== null && reached !== null
							? steadyPace(reached, target, pace, start)
							: null
				};
			})
	};
};

export const actions: Actions = {
	/** A new total, or what's added or taken out, for today or an earlier day. */
	changeTotal: async (event) => {
		const { id: userId, today } = signedIn(event.locals);
		const form = await event.request.formData();
		const day = formDay(form, event.url, today);
		const goalId = Number(text(form, 'tracker'));
		let total: number;
		let undo: EntryChange | undefined;
		try {
			const change = parseChange(text(form, 'amount'));
			({ total, undo } = onceFrom(userId, event.url, form, () => {
				let total = 0;
				const undo = setGoalTotal(
					db(),
					userId,
					goalId,
					day,
					(reached) => (total = change(reached))
				);
				return { total, undo };
			}));
		} catch (problem) {
			return explain(problem);
		}
		if (!undo) error(404, 'There is no such goal.');
		const { name, unit } = getTracker(db(), userId, goalId)!;
		const on = day === today ? '' : ` on ${formatNear(day, today)}`;
		const message = `${name}: ${formatAmount(total, unit)}${on}`;
		return undo.before === undo.after ? { message } : { message, undo };
	},
	/** What was measured on a day, in place of what was there. */
	measure: setTotal,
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
