# -*- coding: utf-8 -*-
"""APP_VERSION and the ?v= on app.js must be the same string.

When they disagree the browser fetches a file under one name while the footer reports
another, so a fix looks like it was never deployed. That has happened here four times
(4.5.1, 5.3.1, 7.16.2, and again in 7.54.0) - so it is checked rather than remembered.
"""
import io, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

P = 0
F = 0


def out(rows):
    global P, F
    for r in rows:
        print("  " + r)
        if r.startswith("PASS"):
            P += 1
        elif r.startswith("FAIL"):
            F += 1


print("=== 28. THE BUILD STAMP AND THE CACHE-BUSTER AGREE ===")

app = io.open(os.path.join(ROOT, 'assets', 'app.js'), encoding='utf-8').read()
idx = io.open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()

m = re.search(r'var APP_VERSION\s*=\s*"([^"]+)"', app)
v = m.group(1) if m else None
out([("PASS  APP_VERSION is present" if v else "FAIL  APP_VERSION is present  -> not found")])

q = re.search(r'assets/app\.js\?v=([^"]+)', idx)
w = q.group(1) if q else None
out([("PASS  index.html asks for app.js with a version" if w else
      "FAIL  index.html asks for app.js with a version  -> not found")])

out([("PASS  they are the same version (%s)" % v if v and v == w else
      "FAIL  they are the same version  -> app.js %s vs index.html %s" % (v, w))])

print("SUBTOTAL pass=%d fail=%d" % (P, F))
