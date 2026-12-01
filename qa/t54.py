# -*- coding: utf-8 -*-
"""The rules card sits above the notation and never inside it.

Built from the two rulebooks: what taal is, how laykari changes speed inside it, and how a tana
is built to land on sam. The one thing that must not move is the notation itself.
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
  return (async function () {
    var card = q('.rules');
    chk('the page carries a rules card', function () { return !!card ? true : 'no card'; });
    if (!card) return;

    chk('it is shut until it is wanted', function () {
      return card.open === false ? true : 'it opens itself'; });

    chk('it says what it is about', function () {
      var t = (q('.rules-t') || {}).textContent || '';
      return t.length > 5 ? true : ('the title is "' + t + '"'); });

    /* the card must be OUTSIDE the notation, not among it */
    chk('the card is not inside the notation', function () {
      var n = q('.sk-notation');
      if (!n) return 'no notation';
      return n.querySelector('.rules') ? 'the card sits inside the notation' : true; });

    /* opening it must not disturb a single swar */
    var before = (q('.sk-notation') || {}).textContent || '';
    card.open = true;
    await new Promise(function (r) { setTimeout(r, 150); });
    var after = (q('.sk-notation') || {}).textContent || '';

    chk('it opens when asked', function () { return card.open === true ? true : 'it will not open'; });
    chk('and it lists the rules', function () {
      var n = document.querySelectorAll('.rules-list li').length;
      return n >= 8 ? true : (n + ' rules listed'); });
    chk('and how to practise them', function () {
      var t = (q('.rules-in') || {}).textContent || '';
      return /how to practise/i.test(t) ? true : 'no practising steps'; });
    chk('opening it does not change one swar of the notation', function () {
      return before === after ? true : 'the notation changed when the card opened'; });
  })();
"""

print("=== 77. THE RULES CARD SITS ABOVE THE NOTATION ===")
for label, kw in [("ताल · दादरा", dict(group="Taal", lesson="tl_दादरा")),
                  ("तान", dict(sect="tana")),
                  ("लयकारी", dict(sect="laikari"))]:
    print("  -- " + label)
    out(lib.run(BODY, sect=kw.get("sect", ""), group=kw.get("group", "Raag"),
                lesson=kw.get("lesson", "rg_bhairavi"), edit=False, marks={}))

NO_CARD = """
  chk('a page with no rules of its own carries no card', function () {
    return document.querySelector('.rules') ? 'a card appeared where it does not belong' : true; });
"""
print("  -- आरोह (no card)")
out(lib.run(NO_CARD, sect="aaroh", edit=False, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
