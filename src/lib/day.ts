/** The calendar date at `instant` for someone in `timeZone`, as YYYY-MM-DD. */
export function localDay(instant: Date, timeZone: string): string {
	const parts = new Intl.DateTimeFormat('en', {
		timeZone,
		calendar: 'gregory',
		numberingSystem: 'latn',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(instant);
	const get = (type: string) => parts.find((part) => part.type === type)?.value;
	return `${get('year')}-${get('month')}-${get('day')}`;
}

const msPerDay = 24 * 60 * 60 * 1000;

/** The day `count` days after `day`, or before it if `count` is negative. */
export function addDays(day: string, count: number): string {
	return new Date(Date.parse(day) + count * msPerDay).toISOString().slice(0, 10);
}

/** How many days `to` is after `from`. */
export function daysBetween(from: string, to: string): number {
	return (Date.parse(to) - Date.parse(from)) / msPerDay;
}

/** The first and last day of the day, week, month or year that `day` is in. Weeks start on Monday. */
export function periodAround(
	day: string,
	period: 'day' | 'week' | 'month' | 'year'
): [string, string] {
	if (period === 'day') return [day, day];
	if (period === 'year') return [`${day.slice(0, 4)}-01-01`, `${day.slice(0, 4)}-12-31`];
	const date = new Date(day);
	if (period === 'week') {
		const monday = addDays(day, -((date.getUTCDay() + 6) % 7));
		return [monday, addDays(monday, 6)];
	}
	const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
	return [`${day.slice(0, 7)}-01`, last.toISOString().slice(0, 10)];
}

/** Every day of the weeks that the month of `day` touches, for a calendar with whole weeks. */
export function weeksOfMonth(day: string): string[] {
	const [first, last] = periodAround(day, 'month');
	const [monday] = periodAround(first, 'week');
	const [, sunday] = periodAround(last, 'week');
	return daysFrom(monday, sunday);
}

/** Every day from `first` to `last`. None if `last` is before `first`. */
export function daysFrom(first: string, last: string): string[] {
	return Array.from({ length: Math.max(0, daysBetween(first, last) + 1) }, (_, i) =>
		addDays(first, i)
	);
}

/** `value` if it's a real date written as YYYY-MM-DD. */
export function parseDay(value: string): string | undefined {
	const date = new Date(`${value}T00:00:00Z`);
	if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return undefined;
	return value;
}
