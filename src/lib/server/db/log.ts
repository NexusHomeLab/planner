import type { DatabaseSync } from 'node:sqlite';
import type { LogEntry, LogKind } from '#lib/log.ts';
import { createTodo } from './todo.ts';
import { transaction } from './transaction.ts';

/** A note or an event. A to-do is changed where the others are. */
export interface LogFields {
	kind: Exclude<LogKind, 'todo'>;
	text: string;
}

const select = `SELECT log_entry.id, day, kind, coalesce(todo.name, text) AS text, time,
		todo_id AS todoId, in_backlog AS inBacklog, finished_day AS finishedDay
	FROM log_entry LEFT JOIN todo ON todo.id = todo_id`;

type Row = Omit<LogEntry, 'todo'> & {
	todoId: number | null;
	inBacklog: number | null;
	finishedDay: string | null;
};
const toEntry = ({ todoId, inBacklog, finishedDay, ...entry }: Row): LogEntry => ({
	...entry,
	todo: todoId === null ? null : { id: todoId, inBacklog: inBacklog === 1, finishedDay }
});

/** The entries from `first` to `last`, in the order they were written. */
export function listLog(db: DatabaseSync, userId: number, first: string, last: string): LogEntry[] {
	const rows = db
		.prepare(`${select} WHERE log_entry.user_id = ? AND day BETWEEN ? AND ? ORDER BY log_entry.id`)
		.all(userId, first, last) as unknown as Row[];
	return rows.map(toEntry);
}

/** The last days before `day` that have an entry or a line from Mood, newest first. */
export function daysWithLog(
	db: DatabaseSync,
	userId: number,
	day: string,
	limit: number
): string[] {
	const rows = db
		.prepare(
			`SELECT day FROM log_entry WHERE user_id = :userId AND day < :day
			UNION SELECT day FROM mood WHERE user_id = :userId AND day < :day AND note <> ''
			ORDER BY day DESC LIMIT :limit`
		)
		.all({ userId, day, limit }) as { day: string }[];
	return rows.map(({ day }) => day);
}

export function getLogEntry(db: DatabaseSync, userId: number, id: number): LogEntry | undefined {
	const row = db
		.prepare(`${select} WHERE log_entry.user_id = ? AND log_entry.id = ?`)
		.get(userId, id) as Row | undefined;
	return row && toEntry(row);
}

export function addLogEntry(
	db: DatabaseSync,
	userId: number,
	day: string,
	{ kind, text }: LogFields,
	now: Date
): void {
	db.prepare('INSERT INTO log_entry (user_id, day, kind, text, time) VALUES (?, ?, ?, ?, ?)').run(
		...[userId, day, kind, text, now.getTime()]
	);
}

/** Adds a to-do to the list of today, and shows that one on `day`. */
export function addLogTodo(
	db: DatabaseSync,
	userId: number,
	day: string,
	name: string,
	today: string,
	now: Date
): void {
	transaction(db, () => {
		const todoId = createTodo(db, userId, { name, dueDay: null, minutes: null }, today);
		db.prepare(
			`INSERT INTO log_entry (user_id, day, kind, todo_id, time) VALUES (?, ?, 'todo', ?, ?)`
		).run(userId, day, todoId, now.getTime());
	});
}

/** Returns false if the person has no such note or event. */
export function updateLogEntry(
	db: DatabaseSync,
	userId: number,
	id: number,
	{ kind, text }: LogFields
): boolean {
	const { changes } = db
		.prepare(
			`UPDATE log_entry SET kind = ?, text = ? WHERE user_id = ? AND id = ? AND kind <> 'todo'`
		)
		.run(kind, text, userId, id);
	return changes === 1;
}

/** Only a note or an event. Deleting a to-do takes it off the log as well. */
export function deleteLogEntry(db: DatabaseSync, userId: number, id: number): boolean {
	const { changes } = db
		.prepare(`DELETE FROM log_entry WHERE user_id = ? AND id = ? AND kind <> 'todo'`)
		.run(userId, id);
	return changes === 1;
}
