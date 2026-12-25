import { listEntries } from '#lib/server/db/entry.ts';
import { db } from '#lib/server/db/index.ts';
import { listMoods } from '#lib/server/db/mood.ts';
import { listTrackers } from '#lib/server/db/tracker.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import {
	averageMood,
	change,
	daysCheckedIn,
	fullWeeks,
	habitsDone,
	weeksInBudget,
	type Tracked,
	type Week
} from '#lib/review.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const count = url.searchParams.get('weeks') === '12' ? 12 : 4;
	const weeks = fullWeeks(today, count);
	const weeksBefore = fullWeeks(today, count, true);
	const compared = (rule: (weeks: Week[]) => number | null) => {
		const value = rule(weeks);
		return { value, change: change(value, rule(weeksBefore)) };
	};

	const entries = listEntries(db(), userId, today);
	const trackers = listTrackers(db(), userId).map((tracker): Tracked => ({
		tracker,
		entries: entries.get(tracker.id) ?? new Map()
	}));
	const habits = trackers.filter(({ tracker }) => tracker.rule === 'at_least');
	const budgets = trackers.filter(({ tracker }) => tracker.rule === 'under');
	const moods = listMoods(db(), userId, weeksBefore[0][0], today);

	return {
		count,
		weeks,
		summary: {
			habits: compared((weeks) => habitsDone(habits, weeks)),
			budgets: compared((weeks) => weeksInBudget(budgets, weeks)),
			mood: compared((weeks) => averageMood(moods, weeks)),
			checkedIn: compared((weeks) => daysCheckedIn(moods, weeks))
		}
	};
};
