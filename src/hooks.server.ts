import type { ServerInit } from '@sveltejs/kit/hooks';
import { db } from '#lib/server/db/index.ts';

// Open the database now, so a problem with it stops the app at start and not at the first request.
export const init: ServerInit = () => {
	db();
};
