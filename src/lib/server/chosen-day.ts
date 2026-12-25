import { error } from '@sveltejs/kit';
import { parseDay } from '#lib/day.ts';

/** The day in the address, or today. Days that aren't real or haven't come yet don't exist. */
export function chosenDay(url: URL, today: string): string {
	const value = url.searchParams.get('day');
	if (value === null) return today;
	const day = parseDay(value);
	if (!day || day > today) error(404, 'There is nothing to see on that day.');
	return day;
}
