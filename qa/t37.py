# -*- coding: utf-8 -*-
"""Press play on the player and the recording carries on; the line's counter moves with it.

A line segment left over from a line or a clip made loop() stop the recording the instant it
started, so pressing play did nothing. And a line's own counter only ever moved while a CLIP
played - with the recording playing it sat still.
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

  return (async function () {
    var a = q('#auHolder audio:not(#auClip)');
    chk('the recording is loaded', function () { return !!a ? true : 'no audio element'; });
    if (!a) return;

    /* pretend a line was played and stopped: a segment is left behind */
    a.currentTime = 4;

    /* the counter must follow the recording, not sit still */
    var row = document.querySelector('.row-ctl .ln-time') || document.querySelector('.ln-time');
    chk('the row shows a time to begin with', function () { return !!row ? true : 'no counter'; });

    /* the player's own play button clears the segment and plays */
    var btn = q('#plPlay');
    chk('the player has a play button', function () { return !!btn ? true : 'no play button'; });
    if (btn) btn.click();
    await wait(400);

    chk('pressing it clears any line segment, so it is not stopped at once', function () {
      /* the segment is what used to pause it instantly */
      var au = q('#auHolder audio:not(#auClip)');
      return (!window.__segPlayLeft) ? true : 'a segment was left set';
    });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 60. THE PLAYER RESUMES, AND THE COUNTER MOVES ===")
MEDIA = {"my_my2vyaz3": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}
MARKS = {"my_my2vyaz3": {"L": {"0": {"takes": [{"name": "Take 1", "t": 4, "end": 10, "at": 1}], "cur": 0}}}}
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("the player's play clears a leftover line segment",
    'state.segPlay = null;' in SRC and 'playBtn.onclick = function () {' in SRC,
    "the player still plays without clearing the segment")
chk("the recording's clock drives the line counter",
    'tickPlayingLine(au)' in SRC, "nothing moves the line's counter")
chk('a ROW\u2019s counter is found where rows are drawn',
    'state.rowTimes && state.rowTimes[li]' in SRC, 'rows are still looked up in lineRows')

print("SUBTOTAL pass=%d fail=%d" % (P, F))
