import type { DatabaseSync } from 'node:sqlite';
import { hash } from './session.ts';
import { transaction } from './transaction.ts';

const daysKept = 7;

/**
 * Does what a request asks for, unless it's a repeat: the same `id` with the same `content`. That one gets the first answer
 * again. The answer is saved with the change, so both are there or neither is, and what was refused can be sent again.
 * Without an id, every request counts. An answer is stored as it is, so it must not have a secret in it.
 */
export function once<T>(
	db: DatabaseSync,
	userId: number,
	id: string | undefined,
	content: unknown[],
	run: () => T
): T {
	return transaction(db, () => {
		if (!id) return run();
		const request = hash(JSON.stringify([id, content]));
		const done = db
			.prepare('SELECT answer FROM done_request WHERE user_id = ? AND request = ?')
			.get(userId, request);
		if (done) return JSON.parse(done.answer as string) as T;
		const answer = run();
		db.prepare('INSERT INTO done_request (user_id, request, answer, time) VALUES (?, ?, ?, ?)').run(
			userId,
			request,
			JSON.stringify(answer ?? null),
			Date.now()
		);
		return answer;
	});
}

/** Everyone's answers that are too old for a repeat. */
export function removeOldRequests(db: DatabaseSync, now: Date): void {
	const oldest = now.getTime() - daysKept * 24 * 60 * 60 * 1000;
	db.prepare('DELETE FROM done_request WHERE time < ?').run(oldest);
}
