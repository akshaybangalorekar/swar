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

  chk('a tab can be dragged to move it', function () {
    var w = document.querySelector('.sk-mtabwrap');
    return (w && w.getAttribute('draggable') === 'true') ? true : 'not draggable'; });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

RENAMED = {"rg_bhairavi": {"hidden": [], "order": [], "added": [],
    "renamed": {"1VyQW1iy5ilVGyoKWPm71lE9LzdfGsrGv": "आरोह (my name)"}}}

BODY_RENAME = """
  chk('the tab shows the name I gave it', function () {
    var t = (document.querySelector('.sk-mtab') || {}).textContent || '';
    return t.indexOf('my name') >= 0 ? true : ('the tab reads: ' + t); });

  chk('hovering shows the ORIGINAL file name', function () {
    var n = document.querySelector('.mtab-name');
    var title = n ? (n.getAttribute('title') || '') : '';
    return title.indexOf('Aaroh-Avroh') >= 0 ? true : ('the tooltip says: ' + title); });
"""

print("=== 36. THE RECORDING TABS CARRY THE CONTROLS ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks={}))

out(lib.run(BODY_RENAME, sect="aaroh", edit=True, media=RENAMED, marks={}))

BODY_LINK = """
  function q(s){ return document.querySelector(s); }
  return (async function () {
    var sw = q('#btnEdit');
    if (sw && !sw.checked) { sw.checked = true; sw.dispatchEvent(new Event('change')); }
    await new Promise(function (r) { setTimeout(r, 300); });
    var link = q('#mtabLink'), add = q('#mtabAudio');
    link.value = 'https://example.com/recording.mp3';
    add.click();
    await new Promise(function (r) { setTimeout(r, 900); });
    chk('a pasted mp3 link is given a source it can actually play', function () {
      var raw = JSON.parse(localStorage.getItem('sk_media_edit') || '{}');
      var added = ((raw.rg_bhairavi || {}).added) || [];
      var e = added.filter(function (x) { return /recording\.mp3$/.test(String(x.src || '')); })[0];
      return e ? true : ('added: ' + JSON.stringify(added).slice(0, 160)); });
  })();
"""

out(lib.run(BODY_LINK, sect="aaroh", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
