export type Rule = 'at_least' | 'under' | 'reach';
/** How many of them someone can have in use at a time. Budgets are limits themselves, so they don't count. */
export const mostInUse = { at_least: 6, reach: 3 } as const;

export type Period = 'day' | 'week' | 'month';

export interface Step {
	id: number;
	name: string;
	/** The day it should be finished by. Null if the goal has no due day. */
	dueDay: string | null;
	/** The day it was finished, or null. */
	finishedDay: string | null;
}

/**
 * A habit ("at least"), a budget ("under") or a goal ("reach").
 * A weekly habit is done on a number of days: its target is that number, whatever the unit.
 * A goal has a target, steps or both. With both, the target is what counts, and the steps are only a list without dates.
 */
export interface Tracker {
	id: number;
	name: string;
	/** Any word, `$`, or empty for things that are just done or not. */
	unit: string;
	rule: Rule;
	/** Null for goals, which have a due day at most. */
	period: Period | null;
	startDay: string;
	dueDay: string | null;
	/** An area of life the person named for a goal, such as Money, or empty. */
	area: string;
	archivedDay: string | null;
	/**
	 * Where a number starts that's measured, such as a weight, on its way up or down to the target. Null for a goal whose
	 * entries add up, and for everything else.
	 */
	start: number | null;
	/** Whether a day without an entry counts as 0. Otherwise it's left out. */
	missingIsZero: boolean;
	/** Oldest first. Each applies from its day until the next one. */
	targets: { fromDay: string; amount: number }[];
	steps: Step[];
}

/** The areas someone has named, to choose from. */
export const areasOf = (trackers: Tracker[]) =>
	[...new Set(trackers.map(({ area }) => area).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** Whether a goal is reached by finishing its steps, and not by an amount. */
export const countsSteps = ({ targets }: Pick<Tracker, 'targets'>) => targets.length === 0;

/** The target that applies on `day`. For a goal with only steps it's the number of steps. */
export function targetOn(tracker: Pick<Tracker, 'targets' | 'steps'>, day: string): number {
	if (countsSteps(tracker)) return tracker.steps.length;
	const { targets } = tracker;
	return (targets.findLast((target) => target.fromDay <= day) ?? targets[0]).amount;
}

/** What a goal is reached by: finished steps, a total that's added up, or a number that's measured. */
export type ReachedBy = 'steps' | 'total' | 'number';
export const reachedBy = (goal: Pick<Tracker, 'targets' | 'start'>): ReachedBy =>
	countsSteps(goal) ? 'steps' : goal.start === null ? 'total' : 'number';

/** How much of the way to the target `amount` is, from 0. A number can go down, and is at 0 on the wrong side of its start. */
export function shareOf({ start }: Pick<Tracker, 'start'>, amount: number, target: number): number {
	const from = start ?? 0;
	return Math.max(0, (amount - from) / (target - from));
}

/** What to show when there's no room for another one, given what's in use. */
export function noRoom(rule: Rule, inUse: number): string | undefined {
	if (rule === 'under' || inUse < mostInUse[rule]) return;
	const what = rule === 'reach' ? 'goals' : 'habits';
	return `You can have ${mostInUse[rule]} ${what} at a time. Archive or delete one to make room. Archiving keeps what was logged.`;
}
