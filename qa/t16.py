# -*- coding: utf-8 -*-
"""An offset belongs to the LINE, not to a file.

The owner's rule: play, clock at the start, stop at the end - and the app keeps its own copy.
That copy and its times belong to the line. Delete the parent recording (and its file), the
line still shows its time. Add a file again: nothing is re-attached, the time was never gone.
Set a new offset: it overwrites the old one.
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
    {"aid": "f_sample", "id": "sample", "kind": "audio", "page": "aaroh",
     "name": "sample.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function time(){ return (q('.ln-time') || {}).textContent || ''; }

  var a = q('#auHolder audio:not(#auClip)');
  var clock = document.querySelector('.ln-btn.mark:not(.stopmark)');
  var stop  = document.querySelector('.ln-btn.mark.stopmark');

  return (async function () {
    chk('the recording is on the page', function () { return !!a && !!clock && !!stop; });

    if (a && clock && stop) { a.currentTime = 4; clock.click(); a.currentTime = 6; stop.click(); }

    chk('the line is timed 0:04 to 0:06', function () {
      var t = time(); return (t.indexOf('0:04') === 0 && t.indexOf('0:06') > 0) ? true : ('reads: ' + t); });

    chk('the time is filed under the LINE, not the recording', function () {
      var raw = JSON.parse(localStorage.getItem('sk_seg_rg_bhairavi') || '{}');
      return raw['L'] ? true : ('stored under: ' + Object.keys(raw).join(', ')); });

    /* remove the recording */
    var mine = [].slice.call(document.querySelectorAll('.sk-mtabwrap')).filter(function (w) {
      var n = w.querySelector('.mtab-name');
      return n && /sample\\.mp3/.test(n.getAttribute('title') || '');
    })[0];
    if (mine) mine.querySelector('.mtab-x').click();
    await wait(200);
    var yes = q('#cfYes'); if (yes) yes.click();
    await wait(900);
    var no = q('#cfNo'); if (no && q('#skConfirm.on')) no.click();

    chk('the recording is gone from the page', function () {
      var still = [].slice.call(document.querySelectorAll('.mtab-name')).filter(function (n) {
        return /sample\\.mp3/.test(n.getAttribute('title') || ''); });
      return still.length === 0 ? true : 'the tab is still there'; });

    chk('the line KEEPS its time with the recording gone', function () {
      var t = time(); return (t.indexOf('0:04') === 0 && t.indexOf('0:06') > 0) ? true : ('reads: ' + t); });

    chk('and the time is still in the store', function () {
      var raw = JSON.parse(localStorage.getItem('sk_seg_rg_bhairavi') || '{}');
      var e = (raw['L'] || {})['0'] || {};
      var ts = e.takes || (e.t != null ? [e] : []);
      return (ts[0] && ts[0].t === 4) ? true : ('stored: ' + JSON.stringify(raw).slice(0, 140)); });
  })();
"""

BODY_OVERWRITE = """
  function q(s){ return document.querySelector(s); }
  function time(){ return (q('.ln-time') || {}).textContent || ''; }
  var a = q('#auHolder audio:not(#auClip)');
  var clock = document.querySelector('.ln-btn.mark:not(.stopmark)');
  chk('a new offset overwrites the old one', function () {
    if (!a || !clock) return 'no player';
    var before = time();
    a.currentTime = 8; clock.click();
    var after = time();
    return (after.indexOf('0:08') === 0) ? true : ('was ' + before + ', now ' + after); });
"""

print("=== 37. AN OFFSET BELONGS TO THE LINE, NOT TO A FILE ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks={}))
out(lib.run(BODY_OVERWRITE, sect="aaroh", edit=True, media=MEDIA, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
