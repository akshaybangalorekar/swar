# -*- coding: utf-8 -*-
"""The taal trainer: a wheel, a beat band, a metronome and a tap-sam game.

It came from a page the owner built. The app's own theka is the source of the bols - five taals
already existed and their notation is final - and the structure comes with the trainer. चौ ताल
has no structure yet, so it gets no trainer rather than an invented one.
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


BODY = r"""
  function q(s){ return document.querySelector(s); }
  function all(s){ return [].slice.call(document.querySelectorAll(s)); }
  return (async function () {
    await new Promise(function(r){ setTimeout(r, 800); });
    var w = q('.tt-wrap');
    chk('the taal page opens with a trainer', function () { return !!w ? true : 'no trainer'; });
    if (!w) return;

    chk('it draws the cycle', function () {
      var d = all('.tt-dot').length;
      return d === 16 ? true : (d + ' dots on the wheel'); });

    chk('and the beat band', function () {
      var c = all('.tt-chip').length;
      return c === 16 ? true : (c + ' beats in the band'); });

    chk('the bols come from the app\'s own theka', function () {
      var b = all('.tt-chip .tt-b').map(function (x) { return x.textContent; });
      return (b[0] === '\u0927\u093e' && b[1] === '\u0927\u093f\u0902') ? true : ('the band reads ' + b.slice(0,4).join(' ')); });

    chk('sam is marked once', function () {
      var s = all('.tt-chip.sam').length;
      return s === 1 ? true : (s + ' sam beats'); });

    chk('and the khali is marked', function () {
      var k = all('.tt-chip.khali').length;
      return k === 1 ? true : (k + ' khali beats'); });

    chk('it has a play button', function () { return q('.tt-play') ? true : 'no play'; });
    chk('laya at four speeds', function () {
      var m = all('.tt-lay').length;
      return m === 4 ? true : (m + ' laya buttons'); });
    chk('a tempo control', function () {
      return q('.tt-wrap input[type=range]') ? true : 'no tempo'; });
    chk('and the tap-sam game', function () {
      return q('.tt-sam') ? true : 'no tap button'; });

    /* the metronome runs and stops */
    q('.tt-play').click();
    await new Promise(function(r){ setTimeout(r, 260); });
    chk('pressing play starts the cycle', function () {
      var now = all('.tt-chip.now').length;
      return now === 1 ? true : (now + ' beats lit'); });
    q('.tt-play').click();
    await new Promise(function(r){ setTimeout(r, 120); });

    chk('no JS errors', function () {
      return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 83. THE TAAL TRAINER ===")
out(lib.run(BODY, group="Taal", lesson="tl_\u0924\u0940\u0928 \u0924\u093e\u0932", sect="", edit=False, marks={}, width=1200, height=800))

# a taal with no structure gets no trainer
BODY2 = r"""
  return (async function(){
    await new Promise(function(r){ setTimeout(r, 700); });
    chk('a taal with no structure gets no invented trainer', function () {
      return document.querySelector('.tt-wrap') ? 'a trainer was invented' : true; });
  })();
"""
out(lib.run(BODY2, group="Taal", lesson="tl_\u091a\u094c \u0924\u093e\u0932", sect="", edit=False, marks={}, width=1200, height=700))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
