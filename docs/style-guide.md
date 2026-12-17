# Style guide: sizes, positions, colours (2026-12-17)

How readmusic looks and is laid out, and the rules behind it. Adapted from learnthai's
docs/style-guide.md, which has the longer reasoning and sources. Numbers are CSS pixels.

The standards it leans on: the **Apple Human Interface Guidelines** (it's used mostly on an iPhone),
**WCAG 2.2** AA (AAA where it costs little), and **Material Design** where Apple says nothing.

## 1. Screens

- **Phones first, 390–430 wide.** 320 and 375 (iPhone SE) aren't supported.
- **Heights to check:** 664 (Safari with its bars, the tightest), 763 (installed), 844.
  Practise must fit at 664 with nothing under the tab bar: the staff, the line under it and the
  letters or piano.
- **Desktop:** one column, `--page-width` (640), on every page.
- **Safe areas:** `viewport-fit=cover`, and `env(safe-area-inset-*)` on the body and the tab bar
  (`--foot`, the inset less 12). Anything fixed to the foot sits on `calc(var(--tabbar-h) + var(--foot))`.
- **`100dvh`**, not `100vh`.

## 2. Things to tap

- **44 × 44 at least** (Apple HIG; WCAG 2.5.5). The answer letters are 56 tall; the piano's white keys
  132 tall and a seventh of the width (about 51 at 390); Keys' spelled notes are three rows of 7, 46 tall;
  Symbols' meanings two by two, 64 tall; the tab bar is 56 tall; the page switch's buttons are 53 tall and a third of the width.
- 8 between neighbours where it's tight (the letters have 6, and are 48+ wide).
- `touch-action: manipulation` on answer buttons: no double-tap zoom or delay.
- Every action is a tap. A to G on a keyboard answer too.

## 3. Layout

- **The top of a section** is its page switch (`.section-bar`), pinned: on a phone, across the screen
  in the tab bar's shade, 53 tall, icons 24 over names at 14, the page shown in the accent; wider than
  600, a centred switch, 38 tall, icons 18 beside names at 16. A section with one page (Settings) has
  its title there, at the same height.
- **The tab bar** is the sections, spread evenly (200 each at most), 56 tall: Home, Notes, Rhythm, Read,
  Settings. New material joins a section as sets, not a new tab (2026-12-17, the user: "getting a bit
  unwieldy").
- Gutters 16; gaps between rows 12.
- **Nothing jumps:** the line under the staff (`.prompt`) is one element for the question, the new
  note and the answer, and keeps two lines' height, so the letters never move as it changes.
- **The staff** is SVG at a staff space of 10 units, scaled to the card's width (420 at most).

## 4. Type

- The system UI font. Body 16; small help 14 (`.small`); the tab bar's names 11.5.
- Note names on a staff are bold, in the note's own colour.

## 5. Colour and themes

Three themes: **Dark** (the default), **Charcoal** and **Light**, learnthai's. Colours are tokens
on `:root`, redefined per theme; never hard-code one.

| Token | For |
|---|---|
| `--bg`, `--panel`, `--panel-2`, `--control` | the page; cards; raised bars; buttons |
| `--ink`, `--muted`, `--button-ink` | text; help; text on buttons |
| `--accent`, `--on-accent` | the current (the lit tab, a chosen setting) and the primary; a new note |
| `--good`, `--hard`, `--again` (and `-soft`) | right; right but slow, and learning; wrong |
| `--border`, `--control-border` | hairlines; a control's outline |
| `--staff-ink`, `--piano-white`, `--piano-black`, `--piano-line` | the staff; the keys |

**Contrast, measured** with `node tools/contrast.mjs` (on the panel unless it says so):

| Pair (needs) | Dark | Charcoal | Light |
|---|---|---|---|
| ink / panel (4.5) | 14.7 | 12.6 | 15.8 |
| muted / panel (4.5) | 6.6 | 6.7 | 6.0 |
| button-ink / control (4.5) | 8.6 | 7.5 | 8.6 |
| accent / panel (4.5) | 9.8 | 9.4 | 5.4 |
| on-accent / accent (4.5) | 10.6 | 10.5 | 5.4 |
| good / panel (4.5) | 10.0 | 7.7 | 5.5 |
| hard / panel (4.5) | 10.4 | 10.8 | 5.4 |
| again / panel (4.5) | 6.3 | 6.3 | 5.4 |
| control-border / panel (3) | 3.4 | 3.4 | 3.6 |
| piano-line / piano-white (3) | 4.8 | 4.1 | 3.6 |

**Colour is never the only cue** (WCAG 1.4.1): a right or wrong answer is said in words, and the
note's name is written on the staff; a note's state in Progress is written under it.

## 6. Motion, feedback, focus

- Reduced motion: the wrong answer's shake stops. New animation needs the same.
- The line under the staff is `aria-live="polite"`, so a screen reader hears each result. The staff
  in a question is labelled without its answer.
- Keyboard focus shows (an accent outline); don't remove one without giving one back.

## 7. Before shipping something on screen

1. Tap targets 44 × 44 at least.
2. `python3 -u tools/phone_shots.py …` at 390 × 664, 844 and desktop: no overflow, no script errors,
   nothing under the tab bar. Look at the screenshots.
3. Nothing moves between states of the same page (a question, a right answer, a miss).
4. Every theme: `node tools/contrast.mjs` passes.
5. Reduced motion; a screen reader hears the feedback; focus shows with a keyboard.
6. docs/implementation-notes.md says what changed and why.
