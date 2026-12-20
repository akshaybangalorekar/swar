# -*- coding: utf-8 -*-
"""An overwritten offset plays the NEW copy, not the old one from the browser's cache.

A re-cut copy keeps its path, so the browser served the copy it already had - the old audio,
for ever. Overwriting the start also clears the clip, so a fresh one is cut; and the copy's
URL now carries both ends, so a changed span is a changed URL.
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


MARKS = {"rg_bhairavi": {"L": {"0": {"takes": [
    {"name": "T", "t": 4, "end": 9, "clip": "audio/clips/rg_bhairavi/0_0.mp3", "at": 1}], "cur": 0}}}}
MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function stored() {
    var raw = JSON.parse(localStorage.getItem('sk_seg_rg_bhairavi') || '{}');
    var e = (raw.L || {})['0'];
    return (e && e.takes && e.takes[0]) || null;
  }
  return (async function () {
    /* overwrite the start: the old copy no longer describes this line */
    var a = q('#auHolder audio:not(#auClip)');
    if (a) a.currentTime = 3;
    var clock = q('.sk-line .ln-btn.mark:not(.stopmark)');
    if (clock) clock.click();
    await wait(600);

    chk('overwriting the start clears the copy that belonged to the old span', function () {
      var tk = stored();
      if (!tk) return 'nothing stored';
      return (!tk.clip) ? true : ('the clip is still ' + tk.clip); });
  })();
"""

VIEW = """
  function q(s){ return document.querySelector(s); }
  return (async function () {
    var b = q('.lc-tr .lc-play') || q('.al-tr .al-play');
    if (b) b.click();
    await new Promise(function (r) { setTimeout(r, 600); });
    var c = q('#auClip');
    var src = c ? c.getAttribute('src') : '';
    chk('with Edit off, the copy is asked for with its span on the URL', function () {
      return /[?&]v=400-900/.test(src || '') ? true : ('the src is ' + src); });
  })();
"""

print("=== 67. AN OVERWRITTEN OFFSET PLAYS THE NEW COPY ===")
out(lib.run(VIEW, sect="aaroh", edit=False, media=MEDIA, marks=MARKS))
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("a copy's URL is versioned, so a re-cut copy is not served from cache",
    'if (!attempt) src = versionedClip(li, src);' in SRC, "the copy is still asked for by its bare path")
chk("the version covers both ends of the span",
    'Math.round((+off.t || 0) * 100) + "-" + Math.round((+off.end || 0) * 100)' in SRC,
    "the version does not cover the start")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
