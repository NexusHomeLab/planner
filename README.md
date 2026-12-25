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

## Backups

This saves a copy of the database, and is safe while the app is running:

```bash
node src/commands/backup.ts backups/2026-07-06.db
```

The folder must exist and the file must be new.

## Licence

[MIT](LICENSE)
