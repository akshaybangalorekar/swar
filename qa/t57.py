# -*- coding: utf-8 -*-
"""The Edit switch actually changes, and the stylesheet can never go stale again.

The switch looked dead for two separate reasons: the stylesheet was linked as
style.css?v=3.02.0 and never bumped, so browsers served a months-old sheet; and a rule on the
track was written unconditionally, so it beat the checked state. The colour is painted by the
code that knows the state now, which nothing can override.

The harness's virtual clock stops recalculating styles after it expires, so this checks the DOM
facts the code sets - the class and the inline style - rather than the computed colour.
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
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function state() {
    var lab = q('#editSwitch'), t = q('#editSwitch .sk-editsw-t');
    return {
      checked: q('#btnEdit').checked,
      labelOn: lab.classList.contains('on'),
      style: (t.getAttribute('style') || ''),
      knob: (t.style.getPropertyValue('--knob') || '2px')
    };
  }
  return (async function () {
    var a = state();
    chk('the switch starts off', function () {
      return (!a.checked && !a.labelOn) ? true : 'it starts already on'; });

    q('#editSwitch').click();
    await wait(700);
    var b = state();
    chk('clicking it turns edit mode on', function () {
      return b.checked === true ? true : 'the checkbox did not change'; });
    chk('the label carries the on class', function () {
      return b.labelOn === true ? true : 'the label class did not change'; });
    chk('and the knob slides to the right', function () {
      return b.knob === '19px' ? true : ('the knob is at ' + b.knob); });
    chk('and the track is filled', function () {
      return /238, 154, 77/.test(b.style) ? true : ('the track style is: ' + b.style); });

    q('#editSwitch').click();
    await wait(700);
    var c = state();
    chk('clicking again turns it off', function () {
      return c.checked === false ? true : 'the checkbox stayed on'; });
    chk('and the knob slides back to the left', function () {
      return c.knob === '2px' ? true : ('the knob is at ' + c.knob); });
  })();
"""

print("=== 80. THE EDIT SWITCH CHANGES ===")
out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}))

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = io.open(os.path.join(ROOT, "assets", "style.css"), encoding="utf-8").read()
IDX = io.open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("the stylesheet is cache-busted with a version that is not ancient",
    'style.css?v=3.02.0' not in IDX, "the stylesheet still carries its old frozen version")
d = 0
bad = False
for i, ch in enumerate(CSS):
    if ch == '{': d += 1
    elif ch == '}':
        d -= 1
        if d < 0: bad = True; break
chk("the stylesheet parses from top to bottom", (not bad) and d == 0,
    "a stray brace is cutting the sheet in half - later rules are silently dropped")


# THE KNOB MUST STAY INSIDE ITS TRACK. It was moved twice - once by this theme's rule and once
# by the base sheet's translate on :checked - so it landed 36px into a 42px track and hung out.
import re as _re
_bad = _re.search(r'\.sk-editsw input:checked \+ \.sk-editsw-t::after\{transform:translateX', CSS)
_good = 'transform:none !important' in CSS
chk("the knob cannot be moved by two rules at once", (not _bad) or _good,
    "the base sheet still translates the knob on top of the theme's offset")
chk("and the knob is positioned by one variable", 'left:var(--knob,2px)' in CSS,
    "the knob's offset is not driven by --knob")

BODY2 = """
  function q(s){ return document.querySelector(s); }
  function st(){ var t=q('#btnSettings .sk-gear-t');
    return { knob: (t.style.getPropertyValue('--knob') || '2px'),
             bg: t.style.background,
             open: q('#skSettings').classList.contains('on') }; }
  return (async function () {
    var a = st();
    chk('the settings switch starts off', function () {
      return (!a.open && a.knob === '2px') ? true : ('it starts at ' + a.knob); });

    q('#btnSettings').click();
    await new Promise(function(r){ setTimeout(r, 500); });
    var b = st();
    chk('opening the panel turns its switch on', function () {
      return (b.open && b.knob === '19px') ? true : ('knob ' + b.knob + ', open ' + b.open); });
    chk('and it fills with bhagwa', function () {
      return /238, 154, 77/.test(b.bg) ? true : ('the track is ' + b.bg); });

    q('#btnSettings').click();
    await new Promise(function(r){ setTimeout(r, 500); });
    var c = st();
    chk('closing the panel turns it back off', function () {
      return (!c.open && c.knob === '2px') ? true : ('knob ' + c.knob + ', open ' + c.open); });
  })();
"""

out(lib.run(BODY2, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
