import { json } from '@sveltejs/kit';
import { readTrackers } from '#lib/server/api.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
	const { today, ...key } = withKey(locals);
	return json(readTrackers(db(), key, today));
};
