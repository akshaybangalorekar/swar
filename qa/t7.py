# -*- coding: utf-8 -*-
"""Editing belongs to ONE page, not to the app.

The owner's rule: you tap edit on the page you are on, set its offsets, and tap again to
go back to that page's view mode. Another page must never come up in edit mode because a
different page was being edited.

The clock button (".ln-btn.mark") is drawn only while editing, so it is the indicator.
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
  function goSect(k){ var b=$('[data-s="'+k+'"]'); if(!b) return false; b.click(); return true; }
  function turnEdit(on){
    var g=$('#btnSettings'); if(g) g.click();
    var c=$('#setCanEdit'); if(!c) return 'no switch';
    c.checked=on; c.dispatchEvent(new Event('change'));
    var x=$('#setClose'); if(x) x.click();
    return true;
  }

  chk('the page that was being edited opens in edit mode', function(){
    return clocks() > 0 ? true : 'no clock buttons on aaroh'; });

  chk('another page opens in view mode', function(){
    if(!goSect('mukt')) return 'could not switch to mukt';
    return clocks() === 0 ? true : ('mukt still shows '+clocks()+' clock buttons'); });

  chk('coming back, that page is still the one in edit mode', function(){
    if(!goSect('aaroh')) return 'could not switch back';
    return clocks() > 0 ? true : 'aaroh lost its edit mode'; });

  chk('no JS errors', function(){ return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

BODY_FROM_VIEW = """
  function clocks(){ return $$('.ln-btn.mark').length; }
  function goSect(k){ var b=$('[data-s="'+k+'"]'); if(!b) return false; b.click(); return true; }
  function turnEdit(on){
    var g=$('#btnSettings'); if(g) g.click();
    var c=$('#setCanEdit'); if(!c) return 'no switch';
    c.checked=on; c.dispatchEvent(new Event('change'));
    var x=$('#setClose'); if(x) x.click();
    return true;
  }

  chk('nothing is being edited at the start', function(){
    return clocks() === 0 ? true : clocks()+' clock buttons already'; });

  chk('switching editing on turns it on for THIS page', function(){
    var r = turnEdit(true);
    return r === true ? (clocks() > 0 ? true : 'no clock buttons after switching on') : r; });

  chk('switching editing off turns it off for this page', function(){
    turnEdit(false);
    return clocks() === 0 ? true : clocks()+' clock buttons still there'; });

  chk('after editing one page, the next page is in view mode', function(){
    turnEdit(true);
    if(!goSect('mukt')) return 'could not switch to mukt';
    return clocks() === 0 ? true : ('mukt came up with '+clocks()+' clock buttons'); });

  chk('no JS errors', function(){ return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 27. EDITING BELONGS TO ONE PAGE ===")
out(lib.run(BODY, sect="aaroh", edit=True))
out(lib.run(BODY_FROM_VIEW, sect="aaroh", edit=False))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
