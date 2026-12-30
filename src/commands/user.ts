// node src/commands/user.ts add <username> <time zone>
// node src/commands/user.ts password <username>
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { openDatabase } from '#lib/server/db/open.ts';
import { databasePath } from '#lib/server/db/path.ts';
import { addUser, findLogin, setPassword } from '#lib/server/db/user.ts';
import { passwordProblem, usernameProblem } from '#lib/server/new-account.ts';
import { hashPassword } from '#lib/server/password.ts';

const usage = `Usage:
  node src/commands/user.ts add <username> <time zone, such as Europe/Paris>
  node src/commands/user.ts password <username>
The password is asked for, or read from standard input.`;

const [action, username, timeZone] = process.argv.slice(2);
try {
	if (!username || (action === 'add' ? !timeZone : action !== 'password')) throw new Error(usage);
	using db = openDatabase(databasePath());
	const found = findLogin(db, username);

	if (action === 'add') {
		const problem = usernameProblem(username);
		if (problem) throw new Error(problem);
		if (found) throw new Error(`${username} already exists.`);
		new Intl.DateTimeFormat('en', { timeZone }); // Throws if there's no such time zone.
		addUser(db, username, await hashPassword(await askPassword()), timeZone);
		console.log(`Added ${username}.`);
	} else {
		if (!found) throw new Error(`There is no ${username}.`);
		setPassword(db, found.id, await hashPassword(await askPassword()));
		console.log(`Changed the password of ${username} and logged them out everywhere.`);
	}
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}

/** Never shown on screen or taken as an argument, which other programs could see. */
async function askPassword(): Promise<string> {
	const terminal = process.stdin.isTTY;
	const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
	using lines = createInterface({ input: process.stdin, output: silent, terminal });
	const next = lines[Symbol.asyncIterator]();
	const ask = async (question: string) => {
		if (terminal) process.stderr.write(question);
		const answer = await next.next();
		if (terminal) process.stderr.write('\n');
		return answer.done ? '' : answer.value;
	};

	const password = await ask('Password: ');
	const problem = passwordProblem(password);
	if (problem) throw new Error(problem);
	if (terminal && (await ask('Again: ')) !== password) {
		throw new Error('The passwords are different.');
	}
	return password;
}
