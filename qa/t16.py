# -*- coding: utf-8 -*-
"""Delete a recording, and its offsets are still there when the same file comes back.

The owner's rule: removing a recording removes it for good (and can delete the file from
the repo), but the offsets it set stay, and uploading that same file again puts them back
on their lines. That only works if the key an offset is stored under survives both events.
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
  function seg(){ return JSON.parse(localStorage.getItem('sk_seg_rg_bhairavi') || '{}'); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

  var a = q('#auHolder audio:not(#auClip)');
  var clock = document.querySelector('.ln-btn.mark:not(.stopmark)');

  chk('the recording is on the page', function () { return !!a && !!clock; });

  return (async function () {
    if (a && clock) { a.currentTime = 4; clock.click(); }

    chk('an offset is set at 4 seconds', function () {
      var s = seg(); var k = Object.keys(s)[0] || '';
      return /\"t\":4/.test(JSON.stringify(s)) ? true : ('stored: ' + JSON.stringify(s).slice(0,120)); });

    var before = JSON.stringify(seg());

    // remove the recording, and say no to deleting the file from the repo
    /* the tab belonging to MY file, not the fixture's */
    var mine = [].slice.call(document.querySelectorAll('.sk-mtabwrap')).filter(function (w) {
      var n = w.querySelector('.mtab-name');
      return n && /sample\.mp3/.test(n.getAttribute('title') || '');
    })[0];
    var x = mine ? mine.querySelector('.mtab-x') : null;
    if (x) x.click();
    await wait(200);
    var yes = q('#cfYes'); if (yes) yes.click();
    await wait(900);
    var no = q('#cfNo'); if (no && q('#skConfirm.on')) no.click();

    chk('MY recording is off the page', function () {
      var still = [].slice.call(document.querySelectorAll('.mtab-name')).filter(function (n) {
        return /sample\.mp3/.test(n.getAttribute('title') || ''); });
      return still.length === 0 ? true : 'my tab is still there'; });

    chk('its offsets are STILL stored after the removal', function () {
      return JSON.stringify(seg()) === before ? true : ('now: ' + JSON.stringify(seg()).slice(0,160)); });

    // add the same file again
    var link = q('#mtabLink'), add = q('#mtabAudio');
    if (link && add) { link.value = 'sample.mp3'; add.click(); }
    await wait(400);

    chk('the same file comes back under the same key', function () {
      var raw = JSON.parse(localStorage.getItem('sk_media_edit') || '{}');
      var added = ((raw.rg_bhairavi || {}).added) || [];
      var hit = added.filter(function (e) { return e.id === 'sample'; })[0];
      if (!hit) return 'the file was not added again: ' + JSON.stringify(added).slice(0,140);
      return hit.aid === 'f_sample' ? true : ('its key is ' + hit.aid); });

    chk('and the old offset is on its line again', function () {
      var t = (q('.ln-time') || {}).textContent || '';
      return t.indexOf('0:04') === 0 ? true : ('the row reads: ' + t); });
  })();
"""

print("=== 37. DELETE A RECORDING, RE-ADD IT, THE OFFSETS COME BACK ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
