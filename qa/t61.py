# -*- coding: utf-8 -*-
"""Grace notes must not touch each other.

A kan is wider than the swar it sits over, and two neighbours with grace notes used to collide -
most visibly where a line reads नीनी. The swar carrying one is given room either side, and the
kan is set smaller. Checked by geometry, not by eye.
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


BODY = r"""
  return (async function () {
    await new Promise(function (r) { setTimeout(r, 900); });

    chk('the page has grace notes to check', function () {
      var n = document.querySelectorAll('.lc-card .sk-sw .kan').length;
      return n > 0 ? true : 'no kan on the page'; });

    chk('no two grace notes touch, within a card', function () {
      var bad = [];
      [].slice.call(document.querySelectorAll('.lc-card')).forEach(function (card) {
        var boxes = [].slice.call(card.querySelectorAll('.sk-sw .kan'))
          .map(function (k) { var r = k.getBoundingClientRect(); return { l: r.left, r: r.right, t: k.textContent }; })
          .sort(function (a, b) { return a.l - b.l; });
        for (var i = 1; i < boxes.length; i++)
          if (boxes[i].l < boxes[i - 1].r - 1) bad.push(boxes[i - 1].t + '/' + boxes[i].t);
      });
      return bad.length === 0 ? true : (bad.length + ' pairs: ' + bad.slice(0, 4).join(', ')); });

    chk('and none rides over a card header', function () {
      var bad = 0;
      [].slice.call(document.querySelectorAll('.lc-card')).forEach(function (c) {
        var h = c.querySelector('.lc-head').getBoundingClientRect();
        [].slice.call(c.querySelectorAll('.sk-sw .kan')).forEach(function (k) {
          if (k.getBoundingClientRect().top < h.bottom - 1) bad++;
        });
      });
      return bad === 0 ? true : (bad + ' over a header'); });

    chk('no JS errors', function () {
      return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 84. GRACE NOTES DO NOT TOUCH ===")
out(lib.run(BODY, group="Raag", lesson="rg_bhairavi", sect="mukt", edit=False, marks={}, width=1500, height=900))
print("SUBTOTAL pass=%d fail=%d" % (P, F))
