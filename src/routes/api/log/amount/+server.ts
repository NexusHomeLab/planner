import { json } from '@sveltejs/kit';
import { recorded } from '#lib/server/activity.ts';
import { logAmount, readSent } from '#lib/server/api-log.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) =>
	json(recorded(db(), withKey(locals), 'log_amount', await readSent(request), logAmount));
