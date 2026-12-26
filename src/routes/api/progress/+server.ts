import { error, json } from '@sveltejs/kit';
import { readProgress } from '#lib/server/api.ts';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, url }) => {
	const { today, ...key } = withKey(locals);
	const view = url.searchParams.get('by') ?? 'week';
	if (view !== 'week' && view !== 'month' && view !== 'year') {
		error(400, '“by” is week, month or year.');
	}
	return json(readProgress(db(), key, { day: chosenDay(url, today), view, today }));
};
