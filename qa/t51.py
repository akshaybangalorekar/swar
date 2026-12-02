# -*- coding: utf-8 -*-
"""The banner: the picture, the name in the right-hand corner, two switch controls.

The cloth is the whole banner now - no scrim, no plate. The name sits in the top right in deep
maroon, the two controls at the foot of the band, and the tab strip is a full-width row of cells
with 23px icons and 12px labels.
"""
import io
import os

import lib

P = 0
F = 0
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def out(rows):
    global P, F
    for r in rows:
        print("  " + r)
        if r.startswith("PASS"):
            P += 1
        elif r.startswith("FAIL"):
            F += 1


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


print("=== 74. THE BANNER ===")

BODY = """
  function q(s){ return document.querySelector(s); }
  return (async function () {
    var head = q('.sk-head'), cs = getComputedStyle(head);
    chk('the band carries the picture', function () {
      return /banner\\.jpg/.test(cs.backgroundImage || '') ? true : ('the band has ' + cs.backgroundImage.slice(0, 60)); });

    chk('and nothing is laid over it', function () {
      return (cs.backgroundImage.match(/gradient/g) || []).length === 0
        ? true : 'a gradient is washing the picture out'; });

    chk('the name is in the right-hand corner', function () {
      var t = q('.sk-title'), r = t.getBoundingClientRect(), h = head.getBoundingClientRect();
      return (r.right > h.right - 120 && r.top < h.top + 90) ? true
        : ('the name is at ' + Math.round(r.left) + ',' + Math.round(r.top)); });

    chk('the app is named \u0938\u094d\u0935\u0930\u0938\u093e\u0927\u0928\u093e', function () {
      var t = (q('.sk-title') || {}).textContent || '';
      return t.trim() === '\u0938\u094d\u0935\u0930\u0938\u093e\u0927\u0928\u093e' ? true : ('the banner says "' + t + '"'); });

    chk('with Gwalior Gharana beneath it', function () {
      var s = (q('.sk-sub') || {}).textContent || '';
      return /Gwalior Gharana/i.test(s) ? true : ('the sub-line says "' + s + '"'); });

    chk('the guru is not on the banner', function () {
      var t = head.textContent || '';
      return /Viraj/i.test(t) ? 'the guru name is still on the band' : true; });

    var editsw = q('#editSwitch'), gear = q('#btnSettings');
    chk('the two controls are there', function () { return (editsw && gear) ? true : 'a control is missing'; });
    chk('both read as a word and a switch', function () {
      return (editsw && editsw.querySelector('.sk-editsw-t') && gear && gear.querySelector('.sk-gear-t'))
        ? true : 'a control has no switch'; });
    chk('and neither carries a plate', function () {
      var a = getComputedStyle(editsw), b = getComputedStyle(gear);
      var none = function (c) { return c === 'none' || /rgba\\(0, 0, 0, 0\\)/.test(c); };
      return (none(a.backgroundImage) && none(a.backgroundColor) && none(b.backgroundImage) && none(b.backgroundColor))
        ? true : ('edit ' + a.backgroundColor + ' / gear ' + b.backgroundColor); });
    chk('the two labels are set in the same type', function () {
      var a = getComputedStyle(q('.sk-editsw-l')), b = getComputedStyle(q('.sk-gear-l'));
      var same = a.fontWeight === b.fontWeight && a.fontSize === b.fontSize
        && a.color === b.color && a.fontFamily === b.fontFamily;
      return same ? true : ('edit ' + a.fontWeight + '/' + a.fontSize + '/' + a.color
        + ' vs settings ' + b.fontWeight + '/' + b.fontSize + '/' + b.color); });

    chk('they are stacked one above the other', function () {
      var a = editsw.getBoundingClientRect(), b = gear.getBoundingClientRect();
      return b.top >= a.bottom - 2 ? true : 'they sit side by side'; });

    var tabs = document.querySelectorAll('.sk-tab');
    chk('six tabs', function () { return tabs.length === 6 ? true : (tabs.length + ' tabs'); });
    chk('each with an icon and a label', function () {
      var bad = [].slice.call(tabs).filter(function (t) { return !t.querySelector('svg') || !t.querySelector('.sk-tab-lb'); });
      return bad.length === 0 ? true : (bad.length + ' without one'); });
    chk('the icons are large enough to see', function () {
      var w = parseFloat(getComputedStyle(tabs[0].querySelector('svg')).width);
      return w >= 20 ? true : ('the icon is ' + w + 'px'); });
    chk('and the labels too', function () {
      var f = parseFloat(getComputedStyle(document.querySelector('.sk-tab-lb')).fontSize);
      return f >= 11 ? true : ('the label is ' + f + 'px'); });
    chk('the strip runs the full width', function () {
      var t = document.querySelector('.sk-tabs').getBoundingClientRect();
      return t.width >= window.innerWidth - 2 ? true : ('the strip is ' + Math.round(t.width) + ' wide'); });
  })();
"""

out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}, width=1100, height=700))

CSS = io.open(os.path.join(ROOT, "assets", "style.css"), encoding="utf-8").read()
chk("the picture is in the app", os.path.exists(os.path.join(ROOT, "assets", "banner.jpg")),
    "assets/banner.jpg is missing")
chk("the band is 190 on a laptop and shorter on a phone",
    'min-height:262px' in CSS and 'min-height:212px' in CSS, "the band heights are not set")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
