import { json } from '@sveltejs/kit';
import { recorded } from '#lib/server/activity.ts';
import { readSent } from '#lib/server/api-log.ts';
import { readSuggestions, suggest } from '#lib/server/api-suggestion.ts';
import { db } from '#lib/server/db/index.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals, url }) => {
	const sent = Object.fromEntries(url.searchParams);
	return json(recorded(db(), withKey(locals), 'read_suggestions', sent, readSuggestions));
};

export const POST: RequestHandler = async ({ locals, request }) =>
	json(recorded(db(), withKey(locals), 'suggest', await readSent(request), suggest));
