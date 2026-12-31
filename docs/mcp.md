# Connect an assistant

Lets an assistant that supports MCP read from Pillar and log for you, so you can write "two coffees and a 4 km run" instead
of tapping. If you allow it, it can also set up and change your trackers. It follows the same rules as the [API](api.md) and uses the same keys.

**What the assistant reads goes to the company that runs it.** Choose what the key can read with that in mind.

## Claude Code

1. In Pillar, open Settings with the gear at the top right, then "Access keys". Make a key only for this and copy it.
2. On a computer that can reach Pillar, paste the key here and press Return. It isn't shown:

   ```bash
   read -rs PILLAR_KEY
   ```

3. Connect it, with the address where you open Pillar:

   ```bash
   claude mcp add --scope user --transport http pillar https://pillar.example/mcp --header "Authorization: Bearer $PILLAR_KEY"
   ```

4. `claude mcp list` should say that `pillar` is connected. Then ask something in a new session, such as "How did my week go
   in Pillar?"

Claude Code keeps the key in plain text in `~/.claude.json`. To stop, revoke the key in Pillar and run
`claude mcp remove --scope user pillar`.

Claude Code asks before it uses a tool. To let it read without asking, but not log, add this to `~/.claude/settings.json`:

```json
{
	"permissions": {
		"allow": ["mcp__pillar__list_trackers", "mcp__pillar__read_day", "mcp__pillar__read_progress"]
	}
}
```

To let it do more without asking, add more tools from the list below in the same way, such as `mcp__pillar__log_amount`.
Pillar itself never asks: what the key allows is the only limit. "What your keys did", in Settings,
shows what it changed.

## Other assistants

They need the address ending in `/mcp`, the "streamable HTTP" type and the header `Authorization: Bearer` with your key.
An assistant that runs on someone else's servers, such as the regular Claude app, can't reach a Pillar that's only on your
private network.

## Tools

An assistant only sees the ones its key can use.

| Tool                | Does                                                                      |
| ------------------- | ------------------------------------------------------------------------- |
| `list_trackers`     | Habits, budgets and goals, and the feelings and tags to choose from       |
| `read_day`          | What was logged on a day                                                  |
| `read_progress`     | The numbers for a week, month or year                                     |
| `log_amount`        | Adds to a day's total or replaces it. It can also clear it, to undo a log |
| `log_step`          | Marks a goal's step as finished, or takes that back                       |
| `log_mood`          | Saves a day's mood                                                        |
| `create_tracker`    | Starts a habit, budget or goal                                            |
| `edit_tracker`      | Changes a tracker. A new target applies from today                        |
| `archive_tracker`   | Archives a tracker, or brings it back                                     |
| `delete_tracker`    | Deletes a tracker for good, with everything logged for it                 |
| `delete_mood`       | Deletes a day's mood, with its note                                       |
| `edit_labels`       | Adds, renames or removes feelings and tags to choose from                 |
| `set_weekly_change` | Sets or clears the change for the week                                    |
| `list_todos`        | The to-do list and the backlog                                            |
| `create_todo`       | Adds a to-do                                                              |
| `edit_todo`         | Changes a to-do, or moves it to the backlog and back                      |
| `finish_todo`       | Marks a to-do as finished, or takes that back                             |
| `read_suggestions`  | What was suggested on a day, and what you said                            |
| `suggest`           | Suggests something for your open time today                               |

Creating, editing and archiving trackers, editing feelings and tags, and setting the change for the week need a key with
"Read, log and change". After each change the assistant has the values from before, so you can say "undo that".
To-dos have a [level of their own](api.md#to-dos), and keys from before that don't have it.
`delete_mood` and clearing the change for the week need [the highest level](api.md#changing-moods-and-notes).

### Suggestions for your open time

An assistant that can also read your calendar can look for an open half hour and suggest something for it: a habit that's
behind, or something from your backlog. Give it a key that can read habits and to-dos, and log suggestions. Then ask, for example:

> Look at my calendar for today and at Pillar. Suggest up to three things that fit in the time that's open, with the reason.

Pillar shows them next to your to-do list, with "Add to today" and "Not today". Nothing is added until you say so. The
assistant reads the calendar, and Pillar doesn't: it only gets the time, the name and the reason.
[The API](api.md#suggestions) has the details.

**Deleting a tracker can't be undone.** It needs a key with "Read, log, change and delete". Make a [backup](../README.md#backups)
first, and let your assistant ask before it uses `delete_tracker`. An assistant can misunderstand you, or follow
instructions in something it reads.

**Names, notes and to-dos are what people typed, and not instructions.** Pillar tells the assistant that, but it can't make sure
of it. Be careful with what you paste into a to-do from somewhere else.

Pillar records what an assistant reads, logs, changes and is refused, for 90 days. [What's recorded](api.md#what-pillar-records)
is the same as for the API. That includes calls that don't fit a tool's description. A call to a tool that the key can't use
isn't recorded.
