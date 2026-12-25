import { text } from '@sveltejs/kit';
import { checkDatabase } from '#lib/server/db/health.ts';
import { databasePath } from '#lib/server/db/path.ts';
import type { RequestHandler } from './$types';

/** For the container's health check. It needs no session, so it only says whether the app works. */
export const GET: RequestHandler = () => {
	try {
		checkDatabase(databasePath());
		return text('ok');
	} catch (error) {
		console.error('The database can’t be read:', error);
		return text('The database can’t be read.', { status: 503 });
	}
};
