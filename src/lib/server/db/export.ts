import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './transaction.ts';
import { addFirstLabels } from './user.ts';

type Row = Record<string, unknown>;

const ofPerson = 'user_id = :userId';
const ofTracker = 'tracker_id IN (SELECT id FROM tracker WHERE user_id = :userId)';

/** What everything of one person is, table by table. A new table has to be here or in `notExported`. */
const tables: Record<string, { where: string; without?: string[] }> = {
	user: { where: 'id = :userId', without: ['password_hash'] },
	tracker: { where: ofPerson },
	tracker_target: { where: ofTracker },
	tracker_step: { where: ofTracker },
	goal_rebuild: { where: ofTracker },
	entry: { where: ofTracker },
	mood: { where: ofPerson },
	label: { where: ofPerson },
	mood_label: { where: ofPerson },
	weekly_change: { where: ofPerson },
	todo: { where: ofPerson },
	suggestion: { where: ofPerson },
	log_entry: { where: ofPerson },
	api_key: { where: ofPerson, without: ['key_hash'] },
	activity: { where: ofPerson },
	invitation: { where: ofPerson, without: ['token_hash'] },
	done_request: { where: ofPerson }
};
/** Nothing anyone entered: only who is logged in where. */
export const notExported = ['session'];

/**
 * Deletes everything of one person, except for who they are: the account with its password, time zone and colours. They get
 * the feelings and tags that everyone starts with.
 */
export function deleteAll(db: DatabaseSync, userId: number): void {
	transaction(db, () => {
		// What belongs to something else is below it in the list.
		for (const [table, { where }] of Object.entries(tables).reverse()) {
			if (table !== 'user') db.prepare(`DELETE FROM ${table} WHERE ${where}`).run({ userId });
		}
		addFirstLabels(db, userId);
	});
}

/** How much there is to delete, without what everyone starts with. */
export function countAll(db: DatabaseSync, userId: number) {
	const count = (table: keyof typeof tables) =>
		db.prepare(`SELECT count(*) AS n FROM ${table} WHERE ${tables[table].where}`).get({ userId })!
			.n as number;
	return {
		trackers: count('tracker'),
		amounts: count('entry'),
		moods: count('mood'),
		todos: count('todo'),
		logEntries: count('log_entry'),
		keys: count('api_key'),
		invitations: count('invitation')
	};
}

/** Everything of one person as it's stored, except for the password and what access keys and invitations are recognised by. */
export function exportAll(db: DatabaseSync, userId: number): Record<string, Row[]> {
	return Object.fromEntries(
		Object.entries(tables).map(([table, { where, without = [] }]) => {
			const rows = db.prepare(`SELECT * FROM ${table} WHERE ${where} ORDER BY rowid`);
			return [
				table,
				(rows.all({ userId }) as Row[]).map((row) =>
					Object.fromEntries(Object.entries(row).filter(([column]) => !without.includes(column)))
				)
			];
		})
	);
}

const labels = (kind: string) => `(
	SELECT group_concat(name, ', ' ORDER BY label.position, name) FROM mood_label JOIN label ON label.id = label_id
	WHERE mood_label.user_id = mood.user_id AND mood_label.day = mood.day AND kind = '${kind}'
)`;

/** What can be opened in a spreadsheet. */
export const sheets = {
	trackers: {
		title: 'Trackers',
		query: `SELECT tracker.name,
				CASE rule WHEN 'at_least' THEN 'habit' WHEN 'under' THEN 'budget' ELSE 'goal' END AS kind,
				period, unit, area, start_day, due_day, archived_day, start AS starts_at, from_day AS target_from, amount AS target
			FROM tracker LEFT JOIN tracker_target ON tracker_id = tracker.id
			WHERE user_id = :userId ORDER BY tracker.id, from_day`
	},
	amounts: {
		title: 'Logged amounts',
		query: `SELECT day, name AS tracker, amount, unit, key_name AS sent_by FROM entry
			JOIN tracker ON tracker.id = tracker_id WHERE user_id = :userId ORDER BY day, tracker.id`
	},
	steps: {
		title: 'Steps of goals',
		query: `SELECT tracker.name AS goal, tracker_step.name AS step, tracker_step.due_day, finished_day
			FROM tracker_step JOIN tracker ON tracker.id = tracker_id
			WHERE user_id = :userId ORDER BY tracker.id, position`
	},
	moods: {
		title: 'Moods',
		query: `SELECT day, value AS mood, ${labels('feeling')} AS feelings, ${labels('tag')} AS tags, note
			FROM mood WHERE user_id = :userId ORDER BY day`
	},
	todos: {
		title: 'To-dos',
		query: `SELECT name, added_day, due_day, minutes, finished_day,
				CASE in_backlog WHEN 1 THEN 'yes' ELSE 'no' END AS backlog
			FROM todo WHERE user_id = :userId ORDER BY id`
	},
	log: {
		title: 'Log',
		query: `SELECT day, kind, coalesce(todo.name, text) AS text FROM log_entry
			LEFT JOIN todo ON todo.id = todo_id
			WHERE log_entry.user_id = :userId ORDER BY day, log_entry.id`
	}
};
export type Sheet = keyof typeof sheets;

export const isSheet = (value: string): value is Sheet => Object.hasOwn(sheets, value);

export function exportSheet(
	db: DatabaseSync,
	userId: number,
	sheet: Sheet
): { columns: string[]; rows: Row[] } {
	const statement = db.prepare(sheets[sheet].query);
	return {
		columns: statement.columns().map(({ name }) => name),
		rows: statement.all({ userId })
	};
}
