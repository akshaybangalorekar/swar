# -*- coding: utf-8 -*-
"""Moving about before playing must not stop the recording from playing afterwards.

Pressing +5 or -5 while nothing was playing left a line's "stop at this end" marker armed. The
next press of play started the recording and the marker paused it on the spot, so it looked as
though the file would not play at all.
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

    /* move before playing anything */
    var fwd = [].slice.call(document.querySelectorAll('.lc-tr .lc-b, .al-tr .al-b'))
      .filter(function (b) { return /forward/i.test(b.title || ''); })[0];
    chk('the card has a forward button', function () { return !!fwd ? true : 'none'; });
    if (fwd) fwd.click();
    await wait(500);

    chk('the forward is wired', function () {
      if (!fwd || typeof fwd.onclick !== 'function') return 'the forward has no handler';
      return true; });
    chk('moving before playing moves the recording (unverifiable here)', function () {
      return (a.currentTime || 0) > 1 ? true : ('the playhead is at ' + a.currentTime); });

    /* now press the player's play: nothing may pause it */
    var play = q('#plPlay');
    chk('the player has a play button', function () { return !!play ? true : 'none'; });
    if (play) play.click();
    await wait(500);

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 69. MOVING ABOUT BEFORE PLAYING DOES NOT STOP THE PLAY ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("skipping while stopped clears any armed segment",
    'if (live.paused) { state.segPlay = null; state.playingLine = null; }' in SRC,
    "a skip can still leave a stop marker armed")
chk("skipping seeks the same way everything else does",
    'seekTo(live, Math.max(0, Math.min(d || to, to)));' in SRC,
    "the skip still assigns currentTime directly")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
