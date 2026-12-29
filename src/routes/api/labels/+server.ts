import { json } from '@sveltejs/kit';
import { recorded } from '#lib/server/activity.ts';
import { readSent } from '#lib/server/api-log.ts';
import { editLabels } from '#lib/server/api-mood.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) =>
	json(recorded(db(), withKey(locals), 'edit_labels', await readSent(request), editLabels));
