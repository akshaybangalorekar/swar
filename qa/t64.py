# t64 - THE SAME TRANSPORT AND THE SAME UPLOAD, ON EVERY PAGE THAT CAN HAVE THEM
#
# The owner asked for this to be uniform across the whole app. It is now a test rather than a
# promise: every page that plays its own recording must give each card one transport in its
# header, each line one clock and one stop, and the page the same upload row.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from lib import report

P = F = 0
BODY = r"""
  return (async function(){
    await new Promise(function(r){ setTimeout(r, 900); });
    var cards = document.querySelectorAll('.lc-card, .al-card');
    var trs   = document.querySelectorAll('.lc-head .tr-block, .al-head .tr-block');
    var plays = document.querySelectorAll('.lc-head .tr-play, .al-head .tr-play');
    var lines = document.querySelectorAll('.sk-line');
    var clk   = document.querySelectorAll('.sk-line .ln-btn.mark:not(.stopmark)');
    var stp   = document.querySelectorAll('.sk-line .ln-btn.stopmark');
    var vid   = document.querySelectorAll('.lc-vid').length;
    var upload = !!document.querySelector('#mtabFile');

    chk('every card carries one transport in its header', function(){
      return trs.length === cards.length ? true : (trs.length + ' transports for ' + cards.length + ' cards'); });
    chk('and each of those is a play button', function(){
      return plays.length === cards.length ? true : (plays.length + ' plays for ' + cards.length + ' cards'); });
    chk('every line carries one clock and one stop', function(){
      if (clk.length !== lines.length || stp.length !== lines.length)
        return (clk.length + ' clocks, ' + stp.length + ' stops, ' + lines.length + ' lines');
      return true; });
    chk('a video page explains itself instead of showing nothing', function(){
      return (cards.length === 0 || trs.length > 0 || vid === cards.length)
        ? true : 'a card lost its transport with nothing said'; });
    chk('the page offers the same upload row', function(){ return upload ? true : 'no upload row'; });
    chk('no JS errors', function(){ return window.__ERR.length === 0 || JSON.stringify(window.__ERR); });
  })();
"""

CASES = [
    ("राग आरोह", "Raag", "my_my1ix8im", "aaroh"),
    ("राग मुक्त", "Raag", "my_my1ix8im", "mukt"),
    ("राग लयकारी", "Raag", "my_my1ix8im", "laikari"),
    ("राग तान", "Raag", "my_my1ix8im", "tana"),
    ("अलंकार", "Alankar", "alkomal", ""),
    ("ताल", "Taal", "tl_तीन ताल", ""),
]
for label, g, lid, sect in CASES:
    try:
        L = lib.run(BODY, group=g, lesson=lid, sect=sect, edit=True, width=1400, height=800)
        a, b = report("64. UNIFORM — " + label, L); P += a; F += b
    except Exception as e:
        print("  ERR ", label, e); F += 1

print("-" * 60)
print("TOTAL pass=%d fail=%d" % (P, F))
sys.exit(1 if F else 0)
