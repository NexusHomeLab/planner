import type { DatabaseSync } from 'node:sqlite';
import type { Suggestion } from '#lib/suggestion.ts';
import { createTodo, moveTodo } from './todo.ts';
import { transaction } from './transaction.ts';

/** With a `todoId` it's about something in the backlog. */
export type NewSuggestion = Omit<Suggestion, 'id' | 'answer'>;

interface Row {
	id: number;
	name: string;
	reason: string;
	start_time: number | null;
	end_time: number | null;
	todo_id: number | null;
	answer: Suggestion['answer'];
}

// A to-do can get another name after the suggestion was sent.
const select = `SELECT suggestion.id, coalesce(todo.name, suggestion.name) AS name, reason, start_time, end_time,
		todo_id, answer
	FROM suggestion LEFT JOIN todo ON todo.id = todo_id`;

const toSuggestion = ({ start_time: start, end_time: end, todo_id, ...row }: Row): Suggestion => ({
	...{ id: row.id, name: row.name, reason: row.reason, answer: row.answer, todoId: todo_id },
	slot: start === null || end === null ? null : { start, end }
});

export function createSuggestion(
	db: DatabaseSync,
	userId: number,
	day: string,
	{ name, reason, slot, todoId }: NewSuggestion
): number {
	const { lastInsertRowid } = db
		.prepare(
			`INSERT INTO suggestion (user_id, day, name, reason, start_time, end_time, todo_id, from_backlog)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			...[userId, day, name, reason, slot?.start ?? null, slot?.end ?? null],
			...[todoId, Number(todoId !== null)]
		);
	return Number(lastInsertRowid);
}

/** Everything that was sent for `day`, with the answers. */
export function listSuggestions(db: DatabaseSync, userId: number, day: string): Suggestion[] {
	const rows = db
		.prepare(`${select} WHERE suggestion.user_id = ? AND day = ? ORDER BY suggestion.id`)
		.all(userId, day) as unknown as Row[];
	return rows.map(toSuggestion);
}

/**
 * The ones to show at `now`, first the one with the earliest time. Not those whose time has passed or that were
 * answered, and not one for a to-do that has left the backlog. Each open time has one at a time, and none after one was
 * added for it.
 */
export function openSuggestions(
	db: DatabaseSync,
	userId: number,
	day: string,
	now: number
): Suggestion[] {
	const rows = db
		.prepare(
			`${select} WHERE suggestion.user_id = ? AND day = ? AND answer IS NULL
				AND (end_time IS NULL OR end_time > ?)
				AND (from_backlog = 0 OR (in_backlog = 1 AND finished_day IS NULL))
				AND NOT EXISTS (
					SELECT 1 FROM suggestion AS other
					WHERE other.user_id = suggestion.user_id AND other.answer = 'added'
						AND other.start_time = suggestion.start_time AND other.end_time = suggestion.end_time
				)
			ORDER BY start_time IS NULL, start_time, end_time, suggestion.id`
		)
		.all(userId, day, now) as unknown as Row[];
	const slotOf = ({ start_time, end_time }: Row) => `${start_time} ${end_time}`;
	return rows
		.filter(
			(row, i) =>
				row.start_time === null || rows.findIndex((other) => slotOf(other) === slotOf(row)) === i
		)
		.map(toSuggestion);
}

/**
 * Puts it on the list of today. Something from the backlog moves there, and anything else becomes a new to-do. Returns
 * false if the person has no such suggestion for today without an answer, or the to-do has left the backlog.
 */
export function addSuggestion(
	db: DatabaseSync,
	userId: number,
	id: number,
	today: string
): boolean {
	return transaction(db, () => {
		const row = db
			.prepare(
				`SELECT name, todo_id, from_backlog FROM suggestion
				WHERE id = ? AND user_id = ? AND day = ? AND answer IS NULL`
			)
			.get(id, userId, today) as
			{ name: string; todo_id: number | null; from_backlog: number } | undefined;
		if (!row) return false;
		let todoId = row.todo_id;
		if (row.from_backlog) {
			if (todoId === null || !moveTodo(db, userId, todoId, false)) return false;
		} else {
			todoId = createTodo(db, userId, { name: row.name, dueDay: null, minutes: null }, today);
		}
		db.prepare(`UPDATE suggestion SET answer = 'added', todo_id = ? WHERE id = ?`).run(todoId, id);
		return true;
	});
}

/** Keeps that the person doesn't want it today. */
export function declineSuggestion(
	db: DatabaseSync,
	userId: number,
	id: number,
	today: string
): boolean {
	const { changes } = db
		.prepare(
			`UPDATE suggestion SET answer = 'declined'
			WHERE id = ? AND user_id = ? AND day = ? AND answer IS NULL`
		)
		.run(id, userId, today);
	return changes === 1;
}
