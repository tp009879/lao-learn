#!/usr/bin/env python3
"""Make the finished app: everything in the dist folder, ready to publish.

    python tools/build.py

1. Copies your own icons from the icons folder over the stand-ins, if you have added them.
2. Copies the app into dist, and only files that belong in it.
3. Lists every file with its fingerprint, so phones can save the app, check it, and notice a new version.
4. Stops if a key, a .env file or a missing sound clip would be published.

Cloudflare Pages runs this same command. Needs nothing but Python.
"""
import datetime, hashlib, json, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'app')
DIST = os.path.join(ROOT, 'dist')
ICONS = ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-1024.png', 'icon.svg']
# where files may be, and which kinds
ALLOWED = {
    '': {'index.html', 'licenses.txt', 'manifest.webmanifest', 'sw.js', '404.html', '_headers'},
    'js': {'.js'}, 'css': {'.css'}, 'fonts': {'.woff2'}, 'icons': {'.png', '.svg'}, 'img': {'.svg'},
    'content': {'.json'}, 'content/units': {'.json'}, 'audio': {'.json'}, 'audio/c': {'.mp3'},
}
NOT_SAVED = {'sw.js', '404.html', '_headers'}  # published, but not part of the copy on the phone
TEXT = {'.js', '.json', '.css', '.html', '.svg', '.webmanifest', '.txt', ''}
SKIP = {'Thumbs.db', 'desktop.ini', '.DS_Store', '.gitkeep'}
SECRETS = [
    (re.compile(rb'(?i)(speech_key|subscription[-_ ]?key|api[-_ ]?key|client[-_ ]?secret|password)["\']?\s*[:=]\s*["\']?[A-Za-z0-9+/_\-]{16,}'), 'something that looks like a key'),
    (re.compile(rb'-----BEGIN [A-Z ]*PRIVATE KEY-----'), 'a private key'),
    (re.compile(rb'\b(ghp_|github_pat_|sk-|AKIA)[A-Za-z0-9_\-]{16,}'), 'an access token'),
    (re.compile(rb'(?<![0-9A-Za-z])[0-9A-Za-z]{84}(?![0-9A-Za-z])'), 'something shaped like an Azure key'),
]


class Problem(SystemExit):
    def __init__(self, text):
        super().__init__(f'The app was NOT built. {text}')


def copy_icons():
    src = os.path.join(ROOT, 'icons')
    if not os.path.isdir(src):
        return []
    done = []
    for name in ICONS:
        a, b = os.path.join(src, name), os.path.join(APP, 'icons', name)
        if os.path.isfile(a) and open(a, 'rb').read() != (open(b, 'rb').read() if os.path.isfile(b) else None):
            shutil.copyfile(a, b)
            done.append(name)
    return done


def join_licenses():
    """The license texts have to travel with the app."""
    folder = os.path.join(ROOT, 'LICENSES')
    if not os.path.isdir(folder):
        return
    parts = []
    for name in sorted(os.listdir(folder)):
        with open(os.path.join(folder, name), encoding='utf-8-sig') as f:
            parts.append(f'{name[:-4]}\n{"=" * len(name[:-4])}\n\n{f.read().strip()}\n')
    with open(os.path.join(APP, 'licenses.txt'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n\n'.join(parts))


def app_files():
    """Every file to publish. Anything that does not belong in the app stops the build."""
    with open(os.path.join(APP, 'audio', 'manifest.json'), encoding='utf-8') as f:
        m = json.load(f)
    clips = {f'audio/{c}' for v in m.get('lo', {}).values() for c in v} | {f'audio/{c}' for c in m.get('en', {}).values()}
    out = []
    for folder, dirs, files in os.walk(APP):
        dirs.sort()
        rel = os.path.relpath(folder, APP).replace(os.sep, '/')
        rel = '' if rel == '.' else rel
        for name in sorted(files):
            path = f'{rel}/{name}' if rel else name
            if name in SKIP:
                continue
            allowed = ALLOWED.get(rel, set())
            if name not in allowed and (not rel or os.path.splitext(name)[1] not in allowed or name.startswith('.')):
                raise Problem(f'app/{path} does not belong in the app. Move it somewhere else and try again.')
            if rel == 'audio/c' and path not in clips:
                continue  # an old clip that no word uses any more
            out.append(path)
    gone = sorted(clips - set(out))
    if gone:
        raise Problem(f'{len(gone)} sound clips are listed but missing, for example app/{gone[0]}. Run make-audio.bat again.')
    return out


def own_keys():
    """The values in .env on this computer, so they can never slip into the app."""
    path = os.path.join(ROOT, '.env')
    if not os.path.isfile(path):
        return []
    with open(path, 'rb') as f:
        raw = f.read()
    text = raw.decode('utf-16' if raw[:2] in (b'\xff\xfe', b'\xfe\xff') else 'utf-8-sig', errors='replace')  # Notepad can save either
    pairs = [line.split('=', 1) for line in text.splitlines() if '=' in line and not line.lstrip().startswith('#')]
    return [v.strip().strip('"\'').encode() for k, v in pairs if 'KEY' in k.upper() and len(v.strip().strip('"\'')) >= 8]


def check_secrets(path, data, keys):
    if any(k in data for k in keys):
        raise Problem(f'Your key from .env is inside app/{path}. Remove it first.')
    if os.path.splitext(path)[1] in TEXT:
        for pattern, what in SECRETS:
            if pattern.search(data):
                raise Problem(f'app/{path} contains {what}. Remove it first.')


def built_on():
    """The day of the last change, or today when git is not there."""
    try:
        day = subprocess.run(['git', 'log', '-1', '--format=%cs'], cwd=ROOT, capture_output=True, text=True, timeout=20).stdout.strip()
        if re.fullmatch(r'\d{4}-\d\d-\d\d', day):
            return day
    except (OSError, subprocess.SubprocessError):
        pass
    return datetime.date.today().isoformat()


def build():
    icons = copy_icons()
    join_licenses()
    paths = app_files()
    if len(paths) + 1 > 20000:
        raise Problem('Cloudflare Pages takes 20,000 files at most.')
    keys = own_keys()
    data = {}
    whole = hashlib.sha256()
    for p in paths:
        with open(os.path.join(APP, p), 'rb') as f:
            d = f.read()
        if os.path.splitext(p)[1] in TEXT:
            d = d.replace(b'\r\n', b'\n')  # the same version on Windows and on Cloudflare
        if len(d) > 25 * 1024 * 1024:
            raise Problem(f'app/{p} is larger than the 25 MB Cloudflare Pages allows.')
        check_secrets(p, d, keys)
        data[p] = d
        if p not in ('404.html', '_headers'):
            whole.update(p.encode() + b'\0' + hashlib.sha256(d).digest())
    version = whole.hexdigest()[:12]
    page = data['index.html'].replace(b'name="app-version" content="dev"', f'name="app-version" content="{version}"'.encode())
    if page == data['index.html']:
        raise Problem('app/index.html has lost its app-version line.')
    data['index.html'] = page

    if os.path.isdir(DIST):
        if os.listdir(DIST) and not os.path.isfile(os.path.join(DIST, 'precache.json')):
            raise Problem('The dist folder holds something else. Move it away and try again.')
        shutil.rmtree(DIST)
    for p, d in data.items():
        to = os.path.join(DIST, *p.split('/'))
        os.makedirs(os.path.dirname(to), exist_ok=True)
        with open(to, 'wb') as f:
            f.write(d)
    files = [[p, hashlib.sha256(d).hexdigest()[:16], len(d)] for p, d in data.items() if p not in NOT_SAVED]
    files.sort(key=lambda f: (f[0].startswith('audio/c/'), f[0]))
    with open(os.path.join(DIST, 'precache.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump({'version': version, 'built': built_on(), 'files': files}, f, separators=(',', ':'))
    return version, len(files), icons


if __name__ == '__main__':
    version, n, icons = build()
    if icons:
        print('Your icons are in place:', ', '.join(icons))
    elif not os.path.isdir(os.path.join(ROOT, 'icons')):
        print('No icons folder found, so the stand-in icons are used.')
    print(f'App version {version}: {n} files in dist, ready to publish.')
    sys.exit(0)
