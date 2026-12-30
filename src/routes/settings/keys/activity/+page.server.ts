import { listActivity } from '#lib/server/db/activity.ts';
import { db } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import type { PageServerLoad } from './$types';

const perPage = 50;

export const load: PageServerLoad = ({ locals, url }) => {
	const { id, timeZone } = signedIn(locals);
	const reads = url.searchParams.get('show') === 'all';
	const before = Number(url.searchParams.get('before')) || undefined;
	// One more than fits says whether there are older ones.
	const entries = listActivity(db(), id, { reads, before, limit: perPage + 1 });
	const shown = entries.slice(0, perPage);
	return {
		timeZone,
		reads,
		first: before === undefined,
		entries: shown,
		older: entries.length > perPage ? shown.at(-1)!.id : null
	};
};
