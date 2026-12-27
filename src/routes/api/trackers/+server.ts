import { json } from '@sveltejs/kit';
import { recorded } from '#lib/server/activity.ts';
import { readTrackers } from '#lib/server/api.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) =>
	json(recorded(db(), withKey(locals), 'list_trackers', {}, readTrackers));
