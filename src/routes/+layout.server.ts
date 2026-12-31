import { randomUUID } from 'node:crypto';
import { db } from '#lib/server/db/index.ts';
import { getScoreSet } from '#lib/server/db/user.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	username: locals.user?.username,
	theme: locals.theme,
	/** For `RequestId`. It's a new one after each change. */
	requestId: randomUUID(),
	scoreSet: locals.user && getScoreSet(db(), locals.user.id)
});
