# -*- coding: utf-8 -*-
"""Three alankar pages: Komal, Shuddha, Alankar + Taal.

Each holds every alankar of that category, one fold each, starting folded - twenty notations
open at once is not a page you can find anything on.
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
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function cats(){ return [].slice.call(document.querySelectorAll('.al-cat')); }

  return (async function () {
    chk('the rail names three categories', function () {
      var t = cats().map(function (b) { return b.textContent.trim(); });
      return t.length === 3 ? true : ('rail: ' + t.join(' | ')); });

    chk('each category says how many alankars it holds', function () {
      var t = cats().map(function (b) { return b.textContent.trim(); });
      return t.every(function (x) { return /\\d/.test(x); }) ? true : ('rail: ' + t.join(' | ')); });

    /* open the first category */
    cats()[0].click();
    await wait(800);

    chk('it opens a page of alankars', function () {
      var n = document.querySelectorAll('.grp-h').length;
      return n > 0 ? true : 'no alankar headings'; });

    chk('every alankar is folded to start with', function () {
      var lines = document.querySelectorAll('.sk-line').length;
      return lines === 0 ? true : (lines + ' lines are open at once'); });

    var h = document.querySelector('.grp-h');
    if (h) h.click();
    await wait(500);

    chk('opening one shows its notation', function () {
      return document.querySelectorAll('.sk-line').length > 0 ? true : 'nothing appeared'; });

    chk('the rows say Aaroh / Avroh, not the alankar again', function () {
      var l = [].slice.call(document.querySelectorAll('.sk-lbl')).map(function (x) { return x.textContent.trim(); });
      return l.some(function (x) { return /^(Aaroh|Avroh)$/i.test(x); }) ? true : ('labels: ' + l.join(' | ')); });

    /* the three pages are different pages */
    var firstHeads = document.querySelectorAll('.grp-h').length;
    cats()[1].click();
    await wait(800);
    chk('the second category opens its own page', function () {
      var on = document.querySelector('.al-cat.on');
      return (on && /Shuddha/.test(on.textContent)) ? true : ('open: ' + (on && on.textContent)); });
    chk('and it lists its own alankars', function () {
      var n = document.querySelectorAll('.grp-h').length;
      return n > 0 ? true : 'no headings on the second page'; });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 57. THREE ALANKAR PAGES, EACH FOLDED BY ALANKAR ===")
out(lib.run(BODY, group="Alankar", lesson="", sect="", edit=False, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
