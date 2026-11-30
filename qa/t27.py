# -*- coding: utf-8 -*-
"""A line's time is said two ways: the recording's clock, and the copy's.

Edit mode shows where the line sits inside the parent recording - the numbers you set, which
stay true even after the parent is deleted. View mode plays the line's own cut copy, which
starts at zero, so it shows 0:00 to the length of that copy, and counts up while it plays.
"""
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


MARKS = {"rg_bhairavi": {"L": {
    "0": {"takes": [{"name": "Take 1", "t": 8.55, "end": 14.376, "at": 1}], "cur": 0}}}}

MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY_EDIT = """
  function q(s){ return document.querySelector(s); }
  chk('in EDIT mode the row shows the recording\\u2019s own clock', function () {
    try { expandAll(); } catch (e) {}
    var t = (q('.ln-time') || {}).textContent || '';
    return (t.indexOf('0:08') === 0 && t.indexOf('0:14') > 0) ? true : ('it reads: ' + t); });
"""

BODY_VIEW = """
  function q(s){ return document.querySelector(s); }
  chk('in VIEW mode the row shows the copy, starting at 0:00', function () {
    try { expandAll(); } catch (e) {}
    var t = (q('.ln-time') || {}).textContent || '';
    return (t.indexOf('0:00') === 0 && t.indexOf('0:05') > 0) ? true : ('it reads: ' + t); });
  chk('the copy\\u2019s length is the offset\\u2019s span (5.8s)', function () {
    var t = (q('.ln-time') || {}).textContent || '';
    return /0:05/.test(t) ? true : ('it reads: ' + t); });
"""

MARKS_CLIP = {"rg_bhairavi": {"L": {
    "0": {"takes": [{"name": "Take 1", "t": 8.55, "end": 14.376,
                     "clip": "audio/clips/rg_bhairavi/3.mp3", "at": 1}], "cur": 0}}}}

BODY_PLAY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  return (async function () {
    var b = q('.ln-btn.playb');
    if (b) b.click();
    await wait(600);
    /* headless blocks real playback, so the copy is advanced by hand and its own update is
       fired - that is exactly what the browser does while it plays */
    var c = q('#auClip');
    if (c) { try { c.currentTime = 2; } catch (e) {} c.dispatchEvent(new Event('timeupdate')); }
    await wait(300);
    chk('while the copy plays, the row counts up from 0:00', function () {
      var t = (q('.ln-time') || {}).textContent || '';
      var m = /^0:0(\d)/.exec(t);
      return (m && +m[1] >= 1) ? true : ('it reads: ' + t); });
    chk('and the far number is the copy\u2019s own length', function () {
      var t = (q('.ln-time') || {}).textContent || '';
      return /0:05/.test(t) ? true : ('it reads: ' + t); });
  })();
"""

print("=== 48. THE OFFSET IS SHOWN AS THE RECORDING'S CLOCK, THEN AS THE COPY'S ===")
out(lib.run(BODY_EDIT, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))
out(lib.run(BODY_VIEW, sect="aaroh", edit=False, media=MEDIA, marks=MARKS))

out(lib.run(BODY_PLAY, sect="aaroh", edit=False, media=MEDIA, marks=MARKS_CLIP))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
