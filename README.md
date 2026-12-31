# Pillar

A self-hosted tracker for habits, goals, budgets and mood, for the few people in one household. Everything runs in one
container, with your data in one SQLite file. It shows numbers and never gives advice. The repo, the image and the
commands are called `planner`.

![Today: the habits as pillars of a temple, with the to-do list below](docs/screenshots/today.png)

|                                                                                |                                                                                                 |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| ![Goals: a road to an amount, and arches of steps](docs/screenshots/goals.png) | ![Progress: a month of moods, and how often each habit was done](docs/screenshots/progress.png) |

It works on a phone too, and in dark mode. The person and the numbers in the pictures are invented.

<img src="docs/screenshots/phone.png" alt="Today on a phone, in dark mode" width="260">

## Run it

1. Install [Docker](https://docs.docker.com/get-started/get-docker/) with Compose.
2. Download [`compose.yaml`](https://raw.githubusercontent.com/NexusHomeLab/planner/main/compose.yaml) into a folder of its
   own, and in that folder run:

   ```bash
   docker compose up -d
   ```

3. Open <http://localhost:3000>. The first account needs a code that only someone who can read the logs has:

   ```bash
   docker compose logs planner
   ```

   After that the page is gone. [More people](#people) are invited in Settings.

To open it from other devices, change two lines in `compose.yaml`: `ORIGIN` to the exact address people open, and
the port to `'3000:3000'`. Then run `docker compose up -d` again. On plain HTTP, others on the network can read
passwords, so use HTTPS if you can. Create the first account before others can open it.

## Update

[Make a backup](#backups) first, because an older version can't open a newer database. Then:

```bash
docker compose pull && docker compose up -d
```

The database is brought up to date when the app starts. Read the
[release notes](https://github.com/NexusHomeLab/planner/releases) of the versions in between. Only 0.2.0 deletes something:
the moods and events that were logged with 0.1.

`latest` is the newest release. To choose when to update, put a version there instead, such as `0.1.0`. To go back to an
older version, put its number there and [restore the backup](#restore-a-backup) from before the update.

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

Anyone with an account can invite someone in Settings: a link lets that person create their own account. It works once, for 7
days. On the server, these commands do the same as the pages, and ask for the password:

```bash
docker compose exec planner node src/commands/user.ts add robin Europe/Paris
docker compose exec planner node src/commands/user.ts password robin
```

Someone who forgot their password can also choose a new one with "Forgot your password?" on the login page. That writes a
code and the usernames to the logs, which `docker compose logs planner` shows. The code works once, for 15 minutes.

A new password logs that person out everywhere. Their access keys keep working until they're revoked. In development, leave out `docker compose exec planner`.

After a move or on a trip, everyone can change their own time zone in Settings.

## Logs

`docker compose logs -t planner` shows each change and each request that failed, such as `POST /api/log/amount 200 4 ms`, and
unexpected errors. There are no names, notes, amounts, keys or passwords in it, except for the usernames and the code
of a forgotten password. Docker keeps everything unless you set a limit in `compose.yaml`, below `restart`:

```yaml
logging:
  driver: local
  options:
    max-size: 5m
    max-file: '2'
```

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

The file must be new. Keep it on another disk or computer too.

### Restore a backup

This replaces everything that's in Pillar now, so make a copy of that first if you may want it back:

```bash
docker compose stop
docker compose run --rm --no-deps -T planner sh -c 'rm -f /data/planner.db-wal /data/planner.db-shm && cat > /data/planner.db' < 2026-07-06.db
docker compose up -d
```

People may have to log in again. The app has to be the version that made the backup, or a newer one.

## Your own data

Everyone can download everything of theirs in Settings, under "Your data": all of it as JSON, or a part as CSV for Numbers
or Excel. It can't be put back into Pillar, so it doesn't replace a backup. In a CSV, a text that starts like a formula,
with `=` for example, has an apostrophe in front, so a spreadsheet doesn't run it.

## Releases

Pushing a tag such as `v0.1.0` on `main` publishes the image and writes the release notes.

## Licence

[MIT](LICENSE)
