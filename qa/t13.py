# -*- coding: utf-8 -*-
"""Leaving a page in edit mode saves it and switches it off.

Two pages must never be left editable at once, and leaving must not lose what was typed -
so moving away saves and pushes, then opens the next page in view mode.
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
  function clocks(){ return $$('.ln-btn.mark').length; }
  var ta = document.querySelector('.ed textarea');

  chk('the page opens in edit mode', function () {
    return clocks() > 0 ? true : 'no clock buttons'; });

  chk('text is typed but not saved', function () {
    if (!ta) return 'no textarea';
    ta.value = 'sa re ga ma pa';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    var raw = localStorage.getItem('sk_edits') || '{}';
    return raw.indexOf('sa re ga ma pa') < 0 ? true : 'it was already saved'; });

  chk('moving to another page saves it first', function () {
    var b = $('[data-s="mukt"]');
    if (!b) return 'could not find the mukt page';
    b.click();
    var raw = localStorage.getItem('sk_edits') || '{}';
    return raw.indexOf('sa re ga ma pa') >= 0 ? true : ('not saved: ' + raw.slice(0, 120)); });

  chk('the page we moved to is in view mode', function () {
    return clocks() === 0 ? true : ('the new page came up editable: ' + clocks() + ' clocks'); });

  chk('the edit switch is off', function () {
    var c = $('#btnEdit');
    return (c && !c.checked) ? true : 'the switch is still on'; });

  chk('no page is left marked as the edit page', function () {
    var v = localStorage.getItem('sk_edit_page') || '';
    return v === '' ? true : ('still editing ' + v); });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 34. LEAVING A PAGE IN EDIT MODE SAVES IT AND SWITCHES IT OFF ===")
out(lib.run(BODY, sect="aaroh", edit=True))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
