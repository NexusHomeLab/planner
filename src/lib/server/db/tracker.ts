import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { isStar, spreadDays } from '#lib/goal.ts';
import { countsSteps, noRoom, targetOn, type Rule, type Step, type Tracker } from '#lib/tracker.ts';
import { FormError } from '../tracker-form.ts';
import { listReached } from './goal.ts';
import { transaction } from './transaction.ts';

const needsStep = 'A goal without an amount needs at least one step.';

/** Names and units are stored as they are. Whoever reads the form trims and checks them. */
export type NewTracker = Pick<
	Tracker,
	'name' | 'unit' | 'rule' | 'period' | 'dueDay' | 'missingIsZero'
> &
	Partial<Pick<Tracker, 'area' | 'start'>> &
	/** At least one of them. */
	Partial<{ amount: number; steps: string[] }>;

export interface TrackerChanges {
	name: string;
	unit: string;
	/** Only for a goal that has one. */
	start: number | null;
	dueDay: string | null;
	area: string;
	missingIsZero: boolean;
	/** Applies from today, or to every day. Null keeps what there is. */
	amount: number | null;
	everyDay: boolean;
	/** New dates by step id. The last step always has the due day of the goal. */
	stepDays: Map<number, string>;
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
	const { amount, steps = [] } = tracker;
	if (amount === undefined && steps.length === 0) throw new Error(needsStep);
	return transaction(db, () => {
		needRoom(db, userId, tracker.rule, today);
		const { lastInsertRowid } = db
			.prepare(
				`INSERT INTO tracker (user_id, name, unit, rule, period, start_day, due_day, missing_is_zero, area, start)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.run(
				userId,
				tracker.name,
				tracker.unit,
				tracker.rule,
				tracker.period,
				today,
				tracker.dueDay,
				Number(tracker.missingIsZero),
				tracker.area ?? '',
				tracker.start ?? null
			);
		const id = Number(lastInsertRowid);
		if (amount !== undefined) setTarget(db, id, amount, today);
		addSteps(db, id, steps);
		setStepDays(db, getTracker(db, userId, id)!, today);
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

/**
 * Returns false if the person has no such tracker. Throws a `FormError` if the dates don't fit, and another error if it
 * would remove a goal's last step.
 */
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
			'UPDATE tracker SET name = ?, unit = ?, due_day = ?, missing_is_zero = ?, area = ?, start = ? WHERE id = ?'
		).run(
			changes.name,
			changes.unit,
			changes.dueDay,
			Number(changes.missingIsZero),
			changes.area,
			tracker.start === null ? null : changes.start,
			id
		);

		const countedSteps = countsSteps(tracker);
		// A goal that gets its first amount is about that amount from its start.
		if (changes.amount !== null && (changes.everyDay || countedSteps)) {
			db.prepare('DELETE FROM tracker_target WHERE tracker_id = ?').run(id);
			setTarget(db, id, changes.amount, tracker.startDay);
		} else if (changes.amount !== null && changes.amount !== targetOn(tracker, today)) {
			// Another time zone can have made today earlier than the day of the last change.
			db.prepare('DELETE FROM tracker_target WHERE tracker_id = ? AND from_day > ?').run(id, today);
			setTarget(db, id, changes.amount, today);
		}
		const { dueDay } = changes;
		const willCountSteps = countedSteps && changes.amount === null;
		if (
			willCountSteps &&
			dueDay &&
			dueDay < today &&
			(dueDay !== tracker.dueDay || changes.newSteps.length)
		) {
			throw new FormError('Choose a due day that hasn’t passed.');
		}
		for (const step of tracker.steps) {
			if (!isPast(step, today)) continue;
			// Otherwise there would be a way around a missed date.
			if (!dueDay) throw new FormError(`“${step.name}” is late. Finish it to remove the due day.`);
			if (!willCountSteps)
				throw new FormError(`“${step.name}” is late. Finish it to add an amount.`);
			if (changes.stepNames.get(step.id) === '') {
				throw new FormError(`“${step.name}” is late, so it can’t be removed.`);
			}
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
		const changed = getTracker(db, userId, id)!;
		if (willCountSteps && changed.steps.length === 0) throw new Error(needsStep);
		// Also for a goal that was over before its steps had dates.
		const hasDates = changed.steps.some((step) => !step.finishedDay && step.dueDay);
		if (!dueDay || !hasDates || !willCountSteps) setStepDays(db, changed, today);
		else if (dueDay >= today) moveStepDays(db, changed, changes.stepDays, today);
		return true;
	});
}

/** Archiving twice keeps the first day. Returns false if the person has no such tracker. */
export const archiveTracker = (db: DatabaseSync, userId: number, id: number, day: string) =>
	db
		.prepare(
			'UPDATE tracker SET archived_day = coalesce(archived_day, ?) WHERE id = ? AND user_id = ?'
		)
		.run(day, id, userId).changes === 1;

/** Returns false if the person has no such tracker, and throws a `FormError` if there's no room to bring it back. */
export function restoreTracker(
	db: DatabaseSync,
	userId: number,
	id: number,
	today: string
): boolean {
	return transaction(db, () => {
		const tracker = getTracker(db, userId, id);
		if (!tracker) return false;
		if (!tracker.archivedDay) return true;
		if (!isStar(listReached(db, userId, today).get(id), today)) {
			needRoom(db, userId, tracker.rule, today);
		}
		db.prepare('UPDATE tracker SET archived_day = NULL WHERE id = ?').run(id);
		return true;
	});
}

/** Someone who already has more keeps them, but can't add another. Goals that are stars don't count. */
function needRoom(db: DatabaseSync, userId: number, rule: Rule, today: string): void {
	const reached = listReached(db, userId, today);
	const inUse = listTrackers(db, userId).filter(
		(tracker) =>
			tracker.rule === rule && !tracker.archivedDay && !isStar(reached.get(tracker.id), today)
	);
	const full = noRoom(rule, inUse.length);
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

const isPast = ({ dueDay, finishedDay }: Step, today: string) =>
	finishedDay === null && dueDay !== null && dueDay < today;

/**
 * Spreads the dates of the steps that are left evenly up to the due day. Without one that's still to come, or with an
 * amount that counts instead, they have none.
 */
function setStepDays(db: DatabaseSync, goal: Tracker, today: string): void {
	const { dueDay, steps } = goal;
	const left = steps.filter(({ finishedDay }) => finishedDay === null);
	const days =
		countsSteps(goal) && dueDay && dueDay >= today ? spreadDays(today, dueDay, left.length) : [];
	for (const [i, { id }] of left.entries()) setStepDay(db, id, days[i] ?? null);
}

/** Gives steps the dates in `days`. The last one has the due day, and none is later than that. */
function moveStepDays(
	db: DatabaseSync,
	{ dueDay, steps }: Tracker,
	days: Map<number, string>,
	today: string
): void {
	for (const step of steps) {
		if (step.finishedDay || isPast(step, today)) continue;
		const isLast = step === steps.at(-1);
		const day = days.get(step.id) ?? step.dueDay ?? dueDay!;
		const isNew = !isLast && day !== step.dueDay && step.dueDay !== null;
		if (isNew && (day < today || day > dueDay!)) {
			throw new FormError(`Choose a day for “${step.name}” from today to the due day.`);
		}
		setStepDay(db, step.id, isLast || day > dueDay! ? dueDay : day);
	}
}

function setStepDay(db: DatabaseSync, id: number, day: string | null): void {
	db.prepare('UPDATE tracker_step SET due_day = ? WHERE id = ?').run(day, id);
}

/** `where` is always written in this file and starts with the person's id. */
function read(db: DatabaseSync, where: string, ...values: number[]): Tracker[] {
	const trackers = db
		.prepare(
			`SELECT id, name, unit, rule, period, start_day AS startDay, due_day AS dueDay,
				archived_day AS archivedDay, area, start, missing_is_zero AS missingIsZero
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
				`SELECT tracker_id, tracker_step.id, tracker_step.name,
					tracker_step.due_day AS dueDay, finished_day AS finishedDay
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
