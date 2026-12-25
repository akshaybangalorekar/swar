# -*- coding: utf-8 -*-
"""Audio and offsets: attach a recording, set a line's start, and it sticks.

This is the heart of the app - a recording on a page, a line given a start time, and the
time shown beside the line. It is exercised on a real audio element (the suite's silent
fixture) rather than a stubbed one.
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


MEDIA = {"my_my2vyaz3": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "aA1", "id": "idA1", "kind": "audio", "page": "aaroh",
     "name": "an aaroh recording.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = """
  function audioEl(){ return document.querySelector('#auHolder audio:not(#auClip)'); }
  function clocks(){ return [].slice.call(document.querySelectorAll('.ln-btn.mark')); }

  chk('the recording is loaded for this page', function () {
    var a = audioEl();
    if (!a) return 'no audio element';
    return a.getAttribute('src') ? true : 'the audio element has no source'; });

  chk('there is a clock on the lines to set a start', function () {
    return clocks().length > 0 ? true : 'no clock buttons while editing'; });

  chk('pressing the clock at 4 seconds stores 4 seconds', function () {
    var a = audioEl();
    if (!a || !clocks().length) return 'nothing to press';
    a.currentTime = 4;
    clocks()[0].click();
    var raw = localStorage.getItem('sk_seg_my_my2vyaz3') || '{}';
    return /"t":4|"t":4\\.0/.test(raw) || ('stored: ' + raw.slice(0, 160)); });

  chk('the line now shows its start time', function () {
    var t = (document.querySelector('.ln-time') || {}).textContent || '';
    return t.indexOf('0:04') === 0 ? true : ('the row reads: ' + t); });

  chk('the time survives a redraw', function () {
    var b = [].slice.call(document.querySelectorAll('.ln-btn')).filter(function(x){return /Back 5/i.test(x.title||'');})[0];
    if (b) b.click();
    var t = (document.querySelector('.ln-time') || {}).textContent || '';
    return t.indexOf('0:04') === 0 ? true : ('after a redraw the row reads: ' + t); });

  chk('a stop sign sits beside the clock', function () {
    return document.querySelectorAll('.ln-btn.mark.stopmark').length > 0 ? true : 'no stop button'; });

  chk('pressing stop at 6 seconds sets where the line ends', function () {
    var a = audioEl();
    var st = document.querySelectorAll('.ln-btn.mark.stopmark')[0];
    if (!a || !st) return 'nothing to press';
    a.currentTime = 6;
    st.click();
    var t = (document.querySelector('.ln-time') || {}).textContent || '';
    return t.indexOf('0:04') === 0 && t.indexOf('0:06') > 0 ? true : ('the row reads: ' + t); });

  chk('the end is stored on the line itself', function () {
    var raw = localStorage.getItem('sk_seg_my_my2vyaz3') || '{}';
    return /"end":6|"end":6\.0/.test(raw) || ('stored: ' + raw.slice(0, 200)); });

  chk('an end before the start is refused', function () {
    var a = audioEl();
    var st = document.querySelectorAll('.ln-btn.mark.stopmark')[0];
    if (!a || !st) return 'nothing to press';
    a.currentTime = 1;
    st.click();
    var t = (document.querySelector('.ln-time') || {}).textContent || '';
    return t.indexOf('0:06') > 0 ? true : ('the end moved to: ' + t); });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 35. AUDIO AND OFFSETS: A LINE GETS ITS START TIME ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
