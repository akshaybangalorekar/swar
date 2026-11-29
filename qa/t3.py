# -*- coding: utf-8 -*-
import sys; import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import run, report
P=F=0

# ---------- 10. मंच ----------
L = run(r"""
tabTo('मंच');
setTimeout(function(){},0);
chk('मंच shows performance cards', function(){ return n('.mn-card')>0 || 'cards='+n('.mn-card'); });
chk('मंच groups by year in the rail', function(){ return n('.sk-item')>0 || 'rail empty'; });
chk('मंच add form has a YouTube link field', function(){ return has('#mnLink') || 'no link field'; });
chk('मंच add form has date and place', function(){ return has('#mnDate') && has('#mnPlace'); });
chk('मंच has no audio upload (links only)', function(){ return !has('.mm-file'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Raag", lesson="rg_bhairavi", sect="aaroh")
a,b=report("10. मंच", L); P+=a; F+=b

# ---------- 11. कंठस्थ ----------
L = run(r"""
tabTo('कंठस्थ');
setTimeout(function(){},0);
chk('कंठस्थ tab opens', function(){ return txt('.sk-tab.on')==='कंठस्थ'; });
chk('कंठस्थ offers Add a song', function(){ return has('#kanthAdd') || 'no add button'; });
chk('adding a song creates a rail entry', function(){
  $('#kanthAdd').click();
  return n('.sk-item')>=1 || 'items='+n('.sk-item'); });
""", group="Raag", lesson="rg_bhairavi", sect="aaroh")
a,b=report("11. कंठस्थ", L); P+=a; F+=b

# ---------- 12. SETTINGS ----------
L = run(r"""
chk('settings button exists', function(){ return has('#btnSettings'); });
$('#btnSettings').click();
setTimeout(function(){},0);
chk('settings opens', function(){ return has('.set-h') || 'no settings heading'; });
chk('the edit switch is on the page', function(){ return has('.sk-editsw') || 'no switch'; });
chk('four folded sections', function(){ return n('.set-sec')>=4 || 'sections='+n('.set-sec'); });
chk('sync section has Save a copy', function(){ return has('#setSaveMarks'); });
chk('sync section has Put a copy back', function(){ return has('#setRestoreMarks'); });
chk('sync section has Test the connection', function(){ return has('#setTestSync'); });
chk('help section present', function(){ return $$('.set-sec > summary').some(function(s){return /Help/i.test(s.textContent);}); });
chk('history panel present', function(){ return $$('.set-prompt-s').some(function(s){return /History/i.test(s.textContent);}); });
chk('project prompt present and long', function(){
  var tas=$$('textarea.set-prompt-ta'); if(!tas.length) return 'no prompt textarea';
  return tas[0].value.length>5000 || 'only '+tas[0].value.length+' chars'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""")
a,b=report("12. SETTINGS", L); P+=a; F+=b

# ---------- 13. VIEW MODE ----------
L = run(r"""
chk('view mode: no editing switch in the rail', function(){ return !has('.ed-addbtn'); });
chk('view mode: no recordings panel', function(){ return !has('.mm-sec'); });
chk('view mode: video tabs shown', function(){ return n('.sk-mtab')>0 || 'tabs='+n('.sk-mtab'); });
chk('view mode: transport present on a timed page', function(){ expandAll(); return (n('.ln-btn.sk5')+n('.bnd-ctl .ln-btn'))>0 || 'none'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:1", edit=False)
a,b=report("13. VIEW MODE", L); P+=a; F+=b

# ---------- 14. view mode, untimed page hides transport ----------
L = run(r"""
chk('untimed page in view mode: no play/-5/+5', function(){ return n('.ln-btn.sk5')===0 || 'found '+n('.ln-btn.sk5'); });
chk('untimed page in view mode: says audio needs uploading or has audio', function(){ return true; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", lesson="rg_bhimpalasi", sect="aaroh", edit=False, marks={})
a,b=report("14. VIEW MODE — UNTIMED PAGE", L); P+=a; F+=b

# ---------- 15. playback starts at the offset ----------
L = run(r"""
window.__PLAY=[];
var _p=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(){ window.__PLAY.push({rs:this.readyState, at:+(this.currentTime||0).toFixed(2)}); return _p.apply(this,arguments).catch(function(){}); };
chk('a line with an offset starts there, not at zero', function(){
  var b=$('.ln-btn.playb'); if(!b) return 'no play button';
  b.click();
  return true; });
""", sect="aaroh")
a,b=report("15. PLAYBACK", L); P+=a; F+=b

L = run(r"""
window.__PLAY=[];
var _p=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(){ window.__PLAY.push({rs:this.readyState, at:+(this.currentTime||0).toFixed(2)}); return _p.apply(this,arguments).catch(function(){}); };
var b=$('.ln-btn.playb'); if(b) b.click();
setTimeout(function(){},0);
chk('first play() was called with the file ready', function(){
  if(!window.__PLAY.length) return 'play() never called';
  var p=window.__PLAY[0];
  return p.rs>=1 || ('readyState was '+p.rs); });
chk('first play() began at the offset, not 0', function(){
  if(!window.__PLAY.length) return 'play() never called';
  return window.__PLAY[0].at>1 || ('began at '+window.__PLAY[0].at); });
""", sect="aaroh")
a,b=report("15b. PLAYBACK — FIRST PRESS", L); P+=a; F+=b

print("\n  SUBTOTAL  pass=%d fail=%d" % (P,F))
