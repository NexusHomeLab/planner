import type { DatabaseSync } from 'node:sqlite';
import { fellDay, reachedDay, spreadDays, type Rebuild } from '#lib/goal.ts';
import { FormError } from '../tracker-form.ts';
import { listEntries } from './entry.ts';
import { getTracker, listTrackers } from './tracker.ts';
import { transaction } from './transaction.ts';

/** Every time one of the person's goals was rebuilt, by goal. */
export function listRebuilds(db: DatabaseSync, userId: number): Map<number, Rebuild[]> {
	const rows = db
		.prepare(
			`SELECT tracker_id AS id, day, fell_day AS fellDay
			FROM goal_rebuild JOIN tracker ON tracker.id = tracker_id WHERE user_id = ? ORDER BY day`
		)
		.all(userId) as unknown as ({ id: number } & Rebuild)[];
	const rebuilds = new Map<number, Rebuild[]>();
	for (const { id, day, fellDay } of rows) {
		rebuilds.set(id, [...(rebuilds.get(id) ?? []), { day, fellDay }]);
	}
	return rebuilds;
}

/** The day each of the person's goals was reached, up to `today`. */
export function listReached(db: DatabaseSync, userId: number, today: string): Map<number, string> {
	const entries = listEntries(db, userId, today);
	const reached = new Map<number, string>();
	for (const goal of listTrackers(db, userId)) {
		if (goal.rule !== 'reach') continue;
		const day = reachedDay(goal, entries.get(goal.id) ?? new Map<string, number>(), today);
		if (day) reached.set(goal.id, day);
	}
	return reached;
}

/**
 * Gives a fallen goal a new due day, and spreads the steps that are left up to it. Returns false if the person has no such
 * goal, and throws a `FormError` if it hasn't fallen or the day has passed.
 */
export function rebuildGoal(
	db: DatabaseSync,
	userId: number,
	id: number,
	dueDay: string,
	today: string
): boolean {
	return transaction(db, () => {
		const goal = getTracker(db, userId, id);
		if (!goal) return false;
		const fell = fellDay(goal, today);
		if (!fell) throw new FormError('This goal has been rebuilt already.');
		if (dueDay < today) throw new FormError('Choose a due day that hasn’t passed.');
		db.prepare('INSERT INTO goal_rebuild (tracker_id, day, fell_day) VALUES (?, ?, ?)').run(
			id,
			today,
			fell
		);
		db.prepare('UPDATE tracker SET due_day = ? WHERE id = ?').run(dueDay, id);
		const left = goal.steps.filter(({ finishedDay }) => finishedDay === null);
		const move = db.prepare('UPDATE tracker_step SET due_day = ? WHERE id = ?');
		for (const [i, day] of spreadDays(today, dueDay, left.length).entries()) {
			move.run(day, left[i].id);
		}
		// A step that was done too late would make it fall again at once.
		for (const step of goal.steps) {
			if (step.finishedDay && fellDay({ steps: [step] }, today))
				move.run(step.finishedDay, step.id);
		}
		return true;
	});
}
