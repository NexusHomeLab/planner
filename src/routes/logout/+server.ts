import { redirect } from '@sveltejs/kit';
import { clearSessionCookie, readSessionCookie } from '#lib/server/cookie.ts';
import { db } from '#lib/server/db/index.ts';
import { endSession } from '#lib/server/db/session.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ cookies, url }) => {
	const token = readSessionCookie(cookies);
	if (token) endSession(db(), token);
	clearSessionCookie(cookies, url);
	redirect(303, '/login');
};
