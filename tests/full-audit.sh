#!/bin/sh
# One full audit: every lesson and quiz, every word and sentence in every kind of exercise,
# every kind of exercise right and wrong, every button on every screen, and the screens that are rarely seen.
#   SIZE=se LOOK=dark OUT=folder npm run audit:full
cd "$(dirname "$0")/.." || exit 1
OUT=${OUT:-$(mktemp -d)}; export SIZE=${SIZE:-14} LOOK=${LOOK:-light}
mkdir -p "$OUT"
python3 tools/build.py | tail -1
# lessons and quizzes need the same size as a phone held upright
( OUT="$OUT/lessons" node tests/audit.mjs > "$OUT/lessons.txt" 2>&1; echo "exit $?" >> "$OUT/lessons.txt" ) &
( OUT="$OUT/tour" node tests/tour.mjs > "$OUT/tour.txt" 2>&1; echo "exit $?" >> "$OUT/tour.txt" ) &
wait
( EVERY=1 OUT="$OUT/every" node tests/audit.mjs > "$OUT/every.txt" 2>&1; echo "exit $?" >> "$OUT/every.txt" ) &
( OUT="$OUT/kinds" node tests/kinds.mjs > "$OUT/kinds.txt" 2>&1; echo "exit $?" >> "$OUT/kinds.txt" ) &
( OUT="$OUT/rare" node tests/rare.mjs > "$OUT/rare.txt" 2>&1; echo "exit $?" >> "$OUT/rare.txt" ) &
wait
echo "Full audit, $SIZE, $LOOK. Pictures and questions: $OUT"
bad=0
for f in lessons every kinds rare tour; do
  sed 's/^/  /' "$OUT/$f.txt" | cut -c1-240 | head -40
  grep -q '^exit 0$' "$OUT/$f.txt" || bad=1
done
[ $bad = 0 ] && echo "AUDIT PASS: nothing found" || echo "AUDIT FAIL"
exit $bad
