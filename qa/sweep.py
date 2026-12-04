# -*- coding: utf-8 -*-
"""THE SHELL SWEEP - every page type, with a sample mp3 attached and offsets set on it.

For each page: the heading is there, the notation is drawn, the clock and the stop sign
are offered while editing, a start and an end can be set and are shown, the recording is a
tab carrying its name and its x, there is one way to add a recording, and no JS error.

Index pages (the बंदिश list) have no player and no offsets by design, so those checks are
skipped for them and said so.
"""
import json
import sys
import lib

AUDIO = {"aid": "aSW", "id": "idSW", "kind": "audio", "page": None,
         "name": "sample recording.mp3", "src": "qa/fixture_silence.mp3"}
VIDEO = {"aid": "aSWv", "id": "idSWv", "kind": "video", "page": None,
         "name": "sample video link"}

BODY = """
  function q(s){ return document.querySelector(s); }
  var INDEX = %(index)s;
  try { expandAll(); } catch (e) {}

  /* THE HEADING IS GONE WHERE THE RAIL ALREADY NAMES THE PAGE. A bandish index has nothing
     else to say, so it carries no heading at all - the rail names it. */
  chk('the page is named, by its heading or by the rail', function () {
    var h = (q('.sk-h1') || {}).textContent || '';
    var on = (q('#list .sk-item.on') || {}).textContent || '';
    return (h.trim().length || on.trim().length) ? true : 'neither a heading nor a marked rail item'; });

  chk('the notation is drawn', function () {
    if (INDEX) return true;                       // an index has no notation of its own
    var n = document.querySelectorAll('.sk-line').length;
    return n > 0 ? true : 'no notation lines'; });

  chk('editing offers a clock and a stop sign', function () {
    if (INDEX) return true;
    var c = document.querySelectorAll('.ln-btn.mark:not(.stopmark)').length;
    var s = document.querySelectorAll('.ln-btn.mark.stopmark').length;
    return (c > 0 && s > 0) ? true : ('clocks ' + c + ', stops ' + s); });

  chk('a start and an end can be set on a line', function () {
    if (INDEX) return true;
    var a = q('#auHolder audio:not(#auClip)');
    var c = document.querySelectorAll('.ln-btn.mark:not(.stopmark)')[0];
    var s = document.querySelectorAll('.ln-btn.mark.stopmark')[0];
    if (!a || !c || !s) return 'nothing to press';
    a.currentTime = 2; c.click();
    a.currentTime = 5; s.click();
    var t = (q('.ln-time') || {}).textContent || '';
    return (t.indexOf('0:02') === 0 && t.indexOf('0:05') > 0) ? true : ('the row reads: ' + t); });

  chk('the offset is saved on the device', function () {
    if (INDEX) return true;
    var k = Object.keys(localStorage).filter(function(x){ return x.indexOf('sk_seg_') === 0; });
    if (!k.length) return 'nothing stored';
    var raw = localStorage.getItem(k[0]) || '';
    return (/\"t\":2/.test(raw) && /\"end\":5/.test(raw)) ? true : ('stored: ' + raw.slice(0, 160)); });

  chk('the recording is a tab with a name and an x', function () {
    if (INDEX) return true;
    var w = document.querySelectorAll('.sk-mtabwrap').length;
    var n = document.querySelectorAll('.mtab-name').length;
    var x = document.querySelectorAll('.mtab-x').length;
    return (w > 0 && n === w && x === w) ? true : ('tabs ' + w + ', names ' + n + ', xs ' + x); });

  chk('there is one way to add a recording', function () {
    if (INDEX) return true;
    var up = document.querySelectorAll('.mtab-upload').length;
    var a = document.querySelectorAll('#mtabAudio').length;
    var v = document.querySelectorAll('#mtabVideo').length;
    /* audio is uploaded, never linked: no 'Add audio' button at all */
    return (up === 1 && a === 0 && v === 1) ? true : ('upload ' + up + ', add-audio ' + a + ', video ' + v); });

  chk('the old panel at the foot of the page is gone', function () {
    return !q('.mm-body') ? true : 'the panel is still there'; });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

PAGES = [
    # (label, group, lesson, sect, index?)
    # the three alankar pages are real lessons now, one per category
    ("अलंकार · Komal",        "Alankar", "alkomal",   "", False),
    ("अलंकार · Shuddha",      "Alankar", "alshuddha", "", False),
    ("अलंकार · + Taal",       "Alankar", "alvideo",   "", False),
    ("ताल · दादरा",            "Taal", "tl_दादरा", "", False),
    ("ताल · एक ताल",           "Taal", "tl_एक ताल", "", False),
    ("ताल · रूपक",             "Taal", "tl_रूपक", "", False),
    ("राग · आरोह",             "Raag", "rg_bhairavi", "aaroh", False),
    ("राग · अवरोह",            "Raag", "rg_bhairavi", "avroh", False),
    ("राग · पकड़",             "Raag", "rg_bhairavi", "pakad", False),
    ("राग · मुक्त आलाप",       "Raag", "rg_bhairavi", "mukt", False),
    ("राग · बंदिश index",      "Raag", "rg_bhairavi", "bandish", True),
    ("राग · बंदिश (स्थायी)",   "Raag", "rg_bhairavi", "bandish:1", False),
    ("राग · लयकारी",           "Raag", "rg_bhairavi", "laikari", False),
    ("राग · तान",              "Raag", "rg_bhairavi", "tana", False),
    ("राग दुर्गा · आरोह",      "Raag", "rg_durga", "aaroh", False),
    ("राग भीमपलासी · आरोह",    "Raag", "rg_bhimpalasi", "aaroh", False),
    ("कंठस्थ · song",         "कंठस्थ", "kn_sw1", "", False),
    ("मंच",                    "मंच", "rg_bhairavi", "", False),
]

KANTH = [{"id": "kn_sw1", "name": "Test song", "taal": "तीन ताल", "matras": 16,
          "vibhag": [4, 4, 4, 4]}]


def main(which):
    total_p = 0
    total_f = 0
    print("PAGE".ljust(26), "RESULT")
    print("-" * 60)
    for label, group, lesson, sect, index in PAGES:
        if which and which not in label:
            continue
        # a recording belonging to this page
        page_key = sect if group == "Raag" else ""
        aud = dict(AUDIO); aud["page"] = page_key
        vid = dict(VIDEO); vid["page"] = page_key
        if group == "Alankar":
            # the category page holds its own recording; the lines borrow their alankar's
            aud["tr"] = "komal"
            vid["tr"] = "video"
        media = {lesson: {"hidden": [], "renamed": {}, "order": [], "added": [aud, vid]}}
        body = BODY % {"index": "true" if index else "false"}
        try:
            rows = lib.run(body, group=group, lesson=lesson, sect=sect, edit=True,
                           media=media, marks={}, kanth=KANTH)
        except Exception as e:
            print(label.ljust(26), "ERROR", e)
            continue
        p = sum(1 for r in rows if r.startswith("PASS"))
        f = [r for r in rows if r.startswith("FAIL")]
        total_p += p
        total_f += len(f)
        print(label.ljust(26), ("ok (%d)" % p) if not f else "FAILED")
        for r in f:
            print("      ", r)
    print("-" * 60)
    print("TOTAL pass=%d fail=%d" % (total_p, total_f))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "")
