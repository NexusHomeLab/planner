import type { DatabaseSync } from 'node:sqlite';
import { goalProgress, isActive } from '#lib/progress.ts';
import type { Tracker } from '#lib/tracker.ts';
import { getTracker } from './tracker.ts';
import { transaction } from './transaction.ts';

/** What a day's total was and became. Null means there's no entry, which isn't the same as 0. */
export interface EntryChange {
	trackerId: number;
	day: string;
	before: number | null;
	after: number | null;
}

/** All the person's totals up to `lastDay`, by tracker and then by day. */
export function listEntries(
	db: DatabaseSync,
	userId: number,
	lastDay: string
): Map<number, Map<string, number>> {
	const rows = db
		.prepare(
			`SELECT tracker_id, day, amount FROM entry JOIN tracker ON tracker.id = tracker_id
			WHERE tracker.user_id = ? AND day <= ? ORDER BY day`
		)
		.all(userId, lastDay) as { tracker_id: number; day: string; amount: number }[];
	const entries = new Map<number, Map<string, number>>();
	for (const { tracker_id, day, amount } of rows) {
		const days = entries.get(tracker_id) ?? new Map<string, number>();
		entries.set(tracker_id, days.set(day, amount));
	}
	return entries;
}

/**
 * Replaces a day's total with what `change` makes of it. Returns nothing if the person has no such
 * tracker, or it wasn't in use that day. A goal with steps has no amounts, so it isn't found either.
 */
export function changeEntry(
	db: DatabaseSync,
	userId: number,
	trackerId: number,
	day: string,
	change: (before: number | null) => number | null
): EntryChange | undefined {
	return transaction(db, () => {
		const tracker = getTracker(db, userId, trackerId);
		if (!tracker || !isActive(tracker, day) || tracker.steps.length > 0) return undefined;
		const before = read(db, trackerId, day);
		const after = change(before);
		write(db, tracker, day, after);
		return { trackerId, day, before, after };
	});
}

/**
 * Makes `total` everything towards the goal up to `day`, by storing the difference on that day. Returns nothing as in
 * `changeEntry`, or if it isn't a goal.
 */
export function setGoalTotal(
	db: DatabaseSync,
	userId: number,
	trackerId: number,
	day: string,
	total: number
): EntryChange | undefined {
	return transaction(db, () => {
		const goal = getTracker(db, userId, trackerId);
		if (goal?.rule !== 'reach') return undefined;
		const entries = listEntries(db, userId, day).get(trackerId) ?? new Map<string, number>();
		const { reached } = goalProgress(goal, entries, day);
		if (total === reached) {
			const same = entries.get(day) ?? null;
			return { trackerId, day, before: same, after: same };
		}
		return changeEntry(db, userId, trackerId, day, (before) => {
			const after = Math.round(((before ?? 0) + total - reached) * 100) / 100;
			// Back to what it was before today, so nothing happened today.
			return after === 0 ? null : after;
		});
	});
}

/**
 * Puts the old total back, unless it has been changed again since or the tracker is no longer in use
 * on that day. Returns whether it did.
 */
export function undoEntry(db: DatabaseSync, userId: number, change: EntryChange): boolean {
	return transaction(db, () => {
		const { trackerId, day, before, after } = change;
		const tracker = getTracker(db, userId, trackerId);
		if (!tracker || !isActive(tracker, day) || !isAllowed(tracker, before)) return false;
		if (read(db, trackerId, day) !== after) return false;
		write(db, tracker, day, before);
		return true;
	});
}

/**
 * Marks a step as finished on the day `after`, or as not finished if that's null. Does nothing
 * unless it still is as it was in `before` and the goal is in use on that day. Returns whether it did.
 */
export function changeStep(
	db: DatabaseSync,
	userId: number,
	stepId: number,
	before: string | null,
	after: string | null
): boolean {
	const { changes } = db
		.prepare(
			`UPDATE tracker_step SET finished_day = ?1
			WHERE id = ?2 AND finished_day IS ?3 AND tracker_id IN (
				SELECT id FROM tracker WHERE user_id = ?4
					AND start_day <= coalesce(?1, ?3)
					AND (archived_day IS NULL OR coalesce(?1, ?3) < archived_day)
			)`
		)
		.run(after, stepId, before, userId);
	return changes === 1;
}

function read(db: DatabaseSync, trackerId: number, day: string): number | null {
	const row = db
		.prepare('SELECT amount FROM entry WHERE tracker_id = ? AND day = ?')
		.get(trackerId, day);
	return (row?.amount as number | undefined) ?? null;
}

/** The total of a goal can go down, so it can have less than nothing on a day. */
const isAllowed = ({ rule }: Pick<Tracker, 'rule'>, amount: number | null) =>
	amount === null || (Number.isFinite(amount) && (amount >= 0 || rule === 'reach'));

function write(
	db: DatabaseSync,
	{ id: trackerId, rule }: Pick<Tracker, 'id' | 'rule'>,
	day: string,
	amount: number | null
): void {
	if (amount === null) {
		db.prepare('DELETE FROM entry WHERE tracker_id = ? AND day = ?').run(trackerId, day);
	} else {
		if (!isAllowed({ rule }, amount)) throw new Error(`${amount} can't be a total.`);
		db.prepare(
			`INSERT INTO entry (tracker_id, day, amount) VALUES (?, ?, ?)
			ON CONFLICT DO UPDATE SET amount = excluded.amount`
		).run(trackerId, day, amount);
	}
}
