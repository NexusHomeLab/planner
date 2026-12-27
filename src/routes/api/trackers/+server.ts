import { json } from '@sveltejs/kit';
import { recorded } from '#lib/server/activity.ts';
import { readTrackers } from '#lib/server/api.ts';
import { addTracker } from '#lib/server/api-change.ts';
import { readSent } from '#lib/server/api-log.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) =>
	json(recorded(db(), withKey(locals), 'list_trackers', {}, readTrackers));

export const POST: RequestHandler = async ({ locals, request }) =>
	json(recorded(db(), withKey(locals), 'create_tracker', await readSent(request), addTracker));
