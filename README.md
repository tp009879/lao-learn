# Lao Learn

A phone app for learning everyday Lao as spoken in Vientiane. Start with `MORNING.md`.

| Folder or file | What it is |
|---|---|
| `app/` | The app's own files. Change things here |
| `dist/` | The finished app, made by the build. This is the only folder that goes online. It is not in git |
| `app/content/` | The course: one file per unit, plus the alphabet and tones |
| `review/` | Printable sheets for a Lao speaker, and the corrections table |
| `data/` | What each source says about each word, where its tone was checked, and how much of each sentence turns up in real Lao text |
| `NEEDS_REVIEW.md` | What only you or a Lao speaker can settle |
| `tools/` | The scripts behind the `.bat` files. They need only Python |
| `tests/` | `npm test` checks the course, rules and tools. `npm run test:ui` plays the app. `npm run test:offline` tests offline use, updates and cut-off downloads in Chromium and WebKit |
| `DECISIONS.md` | Choices and reasons |
| `UNVERIFIED.md` | Words that still need a second source |
| `PROGRESS.md` | What is done and what could come next |

## Putting it online

Cloudflare builds and publishes it after every push to `main`. `wrangler.jsonc` holds the settings: build with `python3 tools/build.py`, publish the `dist` folder.

The build needs only Python and no settings or keys. It stops if a key, a `.env` file or a missing sound clip would be published. To try the finished app on your own computer, double-click `start-app.bat`.

The tests need Node and Playwright. The WebKit ones also need Linux with `gir1.2-webkit2-4.1`, `python3-gi`, `xvfb` and the GStreamer plugins, and are skipped with a note if those are missing.
