# Progress

Everything in the request is built. See `MORNING.md` for how to use it.

## Units (played start to finish in the real app, with and without sound)

- [x] 1. Greetings
- [x] 2. About Me
- [x] 3. Family
- [x] 4. Numbers and Money
- [x] 5. Food and Drink
- [x] 6. Kitchen
- [x] 7. Taking Orders
- [x] 8. Time and Days
- [x] 9. Home and Daily Life
- [x] 10. Getting Around
- [x] 11. Feelings and Small Talk
- [x] 12. Real Conversations

## Also done

- [x] Alphabet, Tones, Review, Words, Profile, Settings, Drive mode
- [x] Offline support, backup, Home Screen icon and name
- [x] Audio script, tested against a stand-in server only
- [x] Review sheets, corrections from paper and from the phone, unverified list
- [x] Automated tests and screenshots at iPhone size

## Next

- [ ] Add the real icons, and redraw Xang from `icon.svg`
- [ ] Run the audio script on the Windows PC
- [ ] Try it on a real iPhone
- [ ] Have a Lao speaker check the review sheets
- [ ] Read the Freelang notice and decide whether to use the list as a third source

## Pick up here

Run `npm test` and `npm run test:ui`. Both should pass before and after any change. Edit course files in `app/content/`, then run `python tools/build.py`.
