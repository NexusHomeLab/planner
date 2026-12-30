import { addDays, daysFrom, periodAround } from './day.ts';
import { budgetProgress, daysDone, isActive, isDone, total } from './progress.ts';
import type { Tracked } from './review.ts';
import { targetOn } from './tracker.ts';

/** One day of a habit or a budget in the week. */
export interface WeekDay {
	day: string;
	/** `later` is still to come, `unused` is before the tracker started or after it was archived. */
	state: 'met' | 'unmet' | 'none' | 'later' | 'unused';
	/** Null when nothing was logged, which isn't the same as 0. */
	amount: number | null;
}

/** The days from Monday to Sunday around `day`. */
export function weekOf(day: string): string[] {
	const [monday, sunday] = periodAround(day, 'week');
	return daysFrom(monday, sunday);
}

/** Whether the habit or budget was in use on any day of the week that has come. */
export const inWeek = ({ tracker }: Tracked, days: string[], today: string) =>
	days.some((day) => day <= today && isActive(tracker, day));

export function weekDays({ tracker, entries }: Tracked, days: string[], today: string): WeekDay[] {
	return days.map((day) => {
		if (day > today) return { day, state: 'later', amount: null };
		if (!isActive(tracker, day)) return { day, state: 'unused', amount: null };
		const amount = entries.get(day) ?? (tracker.missingIsZero ? 0 : null);
		if (amount === null) return { day, state: 'none', amount };
		let met = isDone(tracker, entries, day);
		if (tracker.rule === 'under') {
			// A day of a weekly or monthly budget is fine as long as there's something left by then.
			const { used, limit } = budgetProgress(tracker, entries, day);
			met = used <= limit;
		}
		return { day, state: met ? 'met' : 'unmet', amount };
	});
}

/** The week of a habit, up to today. */
export function habitWeek(habit: Tracked, days: string[], today: string) {
	const { tracker, entries } = habit;
	const last = days.findLast((day) => day <= today && isActive(tracker, day))!;
	const weekly = tracker.period === 'week';
	/** A habit that started this week can only be done from that day on. */
	const possible = days.filter((day) => day >= tracker.startDay && day <= lastDay(habit, days));
	const logged = days.flatMap((day) => (day <= last ? (entries.get(day) ?? []) : []));
	return {
		done: daysDone(tracker, entries, days[0], last),
		target: weekly ? targetOn(tracker, last) : possible.length,
		weekly,
		average: logged.length ? logged.reduce((sum, amount) => sum + amount, 0) / logged.length : null
	};
}

/** The last day of the week on which the habit can be done. */
const lastDay = ({ tracker }: Tracked, days: string[]) =>
	tracker.archivedDay && tracker.archivedDay <= days[6]
		? addDays(tracker.archivedDay, -1)
		: days[6];

/** What a budget's own day, week or month has used by the end of the week, and what was logged in the week. */
export function budgetWeek({ tracker, entries }: Tracked, days: string[], today: string) {
	const last = days.findLast((day) => day <= today && isActive(tracker, day))!;
	return { ...budgetProgress(tracker, entries, last), inWeek: total(entries, days[0], last), last };
}
