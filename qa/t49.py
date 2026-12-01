# -*- coding: utf-8 -*-
"""The Gwalior palette is for the whole shell, not only the notes.

The theme was all one beige: the header was the same colour as the page, the tabs were cream
pills on sand, the footer was sand again. A manuscript uses a band, brass, cream and sand
together, and so should the app.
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
  function col(sel){ var e = document.querySelector(sel); return e ? getComputedStyle(e).backgroundColor : ''; }
  return (async function () {
    var head = col('.sk-head'), foot = col('.sk-foot'), body = col('body'), tab = col('.sk-tab.on');
    chk('the theme is the manuscript one', function () {
      return document.documentElement.getAttribute('data-theme') === 'gwalior' ? true : 'another theme is on'; });

    chk('the head is a band, not more sand', function () {
      return (head && head !== body) ? true : ('head ' + head + ' on body ' + body); });

    chk('the foot closes it in the same colour family', function () {
      return (foot && foot !== body) ? true : ('foot ' + foot + ' on body ' + body); });

    chk('the chosen tab is brass, not cream', function () {
      return (tab && tab !== col('.sk-tab')) ? true : ('the chosen tab is ' + tab); });

    chk('the shell uses at least four distinct colours', function () {
      var set = {};
      [head, foot, body, tab, col('.sk-panel'), col('.sk-where')].forEach(function (c) { if (c) set[c] = 1; });
      var n = Object.keys(set).length;
      return n >= 4 ? true : (n + ' colours in the shell'); });
  })();
"""

print("=== 72. THE PALETTE IS FOR THE WHOLE SHELL ===")
out(lib.run(BODY, sect="aaroh", edit=False, marks={}))

CSS = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "style.css"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("the head has its own colour in the manuscript theme",
    '--head-bg:#E0654E' in CSS, "the head is still the page colour")
chk("and the foot is closed with a brass rule",
    'html[data-theme="gwalior"] .sk-foot' in CSS, "the foot is unchanged")
chk("the tabs are drawn as cells on the band",
    'html[data-theme="gwalior"] .sk-tab.on:before' in CSS, "the tabs are unchanged")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
