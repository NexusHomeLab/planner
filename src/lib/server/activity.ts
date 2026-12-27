import type { DatabaseSync } from 'node:sqlite';
import { error, isHttpError } from '@sveltejs/kit';
import { parseDay } from '#lib/day.ts';
import { formatAmount, formatDay, formatPeriod } from '#lib/format.ts';
import type { View } from '#lib/review.ts';
import type { Sent } from './api-log.ts';
import { addActivity, type Action, type Activity, type Change } from './db/activity.ts';
import type { KeyUse } from './db/api-key.ts';
import { listTrackers } from './db/tracker.ts';
import { transaction } from './db/transaction.ts';

/*
 * The record of what access keys do. Every request to the API and every tool for assistants goes through `recorded`.
 * docs/api.md says what is kept.
 */

/** Only the values of these are kept. Any other field could hold a note, for example after a typing error. */
const safeFields = [
	...['tracker', 'day', 'add', 'set', 'step', 'finished', 'value', 'feelings', 'tags', 'by']
];

/** What the answers of `run` can have that's worth keeping. */
interface Answer {
	day?: string;
	unit?: string;
	before?: unknown;
	after?: unknown;
	by?: View;
	first?: string;
	last?: string;
}

/** Does what a key asks for and records it, also when it's refused. A change and its entry are saved together. */
export function recorded<T extends object>(
	db: DatabaseSync,
	key: KeyUse & { today: string },
	action: Action,
	sent: Sent | undefined,
	run: (db: DatabaseSync, key: KeyUse, today: string, sent: Sent) => T
): T {
	const add = (entry: Omit<Activity, 'keyName' | 'action'>) =>
		addActivity(db, key.user.id, { keyName: key.name, action, ...entry }, new Date());
	try {
		return transaction(db, () => {
			if (!sent) error(400, 'Send a JSON object.');
			const answer = run(db, key, key.today, sent);
			const { day, by, first, last, ...change }: Answer = answer;
			const period = by && first && last ? formatPeriod(first, last, by) : undefined;
			add({
				outcome: 'after' in answer ? 'change' : 'read',
				about: period ?? nameOf(db, key.user.id, sent),
				day,
				...('after' in answer && { changes: changesOf(change) }),
				...(sent.note !== undefined && { note: true })
			});
			return answer;
		});
	} catch (problem) {
		const { day, ...others } = sent ?? {};
		// Without a day, it was about today. The list of trackers has none.
		const today = action === 'list_trackers' ? undefined : key.today;
		try {
			add({
				outcome: 'refused',
				about: nameOf(db, key.user.id, others),
				day: typeof day === 'string' ? parseDay(day) : day === undefined ? today : undefined,
				reason: short(
					isHttpError(problem) ? problem.body.message : 'Something went wrong in Pillar.'
				),
				sent: sent && short(describeSent(sent))
			});
		} catch (another) {
			// Nothing was changed. Why it was refused is what the assistant needs to know.
			console.error(another);
		}
		throw problem;
	}
}

/** What the tracker or step is called. Someone else's has no name here, just like a missing one. */
function nameOf(db: DatabaseSync, userId: number, { tracker, step }: Sent): string | undefined {
	if (tracker === undefined && step === undefined) return undefined;
	for (const { id, name, steps } of listTrackers(db, userId)) {
		if (id === tracker) return short(name);
		const found = steps.find(({ id }) => id === step);
		if (found) return short(`${name}: ${found.name}`);
	}
}

function changesOf({ before, after, unit = '' }: Answer): Change[] {
	const [old, now] = [fieldsOf(before), fieldsOf(after)];
	const text = (value: Fields[string]) => {
		if (typeof value === 'number') return formatAmount(value, unit);
		const list = Array.isArray(value) ? value.join(', ') : (value ?? '');
		return list ? short(list) : null;
	};
	return Object.keys({ ...old, ...now })
		.filter((field) => safeFields.includes(field) || field === 'amount')
		.map((field) => ({ field, before: text(old[field]), after: text(now[field]) }));
}

type Fields = Record<string, string | number | string[] | null | undefined>;

/** An answer has a mood's fields, a total, the day a step was finished, or null for nothing. */
function fieldsOf(value: unknown): Fields {
	if (typeof value === 'number') return { amount: value };
	if (typeof value === 'string') return { finished: formatDay(value) };
	return (value ?? {}) as Fields;
}

const describeSent = (sent: Sent) =>
	Object.entries(sent)
		.map(([field, value]) => {
			const kept = safeFields.includes(field) ? JSON.stringify(value) : '(not recorded)';
			return `${field}: ${kept}`;
		})
		.join(', ');

/** Keeps an entry small, and access keys out of it. */
function short(text: string): string {
	const safe = text.replaceAll(/pillar_[\w-]+/g, '(access key)');
	return safe.length > 1000 ? `${safe.slice(0, 999)}…` : safe;
}
