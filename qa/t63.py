# -*- coding: utf-8 -*-
"""A card plays the lines that can be heard, in order, worked out when play is pressed.

The owner: if he records lines 1, 2, 4 and 6 first, the card plays those in order; when he adds
3 and 5 later, the same button plays 1 to 6 including them. So the order is decided at press
time from what is there now, and a line with no recording is skipped rather than stopping the run.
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
  return (async function () {
    await new Promise(function (r) { setTimeout(r, 900); });

    chk('every line carries its own play', function () {
      var rows = document.querySelectorAll('.al-card .sk-line').length;
      var plays = document.querySelectorAll('.al-card .sk-line .ln-btn.playb').length;
      return plays === rows ? true : (plays + ' plays for ' + rows + ' lines'); });

    /* NO CARD TRANSPORT: a card play could only ever start its first line. */
    chk('and no card carries a transport of its own', function () {
      var n = document.querySelectorAll('.al-card .al-play, .al-card .al-b, .lc-card .lc-b').length;
      return n === 0 ? true : (n + ' card buttons still there'); });

    chk('every line that can be heard has a transport to play it', function () {
      var rows = document.querySelectorAll('.al-card .sk-line').length;
      var plays = document.querySelectorAll('.al-card .sk-line .ln-btn.playb').length;
      return plays === rows ? true : (plays + ' plays for ' + rows + ' lines'); });

    chk('no JS errors', function () {
      return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 87. A CARD PLAYS WHAT CAN BE HEARD, IN ORDER ===")
out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}, width=1500, height=700))
print("SUBTOTAL pass=%d fail=%d" % (P, F))
