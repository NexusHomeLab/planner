/** What's wrong with a new username, or nothing. */
export const usernameProblem = (username: string): string | undefined =>
	/^[\w.-]{1,30}$/.test(username)
		? undefined
		: 'A username is up to 30 letters, digits, dots, dashes and underscores.';

/** What's wrong with a new password, or nothing. */
export const passwordProblem = (password: string): string | undefined =>
	password.length < 10 ? 'A password needs at least 10 characters.' : undefined;
