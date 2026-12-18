# readmusic

A personal web app for learning to read music: a note on a staff, named with letters or a piano, with
spaced repetition. Plain HTML, CSS and JavaScript (ES modules), no build step. Built 2026-12-17 on
learnthai's patterns (`../learnthai`: its CLAUDE.md, sw.js, hooks, FSRS scheduler, themes and backup
design), as a much smaller app. Served locally with `python3 -m http.server 8766` (learnthai uses 8765); GitHub Pages deploys `master`
(https://wjsrobertson.github.io/music/), as learnthai's.
Meant mostly for an iPhone (installed to the home screen, or in Safari) and Firefox on Linux.

## Read first

- **docs/implementation-notes.md:** what's been built and why. Add to it with every change.
- **docs/style-guide.md:** sizes, positions, type and colour, and the checklist before calling UI done.

## Layout

- `index.html`: every page's markup and the dialogs. Sections are the tab bar (Home, Notes, Rhythm, Read,
  Settings); a section's pages are the switch at the top (Learn | Practise), as learnthai's.
  A page is `#page-<section>-<page>`. Home (`js/home.js`) is all of Progress (Try next, the week, each
  section's cards in detail, folding); the app opens there.
- `js/app.js`: sections, pages, Settings, backups, updates. `js/practice.js`: the practice loop, for any deck; `js/decks.js`: the decks (how cards are drawn, asked,
  answered and heard). A section's deck combines parts: Notes is note names, `js/keys.js` and
  `js/intervals.js`; Rhythm is lengths and `js/symbols.js`. `js/read.js`: Read (sight-reading; no cards).
- `js/notes.js`: notes, clefs, sets, card keys. `js/staff.js`: Notes' staff as SVG. `js/score.js`:
  real notation (keys, accidentals, chords, beams, marks), for the newer sections. `js/rhythm.js`: note
  lengths, Rhythm's cards, rhythms on a one-line staff. `js/glyphs.js`: clefs, notes, rests, flags
  (written by `tools/extract_glyphs.py`; don't edit by hand).
  `js/srs.js`: FSRS. `js/store.js`: localStorage. `js/backup.js`: export, load and merge.
  `js/audio.js`: notes played with Web Audio (no recordings).
- `styles.css`: one file, with the theme tokens on `:root`.

## Working here

- Remote: `origin` (git@github.com:wjsrobertson/music.git, since 2026-12-18); work on `master`. Commit each finished change as you go (unless told
  otherwise at the time); push only when asked.
- **Check before suggesting:** confirm in the code (and the app, headless) that a feature isn't already
  built and that an issue still happens.
- No installs (`sudo`, `npm`/`pip install`, `apt`) without asking each time. `fontTools` for
  `tools/extract_glyphs.py` is in learnthai's `aligner` conda env: `~/miniconda3/envs/aligner/bin/python`.
- Reusable dev tools go in `tools/`, never a session scratchpad.
- Phones are 390–430 wide; 320 and 375 aren't supported. Test heights 664 (Safari with its bars),
  763 (installed) and 844.
- Colours come from the theme tokens on `:root` in styles.css (Dark, Charcoal, Light); never hard-code one.
- Comments say why, with the date and whose call it was where there was one.
- **Where a close returns to:** every way out of a dialog (✕, Done, Escape, the backdrop) must land
  where it was opened from. Test each headless.

## Saved progress and backups: a hard requirement

Carried over from learnthai (the user's call there, 2026-12-03): backups must be "forward and
backwards compatible for any changes we make". The design is in `js/backup.js`'s header.

- **Backward:** a backup from any version loads into every later one, losing nothing it has a place for.
- **Forward:** a newer version's file loads into an older one; what it doesn't understand is kept
  (`store.held`) and exported again, never dropped.
- **Card keys** are `clef:note` (`treble:E4`), `rhythm:<id>` (`rhythm:dotted-half`), `keys:<id>`,
  `intervals:E4-G4` and `symbols:<id>`, from musical facts, so they shouldn't change. If one
  ever does, or a card is removed, add it to `KEY_MOVES` in `js/notes.js` (new key, or `null`).
- **The store's shape:** a change gets a migration in `js/store.js` (`MIGRATIONS`, run once per
  browser). A change to a backup section bumps its `v` in `SECTIONS`, adds an `UPGRADERS` step, and
  freezes a new golden file: `node tools/check.mjs --write-current`. Released upgraders and golden
  files (`tools/fixtures/backups/`) are never edited or removed.

## Checks

- `node tools/check.mjs`: notes, the scheduler and every golden backup file. The pre-commit hook runs it.
- `python3 -u tools/phone_shots.py ~/snap/chromium/common/readmusic-shots [label] --themes=dark,light`
  (`--url=` for another address, such as a subfolder or the live site):
  plays a round headless (snap Chromium) at 390×664, 390×844 and desktop, screenshots each page, and
  reports overflow and script errors. Needs the server on 8766. The app exposes its state to it only
  with `?test` in the URL.

## Other parts

- **Offline:** `sw.js` caches the files in its `SHELL` list; add new files there and bump `SHELL_CACHE`.
- **Version:** `version.js`'s `APP_VERSION` is MAJOR.MINOR.N; N goes up by one with every commit
  (`tools/hooks/pre-commit`, which also writes `version.json`, the file the service worker's update
  check reads; `commit-msg` adds a `Version:` trailer; `pre-push` refuses a mismatched `version.json`).
  Change MAJOR.MINOR by hand; leave N. On a fresh clone: `git config core.hooksPath tools/hooks`.
  Never commit with `--no-verify`.
