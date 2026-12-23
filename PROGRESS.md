# Progress

Goal: a complete, working course for speaking Lao. Every box is ticked only after the thing was run and looked at.
Things that can't be done here (a real iPhone, a Lao speaker, your own icon files) are in `NEEDS_REVIEW.md`.

How to check: `npm test`, `npm run test:ui`, `npm run test:offline`, `npm run audit`, `npm run clips`.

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

- [ ] New word card
- [ ] Find the picture
- [ ] Choose the meaning, choose the Lao
- [ ] Which word do you hear, what are they saying
- [ ] Which tone, by ear and by spelling
- [ ] Match the pairs
- [ ] Fill in the blank
- [ ] Write in Lao, write in English
- [ ] Conversations
- [ ] Say it out loud
- [ ] Letters: read, find, hear

## 6. Screens

- [ ] Welcome and first start
- [ ] Learn: path, stops, lesson cards, locked stops, skip test
- [ ] Lesson end, quiz failed, out of hearts, carry on
- [ ] Streak, daily goal and hearts cards
- [ ] Review, with "Your misses" and Speaking
- [ ] Alphabet: consonants, vowels, tone marks, reading
- [ ] Tones
- [ ] Words, word card, suggest a fix
- [ ] Drive mode
- [ ] You: level, week, badges
- [ ] Settings: learning, sound, look, offline, fixes, backup, erase
- [ ] Install guide, update notice, page not found
- [ ] Dark colors, large text, small iPhone, sideways

## 7. Audits

Three in a row have to find nothing new.

- [ ] Audit log

| Audit | Date | Found | Result |
|---|---|---|---|
