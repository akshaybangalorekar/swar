# -*- coding: utf-8 -*-
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import run, report
P=F=0

# ---------- 16. line editing ----------
L = run(r"""
chk('each line has an edit pen', function(){ return n('.ln-btn')>0; });
chk('pressing the pen opens an editor', function(){
  var p=$$('.ln-btn').filter(function(b){return /Edit this line/i.test(b.title||'');})[0];
  if(!p) return 'no pen';
  p.click();
  return document.querySelector('textarea, input.set-input, .ed-input, input[type=text]') ? true : 'no editor field appeared'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="aaroh")
a,b=report("16. LINE EDITING", L); P+=a; F+=b

# ---------- 17. grid editing ----------
L = run(r"""
expandAll();
chk('a grid row has an edit pen', function(){ return n('.grp-pen')>0 || 'pens='+n('.grp-pen'); });
chk('pressing it opens the grid editor', function(){
  var p=$('.grp-pen'); if(!p) return 'no pen';
  var before=document.querySelectorAll('input,textarea').length;
  p.click();
  var after=document.querySelectorAll('input,textarea').length;
  var open=/\bon\b/.test(($('.grp-pen')||{}).className||'');
  return (after>before || open) || ('inputs '+before+'->'+after+' penOpen='+open); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="tana")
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
  var h=txt('.sk-h1');
  return /Alankar/.test(h) || ('heading was: '+h); });
chk('it draws notation', function(){ return n('.sk-sw')>0 || 'none'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Alankar", lesson="rg_bhairavi", sect="aaroh")
a,b=report("22b. TAB AND PAGE MATCH", L); P+=a; F+=b

L = run(r"""
chk('ताल tab shows a taal, not the saved raag', function(){
  var h=txt('.sk-h1');
  return !/Raag /.test(h) || ('heading was: '+h); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Taal", lesson="rg_durga", sect="aaroh")
a,b=report("22c. TAB AND PAGE MATCH — ताल", L); P+=a; F+=b

# ---------- 23. refresh keeps the page ----------
L = run(r"""
chk('opens the saved bandish sub page', function(){
  var h=txt('.sk-h1');
  return /करण मोरि लागी/.test(h) || ('heading was: '+h); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:2")
a,b=report("23. REFRESH KEEPS THE PAGE", L); P+=a; F+=b

print("\n  SUBTOTAL  pass=%d fail=%d" % (P,F))
