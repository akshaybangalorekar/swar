# -*- coding: utf-8 -*-
"""A SONG'S ROW gets its own copy, and plays it.

A कंठस्थ song is sung row by row, so each row carries its own clock and stop and keeps its
time under a row key ("3.1"). The cutter used to walk whole lines only, so a row could be
timed and never get a copy - and playing it fell back to seeking, which a host without byte
ranges cannot do.

(A bandish part on a raag page is timed as ONE unit by design and has no per-row controls,
so there is nothing to cut per row there.)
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
  function clipPuts() {
    return (window.__SENT || []).filter(function (x) {
      return x.method === 'PUT' && /\\/contents\\/audio\\/clips\\//.test(x.url); });
  }

  return (async function () {
    await loadB64();

    /* 1. a song, created the way a person creates one */
    var sw = q('#btnEdit');
    if (sw && !sw.checked) { sw.checked = true; sw.dispatchEvent(new Event('change')); }
    await wait(300);
    var add = q('#kanthAdd');
    chk('a song can be created', function () { return !!add ? true : 'no add button'; });
    if (!add) return;
    add.click();
    await wait(700);

    /* 2. edit the new song, and give it an audio recording */
    var sw2 = q('#btnEdit');
    if (sw2 && !sw2.checked) { sw2.checked = true; sw2.dispatchEvent(new Event('change')); }
    await wait(400);
    var input = q('#mtabFile');
    if (input) {
      var dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([1])], 'song.mp3', { type: 'audio/mpeg' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change'));
      await wait(2500);
    }
    var a = q('#auHolder audio:not(#auClip)');
    chk('the song has an audio recording loaded', function () { return !!a ? true : 'no audio element'; });

    try { expandAll(); } catch (e) {}
    await wait(300);

    /* 3. time a ROW, using that row's own clock and stop */
    var pairs = [].slice.call(document.querySelectorAll('.row-ctl .mark:not(.stopmark)')).map(function (c) {
      return { c: c, s: c.parentNode ? c.parentNode.querySelector('.stopmark') : null };
    }).filter(function (p2) { return !!p2.s; });
    chk('a song row offers a clock and a stop sign', function () {
      return pairs.length > 0 ? true : 'no row controls'; });

    if (a && pairs.length) {
      a.currentTime = 1; pairs[0].c.click();
      a.currentTime = 3; pairs[0].s.click();
    }

    var songId = Object.keys(JSON.parse(localStorage.getItem('sk_media_edit') || '{}'))[0] || '';
    chk('the row\\u2019s time is stored under a ROW key', function () {
      var raw = JSON.parse(localStorage.getItem('sk_seg_' + songId) || '{}');
      var L = raw['L'] || {};
      var rowKeys = Object.keys(L).filter(function (k) { return k.indexOf('.') > 0; });
      return rowKeys.length ? true : ('keys stored: ' + Object.keys(L).join(',') + ' under ' + songId); });

    /* 4. leave edit: the row's copy must be cut */
    if (sw2) { sw2.checked = false; sw2.dispatchEvent(new Event('change')); }
    await wait(2500);

    chk('a copy was cut for the ROW, filed by its row key', function () {
      var puts = clipPuts();
      if (!puts.length) return 'no clip PUT was sent';
      var path = decodeURIComponent(puts[0].url.split('/contents/')[1]);
      return /\\/\\d+_\\d+\\.mp3(\\?|$)/.test(path) ? true : ('filed as: ' + path); });

    /* 5. playing that row plays its copy.
       expandAll TOGGLES: the groups are already open in view mode, so calling it here
       closed them and the row controls vanished. Only open them if they are shut. */
    if (!document.querySelector('.row-ctl')) { try { expandAll(); } catch (e) {} await wait(300); }
    var rowPlay = document.querySelector('.row-ctl .tr-play');
    chk('the row has a play button', function () { return !!rowPlay ? true : 'no row play button'; });
    if (rowPlay) rowPlay.click();
    await wait(400);

    chk('playing the row plays its own copy', function () {
      var c = q('#auClip');
      if (!c) return 'no clip element';
      return /\\/\\d+_\\d+\\.mp3(\\?|$)/.test(c.getAttribute('src') || '') ? true : ('playing: ' + c.getAttribute('src')); });

    /* THE ROW'S BUTTON FOLLOWS ITS COPY (v8.151.19): a copy plays in its own element, so the
       recording is paused and the button used to stay on the play icon. */
    chk('the row play button turns to pause while its copy plays', function () {
      var c = q('#auClip');
      if (!c) return 'no clip element';
      try { Object.defineProperty(c, 'paused', { value: false, configurable: true }); } catch (e) {}
      c.dispatchEvent(new Event('play'));
      var b = document.querySelector('.row-ctl .tr-play');
      return b && b.innerHTML.indexOf('M9.2 5.5v13') >= 0 ? true : ('button: ' + (b ? b.innerHTML.slice(0, 120) : 'none'));
    });
    chk('and back to play when the copy ends', function () {
      var c = q('#auClip');
      try { Object.defineProperty(c, 'paused', { value: true, configurable: true }); } catch (e) {}
      c.dispatchEvent(new Event('ended'));
      var b = document.querySelector('.row-ctl .tr-play');
      return b && b.innerHTML.indexOf('M9.2 5.5v13') < 0 ? true : 'still pause after the copy ended';
    });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 42. A SONG ROW GETS ITS OWN COPY AND PLAYS IT ===")
out(lib.run(BODY, group="कंठस्थ", lesson="", sect="", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
