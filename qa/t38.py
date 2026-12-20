# -*- coding: utf-8 -*-
"""When a copy cannot be fetched, the line still plays - from the recording.

A copy that never loads used to say "still being published" for ever, which hid the reason
and left the line silent. Now it asks the server, says what it answered, and plays the line
from the parent recording at its own offset.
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
    {"name": "Take 1", "t": 4, "end": 9, "clip": "audio/clips/rg_bhairavi/gone.mp3", "at": 1}], "cur": 0}}}}
MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  return (async function () {
    /* the transport is on the card's header now */
    var b = q('.lc-tr .lc-play') || q('.al-tr .al-play');
    chk('the card has a play button', function () { return !!b ? true : 'none'; });
    if (b) b.click();
    /* three attempts at 3s, 6s, 9s, then it gives up and falls back */
    await wait(20000);
    var t = (q('#mkMsg') || {}).textContent || '';
    chk('it stops saying "still being published"', function () {
      return !/still being published/i.test(t) ? true : ('it still says: ' + t); });
    chk('it says plainly that the copy is not ready', function () {
      return /not ready yet/i.test(t) ? true : ('it said: ' + t); });
    chk('and it says what happens instead, with no technical detail', function () {
      return (/(playing|plays) from the recording/i.test(t) && !/HTTP|404|answered/i.test(t))
        ? true : ('it said: ' + t); });
    chk('the line plays from the recording instead', function () {
      var a = q('#auHolder audio:not(#auClip)');
      return (a && Math.abs((a.currentTime || 0) - 4) < 1.5) ? true : ('the playhead is at ' + (a && a.currentTime)); });

    /* a broken copy is marked so the next cut replaces it, instead of staying broken for ever */
    chk('the broken copy is marked for re-cutting', function () {
      var raw = JSON.parse(localStorage.getItem('sk_seg_rg_bhairavi') || '{}');
      var L = raw.L || {}, e = L['0'], ts = (e && e.takes) || [];
      if (!ts.length) return 'nothing stored';
      return (!ts[0].clip) ? true : ('the clip is still ' + ts[0].clip); });
  })();
"""

print("=== 61. A COPY THAT CANNOT BE FETCHED FALLS BACK TO THE RECORDING ===")
out(lib.run(BODY, sect="aaroh", edit=False, media=MEDIA, marks=MARKS, budget=60000))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("a copy that cannot be had plays the recording instead",
    'playFromRecording(li)' in SRC, "no fallback")
chk("the copy's file name carries no dot, so static hosting cannot misread it",
    'String(it.key).replace(/\\./g, "_")' in SRC, "row keys still become 0.0.mp3")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
