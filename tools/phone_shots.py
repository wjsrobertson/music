"""Screenshot the app at phone sizes via headless Chromium and a small stdlib WebSocket CDP client
(learnthai's tools/phone_shots.py, 2026-12-17). Steps through a round: a new note, a right answer, a
wrong one, then each page, in each theme asked for. Reports anything wider than the screen.

    python3 -m http.server 8766 &              # from the repo root
    python3 -u tools/phone_shots.py <out_dir> [label] [--themes dark,light]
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


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out, label = args[0], (args[1] if len(args) > 1 else 'shot')
    themes = next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--themes=')), 'dark').split(',')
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
                    if js(ws, "!!document.querySelector('#staff-wrap svg')"): break
                else:
                    raise SystemExit(f'{dev}: app did not load (is the server on 8766 running?)')
                p = lambda name: os.path.join(out, f'{label}-{theme}-{dev}-{name}.png')
                shot(ws, p('1-new-note'))
                # The new note's own letter moves on; then the first test card.
                # Play a whole round: a new note's own letter; each test card wrong the first time it's seen
                # (the right letter's neighbour), then right.
                cur = "(() => { const r = window.__readmusic; const c = r.state.current; return c ? [r.CARD_BY_KEY[c.key].note[0], !!c.intro, r.state.awaiting, c.key] : null; })()"
                missed, steps = set(), 0
                while (c := js(ws, cur)) and steps < 80:
                    steps += 1
                    letter, intro, awaiting, key = c
                    if not intro and not awaiting and key not in missed:
                        missed.add(key)
                        wrong = 'CDEFGABC'['CDEFGAB'.index(letter) + 1]
                        js(ws, f"document.querySelector('#pad [data-letter={wrong}]').click()"); time.sleep(0.15)
                        if len(missed) == 1: shot(ws, p('3-wrong'))
                        continue
                    js(ws, f"document.querySelector('#pad [data-letter={letter}]').click()")
                    time.sleep(0.12)
                    if steps == 2: shot(ws, p('2-after-intro'))
                    if not intro and not awaiting and len(missed) > 1 and not os.path.exists(p('3b-right')): shot(ws, p('3b-right'))
                    for _ in range(40):
                        time.sleep(0.1)
                        if not js(ws, "window.__readmusic.state.locked"): break
                time.sleep(0.3)
                print(f'{theme} {dev}: round of {steps} taps, {len(missed)} cards missed once')
                shot(ws, p('4-done'))
                js(ws, "document.querySelector('#sets-btn').click()"); time.sleep(0.4)
                shot(ws, p('4b-sets'))
                js(ws, "document.querySelector('#sets-dialog').close()")
                # Every way out of the sets dialog lands back on Practise, the dialog shut (CLAUDE.md).
                ways = {'x': "document.querySelector('#sets-dialog .icon-btn').click()",
                        'done': "document.querySelector('#sets-dialog .btn.primary').click()",
                        'backdrop': "(() => { const d = document.querySelector('#sets-dialog'); d.dispatchEvent(new MouseEvent('click', {bubbles: true})); })()",
                        'escape': None}
                for way, expr in ways.items():
                    js(ws, "document.querySelector('#sets-btn').click()"); time.sleep(0.2)
                    if expr: js(ws, expr)
                    else:
                        for t in ('keyDown', 'keyUp'): ws.call('Input.dispatchKeyEvent', type=t, key='Escape', code='Escape', windowsVirtualKeyCode=27)
                    time.sleep(0.2)
                    ok = js(ws, "!document.querySelector('#sets-dialog').open && !document.querySelector('#page-practise').hidden")
                    if not ok: print(f'{theme} {dev}: sets dialog: {way} did not close it')
                # Choosing a set changes the round: bass lines on, then the summary says so.
                js(ws, "document.querySelector('#sets-btn').click()"); time.sleep(0.2)
                js(ws, "document.querySelector('#sets-list input[value=bass-lines]').click()")
                js(ws, "document.querySelector('#sets-dialog .icon-btn').click()"); time.sleep(0.3)
                print(f'{theme} {dev}: after adding bass lines: {js(ws, "document.querySelector(\'#sets-summary\').textContent")!r}, {js(ws, "document.querySelector(\'#counts\').textContent")!r}')
                for pg in ['learn', 'progress', 'settings']:
                    sel = '.tabbar [data-section=settings]' if pg == 'settings' else f'.page-switch [data-page={pg}]'
                    js(ws, f"document.querySelector('{sel}').click()"); time.sleep(0.3)
                    if pg == 'learn': js(ws, "document.querySelectorAll('details').forEach((d, i) => d.open = i < 2)")
                    time.sleep(0.2)
                    shot(ws, p(f'5-{pg}'))
                # Piano: chosen in Settings, then a new round of more notes.
                js(ws, "document.querySelector('[data-setting=answer] [data-value=piano]').click()")
                # Back to Notes: it comes back to Progress, the page it was last on; then Practise.
                js(ws, "document.querySelector('.tabbar [data-section=notes]').click()"); time.sleep(0.2)
                back = js(ws, "document.querySelector('.page-switch [aria-checked=true]').dataset.page")
                if back != 'progress': print(f'{theme} {dev}: Notes came back to {back}, not progress')
                js(ws, "document.querySelector('.page-switch [data-page=practise]').click()"); time.sleep(0.2)
                js(ws, "document.querySelector('#more-new-btn').click()"); time.sleep(0.5)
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
