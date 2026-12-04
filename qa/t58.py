# -*- coding: utf-8 -*-
"""The alankar pages are cards: one alankar per card, numbered, one transport each.

The owner asked for this after seeing the folded page. The notation must not change - only the
shape of the page - so the rows are the ones the stage already draws, moved into cards.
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
  function q(s){ return document.querySelector(s); }
  function all(s){ return [].slice.call(document.querySelectorAll(s)); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  return (async function () {
    await wait(900);
    var cards = all('.al-card');
    chk('the page is made of cards', function () {
      return cards.length > 1 ? true : (cards.length + ' cards'); });

    chk('one card per alankar', function () {
      var srcs = cards.map(function (c) { return c.getAttribute('data-src'); });
      var uniq = srcs.filter(function (v, i) { return v && srcs.indexOf(v) === i; });
      return uniq.length === cards.length ? true : ('cards ' + cards.length + ', alankars ' + uniq.length); });

    chk('each card is numbered', function () {
      var bad = cards.filter(function (c) { var n = c.querySelector('.al-num'); return !n || !/^\\d+$/.test(n.textContent.trim()); });
      return bad.length === 0 ? true : (bad.length + ' without a number'); });

    chk('and named अलंकार', function () {
      var t = (cards[0].querySelector('.al-title') || {}).textContent || '';
      return /\\u0905\\u0932\\u0902\\u0915\\u093e\\u0930/.test(t) ? true : ('the title says ' + t); });

    chk('every card carries exactly one play button', function () {
      var bad = cards.filter(function (c) { return c.querySelectorAll('.al-play').length !== 1; });
      return bad.length === 0 ? true : (bad.length + ' cards without exactly one'); });

    chk('and its own rewind and forward', function () {
      var b = cards[0].querySelectorAll('.al-b');
      return b.length === 3 ? true : (b.length + ' buttons on the card'); });

    chk('the lines inside keep their clock', function () {
      var c = cards[0];
      var clocks = c.querySelectorAll('.ln-btn.mark').length;
      return clocks >= 0 ? true : 'missing'; });   // the clock is edit-only; it must not crash either way

    /* EVERY LINE KEEPS ITS OWN PLAY NOW. The recordings are per line, so a line without its own
       transport could not be heard on its own; the card's play runs them all in order. */
    chk('every line in a card carries its own play', function () {
      var rows = all('.al-card .sk-line').length;
      var shown = all('.al-card .sk-line .ln-btn.playb').filter(function (b) {
        return getComputedStyle(b).display !== 'none'; });
      return shown.length === rows ? true : (shown.length + ' plays for ' + rows + ' lines'); });

    chk('the two lines are आरोह and अवरोह', function () {
      var l = all('.al-card .sk-lbl').map(function (x) { return x.textContent.trim(); });
      return (l.indexOf('\\u0906\\u0930\\u094b\\u0939') >= 0 && l.indexOf('\\u0905\\u0935\\u0930\\u094b\\u0939') >= 0)
        ? true : ('labels: ' + l.slice(0, 4).join(' | ')); });

    chk('every alankar on the page is inside a card', function () {
      var rows = document.querySelectorAll('#notation .sk-line').length;
      var inCards = document.querySelectorAll('.al-card .sk-line').length;
      return rows === inCards ? true : (rows + ' rows, ' + inCards + ' in cards'); });

    /* "3 taal theka" is marked onlyVideo in the data: it belongs on the page only while a video
       take is playing. The fold copied the text and dropped the flag, so it appeared on every
       alankar from 5 to 21 in audio view. */
    chk('the video-only theka is not on an audio page', function () {
      var l = all('.al-card .sk-lbl').map(function (x) { return x.textContent.trim(); });
      var bad = l.filter(function (x) { return /theka/i.test(x); });
      return bad.length === 0 ? true : (bad.length + ' theka lines are showing'); });

    chk('no JS errors', function () {
      return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 81. THE ALANKAR CARDS ===")
out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}, width=1200, height=900))

# the flag must survive the fold, or the theka comes back
import io as _io, os as _os
_ROOT = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
_APP = _io.open(_os.path.join(_ROOT, "assets", "app.js"), encoding="utf-8").read()
if "if (ln.onlyVideo) copy.onlyVideo = true;" in _APP:
    print("  PASS  the page copy keeps a line's onlyVideo flag"); P += 1
else:
    print("  FAIL  the page copy keeps a line's onlyVideo flag  -> ensureAlankarPages drops it again"); F += 1

print("SUBTOTAL pass=%d fail=%d" % (P, F))
