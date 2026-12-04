# -*- coding: utf-8 -*-
"""A remembered single alankar cannot be the page you land on.

The tab and the page are stored separately. An alankar page left over from before - Alankar 1 -
belongs to the same tab, so the earlier check let it through and the stage kept showing ONE
alankar beside a rail of three categories. A link may still ask for one alankar; that is how
its audio is added.
"""
import io
import os

import lib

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


BODY = """
  chk('a remembered single alankar lands on its category page', function () {
    /* the heading is gone; the rail marks the page in front */
    var on = (document.querySelector('#list .sk-item.on') || {}).textContent || '';
    return /Komal/.test(on) ? true : ('the rail marks: ' + on.trim()); });

  chk('and the page holds the whole category', function () {
    var n = document.querySelectorAll('.sk-line').length;
    return n > 10 ? true : (n + ' lines'); });

  chk('the rail still offers the three categories', function () {
    var n = document.querySelectorAll('.al-cat').length;
    return n === 3 ? true : (n + ' categories'); });
"""

print("=== 73. NO STRAY SINGLE ALANKAR ON A FIRST OPEN ===")
out(lib.run(BODY, group="Alankar", lesson="al1", sect="", edit=False, marks={}))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("inside अलंकार the page must be one of the three categories",
    'if (!_isCat && !_asked)' in SRC, "a single alankar can still become the page")
chk("but a link asking for one alankar is respected",
    '/[?&]lesson=/.test(location.search)' in SRC, "a deep link to one alankar is overridden")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
