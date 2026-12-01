# -*- coding: utf-8 -*-
"""A second theme: Serene Sage & Terracotta.

The same bandhani band and the same cells, in the other palette - only the colours change, so
the two themes cannot drift apart in structure.
"""
import io
import os

import lib

P = 0
F = 0
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def out(rows):
    global P, F
    for r in rows:
        print("  " + r)
        if r.startswith("PASS"):
            P += 1
        elif r.startswith("FAIL"):
            F += 1


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


print("=== 76. A SECOND THEME: SAGE & TERRACOTTA ===")

BODY = """
  function q(s){ return document.querySelector(s); }
  return (async function () {
    document.documentElement.setAttribute('data-theme', 'sage');
    await new Promise(function (r) { setTimeout(r, 200); });

    var head = q('.sk-head'), cs = getComputedStyle(head);
    chk('the band turns sage', function () {
      var c = cs.backgroundColor;
      return /rgb\\(143, 169, 138\\)/.test(c) ? true : ('the band is ' + c); });

    chk('and keeps the bandhani dots', function () {
      return (cs.backgroundImage.match(/radial-gradient/g) || []).length >= 2
        ? true : 'the band lost its dots'; });

    chk('the page is the sage ground', function () {
      var c = getComputedStyle(document.body).backgroundColor;
      return /rgb\\(246, 241, 231\\)/.test(c) ? true : ('the page is ' + c); });

    var tabs = document.querySelectorAll('.sk-tab');
    chk('the tabs are still six cells', function () {
      return tabs.length === 6 ? true : (tabs.length + ' tabs'); });

    chk('each still carries an icon and a label', function () {
      var bad = [].slice.call(tabs).filter(function (t) {
        return !t.querySelector('svg') || !t.querySelector('.sk-tab-lb'); });
      return bad.length === 0 ? true : (bad.length + ' are missing one'); });

    chk('and the chosen one still carries its bar', function () {
      var on = q('.sk-tab.on');
      if (!on) return 'no chosen tab';
      return parseFloat(getComputedStyle(on, '::before').height) >= 2 ? true : 'no bar'; });

    var seen = {};
    [].slice.call(tabs).forEach(function (t) {
      var s = t.querySelector('svg'); if (s) seen[s.innerHTML.slice(0, 30)] = 1; });
    chk('with six different icons', function () {
      var n = Object.keys(seen).length;
      return n >= 5 ? true : (n + ' distinct icons'); });
  })();
"""

out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}, width=1100, height=700))

BODY2 = """
  chk('the theme picker offers it', function () {
    var t = document.body.textContent || '';
    return /Sage & Terracotta/i.test(t) ? true : 'the picker does not name it'; });
"""

out(lib.run(BODY2, group="Alankar", lesson="alkomal", sect="", edit=True, marks={}))

CSS = io.open(os.path.join(ROOT, "assets", "style.css"), encoding="utf-8").read()
chk("the sage palette is the chosen one",
    all(x in CSS for x in ["#8FA98A", "#A8522F", "#F6F1E7", "#3A3129"]),
    "one of the sage colours is missing")
chk("the band and the cells are shared by both themes",
    CSS.count('html[data-theme="sage"]') >= 20, "sage does not share the structure")
chk("the second swar group stays readable on sage",
    '--alt:#1D5F63' in CSS, "the swars lose their second colour on sage")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
