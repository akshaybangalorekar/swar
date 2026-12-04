# -*- coding: utf-8 -*-
"""The अलंकार tab comes back to the category you were last in.

It used to take the first lesson in the group, which is al1 - an individual alankar that is now
only a source of notation and has no page of its own. So the tab landed on a stale single
alankar instead of the rail's Komal / Shuddha / Alankar + Taal.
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
  function all(s){ return [].slice.call(document.querySelectorAll(s)); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function tab(){ return all(".sk-tab").filter(function(b){ return b.dataset.g === "Alankar"; })[0]; }
  return (async function () {
    /* land on an old single-alankar page, then press the tab */
    tab().click();
    await wait(900);

    chk('the tab opens a category, not a single alankar', function () {
      var h = (document.querySelector('.sk-h1') || {}).textContent || '';
      var on = (document.querySelector('#list .sk-item.on')||{}).textContent || '';
      return /Komal|Shuddha|Taal/.test(on) ? true : ('the rail marks ' + on); });

    chk('and the page is made of cards', function () {
      var n = document.querySelectorAll('.al-card').length;
      return n > 10 ? true : (n + ' cards'); });

    chk('the rail highlights that category', function () {
      var on = all('.sk-item.on').map(function (x) { return x.textContent.trim(); });
      return on.length ? true : 'nothing is highlighted in the rail'; });

    /* go to Shuddha, leave, come back */
    var sh = all('.sk-item').filter(function (x) { return /Shuddha/.test(x.textContent); })[0];
    if (sh) {
      sh.click();
      await wait(800);
      var afterSh = (document.querySelector('.sk-h1') || {}).textContent || '';
      chk('choosing Shuddha opens Shuddha', function () {
        var on = (document.querySelector('#list .sk-item.on')||{}).textContent || '';
        return /Shuddha/.test(on) ? true : ('the rail marks ' + on); });

      all('.sk-tab').filter(function (b) { return b.dataset.g === 'Taal'; })[0].click();
      await wait(600);
      tab().click();
      await wait(900);
      var back = (document.querySelector('.sk-h1') || {}).textContent || '';
      chk('coming back lands on Shuddha again, not on Komal', function () {
        var on = (document.querySelector('#list .sk-item.on')||{}).textContent || '';
        return /Shuddha/.test(on) ? true : ('it came back to ' + on); });
    } else {
      chk('the rail lists the categories', function () { return 'no Shuddha in the rail'; });
    }

    chk('no JS errors', function () {
      return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 82. THE ALANKAR TAB COMES BACK WHERE YOU WERE ===")
out(lib.run(BODY, group="Alankar", lesson="al7", sect="", edit=False, marks={}, width=1200, height=800))
print("SUBTOTAL pass=%d fail=%d" % (P, F))
