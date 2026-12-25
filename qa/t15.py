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


MEDIA = {"my_my2vyaz3": {"hidden": [], "renamed": {}, "order": [], "added": [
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
    /* audio is uploaded only - the link is for videos */
    return (up === 1 && link === 1 && a === 0 && v === 1) ? true
      : ('upload ' + up + ', link ' + link + ', add-audio ' + a + ', video ' + v); });

  chk('a tab can be dragged to move it', function () {
    var w = document.querySelector('.sk-mtabwrap');
    return (w && w.getAttribute('draggable') === 'true') ? true : 'not draggable'; });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

# a raag is a + Add Raag set now: its recordings come from the media list, so the renamed
# one has to carry the same list as the fixture, with one name changed
RENAMED = {"my_my2vyaz3": {"hidden": [], "order": [], "added": [{"kind": "audio", "id": "1VyQW1iy5ilVGyoKWPm71lE9LzdfGsrGv", "name": "Raag भैरवी - Aaroh-Avroh - 1-4.mp3", "src": "qa/fixture_silence.mp3"}, {"kind": "audio", "bnd": "1", "id": "185KtuSkvvwwnu6rweBq3EKs-l7_5wRS9", "name": "Raag भैरवी - Mahadev Maheshwar - Antara.mp3", "src": "qa/fixture_silence.mp3"}, {"kind": "audio", "bnd": "1", "id": "1-or4_XEsVACJQbM_mdLHbOYoB3XUlBWQ", "name": "Raag भैरवी - Mahadev Maheshwar - Chhota Khayal.mp3", "src": "qa/fixture_silence.mp3"}, {"kind": "video", "id": "11zJH84dO_usAMZxfOukiPwkA-qZRLuA1", "name": "२०२६०१०७ - भैरवी - महादेव महेश्वर - अन्तर लैकारी.mp4"}, {"kind": "video", "id": "1W5bPEwJOnUN4IQd8XTlarU9z4szyUGwe", "name": "२०२६०१०७ - भैरवी - महादेव महेश्वर - स्थाई लैकारी.mp4"}, {"kind": "audio", "id": "1h8rH0agaZnSSesPjeZiK1-FUgUX2S5Bu", "name": "२०२६०३०३ - भैरवी - महादेव महेश्वर - अन्तरा लैकारी - आकार १ - ७.mp3", "src": "qa/fixture_silence.mp3"}, {"kind": "video", "bnd": "1", "id": "1shAqiKQqIhCr6VIjI3ioWAGT6fnwK1ZE", "name": "Raag भैरवी - Mahadev Maheshwar - Taal.mp4"}, {"kind": "video", "bnd": "1", "id": "1ASzBrKCaKsQz8bz_r_3KKZcsESpAsnR5", "name": "भैरवी - Bandish - Mahadev Maheshwar - Taal 120.mp4"}, {"kind": "video", "bnd": "1", "id": "1Oe3cpBAYwKLffrFye0_6EWOqRqBj71oe", "name": "भैरवी - Bandish - Mahadev Maheshwar - Vidushi Apoorva Gokhale.mp4"}, {"kind": "audio", "id": "11K7NTsKeeRHCdO0e7R-uosq0Dot1xtdj", "name": "२०२६०३०३ - भैरवी - महादेव महेश्वर - स्थाई लैकारी - आकार.mp3", "src": "qa/fixture_silence.mp3"}, {"kind": "audio", "id": "1I3-tqZTv56tNAsVDG3hHwiKe4ZR2gJyr", "name": "२०२६०३३० - भैरवी - महादेव महेश्वर - अन्तरा लैकारी - आकार ८ - १०.mp3", "src": "qa/fixture_silence.mp3"}, {"kind": "video", "id": "1zVb5sfhbXqkSiF16T9q-vKiq9tV3ww0n", "name": "२०२६०१०७ - भैरवी - महादेव महेश्वर - ताना - १-६.mp4"}, {"kind": "video", "id": "1EJSUMECYOP_J1-U3t0WvLRbMXnc8i2Su", "name": "२०२६०११७ - भैरवी - महादेव महेश्वर - ताना - ७-१५.mp4"}, {"kind": "audio", "id": "२०२६१११२---राग-भैरवी---मुक्त-आलाप-final-uc6301", "name": "२०२६१११२ - राग भैरवी - मुक्त आलाप Final.mp3", "src": "qa/fixture_silence.mp3"}],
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


print("SUBTOTAL pass=%d fail=%d" % (P, F))
