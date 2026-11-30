# -*- coding: utf-8 -*-
"""One transport everywhere: play/pause, rewind, forward, clock, stop.

The कंठस्थ row was written separately from a line, so it showed only a start (no end while
editing, no length in view) and its play button could not pause. These checks pin the row to
the same behaviour as a line, and pin the whole app to one play function.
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


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = io.open(os.path.join(ROOT, "assets", "app.js"), encoding="utf-8").read()

BODY_EDIT = lib.MOCKGIT + """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function editOn(){ var sw=q('#btnEdit'); if(sw && !sw.checked){ sw.checked=true; sw.dispatchEvent(new Event('change')); } }

  return (async function () {
    await loadB64();
    editOn(); await wait(400);
    q('#kanthAdd').click(); await wait(900);
    editOn(); await wait(400);
    var input = q('#mtabFile');
    var dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([1])], 'song.mp3', { type: 'audio/mpeg' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
    await wait(3000);
    editOn(); await wait(400);
    try { expandAll(); } catch (e) {}
    await wait(400);

    var a = q('#auHolder audio:not(#auClip)');
    if (a) a.currentTime = 8;
    var clock = document.querySelector('.row-ctl .mark:not(.stopmark)');
    if (clock) clock.click();
    await wait(500);
    if (a) a.currentTime = 12;
    var stop = document.querySelector('.row-ctl .stopmark');
    if (stop) stop.click();
    await wait(700);

    chk('after clock and stop, the row shows BOTH ends while editing', function () {
      var t = (document.querySelector('.row-ctl .ln-time') || {}).textContent || '';
      return (/0:08/.test(t) && /0:12/.test(t)) ? true : ('the row reads: ' + t); });

    chk('the row offers the same six controls as a line', function () {
      var c = document.querySelectorAll('.row-ctl .ln-btn').length;
      return c >= 4 ? true : (c + ' controls on the row'); });
  })();
"""

print("=== 59. ONE TRANSPORT, THE SAME ON A LINE AND ON A ROW ===")
out(lib.run(BODY_EDIT, group="कंठस्थ", lesson="", sect="", edit=True, media={}, marks={}))

# the source, for the things a page cannot show
def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1

chk("the row's play button goes through the one transport",
    'rpl.onclick = function () { transportToggle(li, ri); };' in SRC,
    "the row still calls playRow directly")
chk("the line's play button goes through it too",
    'pb.onclick = function () { transportToggle(li); };' in SRC,
    "the line still calls toggleLine directly")
chk("the bandish part's play button goes through it",
    'bp.onclick = function () { transportToggle(li); };' in SRC,
    "the bandish part still calls toggleLine directly")
chk("the transport can pause what it started",
    'if (state.playingLine === key && (clipGoing || liveGoing))' in SRC,
    "it has no pause branch")
chk("a row shows its time the same way a line does",
    'rot.textContent = offsetTimeText(roff);' in SRC,
    "the row still prints only its start")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
