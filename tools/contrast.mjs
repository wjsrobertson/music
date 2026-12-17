#!/usr/bin/env node
// Contrast of the theme tokens in styles.css, by WCAG 2.2's formula (docs/style-guide.md §5).
// Text needs 4.5:1; a control's outline 3:1.   node tools/contrast.mjs
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const block = (sel) => {
  const i = css.indexOf(sel + ' {');
  const body = css.slice(i, css.indexOf('}', i));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})\b/gi)].map((m) => [m[1], m[2]]));
};
const base = block(':root');
const themes = {
  dark: base,
  charcoal: { ...base, ...block(':root[data-theme="charcoal"]') },
  light: { ...base, ...block(':root[data-theme="light"]') },
};
const hex6 = (h) => (h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h);
const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(hex6(h).slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const PAIRS = [
  ['ink', 'panel', 4.5], ['muted', 'panel', 4.5], ['button-ink', 'control', 4.5], ['accent', 'panel', 4.5],
  ['on-accent', 'accent', 4.5], ['good', 'panel', 4.5], ['hard', 'panel', 4.5], ['again', 'panel', 4.5],
  ['control-border', 'panel', 3], ['piano-line', 'piano-white', 3],
];
let bad = 0;
console.log(`| Pair (needs) | ${Object.keys(themes).join(' | ')} |\n|---|${Object.keys(themes).map(() => '---|').join('')}`);
for (const [a, b, need] of PAIRS) {
  const cells = Object.values(themes).map((t) => { const r = ratio(t[a], t[b]); if (r < need) bad++; return r.toFixed(1) + (r < need ? ' ✗' : ''); });
  console.log(`| ${a} / ${b} (${need}) | ${cells.join(' | ')} |`);
}
process.exit(bad ? 1 : 0);
