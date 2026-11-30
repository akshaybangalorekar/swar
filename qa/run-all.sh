#!/bin/sh
# Full regression suite. Each scenario drives the real UI in a headless browser and reports
# PASS or FAIL per check, so a feature is never called working on a description alone.
#
#   sh qa/run-all.sh
#
# Needs chromium on PATH and a checkout with assets/ beside the generated page - the harness
# writes its page into the repo root for exactly that reason.
set -e
cd "$(dirname "$0")/.."
TOTAL_P=0; TOTAL_F=0
for t in qa/t1.py qa/t2.py qa/t3.py qa/t4.py qa/t5.py qa/t6.py qa/t7.py qa/t8.py qa/t9.py qa/t11.py qa/t12.py qa/t13.py qa/t14.py qa/t15.py qa/t16.py qa/t17.py qa/t18.py qa/t19.py qa/t20.py qa/t21.py qa/t22.py qa/t23.py qa/t24.py qa/t25.py qa/t26.py qa/t27.py qa/t28.py qa/t29.py qa/t30.py qa/t31.py qa/t32.py qa/t33.py qa/t34.py; do
  OUT=$(python3 "$t" 2>&1)
  echo "$OUT" | grep -E '^=== |^  (PASS|FAIL)' || true
  S=$(echo "$OUT" | grep SUBTOTAL | tail -1)
  P=$(echo "$S" | sed -n 's/.*pass=\([0-9]*\).*/\1/p'); F=$(echo "$S" | sed -n 's/.*fail=\([0-9]*\).*/\1/p')
  TOTAL_P=$((TOTAL_P + ${P:-0})); TOTAL_F=$((TOTAL_F + ${F:-0}))
done
echo
echo "TOTAL pass=$TOTAL_P fail=$TOTAL_F"
[ "$TOTAL_F" -eq 0 ] || exit 1
