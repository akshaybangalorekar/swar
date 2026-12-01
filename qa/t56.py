# -*- coding: utf-8 -*-
"""English is converted; Devanagari is carried exactly as written.

The converter is for a line typed in English letters. Once a line holds Devanagari, nothing
touches it - no transliteration, no cleaning, no rules.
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
  return (async function () {
    var t = window.__toDev || null;
    chk('the converter is reachable for this test', function () { return !!t ? true : 'not exposed'; });
    if (!t) return;

    /* English letters are converted */
    chk('English becomes Devanagari', function () {
      var o = t('Sa Re Ga Ma');
      return /\\u0938/.test(o) && !/[a-zA-Z]/.test(o) ? true : ('it gave: ' + o); });

    /* Devanagari is carried exactly, character for character */
    var lines = [
      '\\u0938\\u093e \\u0930\\u0947 \\u0917 \\u092e',
      '\\u0938\\u093e\\u0902 \\u0928\\u0940 \\u0927 \\u092a',
      '\\u0938\\u093e \\u0930\\u0947 Ga Ma',            // mixed: Devanagari wins
      '\\u0915\\u0902\\u0920\\u0938\\u094d\\u0925'
    ];
    lines.forEach(function (src, i) {
      chk('Devanagari line ' + (i + 1) + ' comes back untouched', function () {
        var o = t(src);
        return o === src ? true : ('it changed to: ' + o); });
    });

    /* and a Latin line with punctuation still converts, punctuation intact */
    chk('punctuation is not swallowed', function () {
      var o = t('Sa Re | Ga Ma');
      return o.indexOf('|') >= 0 ? true : ('the bar is gone: ' + o); });
  })();
"""

print("=== 79. ENGLISH IS CONVERTED, DEVANAGARI IS CARRIED AS WRITTEN ===")
out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
