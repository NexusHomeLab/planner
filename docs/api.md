# API

Lets another app or an assistant read one person's data from Pillar, and log amounts, goal steps and moods. It can't
create, change or delete trackers.

## Connect

1. In Pillar, open Trackers, then "Access keys for other apps". Choose what the key can read or log, and copy it.
2. Send it with every request, to the address where you open Pillar:

```bash
curl -H "Authorization: Bearer $PILLAR_KEY" "https://pillar.example/api/day"
```

Treat the key like a password: keep it out of code, chats and shared shortcuts. If it leaks, revoke it on the same page.

## Good to know

- Answers are JSON. Days are `YYYY-MM-DD`, in the person's time zone, and weeks start on Monday.
- **`null` means there's nothing logged or not enough to go on. It isn't zero.** Don't report it as "none" or "0".
- What the key can't read is left out completely, so a missing field means no access.
- `kind` is `habit` (do at least `target`), `budget` (stay under it) or `goal` (reach it). `unit` is any word, `$` or empty.
- Shares go from 0 to 1, so `0.67` is 67%. Moods go from 1 (worst) to 10 (best).

| The key can read        | Fields                                                                 |
| ----------------------- | ---------------------------------------------------------------------- |
| Habits and goals        | trackers that are a `habit` or `goal`, `habitsDone`, `habits`, `goals` |
| Budgets                 | trackers that are a `budget`, `withinBudget`, `budgets`                |
| Mood, feelings and tags | `mood`                                                                 |
| Written notes           | `note`, `weeklyChange`                                                 |

## `GET /api/trackers`

Everything the person tracks, archived ones included. The `id`s are for logging. A key for moods also gets `feelings` and
`tags`, the names to choose from. `target` is today's. For a goal with `steps`, it's the number of
steps. `missingIsZero` is for budgets that count a day without an entry as zero.

```json
{
	"today": "2026-07-08",
	"trackers": [
		{
			"id": 3,
			"kind": "goal",
			"name": "Plan the trip",
			"unit": "",
			"period": null,
			"target": 2,
			"startDay": "2026-07-06",
			"dueDay": "2026-08-31",
			"archivedDay": null,
			"missingIsZero": false,
			"steps": [
				{ "id": 1, "name": "Book the train", "finishedDay": "2026-07-08" },
				{ "id": 2, "name": "Pack", "finishedDay": null }
			]
		}
	],
	"feelings": ["Happy", "Calm"],
	"tags": ["Outside", "Work"]
}
```

## `GET /api/day`

One day, today unless you add `?day=2026-07-08`. `amount` is what was logged that day. A budget's `used` is for its own
day, week or month, up to that day.

```json
{
	"day": "2026-07-08",
	"trackers": [
		{
			"id": 1,
			"kind": "habit",
			"name": "Water",
			"unit": "glasses",
			"amount": 5,
			"period": "day",
			"target": 8,
			"done": false
		},
		{
			"id": 2,
			"kind": "budget",
			"name": "Eating out",
			"unit": "$",
			"amount": null,
			"period": "week",
			"used": 22.5,
			"limit": 60
		},
		{
			"id": 3,
			"kind": "goal",
			"name": "Plan the trip",
			"unit": "",
			"amount": null,
			"reached": 1,
			"target": 2,
			"daysLeft": 54,
			"stepsFinished": ["Book the train"]
		}
	],
	"mood": { "value": 7, "feelings": ["Calm"], "tags": ["Outside"] },
	"note": "A walk after work",
	"weeklyChange": "Phone away at dinner"
}
```

`mood` is `null` on a day without one. `weeklyChange` is the one thing the person wants to do differently that week.

## `GET /api/progress`

The same numbers as the Progress page, for the week, month or year around a day:
`/api/progress?by=month&day=2026-07-08`. Without `by` it's a week, and without `day` it's today.

- `first` to `last` is the whole period, and only days up to `until` count.
- `change` compares with the period before. If this one isn't over, that's with the same part of it.
- `parts` are the period's days, weeks or months. The lists in `byPart` have the same order.

| Field                            | Means                                                                                                                                          |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `habitsDone`, `withinBudget`     | `value` is the share of habits done, or of budget periods within the limit                                                                     |
| `habits`                         | `value` is the share done, `daysDone` the days since the habit started                                                                         |
| `budgets`                        | `average` is per day, week or month of the budget, with its `limit`. `total` is all that was logged. `change` is a share, so `0.1` is 10% more |
| `goals`                          | `reached` of `target`, with `daysLeft` until it's due                                                                                          |
| `mood.average`, `mood.checkedIn` | The average mood, and the share of days with one                                                                                               |
| `mood.counts`, `mood.byWeekday`  | Days with each mood from 1 to 10, and the average from Monday to Sunday                                                                        |
| `mood.differences`               | The average mood on days with a habit or tag, minus days without. It needs `neededDays` of both. **It isn't a cause**                          |

A budget's `limit` is `null` in a part that's shorter than the budget's own period, such as one day of a weekly budget.

## Logging

Send JSON with `POST` and the header `Content-Type: application/json`. The key needs "Read and log" for that part. `day`
is today unless you send it, and can't be in the future.

**Every answer has `before` and `after`.** Tell the person what changed, and use `before` to put it back.

### `POST /api/log/amount`

```bash
curl -H "Authorization: Bearer $PILLAR_KEY" -H "Content-Type: application/json" \
	-d '{ "tracker": 1, "day": "2026-07-08", "add": 2 }' "https://pillar.example/api/log/amount"
```

```json
{
	"tracker": 1,
	"name": "Water",
	"unit": "glasses",
	"day": "2026-07-08",
	"before": 5,
	"after": 7
}
```

Send one of these:

- `add` adds to the day's total. Sending it twice adds twice, so don't repeat it when you're not sure it arrived.
- `set` replaces the day's total. Sending it twice is safe, so it's the best choice for an app that sends totals. `null`
  leaves the day without an entry, to put back a `before` that was `null`.

### `POST /api/log/step`

`{ "step": 2, "finished": true }` finishes a goal's step. The `id` is in `steps` in `/api/trackers`. `before` and `after`
are the day it was finished, or `null`. A step that's already finished keeps its day. `"finished": false` takes it back.

### `POST /api/log/mood`

```json
{ "value": 7, "feelings": ["Calm"], "tags": ["Outside"], "note": "A walk after work" }
```

- Leave out what shouldn't change. Only a day without a mood needs a `value`.
- `feelings` and `tags` replace the day's whole list. Use names from `/api/trackers`.
- `note` is one line of up to 140 characters, and needs a key that can log written notes.
- A mood can be changed but not removed. The person can do that in Pillar.

## What Pillar records

Every request that reaches one of the addresses above with a working key is recorded for the person, for 90 days: the
time, the key's name, what was done and with which tracker, step or day. They can see it in Pillar under
"Access keys for other apps", then "What your keys did".

- A change also has the values before and after.
- A refused request has the reason and what was sent. Fields that Pillar doesn't know are named without their value.
- The text of a note is never recorded, only that one was sent. Access keys aren't either.
- Feelings and tags are recorded as they were sent, so don't put a note there.
- Long texts are cut off.

It stays when the key is revoked, and goes when the person's account does.

## An iPhone shortcut that logs one number

You need the tracker's `id`, which is the number at the end of the address when you open it from Trackers, and Tailscale or whatever else connects your phone to Pillar. In the
Shortcuts app, make a new shortcut with these actions:

1. **Ask for Input**, with the type **Number** and a question such as "How many glasses?".
2. **Get Contents of URL**, with your address followed by `/api/log/amount`. Open its details and set:
   - **Method:** POST
   - **Headers:** `Authorization` with the text `Bearer`, a space and your key
   - **Request Body:** JSON, with two fields of the type **Number**: `tracker` with the `id`, and `add` with **Provided
     Input**
3. **Show Result**, with **Contents of URL**. It shows the new total, or what went wrong.

The key is inside the shortcut, so make a key only for this, and don't share the shortcut.

## Errors

These come with a `message`. Two are plain text: 405, and 403 when the `Content-Type` is missing.

| Status | Means                                                                                                                                                                      |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | Something in the request is wrong. The message says what                                                                                                                   |
| 401    | The key is missing, wrong or revoked                                                                                                                                       |
| 403    | This key can't log that. Or `Content-Type: application/json` is missing                                                                                                    |
| 404    | No such address, nothing with that `id` that this key can read, or it wasn't in use that day. When reading, also a day that isn't real, is in the future or is before 2000 |
| 405    | `POST` where only `GET` works, or the other way around                                                                                                                     |
