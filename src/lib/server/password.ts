import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const run = promisify(argon2);

// The settings OWASP recommends for argon2id: 19 MiB of memory, 2 passes, 1 lane.
const memory = 19456;
const passes = 2;
const parallelism = 1;

const derive = (password: string, nonce: Buffer, m: number, t: number, p: number, length: number) =>
	run('argon2id', {
		// The same characters can be typed as different bytes on different devices.
		message: password.normalize('NFKC'),
		nonce,
		memory: m,
		passes: t,
		parallelism: p,
		tagLength: length
	});

/** Hashes a password for storage. The text holds the settings and salt it was made with. */
export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(16);
	const hash = await derive(password, salt, memory, passes, parallelism, 32);
	const text = (bytes: Buffer) => bytes.toString('base64').replaceAll('=', '');
	return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${text(salt)}$${text(hash)}`;
}

/** Without a stored hash the answer is no, but it takes as long as a wrong password does. */
export async function passwordMatches(
	password: string,
	stored: string | undefined
): Promise<boolean> {
	if (stored === undefined) {
		await hashPassword(password);
		return false;
	}
	const parts = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(stored);
	if (!parts) throw new Error('A stored password hash has an unknown format.');
	const [m, t, p] = parts.slice(1, 4).map(Number);
	const [salt, hash] = parts.slice(4).map((text) => Buffer.from(text, 'base64'));
	return timingSafeEqual(await derive(password, salt, m, t, p, hash.length), hash);
}
