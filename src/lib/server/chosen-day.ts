import { error } from '@sveltejs/kit';
import { parseDay } from '#lib/day.ts';

/**
 * The day in the address, or today. Days that aren't real, haven't come yet or are before 2000 don't exist. Without
 * that limit, going back from the year 0 gives days that can't be compared.
 */
export function chosenDay(url: URL, today: string): string {
	const value = url.searchParams.get('day');
	if (value === null) return today;
	const day = parseDay(value);
	if (!day || day < '2000' || day > today) error(404, 'There is nothing to see on that day.');
	return day;
}
