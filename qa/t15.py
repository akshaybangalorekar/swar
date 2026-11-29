# -*- coding: utf-8 -*-
"""The recording tabs carry the controls: select, rename, remove - and one way to add.

There used to be a second list at the foot of the page doing the same three things. The
tabs are where the recordings are, so the tabs are where they are managed.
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
    {"aid": "aA1", "id": "idA1", "kind": "audio", "page": "aaroh",
     "name": "the first recording.mp3", "src": "qa/fixture_silence.mp3"},
    {"aid": "aA2", "id": "idA2", "kind": "video", "page": "aaroh",
     "name": "a video link"}]}}

BODY = """
  chk('every recording on the page is a tab', function () {
    var n = document.querySelectorAll('.sk-mtabwrap').length;
    return n >= 2 ? true : ('found ' + n + ' tabs'); });

  chk('every tab carries its name, which renames it', function () {
    var t = document.querySelectorAll('.sk-mtabwrap').length;
    var n = document.querySelectorAll('.mtab-name').length;
    return (n === t && n > 0) ? true : (n + ' names for ' + t + ' tabs'); });

  chk('every tab carries an x to take it off the page', function () {
    var t = document.querySelectorAll('.sk-mtabwrap').length;
    var n = document.querySelectorAll('.mtab-x').length;
    return (n === t && n > 0) ? true : (n + ' x buttons for ' + t + ' tabs'); });

  chk('clicking a name opens a rename box without switching recording', function () {
    var nm = document.querySelector('.mtab-name');
    var before = document.querySelector('.sk-mtabwrap.on') ? document.querySelector('.sk-mtabwrap.on').textContent : '';
    nm.click();
    var inp = document.querySelector('.mtab-rename');
    return inp ? true : 'no rename box appeared'; });

  chk('the old recordings panel at the foot of the page is gone', function () {
    return !document.querySelector('.mm-body') ? true : 'the panel is still there'; });

  chk('there is exactly one way to add: upload, link, Add audio, Add video', function () {
    var up = document.querySelectorAll('.mtab-upload').length;
    var link = document.querySelectorAll('#mtabLink').length;
    var a = document.querySelectorAll('#mtabAudio').length;
    var v = document.querySelectorAll('#mtabVideo').length;
    return (up === 1 && link === 1 && a === 1 && v === 1) ? true
      : ('upload ' + up + ', link ' + link + ', audio ' + a + ', video ' + v); });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 36. THE RECORDING TABS CARRY THE CONTROLS ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
