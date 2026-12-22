# Start here

Lao Learn has all 12 units, the Alphabet and Tones sections, review, drive mode and every screen you asked for. It now works fully offline and is ready for Cloudflare Pages. It has no sound yet, because you make the clips on your PC (step 4 below).

## Things to know first

1. **The icons and Xang are my own drawings.** Your repo held only a README, so I had no `icon.svg` to copy. Put your `icons` folder inside the project folder and double-click `prepare-app.bat`. That replaces the app icons, but not Xang inside the app.
2. **No Lao speaker has checked the Lao.** Most single words agree with two sources. I wrote the 226 example sentences and 63 conversations myself, so please have someone look at them.
3. **The audio script has never run against Azure.** I tested it with a stand-in server, including slow-downs, errors and stopping half way. Try one unit first.
4. **It has never run on a real iPhone.** What to try there is listed under "What only your iPhone can show".

## Put it on your iPhone

### 1. Put it online with Cloudflare Pages (free)

Build command: `python3 tools/build.py`
Output folder: `dist`

1. Sign in at https://dash.cloudflare.com and open **Workers & Pages**.
2. Tap **Create application**. At the bottom, next to Pages, tap **Get started** (it may say **Continue to Pages**).
3. Tap **Import an existing Git repository**, then **GitHub**. Sign in to GitHub and allow Cloudflare to use only the `lao-learn` repo.
4. Choose the repo and tap **Begin setup**.
5. Project name: this becomes the address, for example `lao-learn.pages.dev`. Pick it once and keep it, because your progress on the phone is tied to the address.
6. Production branch: `main`. Framework preset: **None**.
7. Build command: `python3 tools/build.py`. Build output directory: `dist`. No environment variables.
8. Tap **Save and Deploy** and wait for the build to finish.

From then on every push to `main` goes online by itself. The free plan allows 500 builds a month.

Anyone who has the address can open the app, even if the repo is private. Your progress stays on your phone and is never sent anywhere.

### 2. Add it to your Home Screen

1. Open the address in **Safari**. The app shows these steps too.
2. Tap Share. If you can't see it, tap the three dots first.
3. Tap Add to Home Screen. Leave "Open as Web App" on if you see it, then tap Add.
4. Open Lao Learn from its icon, stay online, and wait for **"Ready to use offline"**. Without sound that takes seconds. With all clips it is more to download, so use Wi-Fi.

Always start from the icon. Safari and the Home Screen app keep separate progress and separate copies of the files. To move progress, use Save backup in one and Open backup in the other.

### 3. How offline and updates work

- If the download is cut off or you close the app, it carries on where it stopped the next time you open it.
- When a new version is online, the app saves it quietly and then shows an **Update** button. It never updates by itself or during a lesson. Your progress stays.
- Settings, under **Offline**, shows the status, storage used, app version, and a **Download again** button.
- iPhone can clear the files of apps that go unused for a long time. The app asks it not to, but iPhone decides. Save a backup now and then.

### 4. Make the sound clips (Windows)

You can do this at any time. Lessons work without sound.

1. Get the project onto your PC with GitHub Desktop: File, Clone repository, `lao-learn`.
2. Install Python from python.org if you don't have it.
3. In the project folder, make a copy of `.env.example` and name the copy `.env`. Open it in Notepad and fill in your key and region. The region is the short name, like `southeastasia`. Git ignores this file, and the build stops if your key ever ends up in the app.
4. Open a terminal in the folder (right-click, Open in Terminal) and run `.\make-audio.bat --only 1`. This makes unit 1 only, 137 clips.
5. Double-click `start-app.bat`, open http://localhost:8000 and listen to a few words.
6. If they sound right, double-click `make-audio.bat` for all 2,148 clips.
7. In GitHub Desktop, tap Commit to main, then Push. A few minutes later the app on your phone offers an update, and the listening and speaking exercises switch on.

The clips use about 23,000 letters plus some markup, well under the free plan's 500,000 a month. The free plan is slow, so allow up to 2 hours. You can close the window at any time and run it again: finished clips are kept.

## Fixing the Lao

- **On paper:** open `review/index.html`, print a unit, and give it to a Lao speaker. Shaded rows need the most care.
- **On the PC:** open `review/corrections.csv` in Excel and find the same number. Fill in only what changes, or type `yes` under `checked`. Save it as **CSV UTF-8**, or Excel may destroy the Lao letters. Then double-click `apply-corrections.bat`. A renamed word changes in every sentence too. If a line can't be used, it tells you why.
- **On the phone:** open any word and tap Suggest a fix. Settings can export your fixes as a file. Drop that file onto `apply-corrections.bat`.

If the Lao changed, run `make-audio.bat` again. It remakes only those clips. Then commit and push to put the changes online.

## What was tested

All of this ran on the finished build, served the way Cloudflare Pages serves it. "Closed" means the whole browser was shut down.

| Test | Chromium | WebKit |
|---|---|---|
| Open once, network off, close, reopen, finish a lesson in every unit, with and without sound | passed | passed |
| Every published file is on the phone, byte for byte, before "Ready to use offline" shows | passed | passed |
| Download cut off by a lost connection and by closing the app: carries on, nothing fetched twice, progress kept | passed | passed |
| Update: offered after the lesson, not during it, old version works until you tap, progress and settings kept | passed | passed |
| Update cut off half way, or a new version going online during the first download | passed | passed |
| Clips played offline, whole and in pieces (range requests) | passed | passed |
| Settings panel, Download again, damaged files, hotel Wi-Fi sign-in pages | passed | passed |
| A broken new version offers a fresh copy and keeps progress | passed | passed |
| Home Screen guide shows in Safari and not in the installed app | passed | passed |
| All 72 lessons and quizzes, with and without sound | passed | not run |
| Notch and home bar, upright and sideways; name, icons and manifest | passed | not run |

WebKit is the engine inside Safari. I used its Linux version at iPhone size, which is close to Safari on iPhone but not the same.

There are no keys or `.env` files in the project, in its history, or in the finished app.

### What only your iPhone can show

1. Add to Home Screen: the icon, the name, and full screen with no Safari bars.
2. Airplane mode: open the app from its icon and finish a lesson.
3. Sound: clips at normal and slow speed, with the silent switch on and off.
4. The microphone in a speaking exercise.
5. Drive mode with the screen locked.
6. Locking the phone during the first download. iPhone pauses it, and it should carry on when you open the app again.
7. Settings, Offline: whether iPhone answers "Yes" to "Protected from cleanup", and whether everything is still there after a few weeks.

## Unverified or unfinished

- **14 of 310 course words** have only one source, plus 2 words in the Alphabet and Tones sections. They are tagged in the app and listed in `UNVERIFIED.md`.
- **ສະໜາມບິນ (airport):** Wiktionary gives a different tone from mine. It is marked on the unit 10 sheet.
- **ບໍ (the yes/no question word):** one source spells it ບໍ, another ບໍ່. The app uses ບໍ. Ask your Lao speaker.
- **Freelang list:** not used. Freelang's notice doesn't allow its lists to be converted and passed on, and the entries I compared were the same as a dictionary I had already used. Git is set to leave your copy out.
- **Blocked websites:** listed in `DECISIONS.md`. The SEAlang dictionary could not be used because its security certificate has expired.

## Choices worth checking

- Quizzes don't cost hearts. You can miss 3 of 15 instead.
- You start with one streak freeze and earn another for every 7 days in a row, up to 2.
- Pronunciation uses five tone shapes: a, á, ǎ, â, à. The Tones screen explains them.
- Lao is shown in a font with loops, which is easier for beginners. Settings has a modern one.

The rest, with reasons, is in `DECISIONS.md`.
