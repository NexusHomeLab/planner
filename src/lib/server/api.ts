import type { DatabaseSync } from 'node:sqlite';
import { periodAround } from '#lib/day.ts';
import { fellDay, type Rebuild } from '#lib/goal.ts';
import { budgetProgress, goalProgress, isActive, isDone } from '#lib/progress.ts';
import { type Tracked, type View } from '#lib/review.ts';
import { streaks } from '#lib/streak.ts';
import { reachedBy, targetOn, type Tracker } from '#lib/tracker.ts';
import type { KeyUse } from './db/api-key.ts';
import { listRebuilds } from './db/goal.ts';
import { listLabels, listMoods } from './db/mood.ts';
import { getWeeklyChange } from './db/weekly-change.ts';
import { listTracked, reviewPeriod } from './review-period.ts';

/*
 * What other apps and assistants can read. Trackers that a key may not use are left out before anything is worked out,
 * so they can't show up in a comparison with mood either. docs/api.md describes the answers.
 */

export const kinds = { at_least: 'habit', under: 'budget', reach: 'goal' } as const;

/** What a key may do with a tracker. */
export const levelFor = ({ access }: KeyUse, { rule }: Tracker) =>
	rule === 'under' ? access.budgets : access.habits;

const readable = (db: DatabaseSync, key: KeyUse, lastDay: string) =>
	listTracked(db, key.user.id, lastDay).filter(({ tracker }) => levelFor(key, tracker) !== 'none');

/** What kind of goal it is, and where a number starts. Nothing for what isn't a goal. */
const goalKind = (tracker: Pick<Tracker, 'rule' | 'targets' | 'start'>) =>
	tracker.rule === 'reach' && { reachedBy: reachedBy(tracker), ...startOf(tracker) };
const startOf = ({ start }: Pick<Tracker, 'start'>) => start !== null && { start };

/** A tracker as every answer has it. */
export function answerFor(tracker: Tracker, today: string) {
	const { id, name, unit, rule, period, startDay, dueDay, archivedDay, area } = tracker;
	return {
		...{ id, kind: kinds[rule], name, ...goalKind(tracker), unit, period },
		target: targetOn(tracker, today),
		...{ startDay, dueDay, archivedDay, missingIsZero: tracker.missingIsZero },
		area,
		steps: tracker.steps,
		fellOn: fellDay(tracker, today)
	};
}

export function readTrackers(db: DatabaseSync, key: KeyUse, today: string) {
	return {
		today,
		trackers: readable(db, key, today).map(({ tracker }) => answerFor(tracker, today)),
		...(key.access.mood !== 'none' && {
			feelings: listLabels(db, key.user.id, 'feeling').map(({ name }) => name),
			tags: listLabels(db, key.user.id, 'tag').map(({ name }) => name)
		})
	};
}

export function readDay(db: DatabaseSync, key: KeyUse, day: string, today: string) {
	const { user, access } = key;
	const rebuilds = listRebuilds(db, user.id);
	const mood = listMoods(db, user.id, day, day).get(day);
	return {
		day,
		trackers: readable(db, key, day)
			.filter(({ tracker }) => isActive(tracker, day))
			.map((tracked) => {
				const { id, name, unit, rule } = tracked.tracker;
				const amount = tracked.entries.get(day) ?? null;
				return {
					id,
					kind: kinds[rule],
					name,
					unit,
					amount,
					...standing(tracked, day, today, rebuilds.get(id))
				};
			}),
		...(access.mood !== 'none' && {
			mood: mood ? { value: mood.value, feelings: mood.feelings, tags: mood.tags } : null
		}),
		...(access.notes !== 'none' && {
			// The same for a day without a mood, so it doesn't say whether there is one.
			note: mood?.note ?? '',
			weeklyChange: getWeeklyChange(db, user.id, periodAround(day, 'week')[0])
		})
	};
}

/** How a tracker stands on a day. */
function standing(tracked: Tracked, day: string, today: string, rebuilds: Rebuild[] = []) {
	const { tracker, entries } = tracked;
	const { rule, period, steps, missingIsZero } = tracker;
	if (rule === 'at_least') {
		return {
			period,
			target: targetOn(tracker, day),
			done: isDone(tracker, entries, day),
			streak: streaks(tracked, day, today)
		};
	}
	if (rule === 'under') {
		const { used, limit } = budgetProgress(tracker, entries, day);
		const [first] = periodAround(day, period ?? 'day');
		const logged = [...entries.keys()].some((logged) => logged >= first && logged <= day);
		return { period, used: logged || missingIsZero ? used : null, limit };
	}
	const { reached, target, daysLeft } = goalProgress(tracker, entries, day);
	const stepsFinished = steps.filter(({ finishedDay }) => finishedDay === day);
	return {
		...{ ...goalKind(tracker), reached, target, daysLeft },
		stepsFinished: stepsFinished.map(({ name }) => name),
		fellOn: fellDay(tracker, day, rebuilds)
	};
}

/** The same numbers as the Progress page. */
export function readProgress(
	db: DatabaseSync,
	key: KeyUse,
	when: { day: string; view: View; today: string }
) {
	const { user, access } = key;
	const review = reviewPeriod(db, user.id, readable(db, key, when.today), when);
	const { span, summary } = review;
	return {
		by: review.view,
		first: span.first,
		last: span.last,
		until: span.until,
		parts: review.parts.map(({ first, last }) => ({ first, last })),
		...(access.habits !== 'none' && {
			habitsDone: summary.habits,
			habits: review.habits.map(({ id, name, value, change, byPart, daysDone, amounts }) => ({
				...{ id, name, value, change, byPart, daysDone, amounts }
			})),
			goals: review.goals.map(
				({ id, name, reachedBy, start, unit, reached, target, daysLeft, fell }) => ({
					...{ id, name, reachedBy, ...startOf({ start }), unit },
					...{ reached, target, daysLeft, fellOn: fell }
				})
			)
		}),
		...(access.budgets !== 'none' && {
			withinBudget: summary.budgets,
			budgets: review.budgets.map(({ total, ...budget }) => ({
				...budget,
				total: budget.average === null ? null : total
			}))
		}),
		...(access.mood !== 'none' && {
			mood: {
				average: summary.mood,
				checkedIn: summary.checkedIn,
				counts: review.moodCounts,
				byWeekday: review.moodByWeekday,
				differences: review.moodDifferences,
				neededDays: review.neededDays
			}
		})
	};
}
