# -*- coding: utf-8 -*-
"""Every left rail wears the raag rail's clothes.

The raag rail is the reference: a card of sections, each heading foldable. ताल, कंठस्थ, मंच
and नित्य साधना get the same, and the songs can be moved up and down like the raags.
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


FOLD = """
  function q(s){ return document.querySelector(s); }
  return (async function () {
    var secs = [].slice.call(document.querySelectorAll('#list .sk-sec'));
    chk('the rail has sections', function () { return secs.length > 0 ? true : 'no sections'; });
    chk('every heading can be folded', function () {
      var bad = secs.filter(function (s) {
        var h = s.querySelector('.sk-sec-h');
        return h && !h.classList.contains('foldable');
      });
      return bad.length === 0 ? true : (bad.length + ' headings are not foldable'); });
    chk('every heading carries a chevron', function () {
      var heads = [].slice.call(document.querySelectorAll('#list .sk-sec-h'));
      var withCar = heads.filter(function (h) { return !!h.querySelector('.car'); });
      return heads.length === heads.filter(function (h) { return !h.classList.contains('foldable') || h.querySelector('.car'); }).length
        ? true : 'a foldable heading has no chevron'; });

    var first = secs.filter(function (s) { return s.querySelector('.sk-sec-h.foldable'); })[0];
    if (first) {
      var h = first.querySelector('.sk-sec-h');
      h.click();
      await new Promise(function (r) { setTimeout(r, 150); });
      chk('clicking a heading folds it away', function () {
        return first.classList.contains('closed') ? true : 'it stayed open'; });
      h.click();
      await new Promise(function (r) { setTimeout(r, 150); });
      chk('clicking again opens it', function () {
        return !first.classList.contains('closed') ? true : 'it stayed shut'; });
    }
  })();
"""

KANTH = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function editOn(){ var sw=q('#btnEdit'); if(sw && !sw.checked){ sw.checked=true; sw.dispatchEvent(new Event('change')); } }
  /* both songs are called "New song", so the ORDER has to be read from the ids */
  function songs(){ return [].slice.call(document.querySelectorAll('#list .sk-item')).map(function(b){ return b.dataset.id; }); }

  return (async function () {
    editOn(); await wait(350);
    var add = q('#kanthAdd');
    chk('there is a way to add a song', function () { return !!add ? true : 'no add button'; });
    if (add) add.click(); await wait(800);

    editOn(); await wait(400);
    add = q('#kanthAdd'); if (add) add.click(); await wait(800);
    editOn(); await wait(500);

    chk('two songs are listed', function () {
      return songs().length === 2 ? true : ('songs: ' + songs().join(' | ')); });

    chk('each song has up and down arrows', function () {
      var up = document.querySelectorAll('.kn-mv[data-d="-1"]').length;
      var dn = document.querySelectorAll('.kn-mv[data-d="1"]').length;
      return (up === 2 && dn === 2) ? true : ('up ' + up + ', down ' + dn); });

    var before = songs().join('|');
    var down = document.querySelector('.kn-mv[data-d="1"]');
    if (down) down.click();
    await wait(500);
    var after = songs().join('|');

    chk('moving a song changes the order', function () {
      return before !== after ? true : ('the order did not change: ' + after); });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 56. EVERY LEFT RAIL WEARS THE RAAG RAIL'S CLOTHES ===")
for g in ["ताल", "मंच", "नित्य साधना"]:
    print("--- " + g + " ---")
    out(lib.run(FOLD, group=g, lesson="", sect="", edit=False, marks={}))

print("--- कंठस्थ: songs move ---")
out(lib.run(KANTH, group="कंठस्थ", lesson="", sect="", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
