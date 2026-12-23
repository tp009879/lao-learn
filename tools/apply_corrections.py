#!/usr/bin/env python3
"""Build your corrections into the course.

    python tools/apply_corrections.py                     reads review/corrections.csv
    python tools/apply_corrections.py corrections.csv     reads a file exported from the app

In the table, fill in only what should change:
    checked            yes, if a Lao speaker says the row is right as it is
    new_lao            better Lao. In sentences, put a space between words
    new_pronunciation  leave empty to work it out from the Lao
    new_english        better English
A changed row counts as checked. Sound clips are remade only for Lao that changed.
"""
import csv, os, sys, time
import content
import lao_rom
from content import ROOT, PUNCT, Course

DEFAULT = os.path.join(ROOT, 'review', 'corrections.csv')
SPEAKER = 'Your review'  # shown as the source of a word you ticked or changed


def read_table(path):
    """Read the table however Excel saved it."""
    raw = open(path, 'rb').read()
    try:
        text = raw.decode('utf-16') if raw[:2] in (b'\xff\xfe', b'\xfe\xff') else raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = ''
    first = text.split('\n', 1)[0]
    rows = list(csv.DictReader(text.splitlines(), delimiter=max(',;\t', key=first.count)))
    if not text or any('??' in (r.get('lao') or '') + (r.get('new_lao') or '') for r in rows):
        sys.exit('The Lao letters were lost when this file was saved. In Excel, use Save As and pick\n'
                 '"CSV UTF-8 (Comma delimited)". Nothing was changed. To get a clean table back,\n'
                 'delete review\\corrections.csv and run:  python tools\\make_sheets.py')
    if rows and 'id' not in rows[0]:
        sys.exit('That file does not look like a corrections table: it has no id column.')
    return rows


def split_words(c, text):
    """Course words in a sentence. Accepts spaces between words, or none."""
    known = set(c.words()) | set(c.meta['names'])
    out = []
    for q in PUNCT:
        text = text.replace(q, f' {q} ')
    for part in text.split():
        if part in known or part in PUNCT:
            out.append(part)
            continue
        best = [None] * (len(part) + 1)
        best[len(part)] = []
        for i in range(len(part) - 1, -1, -1):
            for k in range(len(part), i, -1):
                if part[i:k] in known and best[k] is not None and (best[i] is None or len(best[k]) + 1 < len(best[i])):
                    best[i] = [part[i:k]] + best[k]
        if best[0] is None:
            raise ValueError(f'"{part}" is not a word in the course. Use course words, or add the word first.')
        out += best[0]
    return ' '.join(out)


def rename(c, old, new):
    swap = lambda lo: ' '.join(new if t == old else t for t in lo.split())
    for u in c.units:
        for s in u['sentences']:
            s['lo'] = swap(s['lo'])
            if 'orders' in s:
                s['orders'] = [swap(o) for o in s['orders']]
        for t in u['talks']:
            for l in t['lines']:
                l['lo'] = swap(l['lo'])
                for w in l.get('wrong', []):
                    w['lo'] = swap(w['lo'])
    for g in c.meta['similar'] + c.meta['lookalikes'] + c.meta['standIns'] + [c.meta['neverSpare'], c.meta['people']]:
        g[:] = [new if x == old else x for x in g]
    c.meta['alsoEnglish'] = {new if k == old else k: v for k, v in c.meta['alsoEnglish'].items()}


def same_word(c, lo):
    """Copies of a word inside the alphabet and tones files."""
    found = []

    def walk(x):
        if isinstance(x, dict):
            if x.get('lo') == lo and 'rom' in x and 'en' in x:
                found.append(x)
            for v in x.values():
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    walk(c.tones)
    walk(c.alphabet)
    return found


def apply_row(c, r):
    get = lambda k: (r.get(k) or '').strip()
    lo, rom, en = get('new_lao'), get('new_pronunciation'), get('new_english')
    checked = get('checked').lower() in ('yes', 'y', 'ok', 'x', 'true', '1')
    if not (lo or rom or en or checked):
        return None
    id_ = get('id')
    if any('A' <= ch <= 'z' for ch in lo):
        raise ValueError('new_lao has English letters in it.')
    for unit, kind, rid, *_, item in c.rows():
        if rid == id_:
            break
    else:
        raise ValueError(f'there is no row called "{id_}".')
    was = item['lo']
    if kind in ('word', 'alphabet or tones'):
        copies = [item] + [x for x in same_word(c, was) if x is not item]
        if lo and lo != was:
            lo = lo.replace(' ', '')
            if lo in c.words():
                raise ValueError(f'"{lo}" is already taught as another word.')
            new_rom = rom or lao_rom.romanize(lo)
            if not new_rom:
                raise ValueError(f'could not work out how "{lo}" sounds. Fill in new_pronunciation too.')
            if kind == 'word':
                rename(c, was, lo)
            rom = new_rom
        for x in copies:
            if lo:
                x['lo'] = lo
            if rom:
                x['rom'] = rom
                if 'tone' in x:
                    marks = {'\u0301': 'high', '\u030c': 'rise', '\u0302': 'fall', '\u0300': 'low'}
                    import unicodedata
                    x['tone'] = next((marks[ch] for ch in unicodedata.normalize('NFD', rom) if ch in marks), 'mid')
            if en:
                x['en'] = en
                if x.get('alt'):
                    x['alt'] = [a for a in x['alt'] if a.lower() != en.lower()]
            x['status'] = 'confirmed'
            if SPEAKER not in x['src']:
                x['src'].append(SPEAKER)
    else:
        if lo:
            item['lo'] = split_words(c, lo)
            if item['lo'] != was:
                item.pop('orders', None)
        if en:
            item['en'] = en
            item.pop('alt', None)
        if kind in ('sentence', 'conversation'):
            item['checked'] = True
    return f'{id_}: {content.show(was)}' + (f' is now {content.show(item["lo"])}' if item['lo'] != was else ' is checked' if not (rom or en) else ' is updated')


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT
    if not os.path.isfile(path):
        sys.exit(f'Cannot find {path}')
    rows = read_table(path)
    c = Course()
    done, bad, used = [], [], []
    for n, r in enumerate(rows, 2):
        try:
            msg = apply_row(c, r)
        except ValueError as err:
            bad.append((n, r, err))
            continue
        if msg:
            done.append(msg)
            used.append(r)
    for m in done:
        print('  ' + m)
    for n, _, err in bad:
        print(f'  Line {n} was skipped: {err}')
    if not done:
        print('Nothing to change. Fill in the checked or new_ columns first.')
        sys.exit(1 if bad else 0)
    c.save()
    # keep a history, then start a fresh table with only the skipped rows still filled in
    log = os.path.join(ROOT, 'review', 'applied.csv')
    new = not os.path.isfile(log)
    keys = ['when', 'id', 'lao', 'pronunciation', 'english', 'checked', 'new_lao', 'new_pronunciation', 'new_english', 'note']
    with open(log, 'a', encoding='utf-8-sig' if new else 'utf-8', newline='') as f:
        w = csv.DictWriter(f, keys, extrasaction='ignore', restval='')
        if new:
            w.writeheader()
        for r in used:
            w.writerow({**r, 'when': time.strftime('%Y-%m-%d %H:%M')})
    import build, make_sheets
    if os.path.abspath(path) == DEFAULT or not os.path.isfile(DEFAULT):
        left = {r['id']: r for _, r, _ in bad}
        with open(DEFAULT, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f)
            w.writerow(make_sheets.COLUMNS)
            for num, _, _, id_, lo, rom, en, _ in c.numbered():
                r = left.get(id_, {})
                w.writerow([num, lo, rom, en] + [r.get(k) or '' for k in make_sheets.FILL_IN] + [id_])
    make_sheets.main()
    version, n, _ = build.build()
    print(f'{len(done)} corrections are in. App version {version}. Commit and push to put them online.')
    if any((r.get('new_lao') or '').strip() for r in used):
        print('Some Lao changed. Run the audio script again to remake just those clips.')


if __name__ == '__main__':
    main()
