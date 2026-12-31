import { localDay } from './day.ts';
import { countsSteps, targetOn, type Tracker, type ReachedBy } from './tracker.ts';

const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const dollars = new Intl.NumberFormat('en-US', {
	style: 'currency',
	currency: 'USD',
	trailingZeroDisplay: 'stripIfInteger'
});

/** `$1,234`, `3 h 25 min`, `8 glasses`, or just the number when there's no unit. */
export function formatAmount(amount: number, unit: string): string {
	if (unit === '$') return dollars.format(amount);
	if (unit === 'min' && amount >= 60) {
		const total = Math.round(amount);
		const minutes = total % 60;
		return `${numbers.format((total - minutes) / 60)} h${minutes ? ` ${minutes} min` : ''}`;
	}
	return unit ? `${numbers.format(amount)} ${unit}` : numbers.format(amount);
}

/** An amount that was worked out. From 10 up it has no decimals, and below that one. */
export const formatAverage = (amount: number, unit: string) =>
	formatAmount(amount >= 10 ? Math.round(amount) : Math.round(amount * 10) / 10, unit);

const short = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

/** An amount for a small box, without its unit: `7,300`, `10.4K` or `$14`. */
export function formatShortAmount(amount: number, unit: string): string {
	const text = amount < 10000 ? numbers.format(round(amount)) : short.format(amount);
	return unit === '$' ? `$${text}` : text;
}

/** From 100 up without decimals, and below that with one. */
const round = (amount: number) =>
	amount >= 100 ? Math.round(amount) : Math.round(amount * 10) / 10;

/** A day such as 2027-03-31 as `31 March 2027`. */
export function formatDay(day: string): string {
	return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(
		new Date(day)
	);
}

/** A day such as 2027-03-31 as `31 March`, with the year if it's more than 330 days from `today`. */
export function formatNear(day: string, today: string): string {
	const year = Math.abs(Date.parse(day) - Date.parse(today)) > 330 * 24 * 60 * 60 * 1000;
	return year
		? formatDay(day)
		: new Intl.DateTimeFormat('en-GB', {
				day: 'numeric',
				month: 'long',
				timeZone: 'UTC'
			}).format(new Date(day));
}

/** A moment in milliseconds since 1970 as `25 December 2026 at 18:30` for someone in `timeZone`. */
export function formatTime(time: number, timeZone: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		dateStyle: 'long',
		timeStyle: 'short',
		timeZone
	}).format(time);
}

/** `from iPhone at 7:05`, with the date when that isn't `day`. */
export function formatSource(
	{ name, time }: { name: string; time: number },
	day: string,
	timeZone: string
): string {
	const sentDay = localDay(new Date(time), timeZone);
	const on = sentDay === day ? '' : ` on ${formatNear(sentDay, day)}`;
	return `from ${name}${on} at ${formatClock(time, timeZone)}`;
}

/** `7:05` for someone in `timeZone`. */
export const formatClock = (time: number, timeZone: string) =>
	new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone }).format(time).replace(/^0/, '');

/** `7:05 to 7:30`. */
export const formatSlot = (
	{ start, end }: { start: number; end: number },
	timeZone: string
): string => `${formatClock(start, timeZone)} to ${formatClock(end, timeZone)}`;

/** A day such as 2026-12-25 as `Friday 25 December`. */
export function formatWeekday(day: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	}).format(new Date(day));
}

/** A day such as 2026-12-25 as `25 Dec`. */
export function formatShortDay(day: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	}).format(new Date(day));
}

/** The week from `first` to `last`, such as `28 December to 3 January` or `7 to 13 December`. */
export function formatWeek(first: string, last: string): string {
	const name = (day: string) =>
		new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
			new Date(day)
		);
	return `${first.slice(0, 7) === last.slice(0, 7) ? Number(first.slice(8)) : name(first)} to ${name(last)}`;
}

/** The month of a day such as 2026-12-25, as `December 2026`. */
export function formatMonth(day: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(day));
}

/** The months from `first` to `last`, such as `August to December 2026` or `December 2025 to May 2026`. */
export function formatMonths(first: string, last: string): string {
	const [from, to] = [formatMonth(first), formatMonth(last)];
	if (from === to) return to;
	return `${first.slice(0, 4) === last.slice(0, 4) ? from.slice(0, -5) : from} to ${to}`;
}

/** The month of a day, as `Dec 2026`. */
export function formatShortMonth(day: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		month: 'short',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(day));
}

/** What the tracker asks for on `day`, such as `At least 8 glasses a day`. */
export function describe(tracker: Tracker, day: string): string {
	const target = targetOn(tracker, day);
	const amount = formatAmount(target, tracker.unit);
	if (tracker.rule === 'reach') {
		const goal = countsSteps(tracker) ? `${target} ${target === 1 ? 'step' : 'steps'}` : amount;
		const way =
			tracker.start === null ? 'Reach' : `From ${formatAmount(tracker.start, tracker.unit)} to`;
		return tracker.dueDay ? `${way} ${goal} by ${formatDay(tracker.dueDay)}` : `${way} ${goal}`;
	}
	if (tracker.rule === 'under') return `Under ${amount} a ${tracker.period}`;
	if (tracker.period === 'week') return `${target} ${target === 1 ? 'day' : 'days'} a week`;
	return target === 1 && !tracker.unit ? 'Every day' : `At least ${amount} a day`;
}

/** How far along a goal is in words, such as `1 of 4 steps`, `$450 of $900` or `184 lb, from 190 lb to 175 lb`. */
export function goalAmounts(goal: {
	reached: number | null;
	target: number;
	unit: string;
	start: number | null;
	reachedBy: ReachedBy;
}): string {
	const { target, unit, start, reachedBy } = goal;
	const reached = goal.reached ?? 0;
	if (reachedBy === 'steps') return `${reached} of ${target} ${target === 1 ? 'step' : 'steps'}`;
	if (reachedBy === 'total') {
		return `${formatAmount(reached, unit === '$' ? unit : '')} of ${formatAmount(target, unit)}`;
	}
	const now = goal.reached === null ? 'Nothing measured' : formatAmount(reached, unit);
	return `${now}, from ${formatAmount(start!, unit)} to ${formatAmount(target, unit)}`;
}

/** How far along a goal is, such as `60%` and `3 of 5 steps, 93 days left`. */
export function goalStatus(
	goal: Parameters<typeof goalAmounts>[0] & {
		share: number;
		daysLeft: number | null;
		/** The day it fell, if it's a ruin. */
		fell: string | null;
	},
	today: string
): { headline: string; detail: string } {
	const { share, daysLeft, fell } = goal;
	const headline = `${Math.min(100, Math.floor(share * 100))}%`;
	const amounts = goalAmounts(goal);
	if (fell) return { headline, detail: `${amounts}, fell on ${formatNear(fell, today)}` };
	return {
		headline,
		detail: daysLeft === null ? amounts : `${amounts}, ${formatDaysLeft(daysLeft)}`
	};
}

/** `60 days left`, `due today` or `due 3 days ago`. */
export function formatDaysLeft(daysLeft: number): string {
	if (daysLeft === 0) return 'due today';
	const days = `${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'day' : 'days'}`;
	return daysLeft > 0 ? `${days} left` : `due ${days} ago`;
}

/** The whole week, month or year from `first` to `last`, such as `21 to 27 December 2026` or `2026`. */
export function formatPeriod(
	first: string,
	last: string,
	period: 'week' | 'month' | 'year'
): string {
	if (period === 'year') return first.slice(0, 4);
	if (period === 'month') return formatMonth(first);
	const start =
		first.slice(0, 7) === last.slice(0, 7) ? Number(first.slice(8)) : formatShortDay(first);
	return `${start} to ${formatDay(last)}`;
}

/** A short name for a bar: `Mon` for a day, `7–13` for a week and `Dec` for a month. */
export function formatPart(first: string, last: string, size: 'day' | 'week' | 'month'): string {
	if (size === 'week') {
		return first === last
			? `${Number(first.slice(8))}`
			: `${Number(first.slice(8))}–${Number(last.slice(8))}`;
	}
	return new Intl.DateTimeFormat('en-GB', {
		...(size === 'day' ? { weekday: 'short' } : { month: 'short' }),
		timeZone: 'UTC'
	}).format(new Date(first));
}
