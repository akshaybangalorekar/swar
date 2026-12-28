# -*- coding: utf-8 -*-
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import run, report
P=F=0

# ---------- 1. navigation ----------
L = run(r"""
chk('six tabs render', function(){ var t=tabs(); return t.length===6 || 'got '+JSON.stringify(t); });
chk('tab names and order, left to right', function(){ var t=tabs().join(','); return t==='नित्य साधना,अलंकार,ताल,राग,कंठस्थ,मंच' || 'got '+t; });
chk('raag tab is active on boot', function(){ return txt('.sk-tab.on')==='राग' || 'active='+txt('.sk-tab.on'); });
/* a raag in the rail is a .sk-raagh card now; .sk-item is the section rows inside the open one */
chk('raag rail lists the three raags', function(){ var c=n('.sk-raagh'); return c>=3 || 'only '+c; });
chk('left rail pull tab exists', function(){ return has('#btnRail') || 'no pull tab found'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Raag", lesson="my_my2vyaz3", sect="aaroh")
a,b = report("1. NAVIGATION & TABS", L); P+=a; F+=b

# ---------- 2. tab switching ----------
L = run(r"""
chk('click अलंकार switches tab', function(){ tabTo('अलंकार'); return txt('.sk-tab.on')==='अलंकार' || 'active='+txt('.sk-tab.on'); });
chk('अलंकार rail names the three categories', function(){
  var t=$$('.al-cat').map(function(e){return e.textContent.trim();});
  return t.length===3 || ('rail: '+t.join(' | ')); });
chk('each category says how many alankars it holds', function(){
  var t=$$('.al-cat').map(function(e){return e.textContent.trim();});
  return t.every(function(x){return /[0-9]/.test(x);}) || ('rail: '+t.join(' | ')); });
chk('click ताल switches tab', function(){ tabTo('ताल'); return txt('.sk-tab.on')==='ताल'; });
chk('ताल rail lists taals', function(){ var c=n('.sk-item'); return c>=8 || 'only '+c; });
chk('click मंच switches tab', function(){ tabTo('मंच'); return txt('.sk-tab.on')==='मंच'; });
chk('click नित्य साधना switches tab', function(){ tabTo('नित्य साधना'); return txt('.sk-tab.on')==='नित्य साधना'; });
chk('click कंठस्थ switches tab', function(){ tabTo('कंठस्थ'); return txt('.sk-tab.on')==='कंठस्थ'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Raag", lesson="my_my2vyaz3", sect="aaroh")
a,b = report("2. TAB SWITCHING", L); P+=a; F+=b

# ---------- 3. alankar page ----------
L = run(r"""
/* the heading that repeated the tab and the rail is gone; the rail is where the page is named */
chk('alankar page is named in the rail', function(){ return txt('#list').indexOf('Komal')>=0 || 'the rail does not name it'; });
chk('alankar notation renders swar', function(){ var c=n('.sk-sw'); return c>0 || 'no swar drawn'; });
chk('alankar offers the one way to add a recording', function(){ return has('#mtabFile') && has('#mtabLink') || 'no add controls'; });
chk('alankar has a link field', function(){ return has('.mm-in[type=url]') || 'no link field'; });
chk('alankar upload accepts several files', function(){ var f=$('#mtabFile'); return (f && f.multiple===true) || 'multiple='+(f&&f.multiple); });
chk('alankar upload is audio only', function(){ var f=$('#mtabFile'); return (f && /audio/.test(f.accept)) || 'accept='+(f&&f.accept); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Alankar", lesson="alkomal", sect="")
a,b = report("3. ALANKAR PAGE", L); P+=a; F+=b

# ---------- 4. taal page ----------
L = run(r"""
chk('taal page heading shows the taal', function(){ return txt('.sk-h1').length>0 || 'no heading'; });
chk('taal grid draws matra cells', function(){ var c=n('.tl-cell'); return c>0 || 'no cells'; });
chk('taal grid cells match its matras', function(){
  var h=txt('.sk-h1'); var m=/(\d+)\s*(?:मात्रा|matra)/.exec(h); if(!m) return 'no matra count in '+h;
  var want=parseInt(m[1],10);
  var sizes=$$('.tl-row.tl-nums').map(function(l){return l.querySelectorAll('.tl-cell').length;});
  var u=[...new Set(sizes)];
  return (u.length===1 && u[0]===want) || ('want '+want+' got '+JSON.stringify(u)); });
chk('taal page offers the one way to add a recording', function(){ return has('#mtabFile') && has('#mtabLink') || 'no add controls'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Taal", lesson="tl_तीन ताल", sect="")
a,b = report("4. TAAL PAGE", L); P+=a; F+=b

print("\n  SUBTOTAL  pass=%d fail=%d" % (P,F))
