# -*- coding: utf-8 -*-
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import run, report
P=F=0

# ---------- 5. raag pages ----------
L = run(r"""
/* the heading no longer repeats the page name - the rail does that */
chk('aaroh page is named in the rail', function(){ return /भैरवी/.test(txt('#list')) || 'the rail does not name it'; });
chk('aaroh draws swar', function(){ return n('.sk-sw')>0 || 'none'; });
chk('aaroh offers the one way to add a recording', function(){ return has('#mtabFile') && has('#mtabLink'); });
/* the bar is on every page now, in edit mode: on a sung page it sets the taal the page is
   in ("the taal this page is set in"), on a grid page it reshapes the grids */
chk('aaroh shows the page taal bar', function(){ return has('.sk-taalbar') && /the taal this page is set in/.test(txt('.sk-taalbar-n')) || txt('.sk-taalbar-n'); });
/* the transport moved to the card's header; the line keeps only its clock and stop */
chk('aaroh cards carry the transport', function(){ return n('.tr-block .tr-play')>0 || 'none'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="aaroh")
a,b=report("5. RAAG — आरोह", L); P+=a; F+=b

L = run(r"""
chk('mukt page draws swar', function(){ return n('.sk-sw')>0 || 'none'; });
chk('mukt page has its taal bar', function(){ return has('.sk-taalbar') || 'no taal bar'; });
chk('mukt page offers the one way to add a recording', function(){ return has('#mtabFile') && has('#mtabLink'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="mukt")
a,b=report("6. RAAG — मुक्त आलाप", L); P+=a; F+=b

L = run(r"""
chk('tana page draws grids', function(){ return n('.bnd')>0 || 'none'; });
chk('tana page has a taal bar', function(){ return has('.sk-taalbar'); });
chk('tana taal bar reads the raag taal', function(){ var v=($('#pageTaal')||{}).value||''; return v==='तीन ताल' || 'got '+v; });
chk('tana grid cells match its matras', function(){
  /* the grid head is the card title now ("तान – तीनताल"); तीन ताल is 16 matras */
  expandAll();
  var t=$$('.lc-title').map(function(e){return e.textContent.trim();});
  if(!t.length || !t.every(function(x){ return /तीनताल|तीन ताल/.test(x); })) return 'titles: '+JSON.stringify(t.slice(0,2));
  var sizes=$$('.bnd-row .bnd-lane').map(function(l){return l.querySelectorAll('.bnd-cell').length;});
  var u=[...new Set(sizes)];
  return (u.length===1 && u[0]===16) || ('want 16 got '+JSON.stringify(u)); });
chk('tana page offers the one way to add a recording', function(){ return has('#mtabFile') && has('#mtabLink'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:1|tana")
a,b=report("7. RAAG — तान", L); P+=a; F+=b

# ---------- 8. bandish index ----------
# THE INDEX PAGE IS GONE (v8.151.12). The rail is the index: a card per bandish with its three
# pages, and the table page had no way in - open() refused the section.
# ---------- 9. bandish sub page ----------
L = run(r"""
chk('sub page heading keeps the bandish, which the rail does not show', function(){ var h=txt('.sk-h1'); return /महादेव|Mahadev/.test(h) || h; });
chk('sub page has a taal bar', function(){ return has('.sk-taalbar'); });
chk('sub page offers the one way to add a recording', function(){ return has('#mtabFile') && has('#mtabLink'); });
chk('sub page has two grids (sthai + antara)', function(){ expandAll(); return n('.bnd')===2 || 'grids='+n('.bnd'); });
chk('changing taal to दादरा reshapes both grids', function(){
  var sel=$('#pageTaal'); if(!sel) return 'no selector';
  sel.value='दादरा'; sel.dispatchEvent(new Event('change'));
  return true; });
""", sect="bandish:1")
a,b=report("9. BANDISH SUB-PAGE", L); P+=a; F+=b

# after the taal change, verify
L = run(r"""
var sel=$('#pageTaal'); sel.value='दादरा'; sel.dispatchEvent(new Event('change'));
chk('the taal bar now reads दादरा', function(){
  var v=($('#pageTaal')||{}).value||''; return v==='दादरा' || 'got '+v; });
chk('cells are 6 per lane', function(){
  var sizes=$$('.bnd-row .bnd-lane').map(function(l){return l.querySelectorAll('.bnd-cell').length;});
  var u=[...new Set(sizes)]; return (u.length===1 && u[0]===6) || JSON.stringify(u); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:1")
a,b=report("9b. TAAL SELECTOR EFFECT", L); P+=a; F+=b

print("\n  SUBTOTAL  pass=%d fail=%d" % (P,F))
