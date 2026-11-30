# -*- coding: utf-8 -*-
"""The rail redraws when Edit is switched.

"+ Add Raag" (and "+ Add a song", and the rename/remove buttons on a bandish) live in the
rail and only exist while editing. Switching Edit redrew the page but not the rail, so the
buttons were missing until some other action happened to redraw it.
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
    var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

    chk('in view mode the rail offers no + Add Raag', function () {
      return !q('#btnAddRaag') ? true : 'it is there before Edit is on'; });

    var sw = q('#btnEdit');
    if (sw) { sw.checked = true; sw.dispatchEvent(new Event('change')); }
    await wait(250);

    chk('the moment Edit is on, + Add Raag is in the rail', function () {
      return q('#btnAddRaag') ? true : 'it did not appear until something else redrew the rail'; });

    if (sw) { sw.checked = false; sw.dispatchEvent(new Event('change')); }
    await wait(250);

    chk('switching Edit off takes it away again', function () {
      return !q('#btnAddRaag') ? true : 'it is still there in view mode'; });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 46. THE RAIL REDRAWS WHEN EDIT IS SWITCHED ===")
out(lib.run(BODY, sect="aaroh", edit=False, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
