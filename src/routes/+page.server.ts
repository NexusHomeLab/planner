import { chosenDay } from '#lib/server/chosen-day.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { today } = signedIn(locals);
	return { day: chosenDay(url, today), today };
};
