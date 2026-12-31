import { json } from '@sveltejs/kit';
import { recorded } from '#lib/server/activity.ts';
import { readDay } from '#lib/server/api.ts';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, url }) => {
	const sent = Object.fromEntries(url.searchParams);
	return json(
		recorded(db(), withKey(locals), 'read_day', sent, (db, key, today) =>
			readDay(db, key, chosenDay(url, today), today)
		)
	);
};
