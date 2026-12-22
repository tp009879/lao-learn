#!/usr/bin/env python3
"""Lao spelling -> Lao Learn pronunciation (tone-marked, Vientiane).

One rule-based converter is used for every word, so the pronunciation is
consistent across the whole app. Standard library only.

Tones (Vientiane, five tones; see DECISIONS.md):
    mid           a    (no mark)
    high rising   á
    low rising    ǎ
    high falling  â
    low falling   à
"""
import re
import sys
import unicodedata

HIGH = set("ຂສຖຜຝຫ")
MID = set("ກຈດຕບປຢອ")
LOW = set("ຄງຊຍທນພຟມຣລວຮ")

INITIAL = {
    "ກ": "k", "ຂ": "kh", "ຄ": "kh", "ງ": "ng", "ຈ": "j", "ສ": "s", "ຊ": "s",
    "ຍ": "ny", "ດ": "d", "ຕ": "t", "ຖ": "th", "ທ": "th", "ນ": "n", "ບ": "b",
    "ປ": "p", "ຜ": "ph", "ຝ": "f", "ພ": "ph", "ຟ": "f", "ມ": "m", "ຢ": "y",
    "ຣ": "l", "ລ": "l", "ວ": "w", "ຫ": "h", "ອ": "", "ຮ": "h",
}
# ຫ in front of a "low" consonant is silent and makes the syllable high class
H_LEAD = {"ຫງ": "ng", "ຫຍ": "ny", "ໜ": "n", "ໝ": "m", "ຫຼ": "l", "ຫວ": "w"}
STOP_FINAL = {"ກ": "k", "ດ": "t", "ບ": "p"}
LIVE_FINAL = {"ງ": "ng", "ນ": "n", "ມ": "m"}
TONE_MARKS = "່້໊໋"
CONS = "ກຂຄງຈສຊຍດຕຖທນບປຜຝພຟມຢຣລວຫອຮໜໝ"

_C = r"(?P<c>ຫ[ງຍຼວ]|ໜ|ໝ|[ກຂຄງຈສຊຍດຕຖທນບປຜຝພຟມຢຣລວຫອຮ])(?P<w>)"
_CW = "(?P<w>)", "(?P<w>ວ)"  # second form: ກວ- ຂວ- clusters
_T = r"(?P<t>[່້໊໋])?"
_F = r"(?P<f>[ກງດນບມ])"
_FG = r"(?P<f>[ກງດນບມຍວ])"

# (regex, vowel, long?, inherent glide)
_RULES = [
    (rf"ເ{_C}ົ{_T}າ", "a", False, "o"),
    (rf"ເ{_C}{_T}າະ", "ɔ", False, None),
    (rf"ເ{_C}ື{_T}ອ{_FG}?", "ʉa", True, None),
    (rf"ເ{_C}ຶ{_T}ອ{_FG}?", "ʉa", True, None),
    (rf"ເ{_C}ີ{_T}{_FG}?", "ə", True, None),
    (rf"ເ{_C}ິ{_T}{_FG}?", "ə", False, None),
    (rf"ເ{_C}ັ{_T}ຍ", "ia", False, None),
    (rf"ເ{_C}ັ{_T}{_FG}", "e", False, None),
    (rf"ເ{_C}{_T}ຍ", "ia", True, None),
    (rf"ເ{_C}{_T}ະ", "e", False, None),
    (rf"ເ{_C}{_T}(?P<f>[ກງດນບມວ])?", "e", True, None),
    (rf"ແ{_C}ັ{_T}{_FG}", "ɛ", False, None),
    (rf"ແ{_C}{_T}ະ", "ɛ", False, None),
    (rf"ແ{_C}{_T}(?P<f>[ກງດນບມວ])?", "ɛ", True, None),
    (rf"ໂ{_C}{_T}ະ", "o", False, None),
    (rf"ໂ{_C}{_T}{_FG}?", "o", True, None),
    (rf"[ໄໃ]{_C}{_T}", "a", False, "i"),
    (rf"{_C}ົ{_T}ວະ", "ua", False, None),
    (rf"{_C}ົ{_T}ວ", "ua", True, None),
    (rf"{_C}ົ{_T}{_F}", "o", False, None),
    (rf"{_C}ັ{_T}ອ{_F}", "ɔ", False, None),
    (rf"{_C}ັ{_T}{_FG}", "a", False, None),
    (rf"{_C}{_T}ະ", "a", False, None),
    (rf"{_C}{_T}ຳ", "am", False, None),
    (rf"{_C}{_T}າ{_FG}?", "a", True, None),
    (rf"{_C}ິ{_T}{_FG}?", "i", False, None),
    (rf"{_C}ີ{_T}{_FG}?", "i", True, None),
    (rf"{_C}ຶ{_T}{_F}?", "ʉ", False, None),
    (rf"{_C}ື{_T}{_F}?", "ʉ", True, None),
    (rf"{_C}ຸ{_T}(?P<f>[ກງດນບມຍ])?", "u", False, None),
    (rf"{_C}ູ{_T}(?P<f>[ກງດນບມຍ])?", "u", True, None),
    (rf"{_C}ໍ{_T}", "ɔ", True, None),
    (rf"{_C}{_T}ອ{_FG}", "ɔ", True, None),
    (rf"{_C}{_T}ຽ{_FG}?", "ia", True, None),
    (rf"{_C}{_T}ວ{_FG}", "ua", True, None),
]
_RULES = [(re.compile(r.replace(*pair)), v, lng, g)
          for r, v, lng, g in _RULES for pair in ((_CW[0], _CW[0]), _CW)]

MARK = {"mid": "", "high": "\u0301", "rise": "\u030C", "fall": "\u0302", "low": "\u0300"}
TONE_NAME = {"mid": "mid", "high": "high rising", "rise": "low rising",
             "fall": "high falling", "low": "low falling"}


def normalize(s):
    """One spelling for look-alike code sequences (ຫນ/ໜ, ໍ+າ/ຳ, tone order)."""
    s = unicodedata.normalize("NFC", s).replace("\u200b", "").replace("\ufeff", "")
    s = s.replace("ຫນ", "ໜ").replace("ຫມ", "ໝ").replace("ຫລ", "ຫຼ").replace("ຫຣ", "ຫຼ")
    s = re.sub("ໍ([່້໊໋])າ", "\\1ຳ", s)
    s = re.sub("([່້໊໋])ໍາ", "\\1ຳ", s)
    s = s.replace("ໍາ", "ຳ")
    s = re.sub("([່້໊໋])([ັິີຶືຸູົໍ])", "\\2\\1", s)
    return s


def tone_of(cons, mark, live, long_):
    if cons in H_LEAD or cons in HIGH:
        cls = "H"
    elif cons in MID:
        cls = "M"
    else:
        cls = "L"
    if mark == "່":
        return "mid"
    if mark == "້":
        return "low" if cls == "H" else "fall"
    if mark == "໊":
        return "high"
    if mark == "໋":
        return "rise"
    if live:
        return "high" if cls == "L" else "rise"
    if long_:
        return "fall" if cls == "L" else "low"
    return "mid" if cls == "L" else "high"


def _candidates(s, i):
    seen = set()
    for idx, (rx, v, lng, glide) in enumerate(_RULES):
        m = rx.match(s, i)
        while m:
            gd = m.groupdict()
            key = (m.end(), v, lng, gd.get("w"), gd.get("f"))
            if key not in seen:
                seen.add(key)
                yield m, v, lng, glide
            # also try the shorter match without the optional final consonant
            if gd.get("f") and rx.pattern.endswith("?"):
                m2 = rx.match(s, i, m.end() - 1)
                m = m2 if m2 and m2.end() < m.end() else None
            else:
                m = None


def syllables(word):
    """Best parse of a spelled word: fewest syllables, no leftovers."""
    s = normalize(word)
    n = len(s)
    best = {n: (0, [])}

    def solve(i):
        if i in best:
            return best[i]
        best[i] = None
        out = None
        for m, v, lng, glide in _candidates(s, i):
            rest = solve(m.end())
            if rest is None:
                continue
            gd = m.groupdict()
            c = gd["c"]
            w = gd.get("w")
            if w and (c in ("ຫວ", "ວ") or INITIAL.get(c, "x") not in ("k", "kh", "ng", "s", "t", "h", "")):
                continue
            cost = rest[0] + 10 + (1 if w else 0)
            syl = dict(text=s[i:m.end()], c=c, w=bool(w), v=v, long=lng,
                       glide=glide, mark=gd.get("t"), f=gd.get("f"))
            if out is None or cost < out[0]:
                out = (cost, [syl] + rest[1])
        best[i] = out
        return out

    r = solve(0)
    if r is None:
        raise ValueError(f"cannot read Lao spelling: {word!r}")
    return r[1]


def _finish(syl):
    ini = H_LEAD.get(syl["c"], INITIAL.get(syl["c"], ""))
    if syl["w"]:
        ini += "w"
    v, lng, f, glide = syl["v"], syl["long"], syl["f"], syl["glide"]
    if syl["w"] and v == "a" and lng:
        # everyday Vientiane: ຂວາ is said "khua", ກວ່າ is said "kua"
        v, ini = "ua", ini[:-1]
    live = True
    tail = ""
    if v == "am":
        v, tail = "a", "m"
    elif glide:
        tail = glide
    elif f in STOP_FINAL:
        live, tail = False, STOP_FINAL[f]
    elif f in LIVE_FINAL:
        tail = LIVE_FINAL[f]
    elif f == "ຍ":
        tail = "i"
    elif f == "ວ":
        tail = "u" if v == "i" else "o"
    elif not lng:
        live = False
    t = tone_of(syl["c"], syl["mark"], live, lng)
    if v in ("ia", "ʉa", "ua"):
        nucleus = v[0] + MARK[t] + v[1:]
    else:
        nucleus = v + MARK[t] + (v if lng else "")
    return ini + nucleus + tail, t


def romanize_word(word):
    """Pronunciation for one word (no spaces). Syllables joined by hyphens."""
    w = normalize(word)
    if w.endswith("ໆ"):
        # ໆ repeats the last word; for a longer word that is its last syllable
        base = romanize_word(w[:-1])
        return f"{base}-{base.split('-')[-1]}"
    syl = syllables(w)
    out = []
    for k, s in enumerate(syl):
        text, tone = _finish(s)
        # weak first syllables like ສະ- ປະ- ຕະ- are said quickly, without a clear tone
        weak = (s["v"] == "a" and not s["long"] and s["f"] is None
                and s["glide"] is None and k < len(syl) - 1)
        if weak:
            text = unicodedata.normalize("NFD", text)
            text = "".join(ch for ch in text if not unicodedata.combining(ch))
        out.append(text)
    return unicodedata.normalize("NFC", "-".join(out))


def tones(word):
    return [_finish(s)[1] for s in syllables(normalize(word).rstrip("ໆ"))]


def romanize(text):
    """Pronunciation for a phrase. Spaces and punctuation are kept."""
    parts = re.split(r"([\s,.?!…:;/()\-]+)", text)
    return "".join(p if (not p or re.fullmatch(r"[\s,.?!…:;/()\-]+", p)) else romanize_word(p)
                   for p in parts)


if __name__ == "__main__":
    for a in sys.argv[1:]:
        print(a, romanize(a))
