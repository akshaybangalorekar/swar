# -*- coding: utf-8 -*-
"""Waiting is shown, not explained, and a play that cannot start yet waits.

Two complaints: the message when a copy was not ready read like a system log, and moving the
playhead before playing left the recording unable to play at all.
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
  return (async function () {
    var a = q('#auHolder audio:not(#auClip)');
    chk('the recording is loaded', function () { return !!a ? true : 'no audio'; });
    if (!a) return;

    /* overwrite, so a fresh copy is due */
    a.currentTime = 3;
    var clock = q('.sk-line .ln-btn.mark:not(.stopmark)');
    if (clock) clock.click();
    await wait(700);

    var chip = q('.ln-copy');
    chk('the line says a fresh copy is coming, in plain words', function () {
      var t = chip ? chip.textContent : '';
      return (/fresh copy/i.test(t) && !/HTTP|404|answered/i.test(t)) ? true : ('it says: "' + t + '"'); });

    /* the play lives on the card's header now; the copy state still shows there */
    chk('the card play is present while a copy is being made', function () {
      var pb = q('.lc-tr .lc-play') || q('.al-tr .al-play');
      return !!pb ? true : 'no play on the card'; });

    /* moving before playing must not leave the recording unable to play */
    var fwd = [].slice.call(document.querySelectorAll('.sk-line .ln-btn.sk5'))
      .filter(function (b) { return /forward/i.test(b.title || ''); })[0];
    if (fwd) fwd.click();
    await wait(400);
    chk('moving the playhead before playing still moves it', function () {
      return (a.currentTime || 0) > 0 ? true : 'the playhead did not move'; });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 70. WAITING IS SHOWN, AND A PLAY THAT CANNOT START YET WAITS ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("a play waits for the file instead of failing silently",
    'function playWhenReady(au)' in SRC and 'playWhenReady(au);' in SRC,
    "the player still calls play() straight away")
chk("no URL or status code reaches the person using it",
    'answered HTTP' not in SRC and 'could not be reached' not in SRC,
    "a technical message is still shown")
chk("the wait counts, so it has a shape",
    'making a fresh copy' in SRC and 'startCopyTicker' in SRC,
    "there is no counter while waiting")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
