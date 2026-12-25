# Working on planner

Org-wide rules (branches, PR titles and sections, linking issues) are in
[CONTRIBUTING.md](https://github.com/NexusHomeLab/.github/blob/main/CONTRIBUTING.md). They apply here. This file adds what's
specific to this repo.

## What it is

A self-hosted tracker for habits, goals, budgets and mood, for the few people in one household. One container, one process,
one SQLite file. This repo is public: never put anyone's real data, network details or hostnames in code, tests,
issues or PRs.

## Commands

Node 26 is required (`.nvmrc`); `npm ci` refuses older versions.

| Command                           | Does                                                                   |
| --------------------------------- | ---------------------------------------------------------------------- |
| `npm ci`                          | Install                                                                |
| `npx playwright install chromium` | Browser for the end-to-end tests, once                                 |
| `npm run dev`                     | Development server                                                     |
| `npm run verify`                  | Lint, types, unit and end-to-end tests. Must pass before a PR          |
| `npm run format`                  | Format everything                                                      |
| `scripts/check-image.sh`          | Build the container image and try it. Needs Docker, and port 3000 free |

## Layout

| Path                      | Holds                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| `src/routes/`             | Pages and endpoints                                                                        |
| `src/lib/`                | Shared code. Import it as `#lib/name.ts`, with the extension                               |
| `src/lib/server/`         | Server-only code. Database access goes in `src/lib/server/db/`, and SQL lives nowhere else |
| `src/lib/theme.css`       | Colours and fonts. Use its variables, not new hex values                                   |
| `e2e/`                    | Playwright tests. Unit tests sit next to the code as `name.test.ts`                        |
| `docs/design/mockup.html` | The agreed look. Its data and script are samples, so copy the design, not the code         |

## Stack rules

- **SvelteKit 3 and Svelte 5 runes.** Most examples online are for older versions. Check
  <https://svelte.dev/docs/kit/migrating-to-sveltekit-3>: configuration is in `vite.config.ts`, `$lib` is now `#lib`,
  `$app/environment` is now `$app/env`.
- **No remote functions** while they're experimental. Use form actions, `load` and endpoints. Forms should work without JavaScript.
- **Few dependencies.** Node already has SQLite (`node:sqlite`), argon2id (`crypto.argon2`) and test-friendly dates (`Intl`).
  No ORM, chart library, CSS framework or auth library. Explain any new package in the PR.
- **Simple code.** Build what the ticket asks for and nothing speculative.

## Rules that are easy to break

- Every query on personal data takes the signed-in person's id. Another person's row must look the same as a missing one.
- A day is a calendar date (`YYYY-MM-DD`) in that person's time zone. Use `localDay`; never cut up an ISO timestamp.
- A missing entry is not zero, unless the budget says so.
- Bricks and percentages are calculated from entries, never stored.
- Progress shows numbers and charts. No generated advice, no praise, no claims about causes.
- Every page works at 375 px wide, by keyboard, and in light and dark mode.

## Don't touch

- `.github/`, unless the ticket is about it: those changes need the owner's review.
- A migration that's already on `main`. Add a new one.
