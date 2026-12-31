import { timeZones } from './time-zone.ts';

/** What's wrong with a new username, or nothing. */
export const usernameProblem = (username: string): string | undefined =>
	/^[\w.-]{1,30}$/.test(username)
		? undefined
		: 'A username is up to 30 letters, digits, dots, dashes and underscores.';

/** A field of a form, which is empty if it's missing. */
export function field(form: FormData, name: string): string {
	const value = form.get(name);
	return typeof value === 'string' ? value.slice(0, 1001) : '';
}

/** What's wrong with a new password that's typed twice in a form, or nothing. */
export function newPasswordProblem(form: FormData): string | undefined {
	const password = field(form, 'password');
	if (password.length > 1000) return 'A password has up to 1000 characters.';
	return (
		passwordProblem(password) ??
		(password !== field(form, 'again') ? 'The passwords are different.' : undefined)
	);
}

/** What someone filled in for a new account, and what's wrong with it, if anything. */
export function readAccount(form: FormData) {
	const username = field(form, 'username').trim();
	const timeZone = field(form, 'timeZone').trim();
	const problem =
		usernameProblem(username) ??
		newPasswordProblem(form) ??
		(timeZones('UTC').includes(timeZone) ? undefined : 'Choose a time zone from the list.');
	return { username, timeZone, password: field(form, 'password'), problem };
}

/** What's wrong with a new password, or nothing. */
export const passwordProblem = (password: string): string | undefined =>
	password.length < 10 ? 'A password needs at least 10 characters.' : undefined;
