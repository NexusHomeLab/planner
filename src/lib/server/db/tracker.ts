import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { noRoom, targetOn, type Rule, type Tracker } from '#lib/tracker.ts';
import { FormError } from '../tracker-form.ts';
import { transaction } from './transaction.ts';

const needsStep = 'A goal without an amount needs at least one step.';

/** Names and units are stored as they are. Whoever reads the form trims and checks them. */
export type NewTracker = Pick<
	Tracker,
	'name' | 'unit' | 'rule' | 'period' | 'dueDay' | 'missingIsZero'
> &
	({ amount: number } | { steps: string[] });

export interface TrackerChanges {
	name: string;
	unit: string;
	dueDay: string | null;
	missingIsZero: boolean;
	/** Applies from today, or to every day. Ignored for a goal with steps. */
	amount: number | null;
	everyDay: boolean;
	/** New names by step id. An empty name removes the step, unless it's finished. */
	stepNames: Map<number, string>;
	newSteps: string[];
}

/** Throws a `FormError` if there's no room for another habit or goal. */
export function createTracker(
	db: DatabaseSync,
	userId: number,
	tracker: NewTracker,
	today: string
): number {
	if ('steps' in tracker && tracker.steps.length === 0) throw new Error(needsStep);
	return transaction(db, () => {
		needRoom(db, userId, tracker.rule);
		const { lastInsertRowid } = db
			.prepare(
				`INSERT INTO tracker (user_id, name, unit, rule, period, start_day, due_day, missing_is_zero)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.run(
				userId,
				tracker.name,
				tracker.unit,
				tracker.rule,
				tracker.period,
				today,
				tracker.dueDay,
				Number(tracker.missingIsZero)
			);
		const id = Number(lastInsertRowid);
		if ('amount' in tracker) setTarget(db, id, tracker.amount, today);
		else addSteps(db, id, tracker.steps);
		return id;
	});
}

/** Everything the person tracks, archived ones included, oldest first. */
export function listTrackers(db: DatabaseSync, userId: number): Tracker[] {
	return read(db, 'tracker.user_id = ?', userId);
}

export function getTracker(db: DatabaseSync, userId: number, id: number): Tracker | undefined {
	return read(db, 'tracker.user_id = ? AND tracker.id = ?', userId, id)[0];
}

/** Returns false if the person has no such tracker. Throws if it would remove a goal's last step. */
export function updateTracker(
	db: DatabaseSync,
	userId: number,
	id: number,
	changes: TrackerChanges,
	today: string
): boolean {
	return transaction(db, () => {
		const tracker = getTracker(db, userId, id);
		if (!tracker) return false;
		db.prepare(
			'UPDATE tracker SET name = ?, unit = ?, due_day = ?, missing_is_zero = ? WHERE id = ?'
		).run(changes.name, changes.unit, changes.dueDay, Number(changes.missingIsZero), id);

		if (tracker.steps.length === 0) {
			if (changes.amount !== null && changes.everyDay) {
				db.prepare('DELETE FROM tracker_target WHERE tracker_id = ?').run(id);
				setTarget(db, id, changes.amount, tracker.startDay);
			} else if (changes.amount !== null && changes.amount !== targetOn(tracker, today)) {
				// Another time zone can have made today earlier than the day of the last change.
				db.prepare('DELETE FROM tracker_target WHERE tracker_id = ? AND from_day > ?').run(
					id,
					today
				);
				setTarget(db, id, changes.amount, today);
			}
			return true;
		}
		for (const step of tracker.steps) {
			const name = changes.stepNames.get(step.id);
			if (name) db.prepare('UPDATE tracker_step SET name = ? WHERE id = ?').run(name, step.id);
			else if (name === '' && !step.finishedDay) {
				db.prepare('DELETE FROM tracker_step WHERE id = ?').run(step.id);
			}
		}
		addSteps(db, id, changes.newSteps);
		// Without steps or a target there would be nothing to reach. Throwing undoes the changes above.
		if (getTracker(db, userId, id)!.steps.length === 0) throw new Error(needsStep);
		return true;
	});
}

/**
 * `day` is null to bring it back. Archiving twice keeps the first day. Returns false if the person has no such
 * tracker, and throws a `FormError` if there's no room to bring it back.
 */
export function archiveTracker(
	db: DatabaseSync,
	userId: number,
	id: number,
	day: string | null
): boolean {
	return transaction(db, () => {
		const tracker = getTracker(db, userId, id);
		if (!tracker) return false;
		if (day === null && tracker.archivedDay) needRoom(db, userId, tracker.rule);
		db.prepare(
			`UPDATE tracker SET archived_day = iif(?1 IS NULL, NULL, coalesce(archived_day, ?1))
			WHERE id = ?2`
		).run(day, id);
		return true;
	});
}

/** Someone who already has more keeps them, but can't add another. */
function needRoom(db: DatabaseSync, userId: number, rule: Rule): void {
	const { n } = db
		.prepare(
			`SELECT count(*) AS n FROM tracker
			WHERE user_id = ? AND rule = ? AND archived_day IS NULL`
		)
		.get(userId, rule)!;
	const full = noRoom(rule, n as number);
	if (full) throw new FormError(full);
}

/** How many days have something logged for it. */
export function countEntries(db: DatabaseSync, userId: number, id: number): number {
	return db
		.prepare(
			`SELECT count(*) AS n FROM entry JOIN tracker ON tracker.id = tracker_id
			WHERE tracker.id = ? AND user_id = ?`
		)
		.get(id, userId)!.n as number;
}

/** Its entries, targets and steps go too. Returns false if the person has no such tracker. */
export function deleteTracker(db: DatabaseSync, userId: number, id: number): boolean {
	return (
		db.prepare('DELETE FROM tracker WHERE id = ? AND user_id = ?').run(id, userId).changes === 1
	);
}

/** Earlier targets stay, so days before `fromDay` keep the target they had. */
function setTarget(db: DatabaseSync, id: number, amount: number, fromDay: string): void {
	db.prepare(
		`INSERT INTO tracker_target (tracker_id, from_day, amount) VALUES (?, ?, ?)
		ON CONFLICT DO UPDATE SET amount = excluded.amount`
	).run(id, fromDay, amount);
}

function addSteps(db: DatabaseSync, id: number, names: string[]): void {
	const add = db.prepare(
		`INSERT INTO tracker_step (tracker_id, position, name)
		SELECT ?1, coalesce(max(position), 0) + 1, ?2 FROM tracker_step WHERE tracker_id = ?1`
	);
	for (const name of names) add.run(id, name);
}

/** `where` is always written in this file and starts with the person's id. */
function read(db: DatabaseSync, where: string, ...values: number[]): Tracker[] {
	const trackers = db
		.prepare(
			`SELECT id, name, unit, rule, period, start_day AS startDay, due_day AS dueDay,
				archived_day AS archivedDay, missing_is_zero AS missingIsZero
			FROM tracker WHERE ${where} ORDER BY id`
		)
		.all(...values);
	const targets = byTracker(
		db
			.prepare(
				`SELECT tracker_id, from_day AS fromDay, amount
				FROM tracker_target JOIN tracker ON tracker.id = tracker_id
				WHERE ${where} ORDER BY from_day`
			)
			.all(...values)
	);
	const steps = byTracker(
		db
			.prepare(
				`SELECT tracker_id, tracker_step.id, tracker_step.name, finished_day AS finishedDay
				FROM tracker_step JOIN tracker ON tracker.id = tracker_id
				WHERE ${where} ORDER BY position`
			)
			.all(...values)
	);
	return trackers.map((row) => ({
		...(row as unknown as Tracker),
		missingIsZero: row.missingIsZero === 1,
		targets: (targets.get(row.id) ?? []) as unknown as Tracker['targets'],
		steps: (steps.get(row.id) ?? []) as unknown as Tracker['steps']
	}));
}

function byTracker(rows: Record<string, SQLOutputValue>[]) {
	const groups = new Map<SQLOutputValue, Record<string, SQLOutputValue>[]>();
	for (const { tracker_id, ...row } of rows) {
		groups.set(tracker_id, [...(groups.get(tracker_id) ?? []), row]);
	}
	return groups;
}
