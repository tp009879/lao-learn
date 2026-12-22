"""Reads and writes the course files. Used by the other tools."""
import json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lao_rom

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, 'app', 'content')
PUNCT = {'/', '?', '!', ','}


def j(x):
    return json.dumps(x, ensure_ascii=False)


def read(name):
    with open(os.path.join(CONTENT, name), encoding='utf-8') as f:
        return json.load(f)


def write(name, text):
    json.loads(text)  # never save a broken file
    path = os.path.join(CONTENT, name)
    with open(path + '.new', 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    os.replace(path + '.new', path)


def unit_text(u):
    """One word or sentence per line, so changes are easy to see."""
    out = ['{'] + [f'  {j(k)}: {j(u[k])},' for k in ('id', 'title', 'icon', 'color', 'blurb')]
    for k in ('tips', 'lessons', 'words', 'sentences'):
        out += [f'  {j(k)}: [', ',\n'.join('    ' + j(x) for x in u[k]), '  ],']
    talks = []
    for t in u['talks']:
        title = f', "title": {j(t["title"])}' if 'title' in t else ''
        talks.append('    {"id": ' + j(t['id']) + title + ', "lines": [\n' + ',\n'.join('      ' + j(x) for x in t['lines']) + '\n    ]}')
    out += ['  "talks": [', ',\n'.join(talks), '  ]', '}']
    return '\n'.join(out) + '\n'


def nested_text(x):
    """Same idea for the alphabet, tones and course files."""
    def go(x, ind, depth):
        flat = j(x)
        if not isinstance(x, (dict, list)) or (len(flat) < 230 and depth > 1):
            return flat
        pad = ' ' * ind
        if isinstance(x, dict):
            return '{\n' + ',\n'.join(f'{pad}  {j(k)}: {go(v, ind + 2, depth + 1)}' for k, v in x.items()) + f'\n{pad}}}'
        return '[\n' + ',\n'.join(f'{pad}  {go(v, ind + 2, depth + 2)}' for v in x) + f'\n{pad}]'
    return go(x, 0, 0) + '\n'


class Course:
    def __init__(self):
        self.meta = read('course.json')
        self.units = [read(f'units/u{n:02d}.json') for n in range(1, self.meta['units'] + 1)]
        self.alphabet = read('alphabet.json')
        self.tones = read('tones.json')

    def save(self):
        write('course.json', nested_text(self.meta))
        for u in self.units:
            write(f'units/u{u["id"]:02d}.json', unit_text(u))
        write('alphabet.json', nested_text(self.alphabet))
        write('tones.json', nested_text(self.tones))

    # ---------- looking things up ----------
    def words(self):
        return {w['lo']: w for u in self.units for w in u['words']}

    def rom_of(self, lo):
        words = self.words()
        out = []
        for t in lo.split():
            if t == '/':
                out.append(',')
            elif t in PUNCT:
                out.append(t)
            elif t in words:
                out.append(words[t]['rom'])
            elif t in self.meta['names']:
                out.append(self.meta['names'][t]['rom'])
            else:
                out.append(lao_rom.romanize(t))
        return re.sub(r' ([,?!])', r'\1', ' '.join(out))

    def extras(self):
        """Words used only in the Alphabet and Tones sections: {lao: [entries]}"""
        taught = self.words()
        found = {}

        def walk(x):
            if isinstance(x, dict):
                if 'lo' in x and 'rom' in x and 'en' in x and x['lo'] not in taught:
                    found.setdefault(x['lo'], []).append(x)
                for v in x.values():
                    walk(v)
            elif isinstance(x, list):
                for v in x:
                    walk(v)
        walk(self.tones)
        walk(self.alphabet)
        return found

    def rows(self):
        """Everything a Lao speaker can check: (unit, kind, id, lao, pronunciation, english, entry)"""
        for u in self.units:
            for w in u['words']:
                yield u['id'], 'word', w['id'], w['lo'], w['rom'], w['en'], w
            for s in u['sentences']:
                yield u['id'], 'sentence', s['id'], s['lo'], self.rom_of(s['lo']), s['en'], s
            for t in u['talks']:
                for n, l in enumerate(t['lines'], 1):
                    yield u['id'], 'conversation', f'{t["id"]}.{n}', l['lo'], self.rom_of(l['lo']), l['en'], l
                    for k, w in enumerate(l.get('wrong', []), 1):
                        yield u['id'], 'wrong reply', f'{t["id"]}.{n}x{k}', w['lo'], self.rom_of(w['lo']), w['en'], w
        for lo, entries in self.extras().items():
            yield 0, 'alphabet or tones', f'extra:{lo}', lo, entries[0]['rom'], entries[0]['en'], entries[0]

    def numbered(self):
        """The same rows with their short number in front."""
        count = {}
        for r in self.rows():
            k = r[:2]
            count[k] = count.get(k, 0) + 1
            yield (ref(r[0], r[1], r[2], count[k]), *r)

    def audio_texts(self):
        """Every text that needs a clip. Must match Course.audioTexts() in app/js/course.js (a test checks)."""
        lo, en = {}, {}
        for u in self.units:
            for w in u['words'] + u['sentences']:
                lo[w['lo']] = en[w['en']] = True
            for t in u['talks']:
                for l in t['lines']:
                    for x in [l] + l.get('wrong', []):
                        lo[x['lo']] = True
        for name in self.meta['names']:
            lo[name] = True
        for x in self.alphabet['consonants'] + self.alphabet['vowels']:
            lo[x['say']] = True
        for x in self.alphabet['reading'] + [w for s in self.tones['sets'] for w in s['words']]:
            lo[x['lo']] = True
        return list(lo), list(en)


def ref(unit, kind, id_, n):
    """The short number printed on the review sheets."""
    return f'w{unit:02d}-{n:02d}' if kind == 'word' else f'x-{n:02d}' if kind == 'alphabet or tones' else id_


def show(lo):
    """Lao the way people write it, without spaces between words."""
    return ''.join(' ' if t == '/' else t for t in lo.split())
