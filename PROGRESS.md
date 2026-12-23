# Progress

Goal: a complete, working course for speaking Lao. Every box is ticked only after the thing was run and looked at.
Things that can't be done here (a real iPhone, a Lao speaker, your own icon files) are in `NEEDS_REVIEW.md`.

How to check: `npm test`, `npm run test:ui`, `npm run test:offline`, `npm run audit`, `npm run tour`, `npm run kinds`, `npm run clips`.

## 1. Broken or wrong

- [x] B1. Pictures that show the wrong thing: ice for sugar, a Japanese shrine for Vientiane, a Hindu temple for a Lao one, a baby bottle for "bottle". Look at every picture
- [x] B2. The guides are out of date: they still say the audio script never ran against Azure

## 2. The Lao

- [x] C1. Every word has script, pronunciation, English, tone and a dictionary source. 17 course words have only lessons or websites as a source
- [x] C2. Look for a second source for the 16 words that have one
- [x] C3. Compare all example sentences and conversation lines with real Lao text, and log the ones that can't be backed up
- [x] C4. Words that are taught but never used in a sentence or conversation
- [x] C5. A test that keeps all of this true
- [x] C6. Lessons ask you to speak only once. Now three times: two sentences and your line in the conversation
- [x] C7. A sentence could come up four times in one lesson, or twice in a row
- [x] C8. The first questions in a lesson offered words you had not seen yet
- [x] C9. "I can't speak now" had to be tapped every time. Now once per lesson

Found by reading and playing all lessons (audit 1):

- [x] E1. The same line was said out loud twice when it is both a sentence and a conversation line
- [x] E2. A practice asked the same question again, and one word was asked eight times over
- [x] E3. Listening questions offered words that differ only in tone, such as "not" and the question word. Those belong in the Tones section
- [x] E4. Spare tiles that could also be right, such as ເອົາ in "Water, please"
- [x] E5. A wrong reply in unit 12 used an odd phrase. It is now a sentence from the course
- [x] E6. "Write this in English" broke the Lao into one word per line
- [x] E7. A long conversation pushed the last answer off the screen
- [x] E8. Two lesson names on the path stuck out of the screen on a small iPhone
- [x] E9. One in five questions did not fit on a small iPhone without scrolling. Now one in 25
- [x] E10. With "Reduce motion" on, the top bar flickered at the end of a lesson
- [x] E11. Very short words such as ດີ were narrow to tap
- [x] E12. Check all 2,148 sound clips for silence, distortion and wrong length
- [x] E13. The first screen of the installed app showed "falsefalsefalse" under the greeting
- [x] E14. One word in the tone table (ຂອບ) did nothing when tapped, because it is only half of a word. It is now ຖືກ
- [x] E15. Reading practice showed long words too large, so they ran off the screen
- [x] E16. In reading practice the wrong answers were often much shorter, which gave the answer away
- [x] E17. After a tone question some words had no pronunciation in the answer
- [x] E18. The recording button looked the same while recording. It now shows a stop sign
- [x] E19. A right answer in letter and reading practice did not say what the word means
- [x] E20. With the phone on its side the answer covered the exercise. It now sits next to it
- [x] E21. Small things: names on the path touching the edge, the widest vowel, letter names broken over two lines, "How does it taste?:", an "Unverified" filter with nothing in it, sources missing from the credits
- [x] E22. Dark colors: the music notes, the person, the speaking head and the new moon could not be seen
- [x] E23. Zoomed iPhone: the week row stuck out of its card, the search box was wider than the list and the Tone marks page was a little too wide
- [x] E24. The yellow hand could hardly be seen on its gold badge
- [x] E25. The very first lesson offered two words that are only taught in lesson 4. Now only taught words are offered, and a test checks every lesson
- [x] E26. Seven sentences were marked wrong when the time, the place or "Auntie" came last, which is just as good. Both are accepted now
- [x] E27. A raised finger stood for "twenty" and a bar chart for "thousand". They now have number tiles like the other numbers. "Take" had clapping hands and now has shopping bags
- [x] E28. In a question with a word missing at the end, the question mark sat on the empty line
- [x] E29. In "Find the picture" two pictures could both be right, such as a fork and a plate with a fork, or coffee and tea. 42 groups of lookalikes are now kept apart
- [x] E30. In the first lesson "Find the picture" has only three pictures, and the third one sat alone on the left. It is now in the middle
- [x] E31. In a grammar tip a full stop could land alone at the start of a line, after a Lao word. Punctuation now stays with its word, and a short phrase such as ສາມສິບຫ້າ (35) is no longer split over two lines
- [x] E32. The "That page isn't here" page stayed bright on a phone set to dark
- [x] E33. With large text, Xang next to the lesson that is up next was cut in half by the edge of the screen. Xang now gets smaller to fit
- [x] E34. With large text, the switches in Settings touched each other. They now have space between them
- [x] E35. In the dark, the locked "Having fun" stop on the path looked empty: its black music notes were on a dark circle. They are light now
- [x] E36. The table "Which tone will it be?" ran off the right side of every iPhone, and nothing said to swipe. It is turned on its side now and fits every screen
- [x] E37. The vowel ເ◌າະ poked out of its square on small iPhones, and its sound sat lower than the others
- [x] E38. In Settings, "See and export" touched the line above it
- [x] E39. In Reading, the Practice buttons sat higher than their headings
- [x] E40. After practicing vowels or reading, the end screen talked about letters and dots that reading does not have. Each practice now has its own words
- [x] E41. Searching Words for "rice" showed "price" above "sticky rice". Whole words now come first
- [x] E42. The streak message that opens by itself had no button to close it, and it said "a streak freeze" when two were used
- [x] E43. The audit did not look at screens that are rarely seen (streak news, the end of every practice, the Drive player, the fix form, search, download notices, updates, the Home Screen guide). `npm run rare` now checks 51 of them, and it is part of every full audit
- [x] E44. With large text, the play button of Drive mode was squashed into an egg shape
- [x] E45. With large text, the word list broke the pronunciation into ragged pieces next to the word, and the search hint was cut off
- [x] E46. Some spare tiles and blank options also made a right sentence, but were marked wrong: "Can I go with you?" with a spare "you", "How much is this?" with a spare "price", "Coffee or tea?" with "drink". Fixed for every sentence, and a list of these words written by hand is now part of the tests
- [x] E47. More spare tiles that also made a right sentence: "Have you eaten yet?" with "older sister" (in Lao, a family word can mean "you"), "Glad to meet you too" with "know", and English ones such as "Can I go with you?" with "come" or "Please have a seat" with "take". Fixed in both directions for every sentence, and written by hand into the tests
- [x] E48. A vowel that hangs under a letter touched the pronunciation below it, worst in ຫຼຸດ ("lower"). There is more room now, and every screen test measures the drawn letters of every Lao word
- [x] E49. With large text, the end of a very long answer was hidden behind the "Got it" button until you scrolled. The panel can grow taller now
- [x] E50. With large text, after recording a long sentence, the buttons to rate yourself were cut off at the bottom. The app now moves them into sight, and a test checks it
- [x] E51. Pictures popped in a moment after the card (0.12 seconds with a slow processor), because the phone read the whole picture file again for every card. The app reads it once now, and pictures are there in the first frame

## 3. Tools for the audits

- [x] D1. An audit that plays every lesson at iPhone size with the real clips and looks for wrong answers, repeats, dead buttons and layout problems, and writes down every question for reading

## 4. Units and lessons (words, sentences, answers, sound and look checked)


### Unit 1. Greetings

- [x] 1-1 Hello! (5 words, 3 sentences, 1 conversation)
- [x] 1-2 Yes, no, good (4 words, 4 sentences, 1 conversation)
- [x] 1-3 Good manners (4 words, 3 sentences, 2 conversations)
- [x] 1-4 Goodbye (5 words, 5 sentences, 1 conversation)
- [x] 1-5 Nice to meet you (7 words, 4 sentences, 1 conversation)
- [x] 1-q Unit quiz
- [x] Grammar tips

### Unit 2. About Me

- [x] 2-1 My name is… (3 words, 3 sentences, 1 conversation)
- [x] 2-2 Where are you from? (6 words, 4 sentences, 1 conversation)
- [x] 2-3 People and places (5 words, 5 sentences, 1 conversation)
- [x] 2-4 Age and work (5 words, 4 sentences, 1 conversation)
- [x] 2-5 School and language (7 words, 5 sentences, 1 conversation)
- [x] 2-q Unit quiz
- [x] Grammar tips

### Unit 3. Family

- [x] 3-1 Mom and Dad (5 words, 4 sentences, 1 conversation)
- [x] 3-2 Brothers and sisters (5 words, 3 sentences, 1 conversation)
- [x] 3-3 Talking to elders (6 words, 6 sentences, 1 conversation)
- [x] 3-4 Husband, wife, kids (6 words, 4 sentences, 1 conversation)
- [x] 3-5 People I love (4 words, 4 sentences, 1 conversation)
- [x] 3-q Unit quiz
- [x] Grammar tips

### Unit 4. Numbers and Money

- [x] 4-1 One to five (6 words, 3 sentences, 1 conversation)
- [x] 4-2 Six to ten (5 words, 4 sentences, 1 conversation)
- [x] 4-3 Big numbers (5 words, 7 sentences, 1 conversation)
- [x] 4-4 How much is it? (5 words, 4 sentences, 1 conversation)
- [x] 4-5 Buying and bargaining (6 words, 5 sentences, 1 conversation)
- [x] 4-q Unit quiz
- [x] Grammar tips

### Unit 5. Food and Drink

- [x] 5-1 Rice and water (5 words, 3 sentences, 1 conversation)
- [x] 5-2 Meat, fish, vegetables (6 words, 4 sentences, 1 conversation)
- [x] 5-3 Hungry or full? (4 words, 4 sentences, 1 conversation)
- [x] 5-4 How does it taste? (6 words, 5 sentences, 1 conversation)
- [x] 5-5 Favorite dishes (5 words, 4 sentences, 1 conversation)
- [x] 5-q Unit quiz
- [x] Grammar tips

### Unit 6. Kitchen

- [x] 6-1 On the counter (6 words, 4 sentences, 1 conversation)
- [x] 6-2 Hot! Careful! (5 words, 5 sentences, 1 conversation)
- [x] 6-3 Add some flavor (6 words, 4 sentences, 1 conversation)
- [x] 6-4 Shopping list (4 words, 3 sentences, 1 conversation)
- [x] 6-5 Let's cook (6 words, 6 sentences, 1 conversation)
- [x] 6-q Unit quiz
- [x] Grammar tips

### Unit 7. Taking Orders

- [x] 7-1 Welcome, have a seat (5 words, 5 sentences, 1 conversation)
- [x] 7-2 How many? (7 words, 5 sentences, 2 conversations)
- [x] 7-3 Anything else? (5 words, 4 sentences, 1 conversation)
- [x] 7-4 For here or to go? (4 words, 3 sentences, 1 conversation)
- [x] 7-5 The bill (4 words, 4 sentences, 2 conversations)
- [x] 7-q Unit quiz
- [x] Grammar tips

### Unit 8. Time and Days

- [x] 8-1 Today and tomorrow (5 words, 4 sentences, 1 conversation)
- [x] 8-2 Monday to Thursday (5 words, 4 sentences, 1 conversation)
- [x] 8-3 Weekend and weeks (5 words, 3 sentences, 1 conversation)
- [x] 8-4 What time is it? (5 words, 4 sentences, 1 conversation)
- [x] 8-5 Morning to night (6 words, 5 sentences, 1 conversation)
- [x] 8-q Unit quiz
- [x] Grammar tips

### Unit 9. Home and Daily Life

- [x] 9-1 Around the house (6 words, 3 sentences, 1 conversation)
- [x] 9-2 Morning routine (5 words, 4 sentences, 1 conversation)
- [x] 9-3 Chores (5 words, 4 sentences, 1 conversation)
- [x] 9-4 Open, close, watch (5 words, 4 sentences, 1 conversation)
- [x] 9-5 A quiet evening (5 words, 4 sentences, 1 conversation)
- [x] 9-q Unit quiz
- [x] Grammar tips

### Unit 10. Getting Around

- [x] 10-1 Left, right, straight (5 words, 5 sentences, 1 conversation)
- [x] 10-2 Near or far? (5 words, 4 sentences, 1 conversation)
- [x] 10-3 Around town (6 words, 4 sentences, 1 conversation)
- [x] 10-4 How will you go? (7 words, 4 sentences, 1 conversation)
- [x] 10-5 Tickets and streets (4 words, 4 sentences, 1 conversation)
- [x] 10-q Unit quiz
- [x] Grammar tips

### Unit 11. Feelings and Small Talk

- [x] 11-1 How do you feel? (6 words, 6 sentences, 1 conversation)
- [x] 11-2 Not feeling well (5 words, 4 sentences, 1 conversation)
- [x] 11-3 Weather (5 words, 5 sentences, 1 conversation)
- [x] 11-4 Having fun (6 words, 6 sentences, 1 conversation)
- [x] 11-5 Say something nice (5 words, 4 sentences, 1 conversation)
- [x] 11-q Unit quiz
- [x] Grammar tips

### Unit 12. Real Conversations

- [x] 12-1 At the market (5 words, 4 sentences, 1 conversation)
- [x] 12-2 At the restaurant (4 words, 3 sentences, 1 conversation)
- [x] 12-3 Meeting the family (6 words, 3 sentences, 1 conversation)
- [x] 12-4 Lost in town (4 words, 3 sentences, 1 conversation)
- [x] 12-5 Making plans (3 words, 3 sentences, 1 conversation)
- [x] 12-q Unit quiz
- [x] Grammar tips

## 5. Exercises

- [x] New word card
- [x] Find the picture
- [x] Choose the meaning, choose the Lao
- [x] Which word do you hear, what are they saying
- [x] Which tone, by ear and by spelling
- [x] Match the pairs
- [x] Fill in the blank
- [x] Write in Lao, write in English
- [x] Conversations
- [x] Say it out loud
- [x] Letters: read, find, hear

## 6. Screens

- [x] Welcome and first start
- [x] Learn: path, stops, lesson cards, locked stops, skip test
- [x] Lesson end, quiz failed, out of hearts, carry on
- [x] Streak, daily goal and hearts cards
- [x] Review, with "Your misses" and Speaking
- [x] Alphabet: consonants, vowels, tone marks, reading
- [x] Tones
- [x] Words, word card, suggest a fix
- [x] Drive mode
- [x] You: level, week, badges
- [x] Settings: learning, sound, look, offline, fixes, backup, erase
- [x] Install guide, update notice, page not found
- [x] Dark colors, large text, small iPhone, sideways

## 7. Audits

Three in a row have to find nothing new.

- [ ] Audit log (stopped at 2 clean audits in a row, at the owner's request)

| Audit | Date | Found | Result |
|---|---|---|---|
| 1 | 2026-12-23 | 24 problems (E1 to E24) in all 72 lessons and quizzes, every word and sentence in every kind of exercise, 24 kinds of exercises right and wrong, and every button on every screen | All fixed |
| 2 | 2026-12-23 | iPhone SE, light. Automatic checks: nothing. Reading all 72 lessons and quizzes: 5 problems (E25 to E29) | All fixed |
| 3 | 2026-12-23 | iPhone 14, dark. Automatic checks: nothing. All 72 lessons and quizzes read, all pictures looked at: no wrong answers or repeats, 3 small layout problems (E30 to E32) | All fixed |
| 4 | 2026-12-23 | Large text, light. All 72 lessons and quizzes read, all pictures looked at: no wrong answers or repeats, 2 small layout problems (E33, E34) | All fixed |
| 5 | 2026-12-23 | Largest iPhone, dark. All 72 lessons and quizzes read, all pictures looked at: no wrong answers or repeats, 2 problems with how things look (E35, E36) | All fixed |
| 6 | 2026-12-23 | iPhone SE, dark, pages looked at in full size, and 51 rare screens for the first time. All 72 lessons and quizzes read: no wrong answers or repeats, 8 small problems (E37 to E42, E44, E45) | All fixed |
| 7 | 2026-12-23 | iPhone 14, light. All 72 lessons and quizzes read, all pictures and rare screens looked at: nothing wrong in the layout, 1 problem with fairness (E46) | Fixed |
| 8 | 2026-12-23 | Largest iPhone, light. All 72 lessons and quizzes read, all pictures and rare screens looked at | Nothing (1 in a row) |
| 9 | 2026-12-23 | Large text, dark. Automatic checks: nothing. All 72 lessons and quizzes read: no wrong answers or repeats, 1 problem with fairness (E47). All pictures looked at: 3 small layout problems (E48 to E50) | All fixed, so the count starts again |
| 10 | 2026-12-23 | iPhone 14, dark. Automatic checks: nothing. All 72 lessons and quizzes read, all pictures and rare screens looked at: no wrong answers, repeats or layout problems, 1 thing that was slow (E51) | Fixed, so the count starts again |
| 11 | 2026-12-23 | iPhone SE, light. Automatic checks: nothing. All 72 lessons and quizzes read, all pictures looked at | Nothing new (1 in a row) |
| 12 | 2026-12-23 | Large text, light. Automatic checks: nothing. All 72 lessons and quizzes read, all pictures looked at | Nothing new (2 in a row) |
| 13 | 2026-12-23 | Largest iPhone, dark. Automatic checks: nothing. The pictures were not looked at | Stopped here because the owner asked to finish. 2 clean audits in a row, not 3 |
