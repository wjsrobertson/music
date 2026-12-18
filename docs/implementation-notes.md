# Implementation notes

What's been built and why, a section per change. Newest last.

## 2026-12-17: the first version, from learnthai's template

The user asked how long it takes to get good at reading music, then asked to use `../learnthai` as
the template for readmusic. Rather than copy learnthai's 1.2 MB `app.js`, this is a small app built
on its patterns:

- **Taken from learnthai:** plain files with no build step; the PWA shell (`sw.js`, `version.json`
  with each file's hash, the update bar); the commit hooks (version N per commit, `Version:` trailer,
  pre-push check) and `tools/version_manifest.mjs` unchanged; FSRS with learnthai's changes (the 4 am
  study day, same-day repeats never lengthening a gap, Hard capped at 1.2× the last gap); the
  Dark, Charcoal and Light theme tokens and their contrast rules; the backup requirement (versioned
  sections, merge on load, sections from a newer version held and exported again, golden files);
  the headless screenshot tool's CDP client.
- **New here:**
  - **The staff is SVG**, drawn by `js/staff.js`. The clefs are outlines from Noto Music (OFL),
    pulled out by `tools/extract_glyphs.py`, so they look and sit the same on every device whatever
    fonts it has. Noto Music's staff space is 250 units and its clefs' origin is the bottom line
    (checked by eye: the G clef's curl on G4, the F clef's dots either side of F3).
  - **Cards are notes on a clef**, keyed `treble:E4`. The same pitch on two clefs is two cards.
  - **Sets** (`js/notes.js`): treble lines, spaces, below and above the staff, then the same for the
    bass. Treble lines and spaces are on at first.
  - **Grading by speed:** wrong is Again, right within Settings' time (3 s at first) is Good, slower
    is Hard. No Easy. Fluent reading means knowing a note at a glance, so a slow right answer comes
    back sooner.
  - **A new note** is shown with its name and where it sits, and is asked a few cards later.
    New notes a day: 5 at first (Settings). "Learn more notes today" adds another day's worth.
  - **A miss** shows the answer on the staff and needs the right letter to go on, then comes back
    3 cards later in the round (and 10 minutes later by the schedule).
  - **Answer with letters** (C to B) **or a piano** (one octave, unlabelled). The piano doesn't test
    the octave, and its black keys aren't answers yet: there are no sharps or flats in the sets.
    A to G on a keyboard answer too.
  - **Sound** is made with Web Audio (`js/audio.js`): a few decaying partials, so nothing to
    download. The iPhone's silent switch mutes it (said in Settings).
  - **Progress:** today, days in a row, solid notes (stability 21 days or more), the last two weeks,
    and every note's state and usual answer time. Tap a note to hear it.
  - **Learn:** the staff, both clefs with their mnemonics, ledger lines and middle C, landmark notes,
    and how practice works. Sections start closed, as learnthai's Learn pages do. Tap a staff to hear it.
- **Checked:** `node tools/check.mjs` (notes, FSRS cases, the v1 golden backup, held sections,
  order-free merging). `tools/phone_shots.py` played a full round in Dark, Light and Charcoal at
  390×664, 390×844 and 1200×800: no overflow, no script errors, the piano clear of the tab bar at 664.

### Ideas not built yet

- Note-reading on the grand staff (both clefs at once), and alto/tenor clefs.
- Sharps, flats and key signatures; then the piano's black keys become answers.
- Octave-exact answers on a wider keyboard (needs a scrolling or two-row keyboard to keep 44 px keys).
- Intervals (step or skip, read by shape) and landmark-based drills.
- Rhythm reading: clap or tap along to a bar.
- Hearing the note and finding it on the staff (the reverse direction).
- Sync between devices (learnthai's QR key and Nostr design).

## 2026-12-17: Notes as a section, its pages in a switch at the top

The user's call: "let's make that into a section in the app - Learn/Practise/Progress will be in a
submenu at the top, like learnthai".

- **The tab bar holds sections:** Notes and Settings for now, spread evenly (200 each at most), with
  room for more (rhythm, intervals).
- **A section's pages are a switch at the top** (`.section-bar` › `.page-switch`), in place of the
  title bar, as learnthai's (its `.page-switch`, 2026-12-16): on a phone across the screen in the tab
  bar's shade, 53 tall, each page an icon over its name, the page shown in the accent; pinned, and
  drawn up under the status bar. Wider than 600, a centred switch of icon-and-name buttons, 38 tall.
  Notes' order is Learn | Practise | Progress, as the user wrote it; Practise is where it opens.
  Settings has its title there instead, the same height, so nothing moves between sections.
- **Each section comes back to the page it was last on** (learnthai's rule), kept in the store's
  `nav`, which is this device's own and isn't in backups. The app opens on the last section.
- `tools/phone_shots.py` checks that Notes comes back to Progress after Settings.

## 2026-12-17: Rhythm, a section for note lengths (and why notes are joined)

The user's request: "we need to add note length to this somewhere, whether a new section or existing.
Also, why are some notes joined together - cover that too pls".

- **A section of its own**, Rhythm, beside Notes: a note's length is a different skill from its name,
  and the tab bar had room. Learn | Practise | Progress, as Notes. It opens on Learn the first time
  (Notes opens on Practise): lengths need explaining before they're asked.
- **Learn** (index.html, `#page-rhythm-learn`): beats and the time signature; the five lengths with
  their American and British names (a table); rests; dots; **why some notes are joined: beams**
  (the same bar flagged and beamed, five one-beat groups with their counts, beaming in fours but not
  across the middle of a 4/4 bar, songbooks' flags per syllable); and **ties and slurs**, the other
  lines that join notes. Every example can be heard (tap it).
- **Practise:** a note, rest or group; the answer is how many beats it lasts in 4/4, from
  ¼ ½ ¾ 1 1½ 2 3 4 (two rows of four). Sets: Notes (on at first), Rests, Dotted notes, Beamed groups,
  Tied notes. Beamed groups are mostly one beat on purpose: that a beamed group is a beat is the lesson.
  Keys: 1 to 4, and q w e h for ¼ ½ ¾ 1½.
- **Drawing** (`js/rhythm.js`): rhythms are short strings (`[8. 16]`, `h~ q`, `4/4 … |`), the same in
  cards and Learn, drawn on a one-line staff, so pitch is out of the question. Notes, rests, flags and
  the dot are Noto Music's glyphs (`tools/extract_glyphs.py` now writes `js/glyphs.js` itself, all 14);
  stems, beams, beam stubs, ties, barlines and time signatures are drawn. Rhythms are drawn at one
  scale (2.6 px a unit), shrunk only to fit.
- **Sound** (`js/audio.js`): `playRhythm` holds each note for its length and cuts it at the end, over a
  quiet tick on each beat (80 bpm), so the length is what's heard; tied notes sound once.
- **One practice loop for both:** `js/app.js` was split. `js/practice.js` is the loop and
  `js/progress.js` the Progress page, for any deck; `js/decks.js` says how each section's cards are
  drawn, asked, answered and heard. Page ids are now `#page-<section>-<page>`.
- **Saved progress:** Rhythm's cards are `rhythm:<id>` in the same `items`; their sets are in the same
  `sets` list (ids are unique across sections); each section's day counts are apart in the day log
  (`rhythm_n` …, Notes' unchanged), so new notes don't use up Rhythm's new cards. No backup section
  changed shape, so no new version or golden file. A migration (`2026-12-17-rhythm-sets`) turns on
  Rhythm's first set in a browser from before. Settings' "New notes a day" is now "New cards a day,
  in each section". Days in a row count practice in any section.

## 2026-12-17: Keys, Intervals, Read and Symbols, and a More tab

The user asked "what is the logical next section?", was told Keys, then sight-reading, Intervals and
Symbols, and said "add it all pls".

- **Tabs:** Notes · Rhythm · Keys · Intervals · Read · More. More lists Symbols and Settings (as
  learnthai's More), and its tab stays lit in either (`TAB_OF` in app.js). Six tabs fit 390 wide; eight
  wouldn't. Every section but Notes opens on Learn the first time.
- **One renderer for real notation** (`js/score.js`): a five-line staff with clef, key signature, time
  signature, notes with accidentals, chords, stems by position, flags and horizontal beams, rests,
  dots, ties, barlines and repeats, articulation, dynamics, fermata/segno/coda, tempo and direction
  words, and spans (slurs, hairpins, voltas). Noto's accidentals and dynamics are text-sized, so they're
  scaled (0.7, 0.65). Test page: `tools/score_preview.html`. `staff.js` and `rhythm.js` still draw
  Notes and Rhythm: they work and their look is settled; score.js could take them over later.
- **Keys** (`js/keys.js`): sharps and flats (treble, bass), naturals, notes in a key, and key
  signatures (sharps; flats). A note's answer is its spelled name from 21 (three rows: sharps, plain,
  flats); a signature's, one of 15 major keys. On the piano the black keys are answers too
  (`pc:N`), and any spelling of the key is right, so the practice loop gained per-card hooks:
  `deck.isRight(card, value)`, `deck.pad(mode, card)`, `deck.questionFor(card)`,
  `deck.keyAnswer(key, card)`. Notes and Rhythm don't define them and behave as before.
- **Intervals** (`js/intervals.js`): two notes, melodic up or down, or together; answer the number,
  2nd to 8ve (keys 2–8). Quality (major/minor/perfect) is in Learn only: the number is what the staff
  shows, and the first thing to read at a glance.
- **Symbols** (`js/symbols.js`): dynamics, articulation, repeats and jumps, tempo. Each card is a
  short excerpt with the mark; the answer is its meaning from four, all from the same set, shuffled
  each time (keys 1–4). Learn is built from the cards, so it shows each mark as Practise does. Each can
  be heard (`playPhrase` in audio.js: per-note loudness, staccato, tempo, a ritardando).
- **Read** (`js/read.js`): sight-reading, not cards. Two bars of 4/4 made up each time from Options
  (clef; Simple, Eighths or Mixed rhythm; C major or C, G, D, F, B♭; bpm), read by naming the notes in
  order or by tapping them in time after a four-tick count-in (within ¼ beat; amber is the right note
  off the beat). Taps count on pointerdown, so timing isn't delayed by the click. A slip is marked and
  you go on: keeping going is the skill. Melodies move mostly by step and skip; rhythms are built from
  whole-beat units, so every group starts on a beat and eighths are always beamed. Day counts are
  `read_n`, `read_notes`, `read_ok`, `read_timed`, `read_ontime`; Read's Progress shows them.
- **Saved progress:** the new cards are `keys:…`, `intervals:…`, `symbols:…` in the same `items`; sets
  in the same `sets`; day counts apart by prefix (`keys_`, `int_`, `sym_`, `read_`). No backup section
  changed shape, so no new version or golden file: the day log merges any field by max, so old
  versions keep the new fields too. Migration `2026-12-17-more-sections` turns on each new section's
  first set. Read's options are settings (`readClef` …), which back up with the rest.
- **Checks:** `tools/check.mjs` checks key signatures and spelled answers, interval sizes, that each
  Symbols set has four distinct meanings, that every card of every deck draws and keys are unique
  across decks, and that Read's bars always add to 8 beats with notes on the staff.
  `tools/phone_shots.py` plays rounds in all five decks and a Read, and shoots every page.

## 2026-12-17: three sections merged, and Home

The user, the same day: "Are all the separate sections required? getting a bit unwieldy already. perhaps
we can combine some", then, of the plan below: "yes go ahead, merge them. learnthai keeps progress on the
home page (progress page) - perhaps we can do the same thing. compact versions of progress with links
into the sections."

- **Tabs:** Home · Notes · Rhythm · Read · Settings. More went with the sections it held.
- **Notes** is note names, Keys and Intervals: all of them say which note it is. **Rhythm** is lengths and
  Symbols: how the notes are played. Each part stays its own module (keys.js, intervals.js, symbols.js)
  with its own deck; `combine()` in decks.js makes a section's deck of them, sending each card to the
  part it came from (its drawing, pad, answers, keys, sound). So a round mixes them, each card with its
  own answers. New cards come in deck order (note names, then sharps and flats, key signatures, notes in
  a key, then intervals), so a learner meets them in that order unless they choose otherwise.
- **Learn:** Keys' and Intervals' topics are on Notes' Learn under headings, Symbols' marks on Rhythm's;
  one How practice works each.
- **Progress** per section now lists only the sets chosen or started: with every part's sets, it was long.
- **Home** (`js/home.js`), where the app opens: this week (days practised, answers; Read counts its notes)
  and days in a row as a quiet line; then a card for each section: due and new, a bar of solid and
  learning among the cards chosen, today's answers, this week as seven small bars, and Practise and
  Progress buttons into the section. Read's: bars read this week, notes right and in time.
- **Saved progress:** nothing moved. Card keys and set ids are as they were. Day counts are each
  section's first part's (`n` …, `rhythm_n` …); `keys_`, `int_` and `sym_` fields from earlier today stay
  in the day log and count for days in a row (`ALL_PREFIXES`). Settings unchanged; no migration.
- **Keyboard:** in Notes, A–G name a plain note (on a key signature's pad, none), 2–8 an interval; in
  Rhythm, 1–4 a length or a mark's choices in order (`nth:` keys, which the practice loop resolves from
  its pad).
- **Checked:** `tools/check.mjs` (merged decks answer each part by its own rules), and
  `tools/phone_shots.py`: Home before and after, its buttons landing where they say, mixed rounds through
  the set picker and Learn more today, every page; three themes, 664, 844 and desktop; no overflow, no
  script errors.

## 2026-12-17: Home is all of Progress

The user: "Rather than deep linking into Progress from the home/progress page - it should have all the
details there (expandable is fine.). Again, please take a look at learnthai for ideas".

- **The sections' Progress pages went** (and `js/progress.js`): each section is Learn | Practise. A section
  last left on Progress comes back to its first page.
- **Home** (`js/home.js`), after learnthai's Home (its notes of 2026-12-01 and 2026-12-13):
  - **Try next:** one suggestion large and two as rows, each button saying what it starts: review what's
    due, practise slipping cards (3 or more), learn the day's new cards (naming the set next), start the
    next set once every chosen card is met (it's chosen for you), read two bars if not yet today.
  - **This week:** days and answers in the heading; days in a row and the best as a quiet line; answers,
    right and days against the week before; 12 weeks of days, a column a week, Monday at the top,
    shaded in quarters of the busiest day, today outlined.
  - **Notes and Rhythm:** due and new; the chosen cards by strength: learning (held under a week), young
    (1–3 weeks), solid (3 or more; `SOLID_DAYS`); right, usual answer time and answers over the last 4
    weeks; **Keep slipping** (missed twice or more in the last 8 answers and not right in each of the last
    3, from each item's `h`), each with its answers as dots, and Practise these (a round of just those:
    `Practice.start({ only })`); each set chosen or started with a bar; **Show every note ▾** folds open
    every card's chip, as Progress had (tap to hear). A fold's state is this device's (`nav.homeOpen`).
  - **Read:** reads, notes right, in time (4 weeks), and a bar a day for 4 weeks.
- Periods in weeks, as learnthai settled on: this week; rates over the last 4 weeks; the calendar, 12.
- Fixed on the way: the page's nav record was rewritten on every page change, dropping anything else
  in it (`homeOpen`); and Home's actions split card keys (`treble:E4`) on their colon.
- Checked: `tools/check.mjs` (slipping, strengths, days in a row); `tools/phone_shots.py` seeds a history
  (slipping cards, 8 weeks of days), shoots Home whole with its folds open, taps every Home button and
  checks where it lands (Practise these asks exactly those cards), and checks folds survive a reload;
  three themes, 664, 844 and desktop; no overflow, no script errors.

## 2026-12-18: GitHub Pages

The user: "set it up so that it runs as a github page… look at ../learnthai and use the same
tech/techniques". learnthai is served by Pages from `master` (root, with `.nojekyll`), and this app
was built on its template, so nothing in the app had to change:

- **Paths are all relative** (`sw.js` registered as `sw.js`, the worker's files from its own scope,
  the manifest's `start_url` and `scope` `./`), so the app works under `/music/`, not only at a root.
- **Updates on Pages' CDN:** the worker fetches `version.json` (each SHELL file's hash, from the commit
  hook) and stores a new version only once every file matches, so a phone never mixes two versions
  while the CDN switches over. It checks hashes, not ETags, so learnthai's weak/strong ETag trouble
  (2026-11-29) can't happen here.
- **`.nojekyll`** is there, so Pages serves the files as they are.
- Everything in the repo is served, `docs/` and `tools/` included, as with learnthai.
- **Checked:** `tools/phone_shots.py` has a `--url=` option. It was run against the app served from a
  `/music/` folder on a second port (a link to the repo): every round passed at 390×664, 390×844 and
  desktop with no script errors, every request got a 200, and none went outside `/music/`.
- **Settings on GitHub** (the user's): Settings → Pages → Source "Deploy from a branch", branch
  `master`, folder `/ (root)`. The site is https://wjsrobertson.github.io/music/.
