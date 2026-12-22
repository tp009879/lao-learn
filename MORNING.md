# Good morning

Lao Learn is built: all 12 units, the Alphabet and Tones sections, review, drive mode and every screen you asked for. There are no placeholder pages. It has no sound yet, because you make the clips on your PC (step 1 below).

## Four things to know first

1. **Your files were not here.** No repo was attached to the session, so I never saw your icons folder or the Freelang list, and I could not push to GitHub. All work is saved in the zip and in `lao-learn.bundle`, one commit per unit.
2. **The icons and Xang are my own drawings.** I had no `icon.svg` to copy. To use your icons, put your `icons` folder inside the project folder and double-click `prepare-app.bat`. That replaces the app icons, but not Xang inside the app. Send me `icon.svg` and I can redraw Xang to match.
3. **No Lao speaker has checked the Lao.** Most single words agree with two sources. I wrote the 226 example sentences and 63 conversations myself, so please have someone look at them.
4. **The audio script has never run against Azure.** I tested it with a stand-in server, including slow-downs, errors and stopping half way. Try one unit first.

## Put it on your iPhone

### 1. Make the sound clips (Windows)

You can skip this and add sound later. Lessons work without it.

1. Unzip `lao-learn.zip` to a folder, for example Documents.
2. Install Python from python.org if you don't have it.
3. In the folder, make a copy of `.env.example` and name the copy `.env`. Open it in Notepad and fill in your key and region. The region is the short name, like `southeastasia`.
4. Open a terminal in the folder (right-click, Open in Terminal) and run `.\make-audio.bat --only 1`. This makes unit 1 only, 137 clips.
5. Double-click `start-app.bat`, open http://localhost:8000 and listen to a few words.
6. If they sound right, double-click `make-audio.bat` for all 2,148 clips.

The clips use about 23,000 letters plus some markup, well under the free plan's 500,000 a month. The free plan is slow, so allow up to 2 hours. You can close the window at any time and run it again: finished clips are kept.

### 2. Put it online (free, HTTPS)

1. Go to https://app.netlify.com/drop and sign up for the free plan.
2. Drag the **`app`** folder onto the page. Only that folder, not the whole project.
3. You get an address like `https://something.netlify.app`. You can change the name in the site settings.

To update it later, open the site in Netlify, go to Deploys, and drag the `app` folder in again. **Keep the same address**, because your progress is tied to it. The free plan allows about 20 updates a month.

Anyone who has the address can open the app. Nothing private is in it.

### 3. Install it on the iPhone

1. Open the address in **Safari**.
2. Tap Share. If you can't see it, tap the three dots first.
3. Choose Add to Home Screen. Leave "Open as Web App" on, then tap Add.
4. Open Lao Learn from the new icon and stay online for a few minutes. Settings, under Sound, shows when every clip is saved. After that it works with no connection.

Start your lessons from the icon, not in Safari. The two keep separate progress.

## Put it in your GitHub repo

`lao-learn.bundle` holds the full history. This adds it as a new branch and leaves your existing files alone:

```
git clone lao-learn.bundle lao-learn-git
cd lao-learn-git
git remote set-url origin https://github.com/YOUR-NAME/YOUR-REPO.git
git push origin main:lao-learn-app
```

## Fixing the Lao

- **On paper:** open `review/index.html`, print a unit, and give it to a Lao speaker. Shaded rows need the most care.
- **On the PC:** open `review/corrections.csv` in Excel and find the same number. Fill in only what changes, or type `yes` under `checked`. Save it as **CSV UTF-8**, or Excel may destroy the Lao letters. Then double-click `apply-corrections.bat`. A renamed word changes in every sentence too. If a line can't be used, it tells you why.
- **On the phone:** open any word and tap Suggest a fix. Settings can export your fixes as a file. Drop that file onto `apply-corrections.bat`.

If the Lao changed, run `make-audio.bat` again. It remakes only those clips. Then drag `app` to Netlify again.

## What was tested

| Test | Result |
|---|---|
| Every lesson and quiz played in a phone-sized browser, without sound | 72 of 72 finished |
| The same with stand-in sound clips | 72 of 72 finished |
| Wrong answers given on purpose | about 350, none marked right |
| Generated lessons checked for broken questions and second right answers | about 590,000 checks, passed |
| Offline use, backup, corrections, hearts, streak, skip tests, drive mode, settings | passed |
| Screen sizes from the smallest iPhone to the largest, and sideways | nothing cut off |

**Not tested:** a real iPhone. I used Chrome set to iPhone size, not Safari. On the phone, please try these first: sound, the microphone in a speaking exercise, drive mode with the screen locked, and opening the app in airplane mode.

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
