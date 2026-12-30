import { addDays, daysBetween, periodAround } from './day.ts';
import { formatNear } from './format.ts';
import { targetOn, type Step, type Tracker } from './tracker.ts';

/** A part of a goal with an amount. */
export interface Milestone {
	amount: number;
	/** Null for a goal without a due day. */
	day: string | null;
}

/**
 * Equal parts of the target. With a due day there's one for each month from the start, for each week if that's less than
 * two months, or for each quarter if it's more than a year. Without one, there are four.
 */
export function milestones(startDay: string, dueDay: string | null, target: number): Milestone[] {
	const days = dueDay ? [...endsBetween(startDay, dueDay), dueDay] : [null, null, null, null];
	return days.map((day, i) => ({ amount: cents((target * (i + 1)) / days.length), day }));
}

/** The last day of every week, month or quarter, from the first day until the day before the last one. */
function endsBetween(first: string, last: string): string[] {
	const length = daysBetween(first, last);
	const ends: string[] = [];
	let end = periodAround(first, length < 60 ? 'week' : 'month')[1];
	while (end < last) {
		const quarter = Number(end.slice(5, 7)) % 3 === 0;
		if (length <= 366 || quarter) ends.push(end);
		end = periodAround(addDays(end, 1), length < 60 ? 'week' : 'month')[1];
	}
	return ends;
}

/** `count` days spread evenly from `first`, the last of them on `last`. */
export function spreadDays(first: string, last: string, count: number): string[] {
	const length = daysBetween(first, last);
	return Array.from({ length: count }, (_, i) =>
		addDays(first, Math.round((length * (i + 1)) / count))
	);
}

/**
 * How a goal with an amount compares to a steady pace from its first day to its due day. `pace` is how much of that time
 * has passed, from 0 to 1.
 */
export function steadyPace(reached: number, target: number, pace: number) {
	const exact = target * pace;
	/** Cents don't matter in a pace of hundreds. */
	const amount = exact >= 100 ? Math.round(exact) : cents(exact);
	return { amount, ahead: cents(reached - amount) };
}

/** How many days after its date a late step can still be finished. The goal falls on the day after those. */
export const daysOfGrace = 7;

/** The last day to finish a step before the goal falls. */
export const lastChance = (dueDay: string) => addDays(dueDay, daysOfGrace);

type Dates = Pick<Step, 'dueDay' | 'finishedDay'>;

/** Whether its date has passed on `day`, and it isn't done. */
export const isLateStep = ({ dueDay, finishedDay }: Dates, day: string) =>
	dueDay !== null && dueDay < day && (finishedDay === null || finishedDay > day);

/** The step that made the goal fall by `day`: the first that wasn't done in time. */
export function missedStep({ steps }: Pick<Tracker, 'steps'>, day: string) {
	return steps
		.flatMap((step) => {
			const { dueDay, finishedDay } = step;
			if (dueDay === null || lastChance(dueDay) >= day) return [];
			return finishedDay === null || finishedDay > lastChance(dueDay) ? [{ ...step, dueDay }] : [];
		})
		.sort((a, b) => (a.dueDay < b.dueDay ? -1 : 1))
		.at(0);
}

export interface Rebuild {
	day: string;
	/** The day the goal had fallen. */
	fellDay: string;
}

/** The day the goal fell, if it's a ruin on `day`, or null. Its rebuilds are only needed for an earlier day. */
export function fellDay(
	goal: Pick<Tracker, 'steps'>,
	day: string,
	rebuilds: Rebuild[] = []
): string | null {
	const before = rebuilds.find((rebuild) => rebuild.fellDay <= day && day < rebuild.day);
	if (before) return before.fellDay;
	const missed = missedStep(goal, day);
	return missed ? addDays(lastChance(missed.dueDay), 1) : null;
}

/** Why a step can't be finished or taken back today, or nothing if it can. */
export function whyNot(
	goal: Pick<Tracker, 'name' | 'steps'>,
	{ name, dueDay }: Step,
	finish: boolean,
	today: string
): string | undefined {
	const fell = fellDay(goal, today);
	if (fell) {
		return `“${goal.name}” fell on ${formatNear(fell, today)}. Rebuild it on the Goals page first.`;
	}
	// Otherwise a slip of the finger would make the whole goal fall at once.
	if (!finish && dueDay && lastChance(dueDay) < today) {
		return `“${name}” was due on ${formatNear(dueDay, today)}, so it can’t be taken back.`;
	}
}

/** The total of a goal with an amount after each day with an entry, up to `day`. */
function runningTotals(entries: ReadonlyMap<string, number>, startDay: string, day: string) {
	const days = [...entries].filter(([logged]) => logged >= startDay && logged <= day);
	let total = 0;
	return days
		.sort(([a], [b]) => (a < b ? -1 : 1))
		.map(([logged, amount]) => ({ day: logged, total: (total = cents(total + amount)) }));
}

/** The most there ever was of a goal with an amount, up to `day`. */
export const highestTotal = (entries: ReadonlyMap<string, number>, startDay: string, day: string) =>
	Math.max(0, ...runningTotals(entries, startDay, day).map(({ total }) => total));

/**
 * The day a goal was reached, or null if it wasn't by `day`: when its last step was finished, or its total first got to the
 * target. Taking money out afterwards doesn't undo it, but a higher target does.
 */
export function reachedDay(
	goal: Pick<Tracker, 'steps' | 'targets' | 'startDay'>,
	entries: ReadonlyMap<string, number>,
	day: string
): string | null {
	if (goal.steps.length === 0) {
		const totals = runningTotals(entries, goal.startDay, day);
		return totals.find(({ total }) => total >= targetOn(goal, day))?.day ?? null;
	}
	const days = goal.steps.map(({ finishedDay }) => finishedDay);
	if (days.some((finished) => finished === null || finished > day)) return null;
	return days.reduce((last, finished) => (finished! > last! ? finished : last));
}

/** From the day after it was reached, a goal is only a star. Until then a mistake can be undone. */
export const isStar = (reached: string | null | undefined, today: string) =>
	!!reached && reached < today;

/** Without the tiny errors of dividing decimals. */
/** Without what adding decimals leaves behind, such as 0.30000000000000004. */
export const cents = (amount: number) => Math.round(amount * 100) / 100;
