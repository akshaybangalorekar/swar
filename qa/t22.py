# -*- coding: utf-8 -*-
"""A clip that is not there YET says so, instead of doing nothing.

A copy is pushed to the repo and the site has to publish it before its URL answers. Pressing
play in that window used to do nothing at all: the failure was swallowed by an empty catch.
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


# a copy that is not on disk - exactly what a just-pushed clip looks like until it is served
MARKS = {"rg_bhairavi": {"L": {
    "0": {"takes": [{"name": "Take 1", "t": 4, "end": 6,
                     "clip": "audio/clips/rg_bhairavi/does-not-exist-yet.mp3", "at": 1}], "cur": 0}}}}

MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function msg(){ return ((q('#mkMsg') || {}).textContent || ''); }

  return (async function () {
    var b = q('.ln-btn.playb');
    chk('the line has a play button', function () { return !!b ? true : 'none'; });
    if (b) b.click();
    /* the retry re-requests the same copy with a cache-busting suffix, so a stale 404 is not
       held against it - that is the behaviour worth proving */
    await wait(5200);
    chk('it retried the copy instead of doing nothing', function () {
      var c = q('#auClip');
      var src = c ? (c.getAttribute('src') || '') : '';
      return /r=\d+/.test(src) ? true : ('src is: ' + src + ' | message: "' + msg() + '"'); });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 43. A CLIP THAT IS NOT PUBLISHED YET SAYS SO ===")
out(lib.run(BODY, sect="aaroh", edit=False, media=MEDIA, marks=MARKS))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
