# Connect an assistant

Lets an assistant that supports MCP read from Pillar and log for you, so you can write "two coffees and a 4 km run" instead
of tapping. It follows the same rules as the [API](api.md) and uses the same keys.

**What the assistant reads goes to the company that runs it.** Choose what the key can read with that in mind.

## Claude Code

1. In Pillar, open Trackers, then "Access keys for other apps". Make a key only for this and copy it.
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

## Other assistants

They need the address ending in `/mcp`, the "streamable HTTP" type and the header `Authorization: Bearer` with your key.
An assistant that runs on someone else's servers, such as the regular Claude app, can't reach a Pillar that's only on your
private network.

## Tools

An assistant only sees the ones its key can use.

| Tool            | Does                                                                      |
| --------------- | ------------------------------------------------------------------------- |
| `list_trackers` | Habits, budgets and goals, and the feelings and tags to choose from       |
| `read_day`      | What was logged on a day                                                  |
| `read_progress` | The numbers for a week, month or year                                     |
| `log_amount`    | Adds to a day's total or replaces it. It can also clear it, to undo a log |
| `log_step`      | Marks a goal's step as finished, or takes that back                       |
| `log_mood`      | Saves a day's mood                                                        |

It can't create, change or delete trackers. Each time it logs, it gets the value from before, so you can say "undo that".

Pillar records what an assistant reads, logs and is refused, for 90 days. [What's recorded](api.md#what-pillar-records)
is the same as for the API. A call that doesn't fit the tool's description, such as one with an unknown field, is turned
down before it reaches Pillar's own code and isn't recorded.
