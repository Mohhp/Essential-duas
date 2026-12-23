# Maintenance guide

For anyone who has to change, release or repair Al-Falah. Read `README.md` first for what the app does.

## 1. Set up

```bash
npm ci                                  # test tools only; the app itself has no build step
python3 -m http.server 8080             # then open http://localhost:8080/
```

Android needs Java 17 and the Android SDK (platform 35). Without them, the `tests` workflow builds the app on GitHub.

## 2. Where things are

| To change | Edit | Then check |
|---|---|---|
| A dua, its source or its grade | `index.html` (the cards) | `tests/unit/content.test.js` |
| Pashto text | `pashto.js` | `tests/unit/pashto.test.js`, TC-E03, TC-E05 |
| Screens and behaviour | `index.html`, `styles.css`, `app.js` | `npm run test:all` |
| Prayer-time methods | the list in `index.html`, `getPrayerCalcChoice()` in `app.js`, `ReminderModels.kt` and `PrayerTimeCalculator.kt` | TC-T01 to TC-T07, TC-N01 to TC-N03 |
| Android reminders | `android/app/src/main/java/.../reminders/` | TC-N01 to TC-N03, then a real phone |
| Offline behaviour | `sw.js` | TC-E11, TC-R05 to TC-R07 |
| The shape of saved data | `storage-schema.js` | `tests/unit/storage.test.js`, TC-R01 |

`app.min.js` and `styles.min.css` are old copies that nothing loads.

## 3. Rules that are easy to break

1. **Two implementations of prayer times.** The page uses adhan-js and Android uses adhan-java, whose built-in method lists differ. A method added to one must be added to the other. TC-T06 fails if the lists differ. TC-N01 fails if the times differ.
2. **Raise both version markers when a cached file changes.** Raise `CACHE_NAME` in `sw.js` and the `?v=` values in `index.html`. Without this, returning users keep the old files.
3. **Text from the user or a network service must pass through `escapeHtml()`** before it is put in the page (TC-E10).
4. **A new external service must be added to the Content Security Policy** in `index.html`, and to `privacy.html` if any user data is sent.
5. **Only a rounded position may leave the phone**, and only to look up the town name (TC-R04).
6. **Religious text is never edited from memory.** Check it against the named collection and record the reference in the card.

## 4. Changing the shape of saved data

Data is kept in `localStorage` on the user's phone, so a mistake cannot be corrected centrally.

1. Raise `SCHEMA_VERSION` in `storage-schema.js`.
2. Add a step to `MIGRATIONS` that turns the previous shape into the new one.
3. Update the rule for the key in `RULES`.
4. Add a test which starts from the old shape.

## 5. Tests

`npm test` runs the unit and static tests, `npm run test:e2e` runs the browser tests, and `./gradlew :app:testDebugUnitTest` in `android/` runs the Android tests. All three run on every push, together with `npm audit`, which fails if a package has a known high-severity vulnerability.

If adhan-js is upgraded, run `node scripts/native-parity-fixture.js` to rebuild the times used by TC-N01, and review the difference before committing it.

## 6. Release

**Web.** Merge to `main`. GitHub Pages publishes the site, and phones pick it up at their next visit with a connection.

**Android.** Raise `versionCode` and `versionName`, then run *Actions → Build Android AAB* (see `CLOUD_PLAYSTORE_UPLOAD.md`). Before giving the build to anyone, work through `QA_CHECKLIST.md` on a phone. Check in particular that a reminder arrives with the app closed, after a restart, and with battery saving on.

**Undoing a release.** Revert the merge commit on `main` and raise `CACHE_NAME` again. Do not lower it.

## 7. Outside services

| Service | Used for | If it stops working |
|---|---|---|
| AlQuran Cloud | Quran text and translations | Surahs already opened still work; others show an error |
| cdn.islamic.network, everyayah.com, verses.quran.com, archive.org | Recitation audio | No audio for that reciter; text is unaffected |
| OpenStreetMap Nominatim | Town name for a position | Prayer times still work; the name is missing (TC-R04) |
| GitHub Pages | Hosting | Installed copies continue to work offline |

## 8. Known limits

- Android reminders are planned from the last settings the page sent, so the app must be opened once after installing or updating.
- Some manufacturers stop background apps. If reminders do not arrive, allow background activity for Al-Falah in the phone's battery settings.
- iPhones run the web version, which cannot promise a reminder when it is closed.
- Above about 48.5° north, twilight does not end on some summer nights, so Fajr and Isha are estimates.
