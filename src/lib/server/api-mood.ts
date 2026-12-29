import type { DatabaseSync } from 'node:sqlite';
import { error } from '@sveltejs/kit';
import { allows, type Access } from '#lib/access.ts';
import { dayOf, onlyFields, type Sent } from './api-log.ts';
import type { KeyUse } from './db/api-key.ts';
import { listMoods, removeMood } from './db/mood.ts';

/*
 * What other apps and assistants can change about moods, feelings, tags and notes, apart from logging them. The limits
 * are the same as on the pages, and every change answers with what was there before and after.
 */

/** A day's line goes with its mood, so the key needs a right to both. That doesn't depend on whether there is a line. */
export const canDeleteMood = ({ mood, notes }: Access) =>
	allows(mood, 'delete') && allows(notes, 'log');

/** Leaves a day without a mood. */
export function deleteMood(db: DatabaseSync, { user, access }: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['day']);
	if (!canDeleteMood(access)) {
		error(403, 'This key can’t delete moods. It needs that right, and one to log written notes.');
	}
	if (sent.day === undefined) error(400, 'Send the “day”, also for today.');
	const day = dayOf(sent, today);
	const before = listMoods(db, user.id, day, day).get(day);
	if (!before) error(404, 'There is no mood on that day.');
	removeMood(db, user.id, day);
	return { day, before, after: null };
}
