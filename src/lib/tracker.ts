export type Rule = 'at_least' | 'under' | 'reach';
export type Period = 'day' | 'week' | 'month';

export interface Step {
	id: number;
	name: string;
	/** The day it was finished, or null. */
	finishedDay: string | null;
}

/**
 * A habit ("at least"), a budget ("under") or a goal ("reach").
 * A weekly habit is done on a number of days: its target is that number, whatever the unit.
 * A goal has either a target or steps.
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
	archivedDay: string | null;
	/** Whether a day without an entry counts as 0. Otherwise it's left out. */
	missingIsZero: boolean;
	/** Oldest first. Each applies from its day until the next one. */
	targets: { fromDay: string; amount: number }[];
	steps: Step[];
}

/** The target that applies on `day`. For a goal with steps it's the number of steps. */
export function targetOn(tracker: Pick<Tracker, 'targets' | 'steps'>, day: string): number {
	if (tracker.steps.length > 0) return tracker.steps.length;
	const { targets } = tracker;
	return (targets.findLast((target) => target.fromDay <= day) ?? targets[0]).amount;
}
