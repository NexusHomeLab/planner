import type { DatabaseSync } from 'node:sqlite';
import type { Todo } from '#lib/todo.ts';

export type TodoFields = Pick<Todo, 'name' | 'dueDay' | 'minutes'>;

const columns = 'id, name, due_day, minutes, added_day, finished_day, in_backlog';

interface Row {
	id: number;
	name: string;
	due_day: string | null;
	minutes: number | null;
	added_day: string;
	finished_day: string | null;
	in_backlog: number;
}

const toTodo = (row: Row): Todo => ({
	id: row.id,
	name: row.name,
	dueDay: row.due_day,
	minutes: row.minutes,
	addedDay: row.added_day,
	finishedDay: row.finished_day,
	inBacklog: row.in_backlog === 1
});

/** What isn't finished yet, and what was finished on `day`, in the order they were added. */
export function listTodos(db: DatabaseSync, userId: number, day: string): Todo[] {
	const rows = db
		.prepare(
			`SELECT ${columns} FROM todo
			WHERE user_id = ? AND (finished_day IS NULL OR finished_day = ?) ORDER BY id`
		)
		.all(userId, day) as unknown as Row[];
	return rows.map(toTodo);
}

export function getTodo(db: DatabaseSync, userId: number, id: number): Todo | undefined {
	const row = db
		.prepare(`SELECT ${columns} FROM todo WHERE user_id = ? AND id = ?`)
		.get(userId, id) as Row | undefined;
	return row && toTodo(row);
}

/** Adds it to the list of today, and returns its id. */
export function createTodo(
	db: DatabaseSync,
	userId: number,
	{ name, dueDay, minutes }: TodoFields,
	today: string
): number {
	const { lastInsertRowid } = db
		.prepare('INSERT INTO todo (user_id, name, due_day, minutes, added_day) VALUES (?, ?, ?, ?, ?)')
		.run(userId, name, dueDay, minutes, today);
	return Number(lastInsertRowid);
}

/** Keeps a step of a goal off the list on `day`. It's back the next day, because it belongs to its goal. */
export function postponeStep(
	db: DatabaseSync,
	userId: number,
	stepId: number,
	day: string
): boolean {
	const { changes } = db
		.prepare(
			`UPDATE tracker_step SET later_day = ? WHERE id = ? AND finished_day IS NULL
			AND tracker_id IN (SELECT id FROM tracker WHERE user_id = ?)`
		)
		.run(day, stepId, userId);
	return changes === 1;
}

/** The ids of the steps that are kept off the list on `day`. */
export function listPostponed(db: DatabaseSync, userId: number, day: string): Set<number> {
	const rows = db
		.prepare(
			`SELECT tracker_step.id FROM tracker_step JOIN tracker ON tracker.id = tracker_id
			WHERE user_id = ? AND later_day = ?`
		)
		.all(userId, day) as { id: number }[];
	return new Set(rows.map(({ id }) => id));
}

/* The rest return whether the person has such a to-do, in the state that the change needs. */

export function updateTodo(
	db: DatabaseSync,
	userId: number,
	id: number,
	{ name, dueDay, minutes }: TodoFields
): boolean {
	const { changes } = db
		.prepare('UPDATE todo SET name = ?, due_day = ?, minutes = ? WHERE user_id = ? AND id = ?')
		.run(name, dueDay, minutes, userId, id);
	return changes === 1;
}

/** Finishes it on `day`, if it isn't finished yet. */
export function finishTodo(db: DatabaseSync, userId: number, id: number, day: string): boolean {
	const { changes } = db
		.prepare(
			'UPDATE todo SET finished_day = ? WHERE user_id = ? AND id = ? AND finished_day IS NULL'
		)
		.run(day, userId, id);
	return changes === 1;
}

/** Puts a finished one back on the list of today. */
export function reopenTodo(db: DatabaseSync, userId: number, id: number): boolean {
	const { changes } = db
		.prepare(
			`UPDATE todo SET finished_day = NULL, in_backlog = 0
			WHERE user_id = ? AND id = ? AND finished_day IS NOT NULL`
		)
		.run(userId, id);
	return changes === 1;
}

/** Moves one that isn't finished to the backlog, or back to the list of today. */
export function moveTodo(
	db: DatabaseSync,
	userId: number,
	id: number,
	toBacklog: boolean
): boolean {
	const { changes } = db
		.prepare('UPDATE todo SET in_backlog = ? WHERE user_id = ? AND id = ? AND finished_day IS NULL')
		.run(Number(toBacklog), userId, id);
	return changes === 1;
}

export function deleteTodo(db: DatabaseSync, userId: number, id: number): boolean {
	const { changes } = db.prepare('DELETE FROM todo WHERE user_id = ? AND id = ?').run(userId, id);
	return changes === 1;
}
