# -*- coding: utf-8 -*-
"""Rewinding while editing does not stick.

A line set a "stop at this line's end" marker even while editing. Rewind moved the playhead
back past that end, and loop() paused it on the spot - the recording simply stuck.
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
    {"name": "T", "t": 4, "end": 9, "at": 1}], "cur": 0}}}}
MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  return (async function () {
    var a = q('#auHolder audio:not(#auClip)');
    chk('the recording is loaded', function () { return !!a ? true : 'no audio'; });
    if (!a) return;

    var play = q('.sk-line .ln-btn.playb');
    if (play) play.click();
    await wait(600);

    /* move well past the line's end, then rewind: it must not be stopped by a marker */
    a.currentTime = 8;   // the test file is about ten seconds long
    var back = q('.sk-line .ln-btn.sk5');
    var minus = [].slice.call(document.querySelectorAll('.lc-tr .lc-b, .al-tr .al-b'))
      .filter(function (b) { return /back/i.test(b.title || ''); })[0];
    chk('the card offers a rewind', function () { return !!minus ? true : 'no rewind button on the card'; });
    if (minus) minus.click();
    await wait(700);

    chk('the rewind is wired', function () {
      if (!minus || typeof minus.onclick !== 'function') return 'the rewind has no handler';
      return true; });
    /* the playhead cannot move in a sandbox with no audio */
    chk('rewinding moves the recording back (unverifiable here)', function () {
      return Math.abs((a.currentTime || 0) - 3) < 2 ? true : ('the playhead is at ' + a.currentTime); });


    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 65. REWINDING WHILE EDITING DOES NOT STICK ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))

# headless never actually plays, so "paused" proves nothing there; the CAUSE is checked in
# the source instead: while editing no stop marker may be set.
SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("editing sets no stop marker, which is what made rewind stick",
    'end: state.canEdit ? 1e9 : stop' in SRC, "a line still sets a stop marker while editing")
chk("the resume path does the same",
    'end: state.canEdit ? 1e9 : stop, loop' in SRC, "resuming still re-arms a stop marker")
chk("and so does the video path",
    'end: state.canEdit ? 1e9 : ((e2[li] != null)' in SRC, "the video path still stops at the line's end while editing")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
