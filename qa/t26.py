# -*- coding: utf-8 -*-
"""The player's −5 / +5 move the playhead and it STAYS there.

A bare currentTime assignment is ignored until the file has buffered that far, and the
browser then carries on from the top - pressing +5 restarted the recording from 0:00 while
the owner was setting offsets.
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


MEDIA = {"my_my2vyaz3": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

  return (async function () {
    var a = q('#auHolder audio:not(#auClip)');
    chk('the recording is loaded', function () { return !!a ? true : 'no audio element'; });
    if (!a) return;

    a.currentTime = 2;
    await wait(200);
    var fwd = q('#plFwd'), back = q('#plBack');
    chk('the player offers -5 and +5', function () { return (fwd && back) ? true : 'no skip buttons'; });

    if (fwd) fwd.click();
    await wait(700);
    chk('+5 moves the playhead forward by five seconds', function () {
      return Math.abs((a.currentTime || 0) - 7) < 1.2 ? true : ('it is at ' + a.currentTime); });

    await wait(500);
    chk('and it STAYS there - it does not fall back to 0:00', function () {
      return (a.currentTime || 0) > 4 ? true : ('it went back to ' + a.currentTime); });

    if (back) back.click();
    await wait(700);
    chk('-5 comes back five seconds', function () {
      return Math.abs((a.currentTime || 0) - 2) < 1.2 ? true : ('it is at ' + a.currentTime); });

    if (back) { back.click(); back.click(); }
    await wait(700);
    chk('it never goes below the beginning', function () {
      return (a.currentTime || 0) >= 0 ? true : ('it is at ' + a.currentTime); });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 47. THE PLAYER'S -5 / +5 MOVE THE PLAYHEAD AND IT STAYS ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
