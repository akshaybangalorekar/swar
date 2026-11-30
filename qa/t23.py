# -*- coding: utf-8 -*-
"""Roman words that must come out as the right Devanagari.

"shrirang" came out as श्री्रं - a stray halant and न्ग instead of the anusvara - and a
capital "Shri" came out retroflex (ष्रि). The transliterator is a pure function, so it is
lifted out of app.js and exercised directly.
"""
import json
import subprocess

CASES = [
    ("shrirang", "श्रीरंग"),
    ("Shrirang", "श्रीरंग"),
    ("shri",     "श्री"),
    ("Shri",     "श्री"),
    ("shree",    "श्री"),
    ("rang",     "रंग"),
    ("sangit",   "संगित"),
    ("sri",      "स्रि"),
    ("shrama",   "श्रम"),
    ("kya",      "क्य"),
    ("s",        "ऽ"),
]

JS = """
const fs = require('fs');
const s = fs.readFileSync('assets/app.js', 'utf8');
const grab = (n) => { const i = s.indexOf('var ' + n + ' ='); const j = s.indexOf('];', i); return s.slice(i, j + 2); };
eval(grab('TRANSLIT_C')); eval(grab('TRANSLIT_V')); eval(grab('TRANSLIT_VI'));
eval(s.match(/var DEV_H = "[^"]*"/)[0]);
eval(s.slice(s.indexOf('function pickTrans'), s.indexOf('function toDev')));
eval(s.slice(s.indexOf('function toDev'), s.indexOf('function devSwar')));
const cases = %s;
const bad = [];
cases.forEach(function (c) { const got = toDev(c[0]); if (got !== c[1]) bad.push(c[0] + ' -> ' + got + '  (wanted ' + c[1] + ')'); });
console.log(JSON.stringify(bad));
""" % json.dumps(CASES)

print("=== 44. ROMAN WORDS COME OUT AS THE RIGHT DEVANAGARI ===")
res = subprocess.run(["node", "-e", JS], capture_output=True, text=True, cwd="/scratch/work/riyaz")
bad = json.loads(res.stdout.strip() or "[]")
if bad:
    for b in bad:
        print("  FAIL  " + b)
    print("SUBTOTAL pass=0 fail=%d" % len(bad))
else:
    print("  PASS  all %d words come out right" % len(CASES))
    print("SUBTOTAL pass=1 fail=0")
