#!/usr/bin/env python3
"""Make every sound clip with Azure text to speech.

    python tools/make_audio.py            make the clips that are missing or whose text changed
    python tools/make_audio.py --plan     only show what would be made. Needs no key and costs nothing
    python tools/make_audio.py --only 1   make only unit 1 for now (good for a first try)

Put these two lines in a file called .env in the main folder (copy .env.example):
    AZURE_SPEECH_KEY=your key
    AZURE_SPEECH_REGION=your region, for example southeastasia

You can stop at any time with Ctrl+C and run it again later. It carries on where it stopped.
Needs nothing but Python 3.8 or newer.
"""
import argparse, hashlib, json, os, re, sys, time, urllib.error, urllib.request
from xml.sax.saxutils import escape
from content import ROOT, Course

LAO = [('f', 'lo-LA-KeomanyNeural'), ('m', 'lo-LA-ChanthavongNeural')]
ENGLISH = 'en-US-JennyNeural'
RATE = '-8%'  # a touch slower than normal speech. The app's slow button slows clips down further
FORMAT = 'audio-24khz-48kbitrate-mono-mp3'  # Drive mode joins clips and relies on this exact format
RECIPE = 1  # raise this to remake every clip
AUDIO = os.path.join(ROOT, 'app', 'audio')
CLIPS = os.path.join(AUDIO, 'c')
MANIFEST = os.path.join(AUDIO, 'manifest.json')
URL = 'https://{region}.tts.speech.microsoft.com/cognitiveservices/v1'
FREE_GAP = 60 / 20 + 0.1  # the free Azure plan allows 20 clips a minute


def spoken_lao(lo):
    """Written with spaces between words in the course files, without them in real Lao."""
    parts = [''.join(p.split()) for p in lo.split('/')]
    return '<break time="350ms"/>'.join(escape(p) for p in parts if p)


def spoken_english(en):
    s = en.replace('yes/no', 'yes or no').replace('…', '').replace(' / ', ', ')
    s = re.sub(r'\s*\(([^)]*)\)\s*', lambda m: f', {m.group(1)}, ', s).strip(' ,')
    return escape(re.sub(r'\s+([?!.,])', r'\1', re.sub(r'\s+', ' ', s)))


def ssml(voice, body):
    lang = voice[:5]
    if lang == 'lo-LA':
        body = f'<prosody rate="{RATE}">{body}</prosody>'
    return f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{lang}"><voice name="{voice}">{body}</voice></speak>'


def clip_name(voice, body):
    return hashlib.sha256(f'{RECIPE}|{FORMAT}|{ssml(voice, body)}'.encode()).hexdigest()[:16] + '.mp3'


def plan(c, only=None):
    """[(kind, text, slot, voice, body, file name)] in lesson order."""
    lo, en = c.audio_texts()
    if only:
        u = c.units[only - 1]
        near = set()
        for w in u['words'] + u['sentences']:
            near |= {w['lo'], w['en']}
        for t in u['talks']:
            for l in t['lines']:
                near |= {l['lo']} | {w['lo'] for w in l.get('wrong', [])}
        lo, en = [x for x in lo if x in near], [x for x in en if x in near]
    jobs = []
    for text in lo:
        body = spoken_lao(text)
        for slot, (tag, voice) in enumerate(LAO):
            jobs.append(('lo', text, slot, voice, body, clip_name(voice, body)[:-4] + f'-{tag}.mp3'))
    for text in en:
        body = spoken_english(text)
        jobs.append(('en', text, 0, ENGLISH, body, clip_name(ENGLISH, body)))
    return jobs


def looks_like_mp3(data):
    return len(data) > 300 and (data[:3] == b'ID3' or (data[0] == 0xFF and data[1] & 0xE0 == 0xE0))


def good(name):
    path = os.path.join(CLIPS, name)
    if not os.path.isfile(path):
        return False
    with open(path, 'rb') as f:
        return looks_like_mp3(f.read())


def put(path, data):
    with open(path + '.new', 'wb') as f:
        f.write(data)
    os.replace(path + '.new', path)


def write_manifest(jobs, have):
    m = {'lo': {}, 'en': {}}
    for kind, text, slot, _, _, name in jobs:
        if name in have:
            if kind == 'lo':
                m['lo'].setdefault(text, []).append('c/' + name)
            else:
                m['en'][text] = 'c/' + name
    put(MANIFEST, (json.dumps(m, ensure_ascii=False, indent=0) + '\n').encode())


def read_env():
    values = {}
    path = os.path.join(ROOT, '.env')
    if not os.path.isfile(path) and os.path.isfile(path + '.txt'):
        sys.exit('Your file is called ".env.txt". Rename it to ".env".\n'
                 'In File Explorer, turn on View > Show > File name extensions to see the full name.')
    if os.path.isfile(path):
        raw = open(path, 'rb').read()
        text = raw.decode('utf-16') if raw[:2] in (b'\xff\xfe', b'\xfe\xff') else raw.decode('utf-8-sig')
        for line in text.splitlines():
            if '=' in line and not line.lstrip().startswith('#'):
                k, v = line.split('=', 1)
                values[k.strip()] = v.strip().strip('"\'')
    key = os.environ.get('AZURE_SPEECH_KEY') or values.get('AZURE_SPEECH_KEY', '')
    region = os.environ.get('AZURE_SPEECH_REGION') or values.get('AZURE_SPEECH_REGION', '')
    region = region.lower().replace(' ', '')
    if not key or 'your' in key.lower():
        sys.exit('No key found. Copy .env.example to .env in the main folder, then put your key and region in it.')
    if not re.fullmatch(r'[a-z0-9]+', region) or 'your' in region:
        sys.exit('AZURE_SPEECH_REGION in .env should be the short name from Azure, for example southeastasia.')
    return key, region


class Azure:
    def __init__(self, key, region):
        self.key, self.url = key, URL.format(region=region)
        self.gap, self.last = 0.0, 0.0

    def make(self, voice, body):
        req = urllib.request.Request(self.url, data=ssml(voice, body).encode(), method='POST', headers={
            'Ocp-Apim-Subscription-Key': self.key, 'Content-Type': 'application/ssml+xml',
            'X-Microsoft-OutputFormat': FORMAT, 'User-Agent': 'lao-learn'})
        for attempt in range(1, 9):
            time.sleep(max(0, self.last + self.gap - time.monotonic()))
            self.last = time.monotonic()
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    data = r.read()
                if looks_like_mp3(data):
                    return data
                problem = 'Azure sent an empty clip'
            except urllib.error.HTTPError as err:
                if err.code == 401:
                    sys.exit('\nAzure said no to the key. Check that the key and the region in .env belong together.')
                if err.code == 403:
                    sys.exit('\nAzure refused. The free allowance for this month may be used up. Finished clips are saved. Run this again later.')
                if err.code == 400:
                    raise ValueError('Azure could not read this text')
                problem = f'Azure answered {err.code}'
                if err.code == 429:
                    if not self.gap:
                        print('\n  Azure asked for a slower pace. Going at 20 clips a minute from here.')
                    self.gap = FREE_GAP
                    wait = err.headers.get('Retry-After', '')
                    time.sleep(min(60, int(wait)) if wait.isdigit() else 5 * attempt)
                    continue
            except (urllib.error.URLError, TimeoutError, ConnectionError) as err:
                problem = f'no connection ({getattr(err, "reason", err)})'
            time.sleep(min(30, 2 ** attempt / 2))
        raise ConnectionError(problem)


def clock(seconds):
    m = round(seconds / 60)
    return f'{m // 60} h {m % 60} min' if m >= 60 else f'{max(1, m)} min'


def main():
    # Some programs set this for the whole PC. It makes Python write its connection keys to a file it may not
    # be allowed to open, and then nothing can connect. This script never needs it.
    os.environ.pop('SSLKEYLOGFILE', None)
    ap = argparse.ArgumentParser(description='Make the sound clips for Lao Learn.')
    ap.add_argument('--plan', action='store_true', help='show what would be made, without using Azure')
    ap.add_argument('--only', type=int, metavar='UNIT', help='only the clips for one unit')
    args = ap.parse_args()
    c = Course()
    if args.only is not None and not 1 <= args.only <= len(c.units):
        sys.exit(f'Units go from 1 to {len(c.units)}.')
    everything = plan(c)
    os.makedirs(CLIPS, exist_ok=True)
    have = {j[5] for j in everything if good(j[5])}
    todo, seen = [], set(have)
    for job in plan(c, args.only):
        if job[5] not in seen:
            seen.add(job[5])
            todo.append(job)
    letters = sum(len(re.sub('<[^>]+>', '', j[4])) for j in todo)
    print(f'{len({j[5] for j in everything})} clips in all. {len(have)} are ready, {len(todo)} to make ({letters:,} letters).')
    if args.plan:
        if todo:
            print(f'On the free Azure plan that takes about {clock(len(todo) * FREE_GAP)}. A paid plan is much faster.')
        return
    bad = []
    if todo:
        key, region = read_env()
        azure = Azure(key, region)
        began = time.monotonic()
        try:
            for n, (kind, text, _, voice, body, name) in enumerate(todo, 1):
                try:
                    data = azure.make(voice, body)
                except ValueError as err:
                    bad.append(f'{text}: {err}')
                    continue
                put(os.path.join(CLIPS, name), data)
                have.add(name)
                left = (time.monotonic() - began) / n * (len(todo) - n)
                print(f'\r  {n} of {len(todo)}, about {clock(left)} left   ', end='', flush=True)
                if n % 25 == 0:
                    write_manifest(everything, have)
        except KeyboardInterrupt:
            print('\nStopped. Finished clips are saved. Run this again to carry on.')
        except ConnectionError as err:
            print(f'\nStopped: {err}. Finished clips are saved. Run this again to carry on.')
        except SystemExit as err:  # a refused key or quota: keep what is done, then explain
            finish(everything, have, bad)
            raise err
        print()
    finish(everything, have, bad)
    if len(have) < len({j[5] for j in everything}):
        print('Some clips are still missing. The app uses the ones that are ready and stays silent for the rest.')
        sys.exit(1 if todo and not args.only else 0)


def finish(everything, have, bad):
    wanted = {j[5] for j in everything}
    if wanted <= have:  # clear out clips whose text has changed, once the new ones exist
        old = [f for f in os.listdir(CLIPS) if re.fullmatch(r'[0-9a-f]{16}(-[fm])?\.mp3', f) and f not in wanted]
        for f in old:
            os.remove(os.path.join(CLIPS, f))
        if old:
            print(f'Removed {len(old)} clips that are no longer used.')
    write_manifest(everything, have)
    import build
    version, _, _ = build.build()
    for b in bad:
        print('  Not made: ' + b)
    size = sum(os.path.getsize(os.path.join(CLIPS, f)) for f in have) / 1e6
    print(f'{len(have)} clips ready ({size:.0f} MB). App version {version}. Commit and push to put them online.')


if __name__ == '__main__':
    main()
