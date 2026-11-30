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
  chk('the rail keeps its Komal / Shuddha / Alankar+Taal headings', function () {
    var h = [].slice.call(document.querySelectorAll('.sk-sec-h')).map(function(x){return x.textContent.trim();}).join(' | ');
    return (/Komal/.test(h) && /Shuddha/.test(h)) ? true : ('headings were: ' + h); });

  chk('the rail lists alankars', function () {
    var n = document.querySelectorAll('.al-item').length;
    return n > 0 ? true : 'no alankar buttons in the rail'; });

  chk('the notation lines are drawn', function () {
    var n = document.querySelectorAll('.sk-line').length;
    return n > 0 ? true : 'no notation lines on the page'; });

  chk('the swar themselves are there, not blank', function () {
    var t = (document.querySelector('.sk-line') || {}).textContent || '';
    return /[\\u0938\\u0930\\u0917\\u092e]/.test(t) ? true : ('the line reads: ' + t.slice(0, 40)); });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

BODY_OPEN_ALL = """
  var nums = [].slice.call(document.querySelectorAll('.al-item'));
  chk('the rail lists them across the takes', function () {
    return nums.length >= 20 ? true : ('only ' + nums.length + ' listed'); });
  chk('opening one shows its notation', function () {
    if (!nums.length) return 'none to open';
    nums[3].click();
    var n = document.querySelectorAll('.sk-line').length;
    return n > 0 ? true : 'the page opened with no notation'; });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 33. THE ALANKAR NOTATION SHOWS WITHOUT ANY RECORDING ===")
out(lib.run(BODY, group="Alankar", lesson="al1", sect="", edit=False))
out(lib.run(BODY_OPEN_ALL, group="Alankar", lesson="al1", sect="", edit=False))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
