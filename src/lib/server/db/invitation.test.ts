import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import {
	acceptInvitation,
	cancelInvitation,
	createInvitation,
	isInvitation,
	listInvitations
} from './invitation.ts';
import { openDatabase } from './open.ts';
import { addUser } from './user.ts';

const [robin, sam] = [1, 2];
const after = (days: number) => new Date(Date.UTC(2026, 6, 8) + days * 24 * 60 * 60_000);
const now = after(0);
let db: DatabaseSync;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	return () => db.close();
});

const usernames = () =>
	db
		.prepare('SELECT username FROM user ORDER BY id')
		.all()
		.map(({ username }) => username);

test('an invitation works once, and its token is not stored', () => {
	const token = createInvitation(db, robin, now);
	expect(JSON.stringify(db.prepare('SELECT * FROM invitation').all())).not.toContain(token);
	expect(isInvitation(db, token, now)).toBe(true);
	expect(isInvitation(db, 'made up', now)).toBe(false);
	expect(acceptInvitation(db, token, now, 'kim', 'hash', 'Europe/Paris')).toEqual({ userId: 3 });
	expect(db.prepare('SELECT count(*) AS n FROM label WHERE user_id = 3').get()).toEqual({ n: 18 });

	expect(isInvitation(db, token, now)).toBe(false);
	expect(acceptInvitation(db, token, now, 'alex', 'hash', 'UTC')).toEqual({
		problem: 'invitation'
	});
	expect(usernames()).toEqual(['robin', 'sam', 'kim']);
});

test('a username that someone has doesn’t use it up', () => {
	const token = createInvitation(db, robin, now);
	expect(acceptInvitation(db, token, now, 'SAM', 'hash', 'UTC')).toEqual({ problem: 'username' });
	expect(usernames()).toEqual(['robin', 'sam']);
	expect(acceptInvitation(db, token, now, 'kim', 'hash', 'UTC')).toEqual({ userId: 3 });
});

test('it ends after 7 days, and is cleared away by the next one', () => {
	const token = createInvitation(db, robin, now);
	expect(isInvitation(db, token, after(6.9))).toBe(true);
	expect(isInvitation(db, token, after(7))).toBe(false);
	expect(listInvitations(db, robin, after(7))).toEqual([]);
	expect(acceptInvitation(db, token, after(7), 'kim', 'hash', 'UTC')).toEqual({
		problem: 'invitation'
	});
	createInvitation(db, sam, after(7));
	expect(db.prepare('SELECT user_id FROM invitation').all()).toEqual([{ user_id: sam }]);
});

test('only the person who made it sees it and can cancel it', () => {
	const token = createInvitation(db, robin, now);
	const [{ id }] = listInvitations(db, robin, now);
	expect(listInvitations(db, sam, now)).toEqual([]);
	expect(cancelInvitation(db, sam, id)).toBe(false);
	expect(isInvitation(db, token, now)).toBe(true);
	expect(cancelInvitation(db, robin, id)).toBe(true);
	expect(isInvitation(db, token, now)).toBe(false);
});
