import { json } from '@sveltejs/kit';
import { logAmount, readSent } from '#lib/server/api-log.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	const { today, ...key } = withKey(locals);
	return json(logAmount(db(), key, today, await readSent(request)));
};
