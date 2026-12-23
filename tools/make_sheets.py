#!/usr/bin/env python3
"""Make the printable review sheets, the list of unverified words and the corrections table.

    python tools/make_sheets.py

Open review/index.html in a browser to print.
"""
import csv, html, os
from content import ROOT, Course, ref, show

OUT = os.path.join(ROOT, 'review')
COLUMNS = ['ref', 'lao', 'pronunciation', 'english', 'checked', 'new_lao', 'new_pronunciation', 'new_english', 'note', 'id']
FILL_IN = COLUMNS[4:9]
RARE = 'Would you say it like this? We could not find these words together in Lao text.'


def not_found():
    """The lines that were looked up in real Lao text and not found: {id: text}"""
    with open(os.path.join(ROOT, 'data', 'sentences.csv'), encoding='utf-8-sig', newline='') as f:
        return {r['id']: r['lao'] for r in csv.DictReader(f) if r['found'].startswith('not found')}

CSS = '''
@font-face{font-family:Lao;src:url(../app/fonts/lao-looped-var.woff2);font-weight:400 700}
@font-face{font-family:Andika;src:url(../app/fonts/andika-400.woff2);font-weight:400}
@font-face{font-family:Andika;src:url(../app/fonts/andika-700.woff2);font-weight:700}
@page{size:A4;margin:13mm 12mm}
*{box-sizing:border-box}
body{font:11.5pt/1.35 Andika,Lao,sans-serif;color:#17264d;max-width:190mm;margin:0 auto;padding:6mm 0}
h1{font-size:21pt;margin:0 0 1mm}h2{font-size:14pt;margin:7mm 0 2mm;break-after:avoid}
p{margin:0 0 2mm}a{color:#1f4bb8}
.who{display:flex;gap:10mm;margin:4mm 0}.who span{flex:1;border-bottom:1px solid #17264d;padding-bottom:1mm}
table{width:100%;border-collapse:collapse}thead{display:table-header-group}
th{text-align:left;font-size:9.5pt;padding:1mm 1.5mm;border-bottom:2px solid #17264d}
td{padding:1.4mm 1.5mm;border-bottom:1px solid #c9bd9c;vertical-align:top}tr{break-inside:avoid}
.lo{font-family:Lao;font-size:16pt;line-height:1.5;font-weight:500}
.ok{width:9mm;text-align:center}.ok i{display:inline-block;width:5mm;height:5mm;border:1.3px solid #17264d;border-radius:1mm;margin-top:1.2mm}
.fix{width:50mm}.id{width:15mm;white-space:nowrap;font-size:8pt;color:#56628a;padding-top:3mm}
.flag td{background:#fff1cc;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ask{font-size:9.5pt;color:#855600}.me td:nth-child(2){padding-left:9mm}
.tip{border:1px solid #c9bd9c;border-radius:2mm;padding:2mm 3mm;margin-bottom:2mm;break-inside:avoid}
@media screen{body{padding:8mm 5mm}}
'''


def e(s):
    return html.escape(str(s))


def table(rows, lao_width='26%'):
    out = [f'<table><thead><tr><th>Ref</th><th style="width:{lao_width}">Lao</th><th>Pronunciation and English</th><th class="ok">OK</th><th class="fix">Better version</th></tr></thead><tbody>']
    for r in rows:
        cls = ' '.join(c for c in (('flag' if r.get('flag') else ''), r.get('cls', '')) if c)
        ask = f'<div class="ask">{e(r["ask"])}</div>' if r.get('ask') else ''
        out.append(f'<tr class="{cls}"><td class="id">{e(r["id"])}</td><td class="lo" lang="lo">{e(show(r["lo"]))}</td><td>{e(r["rom"])}<br><b>{e(r["en"])}</b>{ask}</td><td class="ok"><i></i></td><td class="fix"></td></tr>')
    return ''.join(out) + '</tbody></table>'


def page(title, body):
    return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{e(title)}</title><style>{CSS}</style></head><body>{body}</body></html>\n'


INTRO = '''<p>Is this what people say in everyday Vientiane Lao? Tick OK, or write the better version on the right.
Shaded rows need the most care. No Lao speaker has checked the sentences yet.</p>
<div class="who"><span>Checked by</span><span>Date</span></div>'''


def unit_page(c, u):
    words = [dict(id=ref(u['id'], 'word', w['id'], n), lo=w['lo'], rom=w['rom'], en=', '.join([w['en']] + w.get('alt', [])), flag=w['status'] != 'confirmed') for n, w in enumerate(u['words'], 1)]
    rare = not_found()

    def look(i, x):
        odd = i in rare and rare[i].replace(' ', '') == x['lo'].replace(' ', '').replace('/', '') and not x.get('checked')
        return dict(flag=odd, ask=RARE if odd else '')
    sents = [dict(id=s['id'], lo=s['lo'], rom=c.rom_of(s['lo']), en=s['en'], **look(s['id'], s)) for s in u['sentences']]
    body = [f'<h1>Unit {u["id"]}: {e(u["title"])}</h1>', INTRO, f'<h2>Words ({len(words)})</h2>', table(words),
            f'<h2>Sentences ({len(sents)})</h2>', table(sents, '36%'), '<h2>Conversations</h2>']
    for t in u['talks']:
        if t.get('title'):
            body.append(f'<h2>{e(t["title"])}</h2>')
        first = t['lines'][0]['who']
        body.append(table([dict(id=f'{t["id"]}.{n}', lo=l['lo'], rom=c.rom_of(l['lo']), en=l['en'], cls='' if l['who'] == first else 'me', **look(f'{t["id"]}.{n}', l)) for n, l in enumerate(t['lines'], 1)], '36%'))
        body.append('<p></p>')
    body.append('<h2>Grammar tips in the app</h2>' + ''.join(f'<div class="tip"><b>{e(t["title"])}</b><br>{e(t["body"])}</div>' for t in u['tips']))
    return page(f'Unit {u["id"]}: {u["title"]}', ''.join(body))


def extra_page(c):
    a, t = c.alphabet, c.tones
    seen = set()

    def entry(w, i, note=''):
        return dict(id=i, lo=w['lo'], rom=w['rom'], en=w['en'], flag=w.get('status') != 'confirmed', ask=note)
    body = ['<h1>Alphabet and tones</h1>', INTRO, '<h2>Consonants</h2>',
            table([dict(id=x['lo'], lo=x['say'], rom=f'{x["sound"]}, {a["classes"][x["cls"]].lower()} class', en=f'{x["word"]["lo"]} {x["word"]["rom"]}: {x["word"]["en"]}', flag=x['word']['status'] != 'confirmed') for x in a['consonants']]),
            '<h2>Vowels</h2>', table([dict(id=x['lo'], lo=x['say'], rom=f'{x["sound"]} ({x["len"]})', en=f'{x["word"]["lo"]} {x["word"]["rom"]}: {x["word"]["en"]}') for x in a['vowels']]),
            '<h2>Words only the tone tells apart</h2>', '<p>Please say each group out loud. Do the words differ the way the pronunciation shows?</p>']
    names = {x['id']: x['name'].lower() for x in t['tones']}
    body.append(table([{**entry(w, s['id']), 'rom': f'{w["rom"]} ({names[w["tone"]]})'} for s in t['sets'] for w in s['words']]))
    rest = []
    for w in a['reading']:
        if w['lo'] not in seen:
            seen.add(w['lo'])
            rest.append(entry(w, f'step {w["level"]}'))
    body += ['<h2>Reading practice</h2>', table(rest)]
    return page('Alphabet and tones', ''.join(body))


def unverified(c):
    out = ['# Unverified', '',
           'Made by `tools/make_sheets.py`. Do not edit by hand: enter fixes in `review/corrections.csv` instead.', '',
           'A word is listed here when fewer than two independent sources agree on it. The app shows an "Unverified" tag on each one.',
           'What each source says is in `data/evidence.csv` and `data/evidence-alphabet-tones.csv`.', '']
    n = 0
    for u in c.units:
        rows = [w for w in u['words'] if w['status'] != 'confirmed']
        if not rows:
            continue
        out += [f'## Unit {u["id"]}: {u["title"]}', '', '| Lao | Pronunciation | English | Backed by |', '|---|---|---|---|']
        for w in rows:
            n += 1
            out.append(f'| {w["lo"]} | {w["rom"]} | {w["en"]} | {", ".join(w["src"]) or "no source found"} |')
        out.append('')
    ex = [(lo, v[0]) for lo, v in c.extras().items() if v[0].get('status') != 'confirmed']
    if ex:
        out += ['## Alphabet and Tones sections', '', '| Lao | Pronunciation | English | Backed by |', '|---|---|---|---|']
        out += [f'| {lo} | {w["rom"]} | {w["en"]} | {", ".join(w.get("src", [])) or "no source found"} |' for lo, w in ex] + ['']
    sents = sum(len(u['sentences']) for u in c.units)
    lines = sum(len(t['lines']) for u in c.units for t in u['talks'])
    checked = sum(1 for r in c.rows() if r[1] in ('sentence', 'conversation') and r[6].get('checked'))
    out += ['## Also not checked by a Lao speaker', '',
            f'- **All {sents} example sentences and {lines} conversation lines.** They were written for this app from the words above and common patterns. `data/sentences.csv` says how much of each one turns up in real Lao text.' + (f' {checked} have since been checked.' if checked else ''),
            '- **The pronunciation of whole sentences.** It is joined from the single words. In fast speech some tones soften.',
            '- **ບໍ (yes/no question).** Northern Illinois University writes it ບໍ, as this app does. Wikipedia writes ບໍ່, the same as "not".',
            '- **ຈືນ (fry).** Wiktionary has both ຈືນ and ຈຶນ. The MOPT dictionary has only ຈຶນ.',
            '- **Three tones come from the spelling rules only:** ໝາກເລັ່ນ (tomato), ເມນູ (menu) and ຕຸກຕຸກ (tuk-tuk). All other tones match Wiktionary or SEAlang, see `data/tones.csv`.',
            '- **The names of the consonants** (ກໍ ໄກ່ and so on). Schools use a few different example words.',
            '- **The grammar tips.**', '']
    with open(os.path.join(ROOT, 'UNVERIFIED.md'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(out))
    return n, len(ex)


def corrections_table(c):
    path = os.path.join(OUT, 'corrections.csv')
    if os.path.isfile(path):  # keep anything that was typed but not applied yet
        with open(path, encoding='utf-8-sig', newline='') as f:
            for r in csv.DictReader(f):
                if any((r.get(k) or '').strip() for k in FILL_IN):
                    return False
    with open(path, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(COLUMNS)
        for num, _, _, id_, lo, rom, en, _ in c.numbered():
            w.writerow([num, lo, rom, en, '', '', '', '', '', id_])
    return True


def main():
    c = Course()
    os.makedirs(OUT, exist_ok=True)
    pages = []
    for u in c.units:
        name = f'unit-{u["id"]:02d}.html'
        with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as f:
            f.write(unit_page(c, u))
        pages.append((name, f'Unit {u["id"]}: {u["title"]}', sum(w['status'] != 'confirmed' for w in u['words'])))
    with open(os.path.join(OUT, 'alphabet-tones.html'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(extra_page(c))
    pages.append(('alphabet-tones.html', 'Alphabet and tones', sum(v[0].get('status') != 'confirmed' for v in c.extras().values())))
    links = ''.join(f'<li><a href="{n}">{e(t)}</a>' + (f', {k} unverified' if k else '') + '</li>' for n, t, k in pages)
    with open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(page('Review sheets', f'<h1>Review sheets</h1><p>Open one, then print it. Hand it to someone who grew up speaking Lao. Find the same number in <b>corrections.csv</b> and type what they change there.</p><ul style="line-height:2">{links}</ul>'))
    n, ex = unverified(c)
    fresh = corrections_table(c)
    print(f'{len(pages)} review sheets in the review folder. {n} unverified course words, {ex} in the alphabet and tones sections.')
    if not fresh:
        print('review/corrections.csv has entries you have not applied yet, so it was left alone.')


if __name__ == '__main__':
    main()
