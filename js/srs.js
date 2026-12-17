// Spaced repetition: FSRS (the Free Spaced Repetition Scheduler, v5 weights), as learnthai has it
// (its scheduleItem, 2026-12-02), cut down to what note reading needs. Pure: nothing here saves.
//
// Grades: 1 Again (wrong), 2 Hard (right but slow), 3 Good (right within Settings' time). There's no
// Easy: reading a note is right or wrong, and speed is already what Hard and Good tell apart.
//
// Kept from learnthai:
//  - A study day runs 4 am to 4 am, so late-night practice counts for that day.
//  - Answers repeated on the same study day never lengthen the gap; misses still shorten it.
//  - Hard means "only just": the next gap is at most 1.2× the last, and at least a day more.

export const DAY = 86400000;
export const MINUTE = 60000;
const DAY_ROLLOVER_HOURS = 4;

const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = 19 / 81;  // with DECAY, makes retrievability 90% after S days

export const SOLID_DAYS = 21;  // a card whose stability reaches this is "solid" in Progress

export const DEFAULTS = {
  retention: 0.9,
  againMin: 10,       // a wrong card comes back in 10 minutes (and later in the same round)
  firstHardDays: 1,   // a new card's first wait after a slow right answer
  firstGoodDays: 2,   // … after a quick one
};

export function dayKey(t) {
  const d = new Date(t - DAY_ROLLOVER_HOURS * 3600000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const R = (days, s) => Math.pow(1 + FACTOR * days / s, DECAY);
export const intervalOf = (s, retention) => (s / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
const clampD = (d) => Math.min(10, Math.max(1, d));
const initD = (g) => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
const nextD = (d, g) => clampD(W[7] * initD(4) + (1 - W[7]) * (d - W[6] * (g - 3) * (10 - d) / 9));
const recallS = (d, s, r, g) => s * (Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * (g === 2 ? W[15] : 1) + 1);
const forgetS = (d, s, r) => Math.min(s, W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));

// The card after grade g at `now`.
export function schedule(prev, g, now, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const it = { ...(prev || {}) };
  if (it.s == null) {
    const first = { 2: o.firstHardDays, 3: o.firstGoodDays }[g];
    it.s = first ? first / intervalOf(1, o.retention) : W[0];
    it.d = initD(g);
  } else {
    const days = Math.max(0, (now - it.last) / DAY);
    const sameDay = dayKey(now) === dayKey(it.last);
    const d = it.d;
    it.d = nextD(d, g);
    if (sameDay) it.s *= Math.min(1, Math.exp(W[17] * (g - 3 + W[18])));
    else if (g === 1) { it.s = forgetS(d, it.s, R(days, it.s)); it.lapses = (it.lapses || 0) + 1; }
    else it.s = recallS(d, it.s, R(days, it.s), g);
    if (g === 2) {
      const gap = Math.max(days, (prev.due - prev.last) / DAY || 0);
      const cap = Math.max(Math.round(gap) + 1, Math.round(gap * 1.2));
      it.s = Math.min(it.s, cap / intervalOf(1, o.retention));
    }
  }
  it.s = Math.max(0.01, Math.round(it.s * 1000) / 1000);
  it.d = Math.round(it.d * 1000) / 1000;
  const interval = Math.max(1, Math.round(intervalOf(it.s, o.retention)));
  it.due = g === 1 ? now + o.againMin * MINUTE : now + interval * DAY;
  it.last = now;
  it.reps = (it.reps || 0) + 1;
  it.h = ((prev?.h || '') + (g > 1 ? '1' : '0')).slice(-8);  // the last 8 answers, for Progress
  return it;
}

export function stateOf(it) {
  if (!it || it.s == null) return 'new';
  return it.s >= SOLID_DAYS ? 'solid' : 'learning';
}
