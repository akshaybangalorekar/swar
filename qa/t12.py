# -*- coding: utf-8 -*-
"""The अलंकार notation shows even when the lesson has no recordings.

The rail was built by asking which RECORDINGS each alankar has - a Komal take, a Shuddha
take, a video - so emptying the recordings emptied the whole tab, although every swar was
still there in data.js. The notation does not need a recording to be read.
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


BODY = """
  chk('the rail keeps Komal / Shuddha / Alankar+Taal', function () {
    var h = [].slice.call(document.querySelectorAll('.al-cat')).map(function(x){return x.textContent.trim();}).join(' | ');
    return (/Komal/.test(h) && /Shuddha/.test(h)) ? true : ('the rail says: ' + h); });

  chk('the rail names the categories', function () {
    var n = document.querySelectorAll('.al-cat').length;
    return n === 3 ? true : (n + ' categories in the rail'); });

  chk('the notation lines are drawn', function () {
    var n = document.querySelectorAll('.sk-line').length;
    return n > 0 ? true : 'no notation lines on the page'; });

  chk('the swar themselves are there, not blank', function () {
    var t = (document.querySelector('.sk-line') || {}).textContent || '';
    return /[\\u0938\\u0930\\u0917\\u092e]/.test(t) ? true : ('the line reads: ' + t.slice(0, 40)); });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

BODY_OPEN_ALL = """
  return (async function () {
    var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var cats = [].slice.call(document.querySelectorAll('.al-cat'));
    chk('the rail names three categories', function () {
      return cats.length === 3 ? true : ('only ' + cats.length + ' listed'); });
    if (cats.length) cats[0].click();
    await wait(900);
    chk('a category opens with ALL its alankars on one page', function () {
      var n = document.querySelectorAll('.sk-line').length;
      return n > 10 ? true : (n + ' lines on the page'); });
    chk('the rows are named in Devanagari', function () {
      var l = [].slice.call(document.querySelectorAll('.sk-lbl')).map(function (x) { return x.textContent.trim(); });
      return l.some(function (x) { return x === '\u0906\u0930\u094b\u0939'; }) ? true : ('labels: ' + l.slice(0,4).join(' | ')); });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

# ---------- 33b. a card plays the page recording for its alankar ----------
# The recordings of an अलंकार page sit on the PAGE ("अलंकार १ - कोमल.mp3"), not on the alankar
# lesson. A card whose alankar has no recording of its own used to say "has no recording yet".
MEDIA_PAGE = {"alkomal": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"kind": "audio", "id": "अलंकार-१-कोमल", "aid": "f_al1", "name": "अलंकार १ - कोमल.mp3", "page": ""}]}}
MARKS_CARD = {"al1": {"L": {"0": {"takes": [{"name": "Take 1", "t": 5, "at": 1, "end": 56.88}], "cur": 0}}}}

BODY_CARD_PLAY = """
  function pauseIcon(b) { return b && b.innerHTML.indexOf('M9.2 5.5v13') >= 0; }   /* the pause path */
  chk('a card whose alankar has no recording of its own plays the page recording', function () {
    window.SANGEET.lessons.forEach(function (l) { if (l.id === 'al1') l.media = []; });
    var b = document.querySelector('.al-card .tr-play');
    if (!b) return 'no card play button';
    b.click();
    var au = document.querySelector('#auHolder audio:not(#auClip)');
    var src = au ? decodeURIComponent(au.getAttribute('src') || '') : '';
    var msg = (document.querySelector('#mkMsg') || {}).textContent || '';
    if (/has no recording yet/.test(msg)) return msg;
    return /अलंकार[- ]?१/.test(src) ? true : ('src: ' + src + ' | msg: ' + msg);
  });
  chk('the card play button turns to pause while the recording plays', function () {
    var b = document.querySelector('.al-card .tr-play');
    var au = document.querySelector('#auHolder audio:not(#auClip)');
    if (!b || !au) return 'nothing to play';
    /* jsdom cannot play: say the element is running, as a browser would */
    try { Object.defineProperty(au, 'paused', { value: false, configurable: true }); } catch (e) {}
    au.dispatchEvent(new Event('play'));
    return pauseIcon(b) ? true : ('the button stayed on play: ' + b.innerHTML.slice(0, 120));
  });
  chk('pressing it again pauses', function () {
    var b = document.querySelector('.al-card .tr-play');
    var au = document.querySelector('#auHolder audio:not(#auClip)');
    if (!b || !au) return 'nothing to pause';
    b.click();
    try { Object.defineProperty(au, 'paused', { value: true, configurable: true }); } catch (e) {}
    au.dispatchEvent(new Event('pause'));
    /* pausing redraws the stage, so the old button is gone - read the one on screen */
    var b2 = document.querySelector('.al-card .tr-play');
    return (b2 && !pauseIcon(b2)) ? true : 'the button stayed on pause after a second press';
  });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 33. THE ALANKAR NOTATION SHOWS WITHOUT ANY RECORDING ===")
out(lib.run(BODY, group="Alankar", lesson="al1", sect="", edit=False))
out(lib.run(BODY_OPEN_ALL, group="Alankar", lesson="al1", sect="", edit=False))
out(lib.run(BODY_CARD_PLAY, group="Alankar", lesson="alkomal", sect="", edit=False,
            media=MEDIA_PAGE, marks=MARKS_CARD))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
