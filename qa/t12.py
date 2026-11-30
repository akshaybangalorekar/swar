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
    await wait(800);
    var heads = document.querySelectorAll('.grp-h').length;
    chk('opening a category lists its alankars', function () {
      return heads > 0 ? true : 'no alankars on the page'; });
    var h = document.querySelector('.grp-h');
    if (h) h.click();
    await wait(500);
    var n = document.querySelectorAll('.sk-line').length;
    chk('opening an alankar shows its notation', function () {
      return n > 0 ? true : 'the fold opened with no notation'; });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 33. THE ALANKAR NOTATION SHOWS WITHOUT ANY RECORDING ===")
out(lib.run(BODY, group="Alankar", lesson="al1", sect="", edit=False))
out(lib.run(BODY_OPEN_ALL, group="Alankar", lesson="al1", sect="", edit=False))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
