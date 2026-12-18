"""Screenshot the app at phone sizes via headless Chromium and a small stdlib WebSocket CDP client
(learnthai's tools/phone_shots.py, 2026-12-17). Steps through a round: a new note, a right answer, a
wrong one, then each page, in each theme asked for. Reports anything wider than the screen.

    python3 -m http.server 8766 &              # from the repo root
    python3 -u tools/phone_shots.py <out_dir> [label] [--themes dark,light] [--url=http://host/sub/]
--url: the app's address (default the local server); a subfolder, as GitHub Pages serves it, checks
that nothing assumes the site's root. ?test is added.
<out_dir> must be somewhere snap Chromium can write (under ~/snap/chromium/common, or your home).
"""
import base64, json, os, shutil, socket, struct, subprocess, sys, time, urllib.request

PORT = 9334
URL = 'http://localhost:8766/?test'
PROFILE = os.path.expanduser('~/snap/chromium/common/readmusic-shots-profile')  # throwaway, snap-accessible
DEVICES = {'390x664': (390, 664), '390x844': (390, 844), 'desktop': (1200, 800)}

class WS:
    def __init__(self, url):
        host, path = url.split('//', 1)[1].split('/', 1)
        h, p = host.split(':')
        self.s = socket.create_connection((h, int(p)))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f'GET /{path} HTTP/1.1\r\nHost: {host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                        f'Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n').encode())
        resp = b''
        while b'\r\n\r\n' not in resp:
            resp += self.s.recv(4096)
        assert b' 101 ' in resp.split(b'\r\n')[0], resp
        self.buf = resp.split(b'\r\n\r\n', 1)[1]
        self.i = 0

    def _read(self, n):
        while len(self.buf) < n:
            self.buf += self.s.recv(1 << 16)
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def send(self, obj):
        data = json.dumps(obj).encode()
        hdr = bytearray([0x81])
        n = len(data)
        if n < 126: hdr.append(0x80 | n)
        elif n < 1 << 16: hdr += bytes([0x80 | 126]) + struct.pack('>H', n)
        else: hdr += bytes([0x80 | 127]) + struct.pack('>Q', n)
        mask = os.urandom(4)
        self.s.sendall(bytes(hdr) + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def recv(self):
        payload = b''
        while True:
            b1, b2 = self._read(2)
            n = b2 & 0x7f
            if n == 126: n = struct.unpack('>H', self._read(2))[0]
            elif n == 127: n = struct.unpack('>Q', self._read(8))[0]
            payload += self._read(n)
            if b1 & 0x80: return json.loads(payload)

    def call(self, method, **params):
        self.i += 1
        self.send({'id': self.i, 'method': method, 'params': params})
        while True:
            msg = self.recv()
            if msg.get('id') == self.i:
                if 'error' in msg: raise RuntimeError(msg['error'])
                return msg.get('result', {})


def js(ws, expr):
    return ws.call('Runtime.evaluate', expression=expr, awaitPromise=True, returnByValue=True).get('result', {}).get('value')


def shot(ws, path):
    data = ws.call('Page.captureScreenshot', format='png')['data']
    open(path, 'wb').write(base64.b64decode(data))


def play_round(ws, sec, p, tag):
    """A whole round on a section's Practise page: a new card's own answer; each test card wrong the
    first time it's seen (another answer from the pad), then right."""
    cur = f"(() => {{ const r = window.__readmusic, pr = r.practiceFor('{sec}'), c = pr.current; return c ? [pr.deck.answer(pr.deck.byKey[c.key]), !!c.intro, pr.awaiting, c.key, pr.locked] : null; }})()"
    # The pad can change from card to card (Keys, Symbols), so the wrong answer comes from the pad shown.
    pad = f"[...document.querySelectorAll('#page-{sec}-practise .pad [data-answer]')].map(b => b.dataset.answer)"
    missed, steps = set(), 0
    shot(ws, p('1-new'))
    while (c := js(ws, cur)) and steps < 80:
        right, intro, awaiting, key, locked = c
        if locked:
            time.sleep(0.1); continue
        steps += 1
        if not intro and not awaiting and key not in missed:
            missed.add(key)
            right_now = js(ws, f"(() => {{ const pr = window.__readmusic.practiceFor('{sec}'), c = pr.deck.byKey[pr.current.key]; return {pad}.filter(a => pr.deck.isRight ? pr.deck.isRight(c, a) : a === pr.deck.answer(c)); }})()")
            wrong = next(a for a in js(ws, pad) if a not in right_now)
            js(ws, f"document.querySelector('#page-{sec}-practise .pad [data-answer=\"{wrong}\"]').click()"); time.sleep(0.15)
            if len(missed) == 1: shot(ws, p('3-wrong'))
            continue
        js(ws, f"document.querySelector('#page-{sec}-practise .pad [data-answer=\"{right}\"]').click()")
        time.sleep(0.12)
        if not intro and not awaiting and not os.path.exists(p('2-right')): shot(ws, p('2-right'))
    time.sleep(0.3)
    print(f'{tag}: round of {steps} taps, {len(missed)} missed once')
    shot(ws, p('4-done'))


def go(ws, sec, page=None):
    """To a section, by its tab; then to one of its pages."""
    js(ws, f"document.querySelector('.tabbar [data-section={sec}]').click()")
    time.sleep(0.2)
    if page: js(ws, f"document.querySelector('.page-switch[data-section={sec}] [data-page={page}]').click()"); time.sleep(0.35)


def read_round(ws, p, tag):
    """Read, naming the notes: a wrong letter for the first note, then every other right; the
    summary at the end."""
    js(ws, "window.__readmusic.readerNow().fresh()"); time.sleep(0.2)
    shot(ws, p('read-1'))
    n = js(ws, "window.__readmusic.readerNow().ex.notes.length")
    for k in range(n):
        letter = js(ws, f"window.__readmusic.readerNow().ex.notes[{k}].written[0]")
        if k == 0: letter = next(l for l in 'CDEFGAB' if l != letter)
        js(ws, f"""document.querySelector('#page-read-practise .pad [data-answer="{letter}"]').dispatchEvent(new PointerEvent('pointerdown', {{bubbles: true}}))""")
        time.sleep(0.05)
    time.sleep(0.3)
    print(f'{tag}: read: {js(ws, "document.querySelector('#page-read-practise .prompt').textContent")!r}')
    shot(ws, p('read-2-done'))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out, label = args[0], (args[1] if len(args) > 1 else 'shot')
    themes = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--themes=')), 'dark').split(',')
    global URL
    URL = next((a.split('=', 1)[1].split('?')[0] + '?test' for a in sys.argv if a.startswith('--url=')), URL)
    os.makedirs(out, exist_ok=True)
    shutil.rmtree(PROFILE, ignore_errors=True)
    proc = subprocess.Popen(['chromium', '--headless=new', f'--remote-debugging-port={PORT}', f'--user-data-dir={PROFILE}',
                             '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio', 'about:blank'],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(50):
            try:
                targets = json.load(urllib.request.urlopen(f'http://127.0.0.1:{PORT}/json/list')); break
            except Exception: time.sleep(0.3)
        page = next(t for t in targets if t['type'] == 'page')
        ws = WS(page['webSocketDebuggerUrl'])
        ws.call('Page.addScriptToEvaluateOnNewDocument', source="window.__errs = []; addEventListener('error', e => __errs.push(e.message)); addEventListener('unhandledrejection', e => __errs.push(String(e.reason)));")
        for theme in themes:
            for dev, (w, h) in DEVICES.items():
                mobile = dev != 'desktop'
                ws.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=2 if mobile else 1, mobile=mobile)
                ws.call('Page.navigate', url=URL)
                time.sleep(0.6)
                js(ws, f"localStorage.clear(); localStorage.setItem('readmusic:v1', JSON.stringify({{settings: {{theme: '{theme}', sound: false}}}})); location.reload()")
                for _ in range(50):
                    time.sleep(0.2)
                    if js(ws, "!!document.querySelector('#page-home-home .pg')"): break
                else:
                    raise SystemExit(f'{dev}: app did not load (is the server on 8766 running?)')
                p = lambda name: os.path.join(out, f'{label}-{theme}-{dev}-{name}.png')
                shot(ws, p('0-home'))
                for sec in ['notes', 'rhythm']:
                    go(ws, sec, 'practise')
                    play_round(ws, sec, lambda name: p(f'{sec}-{name}'), f'{theme} {dev} {sec}')
                # Mixed rounds, by the app's own path: sets of different parts chosen (none met yet), then
                # Learn more today. Notes: key signatures, notes in a key, 4ths and 5ths; Rhythm: dotted
                # notes, articulation, tempo. Each card brings its own pad.
                # 10 new a day, in Settings: new cards come in the deck's order, so 10 reach past the first set.
                go(ws, 'settings'); js(ws, "document.querySelector('[data-setting=newPerDay] [data-value=\"10\"]')?.click()")
                mixes = {'notes': ['keys-sig-sharps', 'keys-in-key', 'int-4-5'], 'rhythm': ['rhythm-dotted', 'sym-articulation', 'sym-tempo']}
                for sec, ids in mixes.items():
                    go(ws, sec, 'practise')
                    js(ws, f"document.querySelector('#page-{sec}-practise .sets-btn').click()"); time.sleep(0.2)
                    js(ws, f"document.querySelectorAll('#sets-list input').forEach(i => {{ if (i.checked !== {json.dumps(ids)}.includes(i.value)) i.click(); }})")
                    js(ws, "document.querySelector('#sets-dialog .icon-btn').click()"); time.sleep(0.3)
                    js(ws, f"document.querySelector('#page-{sec}-practise .more-new-btn:not([hidden])')?.click()"); time.sleep(0.3)
                    kinds = js(ws, f"(() => {{ const pr = window.__readmusic.practiceFor('{sec}'); return [...new Set([pr.current, ...pr.queue].filter(Boolean).map(q => q.key.split(':')[0] + ':' + (pr.deck.byKey[q.key].kind || pr.deck.byKey[q.key].set)))]; }})()")
                    print(f'{theme} {dev} {sec} mixed: cards from {kinds}')
                    play_round(ws, sec, lambda name: p(f'{sec}-mixed-{name}'), f'{theme} {dev} {sec} mixed')
                go(ws, 'read', 'practise')
                read_round(ws, p, f'{theme} {dev}')
                # A made-up history for Home: three cards slipping, a few weeks of days, some held longer.
                js(ws, """(() => { const s = JSON.parse(localStorage.getItem('readmusic:v1')); const D = 86400000, now = Date.now();
                    const k = (t) => { const d = new Date(t - 4 * 3600000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
                    for (let i = 1; i < 60; i++) if (i % 3) s.daily[k(now - i * D)] = { n: 10 + (i * 7) % 30, ok: 8 + (i * 5) % 20, ms: 30000, rhythm_n: i % 2 ? 6 : 0, rhythm_ok: i % 2 ? 5 : 0, read_n: i % 4 ? 0 : 2, read_notes: 12, read_ok: 10 };
                    for (const [key, h] of [['treble:G4', '1101001'], ['treble:D5', '10100'], ['treble:F5', '0110']]) Object.assign(s.items[key] ||= { s: 1, d: 5, due: now + D, last: now, reps: 4 }, { h });
                    for (const key of ['treble:E4', 'treble:B4']) Object.assign(s.items[key], { s: 25 });
                    if (s.items['treble:A4']) s.items['treble:A4'].s = 10;
                    localStorage.setItem('readmusic:v1', JSON.stringify(s)); location.reload(); })()""")
                for _ in range(50):
                    time.sleep(0.2)
                    if js(ws, "!!document.querySelector('#page-home-home .pg')"): break
                shot(ws, p('0-home-after'))
                # Home whole, its folds open: a tall window, then back.
                js(ws, "document.querySelectorAll('#page-home-home details.fold').forEach(d => d.open = true)")
                full_h = js(ws, "document.documentElement.scrollHeight")
                ws.call('Emulation.setDeviceMetricsOverride', width=w, height=min(full_h, 6000), deviceScaleFactor=1, mobile=mobile); time.sleep(0.4)
                shot(ws, p('0-home-full'))
                ws.call('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=2 if mobile else 1, mobile=mobile); time.sleep(0.3)
                print(f'{theme} {dev}: home: try next {js(ws, "[...document.querySelectorAll(\'#page-home-home [data-act]\')].slice(0, 3).map(b => b.dataset.act.split(\':\').slice(0, 2).join(\':\'))")}, slipping {js(ws, "document.querySelectorAll(\'#page-home-home .slip\').length")}, page {full_h} tall')
                # Every Home button lands in its section's Practise; Practise these asks just those cards.
                acts = js(ws, "[...new Set([...document.querySelectorAll('#page-home-home [data-act]')].map(b => b.dataset.act))]")
                for act in acts:
                    go(ws, 'home')
                    js(ws, f"document.querySelector('#page-home-home [data-act=\"{act}\"]').click()"); time.sleep(0.3)
                    sec = act.split(':')[1]
                    ok = js(ws, f"!document.querySelector('#page-{sec}-practise').hidden && document.querySelector('.tabbar [aria-current=page]').dataset.section === '{sec}'")
                    if not ok: print(f'{theme} {dev}: Home {act[:40]} did not land on {sec} practise')
                    if act.startswith('only:'):
                        keys = set(act.split(':', 2)[2].split(','))
                        asked = js(ws, f"(() => {{ const pr = window.__readmusic.practiceFor('{sec}'); return [pr.current, ...pr.queue].filter(Boolean).map(q => q.key); }})()")
                        if set(asked) != keys: print(f'{theme} {dev}: Practise these asked {asked}, not {keys}')
                        else: shot(ws, p('0-home-slipping-round'))
                # Folds keep their state on this device: all opened above, then Notes' shut, then a reload.
                go(ws, 'home'); time.sleep(0.2)
                js(ws, "document.querySelector('#page-home-home .fold summary').click()"); time.sleep(0.1)
                js(ws, "location.reload()"); time.sleep(1.2)
                folds = js(ws, "[...document.querySelectorAll('#page-home-home details.fold')].map(d => d.dataset.fold + (d.open ? ' open' : ' shut'))")
                if folds != ['notes-cards shut', 'rhythm-cards open']: print(f'{theme} {dev}: folds after a reload: {folds}')
                js(ws, "document.querySelector('.tabbar [data-section=notes]').click()"); time.sleep(0.2)
                js(ws, "document.querySelector('#page-notes-practise .sets-btn').click()"); time.sleep(0.4)
                shot(ws, p('4b-sets'))
                js(ws, "document.querySelector('#sets-dialog').close()")
                # Every way out of the sets dialog lands back on Practise, the dialog shut (CLAUDE.md).
                ways = {'x': "document.querySelector('#sets-dialog .icon-btn').click()",
                        'done': "document.querySelector('#sets-dialog .btn.primary').click()",
                        'backdrop': "(() => { const d = document.querySelector('#sets-dialog'); d.dispatchEvent(new MouseEvent('click', {bubbles: true})); })()",
                        'escape': None}
                for way, expr in ways.items():
                    js(ws, "document.querySelector('#page-notes-practise .sets-btn').click()"); time.sleep(0.2)
                    if expr: js(ws, expr)
                    else:
                        for t in ('keyDown', 'keyUp'): ws.call('Input.dispatchKeyEvent', type=t, key='Escape', code='Escape', windowsVirtualKeyCode=27)
                    time.sleep(0.2)
                    ok = js(ws, "!document.querySelector('#sets-dialog').open && !document.querySelector('#page-notes-practise').hidden")
                    if not ok: print(f'{theme} {dev}: sets dialog: {way} did not close it')
                # Choosing a set changes the round: bass lines on, then the summary says so.
                js(ws, "document.querySelector('#page-notes-practise .sets-btn').click()"); time.sleep(0.2)
                js(ws, "document.querySelector('#sets-list input[value=bass-lines]').click()")
                js(ws, "document.querySelector('#sets-dialog .icon-btn').click()"); time.sleep(0.3)
                print(f'{theme} {dev}: after adding bass lines: {js(ws, "document.querySelector(\'#page-notes-practise .sets-summary\').textContent")!r}, {js(ws, "document.querySelector(\'#page-notes-practise .counts\').textContent")!r}')
                pages = [(s, 'learn') for s in ['notes', 'rhythm', 'read']]
                for sec, pg in pages + [('settings', 'settings')]:
                    go(ws, sec, pg if sec != 'settings' else None)
                    if pg == 'learn':
                        js(ws, f"document.querySelectorAll('#page-{sec}-learn details').forEach(d => d.open = true)")
                        time.sleep(0.2)
                        shot(ws, p(f'5-{sec}-{pg}'))
                        # The beams section, scrolled to.
                        if sec == 'rhythm':
                            js(ws, "document.querySelector('#learn-beams').scrollIntoView()"); time.sleep(0.2)
                            shot(ws, p(f'5-{sec}-beams'))
                    else:
                        shot(ws, p(f'5-{sec}-{pg}'))
                # Piano: chosen in Settings, then a new round of more notes.
                js(ws, "document.querySelector('[data-setting=answer] [data-value=piano]').click()")
                # Back to Notes: it comes back to Learn, the page it was last on; then Practise.
                js(ws, "document.querySelector('.tabbar [data-section=notes]').click()"); time.sleep(0.2)
                back = js(ws, "document.querySelector('.page-switch[data-section=notes] [aria-checked=true]').dataset.page")
                if back != 'learn': print(f'{theme} {dev}: Notes came back to {back}, not learn')
                js(ws, "document.querySelector('.page-switch[data-section=notes] [data-page=practise]').click()"); time.sleep(0.2)
                js(ws, "document.querySelector('#page-notes-practise .more-new-btn').click()"); time.sleep(0.5)
                shot(ws, p('6-piano'))
                wide = js(ws, """(() => { const W = innerWidth; return [...document.querySelectorAll('body *')]
                    .filter(e => e.offsetParent && e.getBoundingClientRect().right > W + 1)
                    .slice(0, 8).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + [...e.classList].join('.')
                    + ' right=' + Math.round(e.getBoundingClientRect().right)); })()""")
                errs = js(ws, "window.__errs || []")
                print(f'{theme} {dev}: scrollWidth={js(ws, "document.documentElement.scrollWidth")} overflowing={wide} errors={errs}')
    finally:
        proc.terminate(); proc.wait(timeout=10)
        shutil.rmtree(PROFILE, ignore_errors=True)


main()
