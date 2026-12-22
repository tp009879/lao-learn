#!/usr/bin/env python3
"""Get the app folder ready to publish. Safe to run as often as you like.

    python tools/build.py

1. Copies your own icons from the icons folder over the stand-ins, if you have added them.
2. Lists every file the app needs offline, so phones pick up the new version.
Needs nothing but Python.
"""
import hashlib, json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'app')
ICONS = ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-1024.png', 'icon.svg']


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
    out = []
    for folder, dirs, files in os.walk(APP):
        dirs.sort()
        rel = os.path.relpath(folder, APP).replace(os.sep, '/')
        if rel == 'audio/c' or rel.startswith('audio/c/'):
            continue  # clips are saved separately, a few at a time
        for f in sorted(files):
            path = f if rel == '.' else f'{rel}/{f}'
            if f.startswith('.') or f in ('Thumbs.db', 'sw.js', 'precache.json'):
                continue
            out.append(path)
    return out


def build():
    icons = copy_icons()
    join_licenses()
    files = app_files()
    h = hashlib.sha256()
    for f in files:
        h.update(f.encode())
        with open(os.path.join(APP, f), 'rb') as fh:
            data = fh.read()
        if f.rsplit('.', 1)[-1] in ('js', 'json', 'css', 'html', 'svg', 'webmanifest'):
            data = data.replace(b'\r\n', b'\n')
        h.update(hashlib.sha256(data).digest())
    sw = os.path.join(APP, 'sw.js')
    text = open(sw, encoding='utf-8').read()
    h.update(re.sub(r"const VERSION = '[^']*'", '', text).replace('\r\n', '\n').encode())
    version = h.hexdigest()[:12]
    with open(os.path.join(APP, 'precache.json'), 'w', encoding='utf-8', newline='\n') as fh:
        json.dump({'version': version, 'files': [f'./{f}' for f in files]}, fh, indent=1)
        fh.write('\n')
    new = re.sub(r"const VERSION = '[^']*'", f"const VERSION = '{version}'", text)
    if new != text:
        with open(sw, 'w', encoding='utf-8', newline='\n') as fh:
            fh.write(new)
    return version, len(files), icons


if __name__ == '__main__':
    version, n, icons = build()
    if icons:
        print('Your icons are in place:', ', '.join(icons))
    elif not os.path.isdir(os.path.join(ROOT, 'icons')):
        print('No icons folder found, so the stand-in icons are used.')
    print(f'App version {version}, {n} files ready for offline use.')
    sys.exit(0)
