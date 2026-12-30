import { error } from '@sveltejs/kit';
import { parseDay } from '#lib/day.ts';

/**
 * `value` if it's a day someone can use. Days that aren't real, haven't come yet or are before 2000 don't exist. Without
 * that limit, going back from the year 0 gives days that can't be compared.
 */
export function usableDay(value: string, today: string): string | undefined {
	const day = parseDay(value);
	return day && day >= '2000' && day <= today ? day : undefined;
}

/** The day in the address, or today. */
export function chosenDay(url: URL, today: string): string {
	const value = url.searchParams.get('day');
	if (value === null) return today;
	const day = usableDay(value, today);
	if (!day) error(404, 'There is nothing to see on that day.');
	return day;
}

/**
 * The day shown on the form, which may be yesterday by the time it is submitted.
 * Keep the addressed day as a fallback for old forms and explicit past-day requests.
 */
export function submittedDay(url: URL, today: string, form: FormData): string {
	const addressed = chosenDay(url, today);
	const value = form.get('day');
	if (value === null) return addressed;
	const day = typeof value === 'string' ? usableDay(value, today) : undefined;
	if (!day || (url.searchParams.has('day') && day !== addressed))
		error(404, 'There is nothing to see on that day.');
	return day;
}
