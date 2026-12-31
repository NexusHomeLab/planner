import { randomInt, timingSafeEqual } from 'node:crypto';

/** Without letters and digits that look like another one. */
const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A code for the logs, which proves who can read them. It's 60 bits, too many to guess. */
export const newCode = () =>
	Array.from({ length: 12 }, () => characters[randomInt(characters.length)])
		.join('')
		.replace(/(.{4})(?=.)/g, '$1-');

const bare = (text: string) => Buffer.from(text.toUpperCase().replaceAll(/[^A-Z0-9]/g, ''));

/** Spaces, dashes and lower case don't matter. */
export function isSameCode(typed: string, code: string): boolean {
	const [given, right] = [bare(typed), bare(code)];
	return given.length === right.length && timingSafeEqual(given, right);
}
