import { error } from '@sveltejs/kit';
import { milestones, steadyPace } from '#lib/goal.ts';
import { formatAmount } from '#lib/format.ts';
import { goalProgress, isActive } from '#lib/progress.ts';
import { explain, formDay, step, undo } from '#lib/server/day-actions.ts';
import { listEntries, setGoalTotal } from '#lib/server/db/entry.ts';
import { db } from '#lib/server/db/index.ts';
import { getTracker, listTrackers } from '#lib/server/db/tracker.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { parseAmount, text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const entries = listEntries(db(), userId, today);
	return {
		today,
		fromWeek: url.searchParams.get('from') === 'week',
		goals: listTrackers(db(), userId)
			.filter((tracker) => tracker.rule === 'reach' && isActive(tracker, today))
			.map((goal) => {
				const { id, name, unit, startDay, dueDay, steps } = goal;
				const progress = goalProgress(goal, entries.get(id) ?? new Map<string, number>(), today);
				const { reached, target, pace, daysLeft } = progress;
				return {
					...{ id, name, unit, dueDay, daysLeft, reached, target, steps, pace },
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
	finishStep: (event) => step(event, true),
	reopenStep: (event) => step(event, false),
	undo
};
