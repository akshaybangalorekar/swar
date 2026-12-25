# -*- coding: utf-8 -*-
"""A WORD in the बोल lane is drawn whole.

The swar lane splits "रेगम" into three swar. That splitter ran on the words lane too, and
it dropped whatever its sargam pattern did not match: "श्रीरंग" matched only र, रं and ग,
so it was drawn as "रीरंग" - the श् and the ी thrown away. A real word in the owner's song.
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


EDITS = {"my_my2vyaz3": {"6": {"b": {"0": {
    "swar": ["ध", "प", "ग", "रे", "रे", "रे", "सा", "रे", "ग", "रे", "रेगम"],
    "lyric": ["श्वासा", "नचा", "श्रीरंग", "ज्ञा", "नेश", "वर", "", "", "", "", ""]}}}}}

BODY = """
  chk('the word श्रीरंग is drawn whole, not clipped to रीरंग', function () {
    try { expandAll(); } catch (e) {}
    var t = (document.querySelector('.sk-notation') || {}).textContent || '';
    if (t.indexOf('\\u0936\\u094d\\u0930\\u0940\\u0930\\u0902\\u0917') >= 0) return true;
    var i = t.indexOf('\\u0928\\u091a\\u093e');
    return 'it reads: ' + (i >= 0 ? t.slice(i, i + 14) : t.slice(0, 60)); });

  chk('another श् word in the same row still keeps its श्', function () {
    var t = (document.querySelector('.sk-notation') || {}).textContent || '';
    return t.indexOf('\\u0936\\u094d\\u0935\\u093e\\u0938\\u093e') >= 0 ? true : 'श्वासा is missing'; });

  chk('the sargam lane still splits रेगम into separate swar', function () {
    var grp = document.querySelector('.sk-notation .sk-sw-grp');
    return grp ? true : 'a sargam token was no longer split'; });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 45. A WORD IN THE BOL LANE IS DRAWN WHOLE ===")
out(lib.run(BODY, sect="bandish:1", edit=False, marks={}, edits_obj=EDITS))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
