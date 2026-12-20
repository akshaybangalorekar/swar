# -*- coding: utf-8 -*-
"""A line's clip keeps it still, and a line that has one plays it.

Two things are proved here:

  1. A line whose take carries its own end does NOT move when the line after it is
     retimed. Without the stored end the app derives the end from the next timed line,
     so the same check run without one must FAIL - which is the control below.

  2. A line with a clip plays that clip from zero instead of seeking inside the big
     recording. Seeking is what a host without byte ranges cannot do.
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


MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "aA1", "id": "idA1", "kind": "audio", "page": "aaroh",
     "name": "an aaroh recording.mp3"}]}}


def marks(next_t, own_end=True):
    first = {"name": "Take 1", "t": 10, "at": 1}
    if own_end:
        first["end"] = 50
    return {"rg_bhairavi": {"aA1": {
        "0": {"takes": [first], "cur": 0},
        "3": {"takes": [{"name": "Take 1", "t": next_t, "at": 1}], "cur": 0}}}}


BODY_FIRST = """
  expandAll();
  chk('line 1 shows its own end', function () {
    var t = ($$('.ln-time')[0] || {}).textContent;
    return t === '0:10 \\u2013 0:50' ? true : t; });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

# The neighbour is moved from 1:00 to 1:30. With a stored end, line 1 must not notice.
BODY_AFTER_NEIGHBOUR_MOVED = """
  expandAll();
  chk('line 1 still shows its own end after the next line moved', function () {
    var t = ($$('.ln-time')[0] || {}).textContent;
    return t === '0:10 \\u2013 0:50' ? true : t; });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

# Control: no stored end, so the end is taken from the next line and DOES move.
BODY_CONTROL = """
  expandAll();
  chk('CONTROL - without a stored end, line 1 follows its neighbour', function () {
    var t = ($$('.ln-time')[0] || {}).textContent;
    return t === '0:10 \\u2013 1:30' ? true : t; });
"""

CLIP_MARKS = {"rg_bhairavi": {"aA1": {
    "0": {"takes": [{"name": "Take 1", "t": 10, "end": 50,
                     "clip": "audio/clips/aA1/0.mp3", "at": 1}], "cur": 0}}}}

BODY_CLIP = """
  window.__PLAYED = [];
  var _p = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    window.__PLAYED.push(this.id || this.tagName);
    return _p.apply(this, arguments).catch(function () {});
  };
  var b = $('.lc-tr .lc-play') || $('.al-tr .al-play'); if (b) b.click();
  chk('the clip element is created and pointed at the clip', function () {
    var c = document.querySelector('#auClip');
    /* the copy carries its span on the URL now, so a re-cut copy is not served from cache */
    var src = c ? (c.getAttribute('src') || '') : '';
    return (src.indexOf('audio/clips/aA1/0.mp3') === 0) ? true : (src || 'no #auClip element'); });
  chk('the clip is what was played', function () {
    return window.__PLAYED.indexOf('auClip') >= 0 ? true : JSON.stringify(window.__PLAYED); });
  chk('the big recording was not seeked', function () {
    var a = document.querySelector('#auHolder audio:not(#auClip)');
    return (!a || (a.currentTime || 0) < 0.5) ? true : ('seeked to ' + a.currentTime); });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 29. A LINE'S OWN END DOES NOT MOVE WITH ITS NEIGHBOUR ===")
out(lib.run(BODY_FIRST, sect="aaroh", marks=marks(60), media=MEDIA))
out(lib.run(BODY_AFTER_NEIGHBOUR_MOVED, sect="aaroh", marks=marks(90), media=MEDIA))
out(lib.run(BODY_CONTROL, sect="aaroh", marks=marks(90, own_end=False), media=MEDIA))

print("=== 30. A LINE WITH A CLIP PLAYS THE CLIP, NOT A SEEK ===")
# a copy is used in VIEW mode; while editing the recording is played instead
out(lib.run(BODY_CLIP, sect="aaroh", edit=False, marks=CLIP_MARKS, media=MEDIA))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
