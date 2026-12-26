import { json } from '@sveltejs/kit';
import { readDay } from '#lib/server/api.ts';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, url }) => {
	const { today, ...key } = withKey(locals);
	return json(readDay(db(), key, chosenDay(url, today)));
};
