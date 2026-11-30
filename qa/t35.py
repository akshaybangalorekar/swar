# -*- coding: utf-8 -*-
"""The app says why it will not do something.

#mkMsg lived in an older layout and never came back, so every refusal and every failure was
written into nothing: the stop sign said "set this row's start first" and nobody heard it.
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
  function editOn(){ var sw=q('#btnEdit'); if(sw && !sw.checked){ sw.checked=true; sw.dispatchEvent(new Event('change')); } }
  function toast(){ return q('#mkMsg'); }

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

    chk('a message line exists on the page', function () {
      return toast() ? true : 'there is nowhere to say anything'; });

    /* press the row's stop with no start: it must refuse AND be heard */
    var stop = document.querySelector('.row-ctl .stopmark');
    chk('the row offers a stop sign', function () { return stop ? true : 'no stop sign'; });
    if (stop) stop.click();
    await wait(400);

    chk('the refusal is visible, not silent', function () {
      var t = toast();
      return (t && t.classList.contains('on') && (t.textContent || '').length > 10) ? true
        : ('the toast says: "' + (t && t.textContent) + '"'); });

    chk('and it says what to do about it', function () {
      var t = (toast() || {}).textContent || '';
      return /start|clock/i.test(t) ? true : ('it said: ' + t); });

    /* then do it properly: clock first, then stop */
    var a = q('#auHolder audio:not(#auClip)');
    if (a) a.currentTime = 8;
    var clock = document.querySelector('.row-ctl .mark:not(.stopmark)');
    if (clock) clock.click();
    await wait(500);
    if (a) a.currentTime = 12;
    var stop2 = document.querySelector('.row-ctl .stopmark');
    if (stop2) stop2.click();
    await wait(600);

    chk('clock then stop sets both ends', function () {
      var lid = Object.keys(JSON.parse(localStorage.getItem('sk_media_edit') || '{}'))[0];
      var raw = JSON.parse(localStorage.getItem('sk_seg_' + lid) || '{}');
      var L = raw.L || {}, keys = Object.keys(L);
      if (!keys.length) return 'nothing stored';
      var take = (L[keys[0]].takes || [])[0] || {};
      return (take.t != null && take.end != null) ? true : ('stored: ' + JSON.stringify(take)); });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 58. THE APP SAYS WHY IT WILL NOT DO SOMETHING ===")
out(lib.run(BODY, group="कंठस्थ", lesson="", sect="", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
