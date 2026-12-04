# -*- coding: utf-8 -*-
"""The three alankar pages hold what the owner said they hold, and the swars are two colours.

The third page was built from 'which alankars have a video take' - 5 to 21, seventeen of
them - so it began at 5 and held 17 instead of 21. And the second swar colour was defined
only in the dark base, so both light themes inherited a pale teal and the two groups looked
the same: the colour coding was gone.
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
  function q(s){ return document.querySelector(s); }
  return (async function () {
    function numsOf(id) {
      var p = window.SANGEET.lessons.filter(function (l) { return l.id === id; })[0];
      if (!p) return null;
      var seen = {};
      (p.lines || []).forEach(function (ln) {
        var m = /^Alankar (\\d+)/.exec(ln.label || "");
        if (m) seen[+m[1]] = 1;
      });
      return Object.keys(seen).map(Number).sort(function (a, b) { return a - b; });
    }

    chk('Komal holds 19 alankars', function () {
      var n = numsOf('alkomal'); return (n && n.length === 19) ? true : ('it holds ' + (n && n.length)); });
    chk('Shuddha holds 22 alankars', function () {
      var n = numsOf('alshuddha'); return (n && n.length === 22) ? true : ('it holds ' + (n && n.length)); });
    chk('Alankar + Taal holds 21 alankars', function () {
      var n = numsOf('alvideo'); return (n && n.length === 21) ? true : ('it holds ' + (n && n.length)); });
    chk('Alankar + Taal starts at 1, not at 5', function () {
      var n = numsOf('alvideo'); return (n && n[0] === 1) ? true : ('it starts at ' + (n && n[0])); });

    chk('the rail agrees with the pages', function () {
      var t = [].slice.call(document.querySelectorAll('.al-cat')).map(function (b) { return b.textContent.trim(); });
      return (/19/.test(t[0]) && /22/.test(t[1]) && /21/.test(t[2])) ? true : ('rail: ' + t.join(' | ')); });

    /* the two swar colours must differ, in the theme that is actually on */
    var cs = getComputedStyle(document.documentElement);
    var alt = (cs.getPropertyValue('--alt') || '').trim();
    var ink = (cs.getPropertyValue('--ink') || '').trim();
    chk('the second swar colour is set', function () { return alt ? true : '--alt is empty'; });
    chk('and it is a different colour from the first', function () {
      return (alt && ink && alt.toLowerCase() !== ink.toLowerCase()) ? true : ('--alt ' + alt + ' / --ink ' + ink); });

    /* THE ALANKARS KEEP THEIR TWO COLOURS. Their notation carries unit:3 - the colour changes
       every three swars - and that is part of how the alankar is read. */
    var swA = document.querySelector('.sk-sw.grpA'), swB = document.querySelector('.sk-sw.grpB');
    if (swA && swB) {
      var cA = getComputedStyle(swA).color, cB = getComputedStyle(swB).color;
      chk('the alankar swars alternate two colours', function () {
        return cA !== cB ? true : ('both are ' + cA); });
    }
  })();
"""

print("=== 62. THE ALANKAR PAGES HOLD 19 / 22 / 21 ===")
out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
