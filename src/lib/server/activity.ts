import type { DatabaseSync } from 'node:sqlite';
import { error, isHttpError } from '@sveltejs/kit';
import { parseDay } from '#lib/day.ts';
import { formatAmount, formatDay, formatPeriod } from '#lib/format.ts';
import type { View } from '#lib/review.ts';
import type { answerFor } from './api.ts';
import { asText, type Sent } from './api-log.ts';
import { addActivity, type Action, type Activity, type Change } from './db/activity.ts';
import type { KeyUse } from './db/api-key.ts';
import { once } from './db/done-request.ts';
import { getTodo } from './db/todo.ts';
import { listTrackers } from './db/tracker.ts';

/*
 * The record of what access keys do. Every request to the API and every tool for assistants goes through `recorded`.
 * docs/api.md says what is kept.
 */

/** Only the values of these are kept. Any other field could hold a note, for example after a typing error. */
const safeFields = [
	...[
		'tracker',
		'day',
		'add',
		'set',
		'asked',
		'step',
		'finished',
		'value',
		'feelings',
		'tags',
		'by'
	]
];
/** The same for creating and changing trackers. They have names here that would be a mistake elsewhere. */
const trackerFields = [
	...[
		'tracker',
		'kind',
		'name',
		'unit',
		'start',
		'target',
		'period',
		'dueDay',
		'steps',
		'missingIsZero'
	],
	...['archived', 'archivedDay', 'daysLogged']
];
const labelFields = ['kind', 'add', 'rename', 'remove', 'feelings', 'tags'];
const todoFields = [...['todo', 'name', 'dueDay', 'minutes', 'backlog', 'finished', 'finishedDay']];
const fieldsKept = (action: Action) => {
	if (/_todos?$/.test(action)) return todoFields;
	if (action === 'edit_labels') return labelFields;
	// The reason and the time can say what's in someone's calendar.
	if (action === 'suggest') return ['todo', 'name'];
	return action.endsWith('_tracker') ? trackerFields : safeFields;
};

/** These add something, so a repeat has to be recognised. The others set a value, and can be sent again anyway. */
const adding: Action[] = ['log_amount', 'create_tracker', 'edit_tracker', 'create_todo', 'suggest'];

/** Takes `requestId` out of what was sent. Where it doesn't apply it stays, and is refused like any other field. */
function splitId(action: Action, sent: Sent): [id: string | undefined, sent: Sent] {
	if (sent.requestId === undefined || !adding.includes(action)) return [undefined, sent];
	const { requestId, ...rest } = sent;
	const id = asText(requestId);
	if (!id || id.length > 100) error(400, '“requestId” is a text of up to 100 characters.');
	return [id, rest];
}

/** What the answers of `run` can have that's worth keeping. */
interface Answer {
	tracker?: unknown;
	todo?: unknown;
	name?: string;
	day?: string;
	unit?: string;
	before?: unknown;
	after?: unknown;
	by?: View;
	first?: string;
	last?: string;
}

/**
 * Does what a key asks for and records it, also when it's refused. A change and its entry are saved together. A repeat isn't
 * done or recorded again.
 */
export function recorded<T extends object>(
	db: DatabaseSync,
	key: KeyUse & { today: string },
	action: Action,
	all: Sent | undefined,
	run: (db: DatabaseSync, key: KeyUse, today: string, sent: Sent) => T
): T {
	const add = (entry: Omit<Activity, 'keyName' | 'action'>) =>
		addActivity(db, key.user.id, { keyName: key.name, action, ...entry }, new Date());
	try {
		if (!all) error(400, 'Send a JSON object.');
		const [id, sent] = splitId(action, all);
		return once(db, key.user.id, id, [key.name, action, sent], () => {
			const answer = run(db, key, key.today, sent);
			const {
				tracker = sent.tracker,
				todo = sent.todo,
				name,
				day,
				by,
				first,
				last,
				...change
			}: Answer = answer;
			const period = by && first && last ? formatPeriod(first, last, by) : undefined;
			add({
				outcome: 'after' in answer ? 'change' : 'read',
				about:
					period ?? nameOf(db, key.user.id, { ...sent, tracker, todo }) ?? (name && short(name)),
				day,
				...('after' in answer && { changes: changesOf(change, fieldsKept(action)) }),
				...(sent.note !== undefined && { note: true })
			});
			return answer;
		});
	} catch (problem) {
		const { day, ...others } = all ?? {};
		// Logging and reading without a day is about today.
		const today = /^(log|read)_/.test(action) ? key.today : undefined;
		try {
			add({
				outcome: 'refused',
				about: nameOf(db, key.user.id, others),
				day: typeof day === 'string' ? parseDay(day) : day === undefined ? today : undefined,
				reason: short(
					isHttpError(problem) ? problem.body.message : 'Something went wrong in Pillar.'
				),
				sent: all && short(describeSent(all, fieldsKept(action)))
			});
		} catch (another) {
			// Nothing was changed. Why it was refused is what the assistant needs to know.
			console.error(another);
		}
		throw problem;
	}
}

/** What the tracker, step or to-do is called. Someone else's has no name here, just like a missing one. */
function nameOf(
	db: DatabaseSync,
	userId: number,
	{ tracker, step, todo }: Sent
): string | undefined {
	if (typeof todo === 'number' && Number.isInteger(todo)) {
		const found = getTodo(db, userId, todo);
		return found && short(found.name);
	}
	if (tracker === undefined && step === undefined) return undefined;
	for (const { id, name, steps } of listTrackers(db, userId)) {
		if (id === tracker) return short(name);
		const found = steps.find(({ id }) => id === step);
		if (found) return short(`${name}: ${found.name}`);
	}
}

function changesOf({ before, after, unit = '' }: Answer, fields: string[]): Change[] {
	const [old, now] = [fieldsOf(before, after), fieldsOf(after, before)];
	const text = (value: Fields[string]) => {
		if (typeof value === 'number') return formatAmount(value, unit);
		if (typeof value === 'boolean') return value ? 'yes' : 'no';
		const list = Array.isArray(value) ? value.join(', ') : (value ?? '');
		return list ? short(list) : null;
	};
	return (
		Object.keys({ ...old, ...now })
			// The id of a to-do says nothing to the person.
			.filter((field) => field === 'amount' || (field !== 'todo' && fields.includes(field)))
			.map((field) => ({ field, before: text(old[field]), after: text(now[field]) }))
	);
}

type Fields = Record<string, string | number | boolean | string[] | null | undefined>;

/** An answer has a mood's, a tracker's or a to-do's fields, a total, the day a step was finished, or null for nothing. */
function fieldsOf(value: unknown, other: unknown): Fields {
	if (typeof value === 'number') return { amount: value };
	if (typeof value === 'string') return { finished: formatDay(value) };
	if (typeof value === 'object' && value && 'steps' in value) {
		type Tracker = ReturnType<typeof answerFor>;
		const { unit, target, dueDay, archivedDay, steps, ...others } = value as Tracker;
		// Only the steps that changed. All of them could be too long to keep.
		const otherSteps = (other as Tracker | null)?.steps ?? [];
		const changed = steps.filter(
			({ id, name }) => !otherSteps.some((step) => step.id === id && step.name === name)
		);
		return {
			...{ ...others, unit, target: formatAmount(target, unit) },
			dueDay: dueDay && formatDay(dueDay),
			archivedDay: archivedDay && formatDay(archivedDay),
			steps: changed.map(({ name }) => name)
		};
	}
	const fields = (value ?? {}) as Fields;
	const { dueDay, finishedDay } = fields;
	return {
		...fields,
		...(typeof dueDay === 'string' && { dueDay: formatDay(dueDay) }),
		...(typeof finishedDay === 'string' && { finishedDay: formatDay(finishedDay) })
	};
}

const describeSent = (sent: Sent, fields: string[]) =>
	Object.entries(sent)
		.map(([field, value]) => {
			const kept = fields.includes(field) ? JSON.stringify(value) : '(not recorded)';
			return `${field}: ${kept}`;
		})
		.join(', ');

/** Keeps an entry small, and access keys out of it. */
function short(text: string): string {
	const safe = text.replaceAll(/pillar_[\w-]+/g, '(access key)');
	return safe.length > 1000 ? `${safe.slice(0, 999)}…` : safe;
}
