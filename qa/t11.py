# -*- coding: utf-8 -*-
"""Leaving edit mode saves what is on the page.

The owner's rule: switching Edit off saves the notation, the offsets and the links, and
pushes them. The part that is easy to get wrong is text still sitting in a field - it is
only written when its own Save is pressed, so leaving edit must commit it rather than
redraw over it.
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
  var ta = document.querySelector('.ed textarea');
  chk('a line editor is open on the page', function () {
    return ta ? true : 'no textarea found'; });

  chk('typing marks the Save as dirty', function () {
    if (!ta) return 'no textarea';
    ta.value = 'sa re ga ma';
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    var b = document.querySelector('.ed-btn.dirty');
    return b ? true : 'the Save button is not marked dirty'; });

  chk('switching Edit off saves it without pressing Save', function () {
    if (!ta) return 'no textarea';
    var sw = document.querySelector('#btnEdit');
    if (!sw) return 'no edit switch';
    sw.checked = false;
    sw.dispatchEvent(new Event('change'));
    var raw = localStorage.getItem('sk_edits') || '{}';
    return raw.indexOf('sa re ga ma') >= 0 ? true : ('not saved: ' + raw.slice(0, 120)); });

  chk('and the page is back in view mode', function () {
    return document.querySelectorAll('.ln-btn.mark').length === 0 ? true : 'still in edit mode'; });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 32. LEAVING EDIT MODE SAVES WHAT IS ON THE PAGE ===")
out(lib.run(BODY, sect="aaroh", edit=True))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
