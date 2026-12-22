# Lao Learn

A phone app for learning everyday Lao as spoken in Vientiane. Start with `MORNING.md`.

| Folder or file | What it is |
|---|---|
| `app/` | The app. This is the only folder that goes online |
| `app/content/` | The course: one file per unit, plus the alphabet and tones |
| `review/` | Printable sheets for a Lao speaker, and the corrections table |
| `data/` | What each source says about each word |
| `tools/` | The scripts behind the `.bat` files. They need only Python |
| `tests/` | `npm test` checks the course and rules, `npm run test:ui` plays the app (needs Node and Playwright) |
| `DECISIONS.md` | Choices and reasons |
| `UNVERIFIED.md` | Words that still need a second source |
| `PROGRESS.md` | What is done and what could come next |

After changing any file in `app/` by hand, run `prepare-app.bat` (or `python tools/build.py`), so phones pick up the new version.
