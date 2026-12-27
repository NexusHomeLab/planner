import { json } from '@sveltejs/kit';
import { recorded } from '#lib/server/activity.ts';
import { readProgress } from '#lib/server/api.ts';
import { viewOf } from '#lib/server/api-log.ts';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, url }) => {
	const sent = Object.fromEntries(url.searchParams);
	return json(
		recorded(db(), withKey(locals), 'read_progress', sent, (db, key, today) => {
			const view = viewOf(url.searchParams.get('by') ?? undefined);
			return readProgress(db, key, { day: chosenDay(url, today), view, today });
		})
	);
};
