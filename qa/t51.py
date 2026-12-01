# -*- coding: utf-8 -*-
"""The Coral & Aqua theme: a bandhani banner and a tab strip of cells.

The owner chose palette 5 from the samples and the tab design from his reference - flat cells,
hairline separators, an icon over a small-caps label, the chosen one carrying a bar across its
top. The fort banner is gone.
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


print("=== 74. THE BANDHANI THEME ===")

BODY = """
  var head = document.querySelector('.sk-head');
  var cs = getComputedStyle(head);
  chk('the band is coral', function () {
    var c = cs.backgroundColor;
    return /rgb\\(224, 101, 78\\)/.test(c) ? true : ('the band is ' + c); });

  chk('and it is tie-dyed, not a flat colour', function () {
    var bg = cs.backgroundImage || '';
    return (bg.match(/radial-gradient/g) || []).length >= 2
      ? true : ('the band has ' + (bg.match(/gradient/g) || []).length + ' gradients'); });

  chk('the fort is gone', function () {
    return /fort\\.svg/.test(cs.backgroundImage || '') ? 'the fort is still up there' : true; });

  var tabs = document.querySelectorAll('.sk-tab');
  chk('there are six tabs', function () { return tabs.length === 6 ? true : (tabs.length + ' tabs'); });

  chk('each tab carries an icon and a label', function () {
    var bad = [].slice.call(tabs).filter(function (t) {
      return !t.querySelector('svg') || !t.querySelector('.sk-tab-lb'); });
    return bad.length === 0 ? true : (bad.length + ' tabs are missing one'); });

  chk('the tabs are cells, not pills', function () {
    var r = getComputedStyle(tabs[0]).borderRadius;
    return (/^0px/.test(r) || r === '0px') ? true : ('the first tab is rounded: ' + r); });

  chk('the chosen tab carries a bar across its top', function () {
    var on = document.querySelector('.sk-tab.on');
    if (!on) return 'no chosen tab';
    var b = getComputedStyle(on, '::before');
    return (parseFloat(b.height) >= 2) ? true : ('the bar is ' + b.height); });

  chk('and the six icons are not all the same one', function () {
    var seen = {};
    [].slice.call(tabs).forEach(function (t) {
      var s = t.querySelector('svg'); if (s) seen[s.innerHTML.slice(0, 30)] = 1; });
    var n = Object.keys(seen).length;
    return n >= 5 ? true : (n + ' distinct icons'); });
"""

out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}, width=1100, height=700))

CSS = io.open(os.path.join(ROOT, "assets", "style.css"), encoding="utf-8").read()
chk("the palette is the coral and aqua one",
    all(x in CSS for x in ["#E0654E", "#2E8C93", "#FBF3EC", "#2B2320"]),
    "one of the chosen colours is missing")
chk("the fort drawing is gone from the app",
    not os.path.exists(os.path.join(ROOT, "assets", "fort.svg")), "assets/fort.svg is still there")
chk("the notes keep aqua for the second group",
    '--alt:#17727A' in CSS, "the second swar group is not aqua")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
