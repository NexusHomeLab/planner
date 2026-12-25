import { expect, test } from 'vitest';
import { hashPassword, passwordMatches } from './password.ts';

test('only the right password matches', async () => {
	const stored = await hashPassword('correct horse battery');
	expect(stored).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
	expect(await passwordMatches('correct horse battery', stored)).toBe(true);
	expect(await passwordMatches('correct horse batterY', stored)).toBe(false);
	expect(await passwordMatches('anything', undefined)).toBe(false);
});

test('the same password gets a different hash each time', async () => {
	expect(await hashPassword('correct horse battery')).not.toBe(
		await hashPassword('correct horse battery')
	);
});

test('hashes match the argon2 reference program', async () => {
	// echo -n password | argon2 somesalt -id -t 2 -k 65536 -p 1
	const reference =
		'$argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc';
	expect(await passwordMatches('password', reference)).toBe(true);
});

test('an accented letter matches however the device writes it', async () => {
	expect(await passwordMatches('cafe\u0301 au lait', await hashPassword('café au lait'))).toBe(
		true
	);
});
