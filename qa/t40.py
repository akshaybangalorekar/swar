# -*- coding: utf-8 -*-
"""On a phone, nothing is lost off the right edge.

A long notation runs past the screen. That is by design - it scrolls sideways - but nothing
said so, and it looked as though the rest of the line had never been written. And the tab bar
clipped its last tab by a few pixels, because seven tabs do not fit one phone row.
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
  chk('the page itself does not run off the screen', function () {
    return document.body.scrollWidth <= window.innerWidth + 1
      ? true : ('the page is ' + document.body.scrollWidth + ' wide in a ' + window.innerWidth + ' screen'); });

  var tabs = document.querySelector('.sk-tabs');
  chk('every tab is reachable on a phone', function () {
    if (!tabs) return 'no tab bar';
    var cs = getComputedStyle(tabs);
    /* either the strip scrolls to reach them, or it fits them all - what must not happen is a
       tab cut off with no way to get to it */
    if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') return true;
    var last = tabs.lastElementChild;
    if (!last) return 'no tabs';
    var r = last.getBoundingClientRect();
    return r.right <= window.innerWidth + 1 ? true : ('the last tab ends at ' + Math.round(r.right)); });

  var run = document.querySelector('.sk-run');
  /* THE LANE FOLDS. It used to scroll sideways, hiding half a line; now a long line wraps
     inside its card. This works because the grace note no longer reserves 36px of height in
     the swar's box - it hangs above it - so a folded line cannot ride up over the card. */
  chk('the notation lane folds instead of scrolling', function () {
    if (!run) return 'no notation lane';
    var cs = getComputedStyle(run);
    return cs.whiteSpace === 'normal' ? true : ('the lane is ' + cs.whiteSpace); });

  chk('and it shows everything it holds', function () {
    if (!run) return 'no lane';
    return run.scrollWidth <= run.clientWidth + 1
      ? true : ('the lane holds ' + run.scrollWidth + ' in ' + run.clientWidth); });

  chk('and it says so with a fade at the edge', function () {
    if (!run) return 'no lane';
    var cs = getComputedStyle(run);
    var mask = cs.maskImage || cs.webkitMaskImage || '';
    return /gradient/i.test(mask) ? true : ('no mask: ' + mask); });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 63. ON A PHONE, NOTHING IS LOST OFF THE RIGHT EDGE ===")
out(lib.run(BODY, group="Alankar", lesson="al1", sect="", edit=False, marks={}, width=390, height=844))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
