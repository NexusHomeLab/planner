# API

Lets another app or an assistant read one person's data from Pillar. Reading only: nothing can be changed yet.

## Connect

1. In Pillar, open Trackers, then "Access keys for other apps". Choose what the key can read and copy it.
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

Everything the person tracks, archived ones included. `target` is today's. For a goal with `steps`, it's the number of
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
	]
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

## Errors

These come with a `message`.

| Status | Means                                                                         |
| ------ | ----------------------------------------------------------------------------- |
| 400    | `by` isn't `week`, `month` or `year`                                          |
| 401    | The key is missing, wrong or revoked                                          |
| 404    | No such address, or a day that isn't real, is in the future or is before 2000 |
