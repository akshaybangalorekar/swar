# -*- coding: utf-8 -*-
"""Every raag in the rail opens - not only the one already open.

Decorating the rail replaced the raag heading's own click handler with one that returned for
exactly that heading. So the raag list was dead: clicking भैरवी did nothing, and the stage kept
showing whatever was already open.
"""
import io
import os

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
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function head(re){ var b = null;
    [].slice.call(document.querySelectorAll('.raagtoggle')).forEach(function (h) {
      if (re.test(h.textContent || '')) b = h; }); return b; }
  return (async function () {
    var raags = [].slice.call(document.querySelectorAll('.raagtoggle')).map(function (h) { return h.textContent.trim(); });
    chk('the rail lists more than one raag', function () {
      return raags.length >= 2 ? true : ('only ' + raags.length + ' raag(s): ' + raags.join(', ')); });

    /* a raag that is NOT the one already open must open when it is clicked */
    var target = null, name = '';
    [['भैरवी', 'भैरवी'], ['भीमपलासी', 'भीमपलासी'], ['दुर्गा', 'दुर्गा']].forEach(function (pair) {
      if (target) return;
      var b = head(new RegExp(pair[0]));
      if (b && !/\\bon\\b/.test(b.className)) { target = b; name = pair[1]; }
    });
    chk('there is a closed raag to click', function () { return target ? true : 'every raag is already open'; });
    if (!target) return;

    target.click();
    await wait(500);

    chk('clicking it reveals its sections', function () {
      var n = document.querySelectorAll('.sk-item[data-id]').length;
      return n > 3 ? true : (n + ' sections in the rail'); });

    /* open its first section and check the stage followed */
    var first = null;
    [].slice.call(document.querySelectorAll('.sk-item')).forEach(function (b) {
      if (!first && b.getAttribute('data-id') && b.getAttribute('data-s')) first = b; });
    chk('its sections are real pages', function () { return first ? true : 'no sections to open'; });
    if (first) {
      var id = first.getAttribute('data-id');
      first.click();
      await wait(600);
      chk('and the stage opens THAT raag, not the one before', function () {
        /* the heading is gone; the rail names the page in front */
        var title = (window.SANGEET.lessons.filter(function (l) { return l.id === id; })[0] || {}).title || '';
        var word = title.replace(/^Raag\\s*/i, '');
        var rail = (q('#list') || {}).textContent || '';
        return rail.indexOf(word) >= 0 ? true : ('the rail shows "' + rail.slice(0, 50) + '" after choosing ' + id); });
    }

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 78. EVERY RAAG IN THE RAIL OPENS ===")
out(lib.run(BODY, group="Raag", lesson="my_my1ix8im", sect="aaroh", edit=False, marks={}))

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("the rail decoration leaves the raag heading alone",
    'a heading that is itself a button (the raag one) keeps its own job' not in SRC,
    "the decoration still overwrites the raag heading's handler")
chk("and it stands down before it touches it",
    'if (head.classList.contains("raagtoggle")) return;' in SRC,
    "there is no early return for the raag heading")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
