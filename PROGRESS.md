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
- [x] Whole app saved on the phone, with progress, resume, "Ready to use offline", an Update button and an Offline panel in Settings
- [x] Guide for adding it to the Home Screen, and a check of the notch and home bar
- [x] Offline, update and cut-off download tests in Chromium and WebKit
- [x] Online through Cloudflare, built from GitHub after every push, with a check for keys
- [x] Autosave: a lesson that is cut off carries on at the same question

## Next

- [ ] Add the real icons, and redraw Xang from `icon.svg`
- [x] Run the audio script on the Windows PC: all 2,148 clips are made and online
- [ ] Try it on a real iPhone
- [ ] Have a Lao speaker check the review sheets
- [x] Read the Freelang notice (decision: not used, see `DECISIONS.md`)

## Pick up here

Run `npm test`, `npm run test:ui` and `npm run test:offline`. All should pass before and after any change. Edit course files in `app/content/`, then commit and push: Cloudflare builds and publishes the app.
