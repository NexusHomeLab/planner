# planner

A self-hosted tracker for habits, goals, budgets and mood. Everything runs in one container, with your
data in one SQLite file.

Early development: there is nothing to install yet. The plan is in the
[epics](https://github.com/NexusHomeLab/planner/issues?q=is%3Aissue+label%3Aepic), and
[`docs/design/mockup.html`](docs/design/mockup.html) shows where it's going (open it in a browser).

## Development

Needs Node 26 (`nvm install`).

```bash
npm ci
npx playwright install chromium
npm run dev
```

`npm run verify` runs everything CI does. The database is `data/planner.db`, or the file that the
environment variable `DATABASE_PATH` names.

## People

There is no sign-up page. These commands ask for the password:

```bash
node src/commands/user.ts add robin Europe/Paris
node src/commands/user.ts password robin
```

A new password logs that person out everywhere.

Set the environment variable `ORIGIN` to the address people open, such as `http://192.0.2.10:3000`. Without it the
app expects HTTPS, and logging in over plain HTTP fails.

## Backups

This saves a copy of the database, and is safe while the app is running:

```bash
node src/commands/backup.ts backups/2026-07-06.db
```

The folder must exist and the file must be new.

## Licence

[MIT](LICENSE)
