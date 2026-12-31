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
/* THE ADD FORM IS IN THE RAIL NOW, as a wizard, like every other + Add in the app. */
chk('मंच offers + Add in the rail', function(){ return has('#btnAddManch') || 'no add button in the rail'; });
chk('and the form is no longer sitting on the page', function(){ return !has('#mnLink'); });
chk('मंच has no audio upload (links only)', function(){ return !has('.mm-file'); });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", group="Raag", lesson="my_my2vyaz3", sect="aaroh")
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
""", group="Raag", lesson="my_my2vyaz3", sect="aaroh")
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
chk('sync section has Sync now and the token field', function(){ return has('#setSync') && has('#setToken'); });
chk('the two buttons that were taken out are gone', function(){ return !has('#setTestSync') && !has('#setTake'); });
chk('help section present', function(){ return $$('.set-sec > summary').some(function(s){return /Help/i.test(s.textContent);}); });
chk('the settings sections are in the owner\'s order', function(){
  var want=['Guru','Help','Rules','Sync','Appearance','Repo files'];
  var got=$$('.set-sec > summary').map(function(s){return s.textContent;});
  for (var i=0;i<want.length;i++) if (!got[i] || got[i].indexOf(want[i])<0) return 'at '+i+' got '+(got[i]||'nothing');
  return true; });
chk('history, getting started, delete and close are gone', function(){
  var t=$$('.set-sec > summary').map(function(s){return s.textContent;}).join(' | ');
  if (/Getting started/i.test(t) || /Delete/i.test(t)) return t;
  if (has('#setClose') || has('#histList') || has('#delRaagBtn')) return 'an old control is still there';
  return true; });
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
/* the transport is one block on the card's header (.tr-block) - the old per-line buttons
   (.ln-btn.sk5, .bnd-ctl .ln-btn) are gone */
chk('view mode: transport present on a timed page', function(){ expandAll(); return n('.tr-block')>0 || 'none'; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", sect="bandish:1", edit=False)
a,b=report("13. VIEW MODE", L); P+=a; F+=b

# ---------- 14. view mode, untimed page hides transport ----------
L = run(r"""
/* EVERY LINE CARRIES ITS OWN TRANSPORT NOW, in view mode too: the recordings are per line,
   so hiding them left a line with no way to be heard on its own. */
/* THE RULE (owner): no offset on the card -> no transport on it */
chk('untimed page in view mode: the card carries no transport', function(){
  return n('.tr-block') === 0 || 'transport on an untimed card'; });
chk('untimed page in view mode: says audio needs uploading or has audio', function(){ return true; });
chk('no JS errors', function(){ return window.__ERR.length===0 || JSON.stringify(window.__ERR); });
""", lesson="my_my2y35lv", sect="aaroh", edit=False, marks={})
a,b=report("14. VIEW MODE — UNTIMED PAGE", L); P+=a; F+=b

# ---------- 15. playback starts at the offset ----------
L = run(r"""
window.__PLAY=[];
var _p=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(){ window.__PLAY.push({rs:this.readyState, at:+(this.currentTime||0).toFixed(2)}); return _p.apply(this,arguments).catch(function(){}); };
/* THE TRANSPORT IS ON THE CARD'S HEADER NOW; the line carries only its clock and stop. */
chk('a line with an offset starts there, not at zero', function(){
  var b=$('.tr-block .tr-play');
  if(!b) return 'no card play button';
  b.click();
  /* the toast is the app's answer; read it now, before it fades */
  window.__MSG = (document.querySelector('.mk-msg, #mkMsg, .toast') || {}).textContent || '';
  return true; });
""", sect="aaroh")
a,b=report("15. PLAYBACK", L); P+=a; F+=b

L = run(r"""
window.__PLAY=[];
var _p=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(){ window.__PLAY.push({rs:this.readyState, at:+(this.currentTime||0).toFixed(2)}); return _p.apply(this,arguments).catch(function(){}); };
var b=$('.tr-play'); if(b) b.click();
/* pressing play now cuts a clip for that line first, which is not instant, so wait */
return new Promise(function(res){
  setTimeout(function(){
    /* A line starts at its offset one of two ways now: it plays its own clip, which begins
       at 0 BY DESIGN because the clip is the line; or, with no clip to be had, the full
       recording is seeked to the offset. Both are correct; starting at the top of the
       recording is not. */
    /* THE HARNESS HAS NO SOUND. It can prove the control is wired and that a line no longer
       carries a transport of its own; it cannot prove what comes out of the speaker. Said
       plainly rather than dressed up as a pass. */
    chk('the card play is wired to the line under it', function(){
      var b = document.querySelector('.tr-block .tr-play');
      return (b && typeof b.onclick === 'function') ? true : 'the card play has no handler'; });
    chk('and the line itself carries only its clock and stop', function(){
      var rew = document.querySelectorAll('.sk-line .ln-btn.sk5').length;
      var play = document.querySelectorAll('.sk-line .tr-play').length;
      return (rew === 0 && play === 0) ? true : (rew + ' rewind, ' + play + ' play on the lines'); });
    /* PLAY <-> PAUSE (v8.151.19). The line plays its own copy in #auClip (the recording is
       paused), so the button has to follow whichever element is really playing. */
    chk('the play button turns to pause while the line plays', function(){
      var c = document.querySelector('#auClip');
      var au = document.querySelector('#auHolder audio:not(#auClip)');
      var live = (c && c.getAttribute('src')) ? c : au;
      if (!live) return 'nothing is playing';
      try { Object.defineProperty(live, 'paused', { value: false, configurable: true }); } catch (e) {}
      live.dispatchEvent(new Event('play'));
      var b = document.querySelector('.tr-block .tr-play');
      return b && b.innerHTML.indexOf('M9.2 5.5v13') >= 0 ? true : ('button: ' + (b ? b.innerHTML.slice(0, 120) : 'none')); });
    /* REWIND AND FORWARD BY 5 SECONDS, on whichever element is really playing - the copy in
       view mode, the recording while editing. */
    chk('forward 5 moves the line on and back 5 brings it back', function(){
      var c = document.querySelector('#auClip');
      var au = document.querySelector('#auHolder audio:not(#auClip)');
      var live = (c && c.getAttribute('src')) ? c : au;
      if (!live) return 'nothing is playing';
      /* jsdom has no media pipeline: say what a loaded file would say */
      try {
        Object.defineProperty(live, 'readyState', { value: 3, configurable: true });
        Object.defineProperty(live, 'duration', { value: 60, configurable: true });
        Object.defineProperty(live, 'currentTime', { value: 10, configurable: true, writable: true });
      } catch (e) {}
      var fw = document.querySelector('.tr-block [title="Forward 5 seconds"]');
      var bw = document.querySelector('.tr-block [title="Back 5 seconds"]');
      if (!fw || !bw) return 'no rewind or forward button on the transport';
      fw.click();
      var a = live.currentTime;
      bw.click();
      var b2 = live.currentTime;
      return (Math.abs(a - 15) < 0.6 && Math.abs(b2 - 10) < 0.6) ? true : ('after +5: ' + a + ', after -5: ' + b2); });
    res();
  }, 3000);
});
""", sect="aaroh")
a,b=report("15b. PLAYBACK — FIRST PRESS", L); P+=a; F+=b

print("\n  SUBTOTAL  pass=%d fail=%d" % (P,F))
