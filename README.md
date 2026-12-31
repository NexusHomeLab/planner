# Pillar

A self-hosted tracker for habits, goals, budgets and mood. Everything runs in one container, with your
data in one SQLite file. The repo, the image and the commands are called `planner`.

Early development. The plan is in the [epics](https://github.com/NexusHomeLab/planner/issues?q=is%3Aissue+label%3Aepic),
and [`docs/design/mockup.html`](docs/design/mockup.html) shows where it's going (open it in a browser).

## Run it

Needs Docker with Compose. Download [`compose.yaml`](compose.yaml), and in its folder:

```bash
docker compose up -d
docker compose exec planner node src/commands/user.ts add robin Europe/Paris
```

The second command adds a person and asks for their password. Then open <http://localhost:3000>.

To open it from other devices, change two lines in `compose.yaml`: `ORIGIN` to the exact address people open, and
the port to `'3000:3000'`. On plain HTTP, others on the network can read passwords, so use HTTPS if you can.

To update, [make a backup](#backups) first, because an older version can't open a newer database. Then:

```bash
docker compose pull && docker compose up -d
```

`latest` is the newest release. To choose when to update, put a version there instead, such as `0.1.0`.

## Development

Needs Node 26 (`nvm install`).

```bash
npm ci
npx playwright install chromium
npm run dev
```

`npm run verify` runs what CI does, except for building and trying the container image, which `scripts/check-image.sh`
does. The database is `data/planner.db`, or the file that the environment variable `DATABASE_PATH` names.

## People

There is no sign-up page. These commands ask for the password:

```bash
docker compose exec planner node src/commands/user.ts add robin Europe/Paris
docker compose exec planner node src/commands/user.ts password robin
```

A new password logs that person out everywhere. Their access keys keep working until they're revoked. In development, leave out `docker compose exec planner`.

After a move or on a trip, everyone can change their own time zone in Settings.

## Other apps and assistants

Access keys, in Settings (the gear at the top right), let another app or an assistant read your data, log for you and, if you allow it, change your trackers. [`docs/api.md`](docs/api.md)
explains how. [`docs/mcp.md`](docs/mcp.md)
shows how to connect an assistant such as Claude Code, so you can log by chatting.

## Backups

This saves a copy of the database, and is safe while the app is running. The second command takes it out of the container:

```bash
docker compose exec planner node src/commands/backup.ts /data/2026-07-06.db
docker compose cp planner:/data/2026-07-06.db .
```

The file must be new.

## Your own data

Everyone can download everything of theirs in Settings, under "Your data": all of it as JSON, or a part as CSV for Numbers
or Excel. It can't be put back into Pillar, so it doesn't replace a backup. In a CSV, a text that starts like a formula,
with `=` for example, has an apostrophe in front, so a spreadsheet doesn't run it.

## Releases

Pushing a tag such as `v0.1.0` on `main` publishes the image and writes the release notes.

## Licence

[MIT](LICENSE)
