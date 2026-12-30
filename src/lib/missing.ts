import { addDays, periodAround } from './day.ts';
import { daysDone, isActive, type Entries } from './progress.ts';
import { targetOn, type Tracker } from './tracker.ts';

/** Whether to ask today for what wasn't logged for it yesterday. */
export function isMissing(tracker: Tracker, entries: Entries, today: string): boolean {
	const yesterday = addDays(today, -1);
	if (tracker.rule === 'reach' || tracker.missingIsZero) return false;
	if (!isActive(tracker, yesterday) || entries.has(yesterday)) return false;
	if (tracker.rule === 'under' || tracker.period !== 'week') return true;
	// A week that has just ended is missing something unless it already has enough days.
	const [first] = periodAround(yesterday, 'week');
	return (
		periodAround(today, 'week')[0] === today &&
		daysDone(tracker, entries, first, yesterday) < targetOn(tracker, yesterday)
	);
}
