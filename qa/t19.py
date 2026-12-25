# -*- coding: utf-8 -*-
"""A BRAND NEW RAAG: create it, upload a file to it, time a line, cut its clip.

Everything the owner will do when he adds a raag of his own, against a mocked GitHub so it
can run offline.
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


BODY = lib.MOCKGIT + """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function rail(){ return [].slice.call(document.querySelectorAll('.sk-item')).map(function (b) { return b.textContent.trim(); }); }

  return (async function () {
    await loadB64();
    var sw = q('#btnEdit');
    if (sw && !sw.checked) { sw.checked = true; sw.dispatchEvent(new Event('change')); }
    await wait(300);

    /* ---- 1. create it through the real wizard ---- */
    var add = q('#btnAddRaag');
    chk('the rail offers + Add Raag while editing', function () { return !!add ? true : 'no add button'; });
    if (!add) return;
    add.click();
    await wait(200);

    var nm = q('#wizName'), go = q('#wizGo');
    chk('the wizard asks for a name', function () { return (nm && go) ? true : 'no name field or button'; });
    if (!nm || !go) return;
    nm.value = 'Bhoopali';
    go.click();
    await wait(600);

    chk('the new raag is named somewhere on the page', function () {
      var t = document.body.textContent || '';
      return /Bhoopali/i.test(t) ? true : 'the name is nowhere on the page'; });

    chk('it opened on its own page', function () {
      /* the heading no longer repeats the page name; the rail names it */
      var rail = (q('#list') || {}).textContent || '';
      return /Bhoopali/i.test(rail) ? true : ('the rail reads: ' + rail.slice(0, 60)); });

    chk('it has its five pages, all empty and ready', function () {
      /* the बंदिश head is a .sk-item-head span (the bandish card), the pages are .sk-item */
      var items = [].slice.call(document.querySelectorAll('.sk-item, .sk-item-head')).map(function (b) { return b.textContent.trim(); });
      var want = ['आरोह', 'अवरोह', 'पकड़', 'मुक्त', 'लयकारी', 'तान', 'बंदिश'];
      var missing = want.filter(function (w) { return !items.some(function (i) { return i.indexOf(w) >= 0; }); });
      return missing.length === 0 ? true : ('missing: ' + missing.join(', ') + ' in ' + items.join(' | ')); });

    /* ---- 2. put a recording on it ---- */
    /* creating a raag leaves edit mode, so switch it back on for the new page */
    var sw2 = q('#btnEdit');
    if (sw2 && !sw2.checked) { sw2.checked = true; sw2.dispatchEvent(new Event('change')); }
    await wait(400);
    var input = q('#mtabFile');
    chk('the new raag offers the upload control', function () { return !!input ? true : 'no upload control on a new raag'; });
    if (input) {
      var dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([1])], 'Bhoopali aaroh.mp3', { type: 'audio/mpeg' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change'));
      await wait(2500);
    }

    chk('the upload went to the new raag\\u2019s own audio file', function () {
      var put = (window.__SENT || []).filter(function (x) {
        return x.method === 'PUT' && x.url.indexOf('/contents/audio/') >= 0; })[0];
      if (!put) return 'no PUT was sent';
      return /Bhoopali%20aaroh\\.mp3$|Bhoopali-aaroh\\.mp3$/.test(put.url) ? true : decodeURIComponent(put.url); });

    chk('it is stored against the new raag, not an old one', function () {
      var raw = JSON.parse(localStorage.getItem('sk_media_edit') || '{}');
      var keys = Object.keys(raw);
      var mine = keys.filter(function (k) { return (raw[k].added || []).length > 0; });
      return mine.length === 1 ? true : ('stored under: ' + keys.join(', ')); });

    /* ---- 3. time a line and cut the copy ---- */
    /* the upload redraws the page, so the controls must be found again afterwards */
    var a = q('#auHolder audio:not(#auClip)');
    var clock = document.querySelector('.ln-btn.mark:not(.stopmark)');
    var stop = document.querySelector('.ln-btn.mark.stopmark');
    chk('the new raag offers a clock and a stop sign', function () {
      return (clock && stop) ? true : ('clock ' + !!clock + ', stop ' + !!stop); });
    if (a && clock && stop) { a.currentTime = 1; clock.click(); a.currentTime = 3; stop.click(); }

    chk('the line is timed', function () {
      var t = (q('.ln-time') || {}).textContent || '';
      return (t.indexOf('0:01') === 0 && t.indexOf('0:03') > 0) ? true : t; });

    if (sw) { sw.checked = false; sw.dispatchEvent(new Event('change')); }
    await wait(2500);

    chk('its clip was cut and filed under the NEW raag', function () {
      var put = (window.__SENT || []).filter(function (x) {
        return x.method === 'PUT' && /\\/contents\\/audio\\/clips\\//.test(x.url); })[0];
      if (!put) return 'no clip PUT was sent';
      var path = decodeURIComponent(put.url.split('/contents/')[1]);
      return (path.indexOf('audio/clips/') === 0 && /\/0\.mp3$/.test(path)) ? true : path; });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 40. A BRAND NEW RAAG, WITH A FILE AND AN OFFSET ===")
out(lib.run(BODY, group="Raag", lesson="my_my2vyaz3", sect="aaroh", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
