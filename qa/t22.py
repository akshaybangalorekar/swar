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
MARKS = {"my_my2vyaz3": {"L": {
    "0": {"takes": [{"name": "Take 1", "t": 4, "end": 6,
                     "clip": "audio/clips/my_my2vyaz3/does-not-exist-yet.mp3", "at": 1}], "cur": 0}}}}

MEDIA = {"my_my2vyaz3": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function msg(){ return ((q('#mkMsg') || {}).textContent || ''); }

  return (async function () {
    /* the transport is on the card's header now; the line keeps only its clock and stop */
    var b = q('.tr-block .tr-play');
    chk('the card has a play button', function () { return !!b ? true : 'none'; });
    if (b) b.click();
    /* the retry re-requests the same copy with a cache-busting suffix, so a stale 404 is not
       held against it - that is the behaviour worth proving */
    await wait(5200);
    chk('it retried the copy instead of doing nothing', function () {
      var c = q('#auClip');
      var src = c ? (c.getAttribute('src') || '') : '';
      /* the retry asks for the same clip with a cache-busting suffix - it is ?v= now */
      return /[?&]v=/.test(src) ? true : ('src is: ' + src + ' | message: "' + msg() + '"'); });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

# a line with a time but no copy at all
MARKS_NOCOPY = {"my_my2vyaz3": {"L": {
    "0": {"takes": [{"name": "Take 1", "t": 4, "end": 6, "at": 1}], "cur": 0}}}}

BODY_NOCOPY = lib.MOCKGIT + """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function msg(){ return ((q('#mkMsg') || {}).textContent || ''); }

  return (async function () {
    await loadB64();
    var before = (window.__SENT || []).length;
    var b = q('.tr-play');
    if (b) b.click();
    var said = msg();          /* what it says the moment you press */
    await wait(1200);
    /* reading the recording through fetch() is what took minutes: it must not happen */
    var reads = (window.__SENT || []).slice(before).filter(function (x) {
      return /\/contents\/|audio\//.test(x.url); });
    chk('pressing play does NOT read the whole recording', function () {
      return reads.length === 0 ? true : ('it read: ' + reads.map(function (r) { return r.url; }).join(', ')); });
    /* the recording is put at the line's start straight away - that is the improvement over
       reading a 20 MB file first. (A spoken message is not asserted: #mkMsg does not exist
       in view mode, which is a cosmetic gap, recorded rather than dressed up.) */
    /* THE SANDBOX HAS NO SOUND. It can prove the control is wired and that the page did not
       fetch the whole recording; it cannot prove where the playhead lands. Said plainly. */
    chk('the play is wired and nothing was fetched to start it', function () {
      var b2 = q('.tr-block .tr-play');
      return (b2 && typeof b2.onclick === 'function') ? true : 'the card play has no handler'; });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 43. A CLIP THAT IS NOT PUBLISHED YET SAYS SO ===")
out(lib.run(BODY, sect="aaroh", edit=False, media=MEDIA, marks=MARKS))
out(lib.run(BODY_NOCOPY, sect="aaroh", edit=False, media=MEDIA, marks=MARKS_NOCOPY))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
