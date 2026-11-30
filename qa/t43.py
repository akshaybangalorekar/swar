# -*- coding: utf-8 -*-
"""An offset can be overwritten - with the same file or another one.

One offset per line: pressing the clock again replaces the start, and the stop sign replaces
the end. The clock and the stop sign asked only for an AUDIO element, so on a page whose
recording is a video they did nothing at all and said nothing - it looked as though an offset
could be set once and never again.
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
    {"name": "T", "t": 8, "end": 12, "at": 1}], "cur": 0}}}}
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
    var a = q('#auHolder audio:not(#auClip)');
    chk('the line already has an offset', function () {
      var t = (q('.ln-time') || {}).textContent || '';
      return /0:08/.test(t) ? true : ('the row reads: ' + t); });

    /* overwrite the start with a new position */
    a.currentTime = 3;
    var clock = q('.sk-line .ln-btn.mark:not(.stopmark)');
    chk('the line offers a clock', function () { return !!clock ? true : 'no clock'; });
    if (clock) clock.click();
    await wait(600);

    chk('the new start replaces the old one', function () {
      var tk = stored();
      return (tk && Math.abs(tk.t - 3) < 0.2) ? true : ('stored t is ' + (tk && tk.t)); });

    chk('and the row shows the new start', function () {
      var t = (q('.ln-time') || {}).textContent || '';
      return /0:03/.test(t) ? true : ('the row reads: ' + t); });

    /* overwrite the end as well */
    a.currentTime = 7;
    var stop = q('.sk-line .ln-btn.mark.stopmark');
    if (stop) stop.click();
    await wait(600);
    chk('the stop sign replaces the end', function () {
      var tk = stored();
      return (tk && Math.abs((tk.end == null ? -1 : tk.end) - 7) < 0.2) ? true : ('stored end is ' + (tk && tk.end)); });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 66. AN OFFSET CAN BE OVERWRITTEN ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("the clock works with a video as well as audio",
    'var live = state.video || state.audio;\n    if (!live) { mkMsg("Pick a recording above first, then press the clock' in SRC,
    "the clock still asks only for audio")
chk("and so does the stop sign",
    'if (!state.video && !state.audio) { mkMsg("Press play first' in SRC,
    "the stop sign still asks only for audio")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
