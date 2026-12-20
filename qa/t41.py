# -*- coding: utf-8 -*-
"""A first open lands where it says, and editing plays the recording.

The tab and the page are stored separately, so the app could open with नित्य साधना selected
and an old अलंकार page on the stage. And while editing, pressing play went to the line's copy
first - which, if that copy had not been published, meant waiting through three retries before
anything played at all.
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


STALE = """
  chk('the tab and the page agree on a first open', function () {
    var tab = (document.querySelector('.sk-tab.on') || {}).textContent || '';
    var stage = (document.querySelector('.sk-stage') || {}).textContent || '';
    if (!/नित्य साधना/.test(tab)) return 'the tab is ' + tab;
    return /Alankar 1/.test(stage) ? 'the stage still shows the old alankar page' : true; });
  chk('and no stale alankar page is remembered', function () {
    return !localStorage.getItem('sk_lesson') ? true : ('sk_lesson is still ' + localStorage.getItem('sk_lesson')); });
"""

MARKS = {"rg_bhairavi": {"L": {"0": {"takes": [
    {"name": "T", "t": 4, "end": 9, "clip": "audio/clips/rg_bhairavi/gone.mp3", "at": 1}], "cur": 0}}}}
MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

EDIT_PLAYS = """
  function q(s){ return document.querySelector(s); }
  return (async function () {
    var a = q('#auHolder audio:not(#auClip)');
    var b = q('.lc-tr .lc-play') || q('.al-tr .al-play');
    chk('the card has a play button', function () { return !!b ? true : 'none'; });
    if (b) b.click();
    await new Promise(function (r) { setTimeout(r, 700); });
    chk('editing plays the RECORDING at the line\\u2019s start', function () {
      return (a && Math.abs((a.currentTime || 0) - 4) < 1.5) ? true : ('the playhead is at ' + (a && a.currentTime)); });
    chk('it does not go to the copy first while editing', function () {
      return !q('#auClip') ? true : 'a copy element was opened while editing'; });
    chk('and it says so plainly', function () {
      var t = (q('#mkMsg') || {}).textContent || '';
      return /playing from the recording/i.test(t) ? true : ('it said: ' + t); });
  })();
"""

print("=== 64. A FIRST OPEN LANDS WHERE IT SAYS, AND EDITING PLAYS THE RECORDING ===")
out(lib.run(STALE, group="नित्य साधना", lesson="al1", sect="", edit=False, marks={}))
out(lib.run(EDIT_PLAYS, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
