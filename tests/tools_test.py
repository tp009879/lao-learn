"""Tests the Windows tools on a copy of the project. The audio script talks to a stand-in server here, never to Azure."""
import csv, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
checks = 0


def ok(cond, what):
    global checks
    checks += 1
    if not cond:
        print('FAIL tools:', what)
        sys.exit(1)


class Fake(http.server.BaseHTTPRequestHandler):
    seen, script = [], []

    def do_POST(self):
        body = self.rfile.read(int(self.headers['Content-Length'])).decode()
        code = Fake.script.pop(0) if Fake.script else 200
        if self.headers['Ocp-Apim-Subscription-Key'] != 'k3y':
            code = 401
        Fake.seen.append((code, body, self.headers['X-Microsoft-OutputFormat']))
        self.send_response(200 if code == 'empty' else code)
        if code == 429:
            self.send_header('Retry-After', '0')
        data = (b'\xff\xf3\x64\xc4' + b'\0' * 140) * 5 if code == 200 else b''
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *a):
        pass


tmp = tempfile.mkdtemp()
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Fake)
threading.Thread(target=server.serve_forever, daemon=True).start()
try:
    P = os.path.join(tmp, 'p')
    shutil.copytree(ROOT, P, ignore=shutil.ignore_patterns('.git', 'node_modules', '.env', 'c', 'out', '__pycache__'))
    with open(os.path.join(P, 'app', 'audio', 'manifest.json'), 'w') as f:
        f.write('{"lo":{},"en":{}}')
    env = {k: v for k, v in os.environ.items() if not k.startswith('AZURE') and 'proxy' not in k.lower()}
    env.update(PYTHONUTF8='1', PYTHONDONTWRITEBYTECODE='1')
    runner = os.path.join(P, 'tools', '_run.py')
    with open(runner, 'w') as f:  # same script, pointed at the stand-in server, with no waiting
        f.write(f'import make_audio as m, sys\nm.URL = "http://127.0.0.1:{server.server_port}/{{region}}"\nm.FREE_GAP = 0\nm.time.sleep = lambda s: None\nm.main()\n')

    def run(*a):
        r = subprocess.run([sys.executable, *a], cwd=tmp, env=env, capture_output=True, text=True, encoding='utf-8')
        return r.returncode, r.stdout + r.stderr

    audio = lambda *a: run(runner, *a)
    clips = lambda: sorted(os.listdir(os.path.join(P, 'app', 'audio', 'c')))
    manifest = lambda: json.load(open(os.path.join(P, 'app', 'audio', 'manifest.json'), encoding='utf-8'))
    envfile = os.path.join(P, '.env')

    # the script and the app agree on which texts need a clip
    js = subprocess.run(['node', '--input-type=module', '-e',
                         'import { load } from "./tests/load.mjs"; const c = await load(); console.log(JSON.stringify(c.audioTexts()))'],
                        cwd=ROOT, capture_output=True, text=True, encoding='utf-8')
    ok(js.returncode == 0, js.stderr)
    want = json.loads(js.stdout)
    py = subprocess.run([sys.executable, '-c', 'import json; from content import Course; print(json.dumps(Course().audio_texts()))'],
                        cwd=os.path.join(P, 'tools'), env=env, capture_output=True, text=True)
    lo, en = json.loads(py.stdout)
    ok(set(lo) == set(want['lo']) and set(en) == set(want['en']), 'the audio script and the app list different texts')

    # no key, misnamed key file, wrong key
    code, out = audio()
    ok(code == 1 and 'No key found' in out and not Fake.seen, 'should stop without a key: ' + out)
    code, out = audio('--plan')
    ok(code == 0 and 'to make' in out and not Fake.seen, 'the plan must not need a key')
    open(envfile + '.txt', 'w').write('AZURE_SPEECH_KEY=k3y\n')
    code, out = audio()
    ok('Rename it' in out and not Fake.seen, 'should explain .env.txt')
    os.remove(envfile + '.txt')
    open(envfile, 'w').write('AZURE_SPEECH_KEY=wrong\nAZURE_SPEECH_REGION=eastus\n')
    code, out = audio()
    ok(code == 1 and 'said no to the key' in out and 'wrong' not in out and clips() == [], 'wrong key: ' + out)

    # one unit, with Notepad's old file format, a slow-down, a server error and an empty clip on the way
    open(envfile, 'wb').write('AZURE_SPEECH_KEY = "k3y"\r\nAZURE_SPEECH_REGION = Southeast Asia\r\n'.encode('utf-16'))
    Fake.seen.clear()
    Fake.script[:] = [200, 429, 500, 'empty']
    code, out = audio('--only', '1')
    ok(code == 0, out)
    one = clips()
    m = manifest()
    ok(m['lo']['ສະບາຍດີ'][0].endswith('-f.mp3') and m['lo']['ສະບາຍດີ'][1].endswith('-m.mp3') and m['en']['hello'], 'unit 1 clips listed')
    ok('ແມ່' not in m['lo'], 'only unit 1 was made')
    ok(sum(1 for s in Fake.seen if s[0] == 200) == len(one), 'one good answer per clip')
    ok({s[2] for s in Fake.seen} == {'audio-24khz-48kbitrate-mono-mp3'}, 'sound format')
    ok(all('k3y' not in open(os.path.join(P, 'app', 'audio', 'manifest.json'), encoding='utf-8').read() for _ in [0]), 'no key in the app')

    # the rest: nothing is made twice
    Fake.seen.clear()
    code, out = audio()
    ok(code == 0, out)
    full, m = clips(), manifest()
    ok(len(Fake.seen) == len(full) - len(one), 'finished clips are not made again')
    ok(set(m['lo']) == set(want['lo']) and set(m['en']) == set(want['en']), 'every text has a clip')
    ok(all(len(v) == 2 for v in m['lo'].values()), 'both voices')
    ok(set(full) == {f[2:] for v in m['lo'].values() for f in v} | {f[2:] for f in m['en'].values()}, 'no stray files')
    ok(not [s for s in Fake.seen if re.search(r'[ຂ-ໝ] [ກ-ໝ]', re.sub('<[^>]*>', '', s[1])) or '/' in re.sub('<[^>]*>', '', s[1])], 'no word spaces or slashes are read out')
    Fake.seen.clear()
    code, out = audio()
    ok(code == 0 and not Fake.seen, 'a second run does nothing')

    # corrections: a renamed word, a new sentence, a tick, and three mistakes
    table = os.path.join(P, 'review', 'corrections.csv')
    code, out = run(os.path.join(P, 'tools', 'make_sheets.py'))
    ok(code == 0, out)
    rows = list(csv.DictReader(open(table, encoding='utf-8-sig', newline='')))
    row = lambda k, v: next(r for r in rows if r[k] == v)
    row('lao', 'ນ້ອງຊາຍ')['new_lao'] = 'ນ້ອງບ່າວ'
    row('id', 's01-03')['new_lao'] = 'ຂ້ອຍສະບາຍດີ ຂອບໃຈ'
    row('id', 's02-01')['checked'] = 'yes'
    row('id', 's02-02')['new_english'] = "I'm called Anna."
    row('id', 's01-05')['new_lao'] = 'ດີ ຄຳບໍ່ມີ'
    row('lao', 'ດີ')['new_lao'] = 'good'
    row('id', 's01-06')['id'] = 'nothing'
    row('id', 'nothing')['checked'] = 'yes'
    with open(table, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, rows[0])
        w.writeheader()
        w.writerows(rows)
    code, out = run(os.path.join(P, 'tools', 'apply_corrections.py'))
    ok(code == 0 and out.count('was skipped') == 3 and '4 corrections are in' in out, out)
    u1, u2, u3 = (json.load(open(os.path.join(P, 'app', 'content', 'units', f'u0{n}.json'), encoding='utf-8')) for n in (1, 2, 3))
    ok('ນ້ອງຊາຍ' not in json.dumps(u3, ensure_ascii=False), 'a renamed word changes in every sentence')
    ok(next(w for w in u3['words'] if w['lo'] == 'ນ້ອງບ່າວ')['rom'] == 'nɔ̂ɔng-baao', 'pronunciation is worked out again')
    ok(u1['sentences'][2]['lo'] == 'ຂ້ອຍ ສະບາຍດີ ຂອບໃຈ', 'a sentence typed without spaces is split into words')
    ok(u2['sentences'][0].get('checked') and u2['sentences'][1]['en'] == "I'm called Anna.", 'ticks and English fixes')
    # the ways Excel can save the table
    keep = open(table, 'rb').read()
    odd = os.path.join(tmp, 'odd.csv')
    line = 'id;lao;new_english\r\ns01-04;ດີ ບໍ ?;Good, no?\r\n'
    for name, data in (('semicolons', line.encode('utf-8-sig')), ('tabs', line.replace(';', '\t').replace('Good, no', 'Is it any good').encode('utf-16'))):
        open(odd, 'wb').write(data)
        code, out = run(os.path.join(P, 'tools', 'apply_corrections.py'), odd)
        ok(code == 0 and '1 corrections are in' in out, f'a table with {name}: {out}')
    for name, data in (('question marks', 'id,lao,new_lao\r\ns01-04,?? ?? ?,?? ???\r\n'.encode()), ('an old Windows encoding', 'id,lao,note\r\ns01-04,x,caf\u00e9\r\n'.encode('cp1252'))):
        open(odd, 'wb').write(data)
        code, out = run(os.path.join(P, 'tools', 'apply_corrections.py'), odd)
        ok(code == 1 and 'CSV UTF-8' in out, f'a table with {name} is refused: {out}')
    ok(open(table, 'rb').read().count(b'\n') == keep.count(b'\n'), 'the main table is left alone')
    code, out = run(os.path.join(P, 'tools', 'apply_corrections.py'))
    ok(code == 1 and out.count('was skipped') == 2, 'mistakes stay in the table: ' + out)

    # only the clips for changed text are made, and the old ones go
    Fake.seen.clear()
    code, out = audio()
    changed = {re.sub('<[^>]*>', '', s[1]) for s in Fake.seen}
    ok(code == 0 and 0 < len(Fake.seen) < 20 and all('ນ້ອງບ່າວ' in t or t in ('ຂ້ອຍສະບາຍດີຂອບໃຈ', "I'm called Anna.", 'Is it any good?') for t in changed), f'only changed clips: {changed}')
    ok('Removed' in out and len(clips()) == len({f for v in manifest()['lo'].values() for f in v} | set(manifest()['en'].values())), 'old clips are cleared out')
    print(f'PASS Windows tools: {checks} checks')
finally:
    server.shutdown()
    shutil.rmtree(tmp, ignore_errors=True)
