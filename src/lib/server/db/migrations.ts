/**
 * Numbered migrations: the first one takes the database from version 0 to version 1, and so on.
 * Never edit one that is already on main. Add a new one to the end.
 */
export const migrations = [
	/* 1: every table. A `CHECK (day IS date(day))` accepts only real dates written as YYYY-MM-DD. */ `
	CREATE TABLE user (
		id INTEGER PRIMARY KEY,
		username TEXT NOT NULL UNIQUE COLLATE NOCASE,
		password_hash TEXT NOT NULL,
		time_zone TEXT NOT NULL
	) STRICT;

	CREATE TABLE session (
		token_hash TEXT PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		expires_at INTEGER NOT NULL -- milliseconds since 1970
	) STRICT;
	CREATE INDEX session_user ON session (user_id);

	CREATE TABLE api_key (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		name TEXT NOT NULL,
		key_hash TEXT NOT NULL UNIQUE
	) STRICT;
	CREATE INDEX api_key_user ON api_key (user_id);

	CREATE TABLE tracker (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		name TEXT NOT NULL,
		unit TEXT NOT NULL,
		rule TEXT NOT NULL CHECK (rule IN ('at_least', 'under', 'reach')),
		period TEXT CHECK (period IN ('day', 'week', 'month')), -- only "reach" has none
		start_day TEXT NOT NULL CHECK (start_day IS date(start_day)),
		due_day TEXT CHECK (due_day IS date(due_day)),
		archived_day TEXT CHECK (archived_day IS date(archived_day)),
		missing_is_zero INTEGER NOT NULL DEFAULT 0 CHECK (missing_is_zero IN (0, 1)),
		CHECK ((rule = 'reach') = (period IS NULL))
	) STRICT;
	CREATE INDEX tracker_user ON tracker (user_id);

	CREATE TABLE tracker_target (
		tracker_id INTEGER NOT NULL REFERENCES tracker ON DELETE CASCADE,
		from_day TEXT NOT NULL CHECK (from_day IS date(from_day)),
		amount REAL NOT NULL CHECK (amount > 0),
		PRIMARY KEY (tracker_id, from_day)
	) STRICT;

	CREATE TABLE tracker_step (
		id INTEGER PRIMARY KEY,
		tracker_id INTEGER NOT NULL REFERENCES tracker ON DELETE CASCADE,
		position INTEGER NOT NULL,
		name TEXT NOT NULL,
		finished_day TEXT CHECK (finished_day IS date(finished_day)),
		UNIQUE (tracker_id, position)
	) STRICT;

	-- One total per tracker and day. No row means nothing was logged, which is not the same as 0.
	CREATE TABLE entry (
		tracker_id INTEGER NOT NULL REFERENCES tracker ON DELETE CASCADE,
		day TEXT NOT NULL CHECK (day IS date(day)),
		amount REAL NOT NULL CHECK (amount >= 0),
		PRIMARY KEY (tracker_id, day)
	) STRICT;

	CREATE TABLE mood (
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		day TEXT NOT NULL CHECK (day IS date(day)),
		value INTEGER NOT NULL CHECK (value BETWEEN 1 AND 5), -- 1 rough, 5 great
		note TEXT NOT NULL DEFAULT '',
		PRIMARY KEY (user_id, day)
	) STRICT;

	CREATE TABLE mood_tag (
		user_id INTEGER NOT NULL,
		day TEXT NOT NULL,
		tag TEXT NOT NULL,
		PRIMARY KEY (user_id, day, tag),
		FOREIGN KEY (user_id, day) REFERENCES mood ON DELETE CASCADE
	) STRICT;

	CREATE TABLE event (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		day TEXT NOT NULL CHECK (day IS date(day)),
		time TEXT CHECK (time IS strftime('%H:%M', time)), -- none for the whole day
		title TEXT NOT NULL
	) STRICT;
	CREATE INDEX event_user_day ON event (user_id, day);

	CREATE TABLE weekly_change (
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		week_start TEXT NOT NULL CHECK (week_start IS date(week_start)), -- a Monday
		text TEXT NOT NULL,
		PRIMARY KEY (user_id, week_start)
	) STRICT;
	`,
	/* 2: the tags a person can choose from for a mood. */ `
	CREATE TABLE tag (
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		position INTEGER NOT NULL,
		name TEXT NOT NULL COLLATE NOCASE,
		PRIMARY KEY (user_id, position),
		UNIQUE (user_id, name)
	) STRICT;
	INSERT INTO tag (user_id, position, name) SELECT id, column1, column2 FROM user, (VALUES
		(0, 'Slept well'), (1, 'Outside'), (2, 'Family'), (3, 'Work'), (4, 'Tired'), (5, 'Stressful')
	);
	`,
	/* 3: moods from 1 to 10 instead of 1 to 5. The old moods are dropped. */ `
	DROP TABLE mood_tag;
	DROP TABLE mood;
	CREATE TABLE mood (
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		day TEXT NOT NULL CHECK (day IS date(day)),
		value INTEGER NOT NULL CHECK (value BETWEEN 1 AND 10), -- 1 worst, 10 best
		note TEXT NOT NULL DEFAULT '',
		PRIMARY KEY (user_id, day)
	) STRICT;
	CREATE TABLE mood_tag (
		user_id INTEGER NOT NULL,
		day TEXT NOT NULL,
		tag TEXT NOT NULL,
		PRIMARY KEY (user_id, day, tag),
		FOREIGN KEY (user_id, day) REFERENCES mood ON DELETE CASCADE
	) STRICT;
	`,
	/* 4: feelings, stored with the tags. Days point to a label, so a new name shows on past days too. */ `
	CREATE TABLE label (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		kind TEXT NOT NULL CHECK (kind IN ('feeling', 'tag')),
		name TEXT NOT NULL COLLATE NOCASE,
		position INTEGER NOT NULL,
		hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0, 1)), -- off the list, but past days keep it
		UNIQUE (user_id, kind, name),
		UNIQUE (user_id, id)
	) STRICT;
	INSERT INTO label (user_id, kind, name, position) SELECT user_id, 'tag', name, position FROM tag;
	INSERT INTO label (user_id, kind, name, position) SELECT id, 'feeling', column2, column1 FROM user, (VALUES
		(0, 'Happy'), (1, 'Excited'), (2, 'Grateful'), (3, 'Calm'), (4, 'Content'), (5, 'Unmotivated'),
		(6, 'Lonely'), (7, 'Anxious'), (8, 'Irritable'), (9, 'Sad'), (10, 'Overwhelmed'), (11, 'Hopeless')
	);

	-- With the person's id in both references, a day can't have someone else's label.
	CREATE TABLE mood_label (
		user_id INTEGER NOT NULL,
		day TEXT NOT NULL,
		label_id INTEGER NOT NULL,
		PRIMARY KEY (user_id, day, label_id),
		FOREIGN KEY (user_id, day) REFERENCES mood ON DELETE CASCADE,
		FOREIGN KEY (user_id, label_id) REFERENCES label (user_id, id) ON DELETE CASCADE
	) STRICT;
	CREATE INDEX mood_label_label ON mood_label (user_id, label_id);
	INSERT INTO label (user_id, kind, name, position, hidden)
		SELECT DISTINCT user_id, 'tag', tag, 1000, 1 FROM mood_tag WHERE true
		ON CONFLICT DO NOTHING;
	INSERT INTO mood_label SELECT DISTINCT mood_tag.user_id, day, label.id FROM mood_tag
		JOIN label ON label.user_id = mood_tag.user_id AND kind = 'tag' AND name = tag;
	DROP TABLE mood_tag;
	DROP TABLE tag;
	`,
	/* 5: events are gone. */ `
	DROP TABLE event;
	`,
	/* 6: what an access key may do. Each part starts at no access. */ `
	ALTER TABLE api_key ADD COLUMN habits TEXT NOT NULL DEFAULT 'none' CHECK (habits IN ('none', 'read', 'log'));
	ALTER TABLE api_key ADD COLUMN budgets TEXT NOT NULL DEFAULT 'none' CHECK (budgets IN ('none', 'read', 'log'));
	ALTER TABLE api_key ADD COLUMN mood TEXT NOT NULL DEFAULT 'none' CHECK (mood IN ('none', 'read', 'log'));
	ALTER TABLE api_key ADD COLUMN notes TEXT NOT NULL DEFAULT 'none' CHECK (notes IN ('none', 'read', 'log'));
	ALTER TABLE api_key ADD COLUMN last_used_day TEXT CHECK (last_used_day IS date(last_used_day));
	`,
	/* 7: what access keys did. It has the key's name and not its id, so it stays when the key is revoked. */ `
	CREATE TABLE activity (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		time INTEGER NOT NULL, -- milliseconds since 1970
		key_name TEXT NOT NULL,
		action TEXT NOT NULL, -- the name of the tool, also for the API
		outcome TEXT NOT NULL CHECK (outcome IN ('read', 'change', 'refused')),
		details TEXT NOT NULL -- JSON
	) STRICT;
	CREATE INDEX activity_user ON activity (user_id, id);
	CREATE INDEX activity_time ON activity (time);
	`,
	/* 8: a key can be allowed to change habits, goals and budgets. A CHECK can't be altered, so the table is copied. */ `
	CREATE TABLE new_api_key (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		name TEXT NOT NULL,
		key_hash TEXT NOT NULL UNIQUE,
		habits TEXT NOT NULL DEFAULT 'none' CHECK (habits IN ('none', 'read', 'log', 'change')),
		budgets TEXT NOT NULL DEFAULT 'none' CHECK (budgets IN ('none', 'read', 'log', 'change')),
		mood TEXT NOT NULL DEFAULT 'none' CHECK (mood IN ('none', 'read', 'log')),
		notes TEXT NOT NULL DEFAULT 'none' CHECK (notes IN ('none', 'read', 'log')),
		last_used_day TEXT CHECK (last_used_day IS date(last_used_day))
	) STRICT;
	INSERT INTO new_api_key (id, user_id, name, key_hash, habits, budgets, mood, notes, last_used_day)
		SELECT id, user_id, name, key_hash, habits, budgets, mood, notes, last_used_day FROM api_key;
	DROP TABLE api_key;
	ALTER TABLE new_api_key RENAME TO api_key;
	CREATE INDEX api_key_user ON api_key (user_id);
	`,
	/* 9: a key can be allowed to delete trackers. Copied as in 8. */ `
	CREATE TABLE new_api_key (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		name TEXT NOT NULL,
		key_hash TEXT NOT NULL UNIQUE,
		habits TEXT NOT NULL DEFAULT 'none' CHECK (habits IN ('none', 'read', 'log', 'change', 'delete')),
		budgets TEXT NOT NULL DEFAULT 'none' CHECK (budgets IN ('none', 'read', 'log', 'change', 'delete')),
		mood TEXT NOT NULL DEFAULT 'none' CHECK (mood IN ('none', 'read', 'log')),
		notes TEXT NOT NULL DEFAULT 'none' CHECK (notes IN ('none', 'read', 'log')),
		last_used_day TEXT CHECK (last_used_day IS date(last_used_day))
	) STRICT;
	INSERT INTO new_api_key (id, user_id, name, key_hash, habits, budgets, mood, notes, last_used_day)
		SELECT id, user_id, name, key_hash, habits, budgets, mood, notes, last_used_day FROM api_key;
	DROP TABLE api_key;
	ALTER TABLE new_api_key RENAME TO api_key;
	CREATE INDEX api_key_user ON api_key (user_id);
	`,
	/* 10: moods and notes can have every level too. Copied as in 8. */ `
	CREATE TABLE new_api_key (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		name TEXT NOT NULL,
		key_hash TEXT NOT NULL UNIQUE,
		habits TEXT NOT NULL DEFAULT 'none' CHECK (habits IN ('none', 'read', 'log', 'change', 'delete')),
		budgets TEXT NOT NULL DEFAULT 'none' CHECK (budgets IN ('none', 'read', 'log', 'change', 'delete')),
		mood TEXT NOT NULL DEFAULT 'none' CHECK (mood IN ('none', 'read', 'log', 'change', 'delete')),
		notes TEXT NOT NULL DEFAULT 'none' CHECK (notes IN ('none', 'read', 'log', 'change', 'delete')),
		last_used_day TEXT CHECK (last_used_day IS date(last_used_day))
	) STRICT;
	INSERT INTO new_api_key (id, user_id, name, key_hash, habits, budgets, mood, notes, last_used_day)
		SELECT id, user_id, name, key_hash, habits, budgets, mood, notes, last_used_day FROM api_key;
	DROP TABLE api_key;
	ALTER TABLE new_api_key RENAME TO api_key;
	CREATE INDEX api_key_user ON api_key (user_id);
	`,
	/* 11: a goal's total can go down, so its entry for a day can be below zero. Copied as in 8. */ `
	CREATE TABLE new_entry (
		tracker_id INTEGER NOT NULL REFERENCES tracker ON DELETE CASCADE,
		day TEXT NOT NULL CHECK (day IS date(day)),
		amount REAL NOT NULL, -- only a goal's can be below zero
		PRIMARY KEY (tracker_id, day)
	) STRICT;
	INSERT INTO new_entry (tracker_id, day, amount) SELECT tracker_id, day, amount FROM entry;
	DROP TABLE entry;
	ALTER TABLE new_entry RENAME TO entry;
	`,
	/* 12: to-dos. */ `
	CREATE TABLE todo (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		name TEXT NOT NULL,
		due_day TEXT CHECK (due_day IS date(due_day)),
		minutes INTEGER CHECK (minutes > 0), -- an estimate
		added_day TEXT NOT NULL CHECK (added_day IS date(added_day)),
		finished_day TEXT CHECK (finished_day IS date(finished_day)),
		in_backlog INTEGER NOT NULL DEFAULT 0 CHECK (in_backlog IN (0, 1))
	) STRICT;
	CREATE INDEX todo_user ON todo (user_id);
	`,
	/* 13: a step can be kept off the to-do list for a day. */ `
	ALTER TABLE tracker_step ADD COLUMN later_day TEXT CHECK (later_day IS date(later_day));
	`,
	/* 14: steps have dates. Those of goals under way are spread from the day after this runs, so that it's in the future in every time zone. */ `
	ALTER TABLE tracker_step ADD COLUMN due_day TEXT CHECK (due_day IS date(due_day));
	UPDATE tracker_step SET due_day = spread.day FROM (
		SELECT tracker_step.id, date('now', '+1 day', '+' || cast(round(
			(julianday(goal.due_day) - julianday('now', 'start of day', '+1 day'))
			* row_number() OVER (PARTITION BY tracker_id ORDER BY position)
			/ count(*) OVER (PARTITION BY tracker_id)
		) AS INTEGER) || ' days') AS day
		FROM (SELECT id AS goal_id, due_day FROM tracker WHERE archived_day IS NULL) AS goal
			JOIN tracker_step ON tracker_id = goal_id
		WHERE finished_day IS NULL AND goal.due_day > date('now', '+1 day')
	) AS spread WHERE tracker_step.id = spread.id;
	`,
	/* 15: when a fallen goal was rebuilt, so an earlier day still knows that it had fallen. */ `
	CREATE TABLE goal_rebuild (
		tracker_id INTEGER NOT NULL REFERENCES tracker ON DELETE CASCADE,
		day TEXT NOT NULL CHECK (day IS date(day)),
		fell_day TEXT NOT NULL CHECK (fell_day IS date(fell_day)),
		PRIMARY KEY (tracker_id, day)
	) STRICT;
	`,
	/* 16: an area of life a goal belongs to, such as money or health. Empty for none. */ `
	ALTER TABLE tracker ADD COLUMN area TEXT NOT NULL DEFAULT '';
	`,
	/*
	 * 17: the access key that last sent an amount, by its name because the key can be gone, and when. `corrected` is for one
	 * that the person changed after that.
	 */ `
	ALTER TABLE entry ADD COLUMN key_name TEXT;
	ALTER TABLE entry ADD COLUMN key_time INTEGER;
	ALTER TABLE entry ADD COLUMN corrected INTEGER NOT NULL DEFAULT 0 CHECK (corrected IN (0, 1));
	`,
	/* 18: what a key may do with to-dos. The keys that are there get no access. */ `
	ALTER TABLE api_key ADD COLUMN todos TEXT NOT NULL DEFAULT 'none'
		CHECK (todos IN ('none', 'read', 'log', 'change'));
	`,
	/*
	 * 19: what an assistant suggests for a day, and what a key may do with that. `from_backlog` stays when the to-do is
	 * deleted, so it isn't taken for something new.
	 */ `
	CREATE TABLE suggestion (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		day TEXT NOT NULL CHECK (day IS date(day)),
		name TEXT NOT NULL,
		reason TEXT NOT NULL,
		start_time INTEGER, -- milliseconds since 1970
		end_time INTEGER,
		todo_id INTEGER REFERENCES todo ON DELETE SET NULL,
		from_backlog INTEGER NOT NULL CHECK (from_backlog IN (0, 1)),
		answer TEXT CHECK (answer IN ('added', 'declined')),
		CHECK ((start_time IS NULL) = (end_time IS NULL)),
		CHECK (end_time > start_time)
	) STRICT;
	CREATE INDEX suggestion_user ON suggestion (user_id, day);
	CREATE INDEX suggestion_todo ON suggestion (todo_id);
	ALTER TABLE api_key ADD COLUMN suggestions TEXT NOT NULL DEFAULT 'none'
		CHECK (suggestions IN ('none', 'read', 'log'));
	`,
	/* 20: the log. A to-do that's written there only points to the one in the list. */ `
	CREATE TABLE log_entry (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		day TEXT NOT NULL CHECK (day IS date(day)),
		kind TEXT NOT NULL CHECK (kind IN ('note', 'event', 'todo')),
		text TEXT, -- a to-do has a name instead
		todo_id INTEGER REFERENCES todo ON DELETE CASCADE,
		time INTEGER NOT NULL, -- when it was written, in milliseconds since 1970
		CHECK ((kind = 'todo') = (todo_id IS NOT NULL)),
		CHECK ((text IS NULL) = (todo_id IS NOT NULL))
	) STRICT;
	CREATE INDEX log_entry_user ON log_entry (user_id, day);
	CREATE INDEX log_entry_todo ON log_entry (todo_id);
	`,
	/* 21: the colours of someone's scores. The app knows the names. */ `
	ALTER TABLE user ADD COLUMN score_set TEXT NOT NULL DEFAULT 'bronze';
	`,
	/* 22: where a goal starts that's about a number, such as a weight. The entries of the others add up from zero. */ `
	ALTER TABLE tracker ADD COLUMN start REAL CHECK (start >= 0 AND (start IS NULL OR rule = 'reach'));
	`,
	/* 23: links that let someone create an account. One is deleted when it's used. */ `
	CREATE TABLE invitation (
		id INTEGER PRIMARY KEY,
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		token_hash TEXT NOT NULL UNIQUE,
		expires_at INTEGER NOT NULL -- in milliseconds since 1970
	) STRICT;
	CREATE INDEX invitation_user ON invitation (user_id);
	`,
	/* 24: what was already done, so that a request that's sent again isn't done twice. */ `
	CREATE TABLE done_request (
		user_id INTEGER NOT NULL REFERENCES user ON DELETE CASCADE,
		request TEXT NOT NULL, -- a hash of its id and what it asked for
		answer TEXT NOT NULL, -- as JSON, for when it's sent again
		time INTEGER NOT NULL, -- in milliseconds since 1970
		PRIMARY KEY (user_id, request)
	) STRICT;
	`
];
