import { targetOn, type Tracker } from './tracker.ts';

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

/** A day such as 2027-03-31 as `31 March 2027`. */
export function formatDay(day: string): string {
	return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(
		new Date(day)
	);
}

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

/** The month of a day such as 2026-12-25, as `December 2026`. */
export function formatMonth(day: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(day));
}

/** A time such as 13:00 as `1:00 PM`. */
export function formatTime(time: string): string {
	return new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: 'UTC' })
		.format(new Date(`2026-01-01T${time}Z`))
		.replace(/\s/, ' ');
}

/** What the tracker asks for on `day`, such as `At least 8 glasses a day`. */
export function describe(tracker: Tracker, day: string): string {
	const target = targetOn(tracker, day);
	const amount = formatAmount(target, tracker.unit);
	if (tracker.rule === 'reach') {
		const goal = tracker.steps.length ? `${target} ${target === 1 ? 'step' : 'steps'}` : amount;
		return tracker.dueDay ? `Reach ${goal} by ${formatDay(tracker.dueDay)}` : `Reach ${goal}`;
	}
	if (tracker.rule === 'under') return `Under ${amount} a ${tracker.period}`;
	if (tracker.period === 'week') return `${target} ${target === 1 ? 'day' : 'days'} a week`;
	return target === 1 && !tracker.unit ? 'Every day' : `At least ${amount} a day`;
}

/** How far along a goal is, such as `60%` and `3 of 5 steps, 93 days left`. */
export function goalStatus(
	goal: { value: number; target: number; unit: string; daysLeft: number | null; hasSteps: boolean },
	isToday = true
): { headline: string; detail: string } {
	const { value, target, unit, daysLeft, hasSteps } = goal;
	const headline = `${Math.min(100, Math.floor((value / target) * 100))}%`;
	const amounts = hasSteps
		? `${value} of ${target} ${target === 1 ? 'step' : 'steps'}`
		: `${formatAmount(value, unit === '$' ? unit : '')} of ${formatAmount(target, unit)}`;
	if (daysLeft === null) return { headline, detail: amounts };
	const days = `${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'day' : 'days'}`;
	const due =
		daysLeft === 0
			? `due ${isToday ? 'today' : 'that day'}`
			: daysLeft > 0
				? `${days} left`
				: `due ${days} ago`;
	return { headline, detail: `${amounts}, ${due}` };
}
