#!/bin/sh
# Runs the three sound modes side by side.
cd "$(dirname "$0")/.." || exit 1
code=0; pids=""
for s in none some all; do SOUND=$s node tests/engine.test.mjs & pids="$pids $!"; done
for p in $pids; do wait "$p" || code=1; done
exit $code
