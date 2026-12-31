import { periodAround } from './day.ts';
import { formatAmount } from './format.ts';
import { daysDone, isDone } from './progress.ts';
import { onTrack, type Tracked } from './review.ts';
import { streaks } from './streak.ts';
import { targetOn } from './tracker.ts';

export type HabitOnDay = ReturnType<typeof habitOn>;

/** How a habit stands on `day`. */
export function habitOn(habit: Tracked, day: string, today: string) {
	const { tracker, entries } = habit;
	return {
		id: tracker.id,
		name: tracker.name,
		unit: tracker.unit,
		weekly: tracker.period === 'week',
		/** Otherwise it's only done or not. */
		hasAmount: tracker.period !== 'week' && (targetOn(tracker, day) !== 1 || tracker.unit !== ''),
		target: targetOn(tracker, day),
		/** Null when nothing was logged, which isn't the same as 0. */
		amount: entries.get(day) ?? null,
		done: isDone(tracker, entries, day),
		doneThisWeek: daysDone(tracker, entries, periodAround(day, 'week')[0], day),
		onTrack: onTrack(habit, day),
		streak: streaks(habit, day, today).current
	};
}

/** A pillar of the temple. A weekly habit fills up with its days of the week. */
export function pillarOf(habit: HabitOnDay, isToday: boolean) {
	const { id, name, weekly, hasAmount, target, amount, done, streak } = habit;
	const value = weekly ? habit.doneThisWeek : (amount ?? 0);
	const numbers = `${formatAmount(value, '')} of ${formatAmount(target, '')}`;
	let text = 'Not logged';
	if (weekly) text = `${numbers} ${isToday ? 'this' : 'that'} week`;
	else if (amount !== null) text = hasAmount ? numbers : done ? 'Done' : 'Not done';
	return {
		...{ id, name, text },
		share: value / target,
		done: value >= target,
		streak: streak ? `${streak}-${weekly ? 'week' : 'day'} streak` : undefined
	};
}
