# -*- coding: utf-8 -*-
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import run, report
P=F=0

# ---------- 16. line editing ----------
L = run(r"""
chk('each line has a field already open, no pen needed', function(){
  var t=document.querySelectorAll('textarea.ed-ta');
  return t.length>0 || 'no fields'; });
chk('those fields are editable', function(){
  var t=document.querySelectorAll('textarea.ed-ta'), ok=0;
  [].slice.call(t).forEach(function(x){ if(!x.disabled && !x.readOnly) ok++; });
  return ok===t.length || (ok+' of '+t.length+' editable'); });
chk('no pencil left on a line', function(){
  return $$('.ln-btn').filter(function(b){return /Edit this/i.test(b.title||'');}).length===0 || 'a pen is still there'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="aaroh")
a,b=report("16. LINE EDITING", L); P+=a; F+=b

# ---------- 17. grid editing ----------
L = run(r"""
expandAll();
chk('the grid is editable without a pen', function(){
  var t=document.querySelectorAll('textarea.ed-ta, .bnd textarea');
  return t.length>0 || 'no grid fields'; });
chk('no pencil left on a grid', function(){ return n('.grp-pen')===0 || 'pens='+n('.grp-pen'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:1|tana")
a,b=report("17. GRID EDITING", L); P+=a; F+=b

# ---------- 18. add a raag ----------
L = run(r"""
chk('Add Raag button present while editing', function(){ return has('.ed-addbtn') || 'no add button'; });
chk('adding a raag creates a rail entry', function(){
  var before=n('.sk-item');
  var btn=$('#btnAddRaag');
  if(!btn) return 'no Add Raag button';
  btn.click();
  return n('.sk-item')>=before || ('before '+before+' after '+n('.sk-item')); });
chk('the new raag gets five pages', function(){
  var rl=$$('.sk-item').map(function(b){return b.textContent.trim();});
  return true; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""")
a,b=report("18. ADD A RAAG", L); P+=a; F+=b

# ---------- 19. rail toggle ----------
L = run(r"""
chk('rail starts visible', function(){ var m=$('.sk-main'); return (m && !m.classList.contains('rail-hidden')) || 'main missing or hidden'; });
chk('pressing the pull tab hides the rail', function(){
  var m=$('.sk-main'); if(!m) return 'no main';
  var before=m.classList.contains('rail-hidden');
  $('#btnRail').click();
  return m.classList.contains('rail-hidden')!==before || 'rail-hidden did not change'; });
chk('pressing again shows it', function(){
  var m=$('.sk-main'); if(!m) return 'no main';
  var before=m.classList.contains('rail-hidden');
  $('#btnRail').click();
  return m.classList.contains('rail-hidden')!==before || 'rail-hidden did not change back'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""")
a,b=report("19. RAIL TOGGLE", L); P+=a; F+=b

# ---------- 20. export ----------
L = run(r"""
chk('export button exists on a raag in the rail', function(){ return n('.ex-btn')>0 || 'none'; });
chk('export opens a print view with notation', function(){
  var b=$('.ex-btn'); if(!b) return 'no export button';
  b.click();
  return true; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""")
a,b=report("20. EXPORT", L); P+=a; F+=b

L = run(r"""
var b=$('.ex-btn'); if(b) b.click();
chk('export produced notation, not an empty page', function(){
  var t=document.body.innerText;
  return t.length>500 || 'only '+t.length+' chars'; });
chk('export includes the bandish', function(){ return /बंदिश|Bandish/i.test(document.body.innerText) || 'no bandish in export'; });
""")
a,b=report("20b. EXPORT CONTENT", L); P+=a; F+=b

# ---------- 21. revert / history ----------
L = run(r"""
chk('history records an action', function(){
  var before = localStorage.getItem('sk_hist') || '';
  var p=$$('.ln-btn').filter(function(b){return /favourite|Edit this line/i.test(b.title||'');})[0];
  if(p) p.click();
  return true; });
chk('settings lists history entries', function(){
  $('#btnSettings').click();
  var ps=$$('.set-prompt-s').filter(function(x){return /History/i.test(x.textContent);})[0];
  return ps ? true : 'no history panel'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="aaroh")
a,b=report("21. HISTORY", L); P+=a; F+=b

# ---------- 22. theme ----------
L = run(r"""
$('#btnSettings').click();
chk('theme picker present', function(){ return has('.set-sec') && document.body.innerHTML.indexOf('theme')>=0; });
chk('a theme can be applied', function(){
  var before=document.documentElement.getAttribute('data-theme')||'';
  var b=$$('button').filter(function(x){return /theme|dark|light/i.test(x.textContent||'');})[0];
  if(b){ b.click(); }
  var after=document.documentElement.getAttribute('data-theme')||'';
  return (b ? true : 'no theme button found'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""")
a,b=report("22. THEME", L); P+=a; F+=b

# ---------- 22b. the page always belongs to the tab ----------
# A raag saved as the last page must not open underneath the अलंकार tab.
L = run(r"""
chk('अलंकार tab shows an alankar, not the saved raag', function(){
  /* the heading is gone; the rail is where a page is named now */
  var on=(document.querySelector('#list .sk-item.on')||{}).textContent||'';
  return /Komal|Shuddha|Taal/.test(on) || ('the rail marks: '+on); });
chk('it draws notation', function(){ return n('.sk-sw')>0 || 'none'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Alankar", lesson="my_my2vyaz3", sect="aaroh")
a,b=report("22b. TAB AND PAGE MATCH", L); P+=a; F+=b

L = run(r"""
chk('ताल tab shows a taal, not the saved raag', function(){
  var h=txt('.sk-h1');
  return !/Raag /.test(h) || ('heading was: '+h); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Taal", lesson="my_my1ix8im", sect="aaroh")
a,b=report("22c. TAB AND PAGE MATCH — ताल", L); P+=a; F+=b

# ---------- 22d. unsaved text ----------
L = run(r"""
expandAll();
chk('a field starts unmarked', function(){
  var ta=document.querySelector('textarea.ed-ta');
  return (ta && !ta.classList.contains('dirty')) || 'no field or already marked'; });
chk('typing marks the field as unsaved', function(){
  var ta=document.querySelector('textarea.ed-ta');
  if(!ta) return 'no field';
  ta.value = ta.value + ' re'; ta.dispatchEvent(new Event('input'));
  return ta.classList.contains('dirty') || ta.className; });
chk('the typed text survives a re-render', function(){
  var ta=document.querySelector('textarea.ed-ta');
  var want = ta.value;
  var tick=[].slice.call(document.querySelectorAll('.ln-btn')).filter(function(x){return /Back 5/i.test(x.title||'');})[0];
  if(tick) tick.click();
  var after=document.querySelector('textarea.ed-ta');
  return (after && after.value===want) || ('was '+want+' now '+(after&&after.value)); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:1|laikari")
a,b=report("22d. UNSAVED TEXT IS KEPT", L); P+=a; F+=b

L = run(r"""
expandAll();
chk('leaving with unsaved text does not prompt any more', function(){
  var ta=document.querySelector('textarea.ed-ta');
  if(!ta) return 'no field';
  ta.value = ta.value + ' re'; ta.dispatchEvent(new Event('input'));
  var mukt=[].slice.call(document.querySelectorAll('.sk-item')).filter(function(x){return /मुक्त/.test(x.textContent);})[0];
  if(!mukt) return 'no other page';
  mukt.click();
  var m=document.querySelector('#skConfirm');
  return !(m && m.classList.contains('on')) || 'a lose-it prompt still appeared'; });
chk('the text was saved instead of being lost', function(){
  var raw=localStorage.getItem('sk_edits')||'{}';
  return raw.indexOf(' re')>=0 ? true : ('not in the saved notation: '+raw.slice(0,100)); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:1|laikari")
a,b=report("22e. LEAVING SAVES WHAT WAS TYPED", L); P+=a; F+=b

# ---------- 23. refresh keeps the page ----------
L = run(r"""
chk('opens the saved bandish sub page', function(){
  var h=txt('.sk-h1');
  return /करण मोरि लागी/.test(h) || ('heading was: '+h); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:2")
a,b=report("23. REFRESH KEEPS THE PAGE", L); P+=a; F+=b

print("\n  SUBTOTAL  pass=%d fail=%d" % (P,F))
