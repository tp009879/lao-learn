# Decisions

Choices made while building Lao Learn overnight, and why. Newest sections are at the bottom of each topic.

## Missing files (please read)

- **There were no files to start from.** No repository was attached at first, and the GitHub repo that was added later held only a README. So there was no icons folder, no `icon.svg` and no Freelang word list. I looked in the connected Google Drive as well and found nothing.
- **Icons are stand-ins.** I drew an elephant icon in blue, gold, coral and cream so the app is complete. Put your own five files in an `icons` folder at the top of the project and run `python tools/build.py`: they replace the stand-ins everywhere.
- **Xang is my drawing**, based on your description (elephant, blue, gold, coral, cream), not a copy of your `icon.svg`. The four moods are in `app/js/xang.js`.

## Freelang word list

- Your file was not here, so I read the notice on Freelang's site: https://www.freelang.net/dictionary/dic-copyrights.php
- Freelang labels the Lao list "Free of rights", but its general notice is stricter. It says word lists are not in the public domain, may not be converted to another format and distributed (article 11), and may not be passed to the public in a changed form without Freelang's consent (article 4). Using the list privately is fine.
- **Decision: nothing from the list is in the app.** I only looked words up on Freelang's site to compare.
- **It can't serve as a second source either.** I compared 31 words that both have, and Freelang's English was the same as the Lao government (MOPT) dictionary every time. It looks like the same list, so a match there proves nothing new.
- To be safe: `.gitignore` leaves out any file with "freelang" in its name, and only the finished app gets published. If you add the list to your repo folder, it stays on your computer.

## Where the Lao comes from

- A word is marked **confirmed** when at least two independent sources agree on it: English Wiktionary, the Lao government (MOPT) Lao-English dictionary, Unicode CLDR, Android's Lao translation, or Wikipedia's pages on Lao, or published Lao lessons found by web search (Omniglot, Northern Illinois University, Preply, Ling, Culture Trip).
- **Every word now also has a dictionary behind it** (Wiktionary, the MOPT dictionary or SEAlang), and at least two sources. SEAlang combines three printed Lao dictionaries. It settled the 16 words that had only one source.
- **Phrases are checked by their parts.** No dictionary lists ພົບກັນໃໝ່, ຍິນດີທີ່ໄດ້ຮູ້ຈັກ, ຕຳໝາກຫຸ່ງ, ຖູແຂ້ວ or ທຸກມື້ as one word. Each part is in SEAlang, and the whole phrase is in a published lesson, in the MOPT dictionary or on Tatoeba.
- **Tones are checked word by word** in `data/tones.csv`, against Wiktionary's Vientiane pronunciation or SEAlang's.
- **Sentences are compared with real Lao text**: 2.7 million lines of web pages (CC-100) and Tatoeba's Lao sentences. `data/sentences.csv` has the result. A line that was not found is not wrong, because news sites rarely print everyday talk. Those lines are shaded on the review sheets.
- **"Confirmed" means confirmed in writing.** Only a Lao speaker can say whether a sentence sounds natural.
- Everything else is **unverified**. It is tagged in the app, in the review sheets, and listed in `UNVERIFIED.md`.
- You allowed Wiktionary and Wikipedia at the end of the night. A second check there confirmed 23 more course words and 3 more in the Alphabet and Tones sections.
- That check also corrected **ເດີ**. I had called it a "friendly softener", but Northern Illinois University and Wikipedia both say it adds emphasis. The first adds that you do not use it with people of higher status.
- **ບໍ:** Northern Illinois University and SEAlang spell the question word ບໍ, Wikipedia spells it ບໍ່. The app uses ບໍ, which keeps it apart from "not".
- `data/evidence.csv` and `data/evidence-alphabet-tones.csv` show what each source says about every word.
- **Example sentences and conversations are mine.** I built them from checked words and common patterns. No Lao speaker has checked them. That is what the review sheets are for.
- One GitHub source (rober42539/lao-dictionary) now holds only a link to an unknown site in place of its data. I did not use it or follow the link.

### Blocked websites

www.omniglot.com, seasite.niu.edu and a few others were only seen as search results. Most of the rest was blocked at first and opened later.

The security certificate of www.sealang.net expired in 2024, so I read it over plain http. It is only used to look words up, and nothing from it runs in the app.

## Course

- 12 units, 5 lessons and a quiz each, 310 words, about 25 per unit (unit 12 has 22 because it mostly reuses earlier words).
- Everyday spoken Vientiane Lao: ບໍ່ and ບໍ, ຊິ, ເດີ, ແດ່, ຍາມໃດ, ເຮັດ, rather than formal written forms.
- No word is used in a sentence before it has been taught. An automated test checks this.
- Words that could both be right (two words for "drink", say) are never offered against each other.

## Pronunciation system

One system everywhere, produced by rules from the Lao spelling (`tools/lao_rom.py`), so it cannot drift:

- Letters follow the style of common Lao and Thai textbooks: ɛ ɔ ə ʉ, and long vowels are doubled (aa).
- Tones of Vientiane: mid **a** (no mark), high rising **á**, low rising **ǎ**, high falling **â**, low falling **à**.
- Weak first syllables (sa-, pa-, ta-) have no mark, because the tone almost disappears in speech.
- ຣ is written l, the way most people say it.
- Search ignores tone marks and doubled letters, so "sabai" finds sa-bǎai-dǐi.
- Checked against Wiktionary's Vientiane pronunciations: 98% agree. The one taught word that differed was ສະໜາມບິນ (airport). SEAlang gives the tone this app has.

## Exercises and scoring

- 10 to 15 scored exercises per lesson. New words get a card first, which is not scored.
- **Three speaking turns in every lesson**, because the goal is to speak: two sentences and your line from the conversation. Before, there was one.
- "I can't speak now" turns off speaking for the rest of that lesson, so it is tapped once, not three times.
- A lesson never asks the same question twice, never uses a sentence more than three times, and never twice in a row. Missed questions still come back.
- The first questions about new words only offer words that were already on screen.
- Every taught word is used in a sentence or conversation. 22 were not, so 22 sentences were added.
- Each wrong answer costs a heart and comes back at the end of the lesson until it is right.
- In matching pairs, a slip costs nothing. A heart is lost only from single-answer exercises.
- Speaking exercises are rated by you. The app never judges your pronunciation.
- Without audio, listening exercises are swapped for silent ones, and tone exercises ask which spelling matches a meaning.
- Listening questions in lessons never offer two words that differ only in tone. Telling those apart is what the Tones section is for.
- More words that could both be right are kept apart: ຮັບ, ເອົາ and ສັ່ງ; ຂໍ and ເອົາ; ດີ and ງາມ; ລາຄາ and ທັງໝົດ; ລົດ, ລົດຈັກ and ລົດເມ.
- A practice with very few words is filled up to four, or it would keep asking the same thing.
- In reading practice the wrong answers come from the same step, so the length of a word does not give it away.

## Look and screens

- Checked on five sizes: iPhone SE, 14, the largest, a zoomed iPhone (320 px wide) and a phone on its side, in light and dark colors.
- On a small iPhone things sit closer together, so 24 of 25 questions fit without scrolling.
- With the phone on its side, the button and the answer move next to the exercise.
- Vowels that hang under a letter get their own space, so they never touch the pronunciation. ຫຼຸດ ("lower"), which hangs the lowest, gets the most.
- Five nearly black pictures are lightened on dark colors.
- The "Unverified" filter in Words only shows up when there are unverified words.

## Game rules

- 5 hearts. One comes back every 30 minutes, or for finishing a practice. Practice never costs hearts.
- Quiz: 15 questions, pass with 3 mistakes or fewer. Skip-ahead test: 20 questions, 4 mistakes or fewer.
- Review schedule: 1, 3, 7, 16, 35 and 80 days. A miss sends the word back to the start.
- Quizzes and skip tests have their own mistake limit and never cost hearts, so a bad quiz does not lock you out of lessons.
- "Erase all progress" keeps your settings and your fixes to the Lao.
- Streak freeze: start with 1, hold up to 2, earn one for every 7 days in a row. Used automatically for a missed day.

## Technology

- Plain HTML, CSS and JavaScript with no outside code. There is nothing to install and nothing that goes out of date.
- One small build step in plain Python copies `app/` to `dist/`, lists every file with its fingerprint, and checks for keys, stray files and missing clips. Only `dist/` goes online.
- The page has a rule (Content-Security-Policy) that makes the browser refuse anything from another website.
- Fonts: Noto Sans Lao Looped for Lao (letters with loops are easier for beginners; Settings has a modern style too), Baloo 2 for headings, Andika for text and pronunciation. All under the Open Font License.
- Pictures: Microsoft Fluent Emoji (MIT license), plus nine I drew where the emoji was wrong for Laos or missing: the flag, a stove, That Luang, a Lao temple, a market stall, a kip note, a sugar bowl, an oil bottle and a table. They look the same on every phone.
- All pictures are in one file, and the app reads it once when it starts, so a picture is there the moment a card opens. If the file is not there within 0.3 seconds, the first screen shows anyway.
- **Vague pictures are never a question.** Words like "or", "very" and "total" show a picture on their card, but "Find the picture" skips them.
- Progress is kept in the browser on the phone. Safari and the Home Screen app keep separate copies, so start from the icon. Backups can move progress between them.
- Drive mode joins its clips into one long track, because an iPhone stops timers when the screen locks.

## Offline and updates

- **Every file is checked before it is kept.** The app compares each file with its fingerprint and saves it straight away. A cut-off download therefore carries on where it stopped, and an update fetches only what changed.
- **"Ready to use offline" means every file.** It shows only after all files have been read back from the phone's storage.
- **Only the Update button changes the version.** A new version is saved next to the old one. The old one keeps working, also after closing the app, until you tap Update. The button is hidden during lessons.
- **The app is saved before the clips**, so lessons open offline even when only part of the sound has arrived.
- **Progress is stored apart from the app's files.** Updating and "Download again" never touch it.
- **An open lesson is saved after every answer**, in the same record as your points. Finishing it adds the points and removes the saved copy in one step, so nothing can count twice.
- **Carrying on:** the app asks when it was closed in the middle of something. If you leave on purpose it doesn't ask, and the path says "Carry on". Lessons and quizzes wait as long as needed, practices for one day. The last 6 are kept.
- **Leaving a lesson no longer asks "are you sure"**, because nothing is lost.
- **Running out of hearts pauses a lesson** instead of ending it. You carry on once you have a heart again.
- **A saved lesson starts fresh if its words were changed** in the meantime, because its questions may no longer be right.
- **If a new version can't start**, the app offers a fresh copy and keeps your progress.
- **Sound:** iPhone asks for clips in pieces and Cloudflare Pages sends whole files, so the app cuts the pieces itself.
- **Storage:** the app asks the phone not to clear its files. iPhone decides by itself. Settings shows the answer under "Protected from cleanup".
- **Cloudflare:** the site runs as a Worker, which is what Cloudflare now sets up for new projects. A Worker has no box for the output folder, so `wrangler.jsonc` names it. Without that file Cloudflare published the source folder, and offline saving was off.

## Audio

- Voices: Keomany (woman) and Chanthavong (man) for Lao, Jenny (US English) for Drive mode. Lao is made 8% slower than normal, and the slow button plays it at 65%.
- Each clip is named after its text and voice, so only changed text gets a new clip. Old clips are removed once all new ones are ready.
- The script starts at full speed and drops to 20 clips a minute if Azure asks it to.
- `app/audio/manifest.json` lists the clips that exist. The app turns on an audio exercise only when its clip is listed.

## Fair questions

- Lao often drops small words such as "you", "is" and "to". A word that could be added to a sentence, or take another word's place, is never a spare tile or a wrong option for it. The lists are `similar`, `standIns` and `neverSpare` in `app/content/course.json`.
- Lao speakers often say a family word in place of "you" ("Have you eaten yet, older sister?"). A family word is only a spare tile where the sentence says "you", "I" or another person. The list is `people` in the same file.
- The same goes for spare English tiles: "come" is never next to "Can I go with you?", because "Can I come with you?" is right too. The list is `alsoEnglish`. Other forms of a word in the answer, such as "eaten" for "eat", are left out by themselves.
- "I" is only a spare tile where the sentence says "you", and the other way round. The same goes for "this" and "that".
- Where Lao allows two word orders ("today" first or last), both are accepted.
- Short phrases such as "good luck" are one tile, because they are learned as a whole.
- Pictures that could stand for two words, such as a fork for "eat" and "fork", never meet in one question.
- "I'm fine, thank you" in the very first lesson has no spare tile, because the lesson has too few words for a fair one.

## Corrections

- In the app, a fix to a sentence is used right away only if all its words are in the course. Otherwise it is kept as a note for the PC tool.
- A word you change or tick loses its Unverified tag. Tick a row only when a Lao speaker has agreed with it.
