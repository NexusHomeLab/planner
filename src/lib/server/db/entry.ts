import type { DatabaseSync } from 'node:sqlite';
import { formatAmount } from '#lib/format.ts';
import { cents } from '#lib/goal.ts';
import { goalProgress, isActive } from '#lib/progress.ts';
import { countsSteps, type Tracker } from '#lib/tracker.ts';
import { FormError } from '../tracker-form.ts';
import { getTracker } from './tracker.ts';
import { transaction } from './transaction.ts';

/** What a day's total was and became. Null means there's no entry, which isn't the same as 0. */
export interface EntryChange {
	trackerId: number;
	day: string;
	before: number | null;
	after: number | null;
	/** Whether `before` was the person's correction of what a key sent. */
	corrected: boolean;
	/** Whether a key's amount was left out because of that. */
	kept?: true;
}

/** The access key that sends an amount. */
export interface FromKey {
	name: string;
	/** In milliseconds since 1970. */
	time: number;
	/** Whether the person asked for this amount. */
	asked: boolean;
	/** Whether it's the whole day's total, and not something on top. */
	isTotal: boolean;
}

/** Where an amount came from, unless the person has corrected it since. */
export type Source = Pick<FromKey, 'name' | 'time'>;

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

/** The day's amounts that a key sent and the person hasn't corrected, by tracker. */
export function listSources(db: DatabaseSync, userId: number, day: string): Map<number, Source> {
	const rows = db
		.prepare(
			`SELECT tracker_id AS id, key_name AS name, key_time AS time
			FROM entry JOIN tracker ON tracker.id = tracker_id
			WHERE tracker.user_id = ? AND day = ? AND key_name IS NOT NULL AND corrected = 0`
		)
		.all(userId, day) as unknown as ({ id: number } & Source)[];
	return new Map(rows.map(({ id, name, time }) => [id, { name, time }]));
}

/**
 * Replaces a day's total with what `change` makes of it. Returns nothing if the person has no such
 * tracker, or it wasn't in use that day. A goal with only steps has no amounts, so it isn't found either. When the
 * person changes an amount from a key, it's a correction, and the totals that a key sends by itself don't replace it.
 */
export function changeEntry(
	db: DatabaseSync,
	userId: number,
	trackerId: number,
	day: string,
	change: (before: number | null) => number | null,
	key?: FromKey
): EntryChange | undefined {
	return transaction(db, () => {
		const tracker = getTracker(db, userId, trackerId);
		if (!tracker || !isActive(tracker, day) || countsSteps(tracker)) return undefined;
		const entry = read(db, trackerId, day);
		const { before, corrected } = entry;
		if (corrected && key?.isTotal && !key.asked) {
			return { trackerId, day, before, after: before, corrected, kept: true };
		}
		const after = change(before);
		const byPerson = !key || key.asked;
		// Saving the same amount again isn't a correction.
		if (key || after !== before) {
			write(db, tracker, day, after, corrected || (byPerson && entry.fromKey), key);
		}
		return { trackerId, day, before, after, corrected };
	});
}

/**
 * Makes everything towards the goal up to `day` what `change` makes of it, by storing the difference on that day. Returns
 * nothing as in `changeEntry`, or if it isn't a goal whose entries add up. Throws a `FormError` if there would be less than
 * nothing.
 */
export function setGoalTotal(
	db: DatabaseSync,
	userId: number,
	trackerId: number,
	day: string,
	change: (reached: number) => number
): EntryChange | undefined {
	return transaction(db, () => {
		const goal = getTracker(db, userId, trackerId);
		if (goal?.rule !== 'reach' || goal.start !== null) return undefined;
		const entries = listEntries(db, userId, day).get(trackerId) ?? new Map<string, number>();
		const reached = cents(goalProgress(goal, entries, day).reached ?? 0);
		const total = cents(change(reached));
		if (total < 0)
			throw new FormError(
				`There’s ${formatAmount(reached, goal.unit)}, so that’s too much to take out.`
			);
		return changeEntry(db, userId, trackerId, day, (before) => {
			if (total === reached) return before;
			const after = cents((before ?? 0) + total - reached);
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
		if (read(db, trackerId, day).before !== after) return false;
		write(db, tracker, day, before, change.corrected);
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

function read(db: DatabaseSync, trackerId: number, day: string) {
	const row = db
		.prepare('SELECT amount, corrected, key_name FROM entry WHERE tracker_id = ? AND day = ?')
		.get(trackerId, day);
	return {
		before: (row?.amount as number | undefined) ?? null,
		corrected: row?.corrected === 1,
		fromKey: !!row?.key_name
	};
}

/** The total of a goal can go down, so it can have less than nothing on a day. */
const isAllowed = ({ rule }: Pick<Tracker, 'rule'>, amount: number | null) =>
	amount === null || (Number.isFinite(amount) && (amount >= 0 || rule === 'reach'));

function write(
	db: DatabaseSync,
	{ id: trackerId, rule }: Pick<Tracker, 'id' | 'rule'>,
	day: string,
	amount: number | null,
	corrected: boolean,
	key?: Source
): void {
	if (amount === null) {
		db.prepare('DELETE FROM entry WHERE tracker_id = ? AND day = ?').run(trackerId, day);
	} else {
		if (!isAllowed({ rule }, amount)) throw new Error(`${amount} can't be a total.`);
		db.prepare(
			`INSERT INTO entry (tracker_id, day, amount, corrected, key_name, key_time)
			VALUES (?, ?, ?, ?, ?, ?)
			ON CONFLICT DO UPDATE SET amount = excluded.amount, corrected = excluded.corrected,
				key_name = coalesce(excluded.key_name, key_name),
				key_time = coalesce(excluded.key_time, key_time)`
		).run(trackerId, day, amount, Number(corrected), key?.name ?? null, key?.time ?? null);
	}
}
