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
chk('aaroh shows the taal bar? (no - sung lines, not a grid)', function(){ return !has('.sk-taalbar'); });
/* the transport moved to the card's header; the line keeps only its clock and stop */
chk('aaroh cards carry the transport', function(){ return n('.tr-block .tr-play')>0 || 'none'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="aaroh")
a,b=report("5. RAAG — आरोह", L); P+=a; F+=b

L = run(r"""
chk('mukt page draws swar', function(){ return n('.sk-sw')>0 || 'none'; });
chk('mukt page has no taal bar', function(){ return !has('.sk-taalbar'); });
chk('mukt page offers the one way to add a recording', function(){ return has('#mtabFile') && has('#mtabLink'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="mukt")
a,b=report("6. RAAG — मुक्त आलाप", L); P+=a; F+=b

L = run(r"""
chk('tana page draws grids', function(){ return n('.bnd')>0 || 'none'; });
chk('tana page has a taal bar', function(){ return has('.sk-taalbar'); });
chk('tana taal bar reads the raag taal', function(){ var v=($('#pageTaal')||{}).value||''; return v==='तीन ताल' || 'got '+v; });
chk('tana grid cells match its matras', function(){
  expandAll();
  var heads=$$('.bnd-head'); if(!heads.length) return 'no grid heads';
  var m=/(\d+)\s*मात्रा/.exec(heads[0].textContent); if(!m) return 'no matras in '+heads[0].textContent;
  var want=parseInt(m[1],10);
  var sizes=$$('.bnd-row .bnd-lane').map(function(l){return l.querySelectorAll('.bnd-cell').length;});
  var u=[...new Set(sizes)];
  return (u.length===1 && u[0]===want) || ('want '+want+' got '+JSON.stringify(u)); });
chk('tana page offers the one way to add a recording', function(){ return has('#mtabFile') && has('#mtabLink'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="tana")
a,b=report("7. RAAG — तान", L); P+=a; F+=b

# ---------- 8. bandish index ----------
L = run(r"""
chk('bandish index shows a table', function(){ return has('.bndx-t'); });
chk('table has a row per bandish', function(){ return n('.bndx-t tbody tr')>=2 || 'rows='+n('.bndx-t tbody tr'); });
chk('table shows the taal as text', function(){ var c=txt('.bndx-td-t'); return /तीन ताल/.test(c) || 'got '+c; });
chk('table has no taal dropdown (edited on the page)', function(){ return !has('.bndx-taal'); });
chk('index has an Add a bandish button', function(){ return has('.ed-addbtn'); });
chk('index has NO player', function(){ return !has('.sk-player'); });
chk('index has NO media panel', function(){ return !has('.mm-sec'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish")
a,b=report("8. BANDISH INDEX", L); P+=a; F+=b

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
chk('grids now read दादरा 6 मात्रा', function(){
  expandAll();
  var heads=$$('.bnd-head').map(function(e){return e.textContent.replace(/\s+/g,' ');});
  var ok=heads.length>0 && heads.every(function(h){ return /दादरा/.test(h) && /6 मात्रा/.test(h); });
  return ok || JSON.stringify(heads.map(function(h){return h.slice(0,20);})); });
chk('cells are 6 per lane', function(){
  var sizes=$$('.bnd-row .bnd-lane').map(function(l){return l.querySelectorAll('.bnd-cell').length;});
  var u=[...new Set(sizes)]; return (u.length===1 && u[0]===6) || JSON.stringify(u); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:1")
a,b=report("9b. TAAL SELECTOR EFFECT", L); P+=a; F+=b

print("\n  SUBTOTAL  pass=%d fail=%d" % (P,F))
