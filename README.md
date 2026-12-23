# Al-Falah — فلاح

> 63 essential Islamic duas from the Quran and Sunnah, with tasbeeh counter, prayer times, Qibla compass, bookmarks, daily routines, memorization tools, audio recitation, and full scholarly authentication.

**Live app:** [mohhp.github.io/Essential-duas](https://mohhp.github.io/Essential-duas/)

**Changing or releasing the app:** see the [maintenance guide](docs/MAINTENANCE.md).

---

## Project Status

### ✅ Completed Features

| Feature | Notes |
|---|---|
| **63 Authenticated Duas** | Full Arabic text, English transliteration & translation, Hadith source with grade (Sahih / Quranic / Jayyid), virtue commentary |
| **Categories** | Morning & Evening Adhkar, Protection & Healing, Meals, Travel, Home/Masjid, Sleep, Forgiveness, Gratitude, Ramadan & Fasting, Evil Eye & Envy |
| **Search** | Real-time search across duas from the Duas tab |
| **Bookmarks** | Favourite duas saved to localStorage; accessible from the Bookmarks panel |
| **Tasbeeh Counter** | Digital counter with preset dhikr phrases (SubhanAllah, Alhamdulillah, Allahu Akbar, etc.), haptic feedback, and configurable targets |
| **Prayer Times** | GPS-based times using the [Adhan](https://github.com/batoulapps/adhan-js) library; 12 calculation methods and both Asr rules; countdown to next prayer; exact reminders in the Android app |
| **Qibla Compass** | Device-orientation compass showing Kaaba direction |
| **Daily Routine** | Morning (Sabah) and Evening (Masa) adhkar panels with progress tracking |
| **Dua of the Day** | Deterministic daily dua shown in the Routine panel |
| **Streak Tracker** | Consecutive-day streak for daily routine completion |
| **Spaced Repetition (SR)** | SM-2-style memorization system; "due" count badge on the Memorize button; review badges on cards |
| **Audio Recitation** | Recorded recitation for selected duas (`audio/duas/`) |
| **Multi-language** | English ↔ Pashto toggle; Arabic text always displayed |
| **Dark / Light Theme** | Full CSS variable theming; persisted to localStorage |
| **Adjustable Arabic Font Size** | Font-scale control in toolbar |
| **Share as Image** | html2canvas (bundled locally, SRI-pinned) card-to-PNG sharing via Web Share API |
| **Offline PWA** | Service worker + Web App Manifest; installable on Android/iOS/desktop |
| **Privacy First** | No account, no ads, no tracking; all data stored locally |
| **Google Play Store listing** | `STORE_LISTING.md` ready; screenshots captured |

---

## Testing

| Suite | Command | What it covers |
|---|---|---|
| Unit / static (56 tests) | `npm test` | Content integrity (63 duas, ids, grades), Pashto completeness and orthography, security (CSP, SRI, escaping, precache, location privacy), prayer-time accuracy against published timetables and a second library, spaced-repetition rules, saved-data validation, Android package contents |
| End-to-end (39 tests) | `npm run test:e2e` | Real app in a mobile Chromium: English and Pashto screens, RTL swipe, language round-trip, prayer times, Qibla, daily hadith, streak, text size, tasbeeh, bookmarks, share image, XSS, offline, fault injection (damaged data, full storage, failed services, lost cache, updates), WCAG 2.2 A/AA checks |
| Android reminders (3 tests) | `cd android && ./gradlew :app:testDebugUnitTest` | Alarm times match the web app for all 12 methods and both Asr rules, the next alarm follows the user's choice, older saved settings still work |

All suites run on every push via GitHub Actions (`.github/workflows/tests.yml`).
Locally, `CHROME_PATH=/path/to/chrome npm run test:e2e` uses an installed Chrome instead of downloading one.

---

## Pashto Quran Audio (Production Workflow)

### Current Status

- Local surah coverage: **114/114**
- Canonical mapping: `audio/pashto_audit/pashto_soundcloud_mapping_114.json`
- Resilient sync mode: per-track download loop (prevents playlist-wide stalls)

### One-Command Sync

```bash
npm run sync:pashto-soundcloud:per-track
```

### What The Sync Produces

- Raw playlist downloads: `audio/quran-pashto-soundcloud-raw/`
- Normalized deliverables (`001.mp3` ... `114.mp3`): `audio/quran-pashto-soundcloud-normalized/`
- Playlist metadata snapshot: `audio/pashto_audit/soundcloud_playlist_full.json`
- Final mapping used by app logic: `audio/pashto_audit/pashto_soundcloud_mapping_114.json`
- Per-track failures (if any): `audio/pashto_audit/soundcloud_per_track_failures_20260305.tsv`

### Why Per-Track Mode

The SoundCloud set can occasionally stall on a single HLS fragment. Per-track mode isolates failures so one broken item does not block all remaining surahs.

### Hosting Recommendation

- Do **not** commit generated audio binaries to git.
- Publish only normalized files from `audio/quran-pashto-soundcloud-normalized/` to object storage + CDN.
- Keep raw files only for local recovery/audit.
- Suggested setup: Cloudflare R2 + CDN fronting for low-cost global delivery.

### Pre-Release Checklist

1. Run per-track sync and ensure `Failures logged: 0`.
2. Confirm mapping reports `Downloaded: 114`.
3. Upload normalized files to CDN bucket.
4. Verify URL accessibility for a sample set (`001`, `050`, `114`).
5. Ship mapping update and app release together.

---

### Possible next steps

- [ ] Review of the Pashto text by a second fluent reader and of the religious content by a scholar
- [ ] Google Play release
- [ ] iOS app with native reminders
- [ ] More languages (Dari, Urdu)

---

## Tech Stack

| Layer | Technology |
|---|---|
| App shell | HTML, CSS and JavaScript with no framework or build step |
| Fonts | System fonts; none are downloaded |
| Prayer times | [Adhan 4.4.3](https://github.com/batoulapps/adhan-js) (bundled in `vendor/`) |
| Image export | [html2canvas 1.4.1](https://html2canvas.hertzen.com/) (bundled in `vendor/`) |
| Pashto translations | `pashto.js` (companion script) |
| Service worker | `sw.js` (versioned cache; saved copy used when offline) |
| Manifest | `manifest.json` (PWA) |
| Android app | Kotlin shell in `android/` with exact alarms ([details](ANDROID_NATIVE_REMINDERS.md)) |

---

## File Structure

```
Essential-duas/
├── index.html          # Page structure and the 63 duas
├── app.js              # Application code
├── storage-schema.js   # Checks and upgrades saved data
├── app.min.js          # Old minified copy (not loaded or cached; app.js is served)
├── styles.css          # Styles
├── styles.min.css      # Old minified copy (not loaded or cached)
├── pashto.js           # Pashto translation data and language-toggle logic
├── pashto-translation-player.js # Quran panel translation/audio bridge
├── sw.js               # Service worker (offline caching)
├── manifest.json       # Web App Manifest (PWA install metadata)
├── offline.html        # Offline fallback page
├── privacy.html        # Privacy policy page
├── AUDIO_COVERAGE.md   # Dua + Pashto Quran audio coverage report
├── android/            # Native Android app
├── docs/               # Maintenance guide
├── tests/              # Unit, browser and prayer-time tests
├── vendor/             # Bundled libraries
├── audio/
│   ├── duas/           # Dua audio assets
│   ├── quran-pashto-soundcloud-raw/        # Generated raw SoundCloud tracks (gitignored)
│   ├── quran-pashto-soundcloud-normalized/ # Generated normalized surah mp3s (gitignored)
│   └── pashto_audit/   # Mapping, source metadata, and verification artifacts
├── scripts/            # Sync and audit utilities
├── favicon.svg         # SVG favicon
├── icon-*.png          # PWA icons (48 -> 512 px)
├── *.png               # Store screenshots
├── STORE_LISTING.md    # Google Play Store copy
└── .well-known/        # assetlinks.json for TWA verification
```

---

## Author

Built by **Engineer Mohammad Falah (فلاح)**.  
May Allah accept our duas and grant us all Jannah. Ameen. 🤲
