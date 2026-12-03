# -*- coding: utf-8 -*-
"""The swars alternate two colours - on an alankar page too.

The alternating colours needed a taal to divide the line into groups. An alankar has no taal,
so every swar fell into the same group and the whole page came out in one colour. And the grid
renderer passed the same position for every swar, so even with a taal they would not have
alternated.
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
  chk('the page has both swar groups', function () {
    var a = document.querySelectorAll('.sk-sw.grpA').length;
    var b = document.querySelectorAll('.sk-sw.grpB').length;
    return (a > 0 && b > 0) ? true : (a + ' of group A, ' + b + ' of group B'); });

  /* ONE COLOUR NOW. The alternating teal was never in the owner's notation and was the last
     cool colour on the page, so every swar is written in the same ink. The groups still exist
     for the matra counting; only the second colour is gone. */
  chk('and every swar is written in one colour', function () {
    var a = document.querySelector('.sk-sw.grpA');
    var b = document.querySelector('.sk-sw.grpB');
    if (!a || !b) return 'a group is missing';
    var ca = getComputedStyle(a).color, cb = getComputedStyle(b).color;
    return ca === cb ? true : ('the groups still differ: ' + ca + ' vs ' + cb); });

  chk('and no swar is drawn in the old teal', function () {
    var b = document.querySelector('.sk-sw.grpB');
    if (!b) return 'no group B';
    var c = getComputedStyle(b).color;
    return c !== 'rgb(23, 114, 122)' ? true : 'group B is still teal'; });

  chk('neither colour is empty or transparent', function () {
    var b = document.querySelector('.sk-sw.grpB');
    if (!b) return 'no group B';
    var cb = getComputedStyle(b).color;
    return /rgb\\(/.test(cb) && cb !== 'rgba(0, 0, 0, 0)' ? true : ('group B is ' + cb); });
"""

print("=== 71. THE SWARS ALTERNATE TWO COLOURS ===")
out(lib.run(BODY, group="Alankar", lesson="al1", sect="", edit=False, marks={}))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("a line with no taal still gets groups",
    'var _u = (unit > 1) ? unit : 4;' in SRC, "a line without a taal falls into one group")
chk("the grid counts each swar's place, so it can alternate",
    'swarEl(tk, 0, _n++)' in SRC, "every swar in a grid cell is passed the same position")
chk("both swar colours are defined for the light themes",
    SRC is not None and open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "style.css"), encoding="utf-8").read().count("--alt:") >= 3,
    "a light theme is missing its second swar colour")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
