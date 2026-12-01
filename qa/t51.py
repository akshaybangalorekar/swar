# -*- coding: utf-8 -*-
"""The Gwalior theme wears the fort: its colours and its skyline.

The owner sent a picture of Gwalior fort - terracotta walls, teal water channels, ochre domes,
olive hills, a dusty sky - and asked for the theme in those colours with the fort drawn across
the top.
"""
import io
import os
import xml.etree.ElementTree as ET

import lib

P = 0
F = 0
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def out(rows):
    global P, F
    for r in rows:
        print("  " + r)
        if r.startswith("PASS"):
            P += 1
        elif r.startswith("FAIL"):
            F += 1


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


print("=== 74. THE THEME WEARS THE FORT ===")

# the drawing itself
svg = os.path.join(ROOT, "assets", "fort.svg")
chk("the fort is drawn as a file", os.path.exists(svg), "assets/fort.svg is missing")
if os.path.exists(svg):
    try:
        ET.parse(svg); ok = True; why = ""
    except Exception as e:
        ok = False; why = str(e)
    chk("and it is well-formed", ok, why)
    body = io.open(svg, encoding="utf-8").read()
    chk("it has the wall, the domes and the water band",
        body.count("<path") > 5 and "dome" in body and "2FA39C" in body,
        "the drawing is missing one of its parts")
    chk("it is decoration, so it is labelled for a screen reader",
        'aria-label' in body, "no accessible name")

BODY = """
  var head = document.querySelector('.sk-head');
  var cs = getComputedStyle(head);
  var bg = cs.backgroundImage || '';
  chk('the head is wearing the fort', function () {
    return /fort\\.svg/.test(bg) ? true : ('the head background is: ' + bg.slice(0, 90)); });

  chk('and it is tall enough to show it', function () {
    var h = head.getBoundingClientRect().height;
    return h >= 80 ? true : ('the head is only ' + Math.round(h) + 'px tall'); });

  chk('the words on it are light, not dark', function () {
    var b = document.querySelector('.sk-brand');
    var m = /rgb\\((\\d+), (\\d+), (\\d+)\\)/.exec(getComputedStyle(b).color) || [];
    return (m[1] > 200 && m[2] > 200) ? true : ('the title is ' + getComputedStyle(b).color); });

  chk('the page under it is the warm cream of the picture', function () {
    var c = getComputedStyle(document.body).backgroundColor;
    return /rgb\\(246, 237, 220\\)/.test(c) ? true : ('the page is ' + c); });
"""

out(lib.run(BODY, group="Alankar", lesson="alkomal", sect="", edit=False, marks={}, width=1100, height=700))

CSS = io.open(os.path.join(ROOT, "assets", "style.css"), encoding="utf-8").read()
chk("the palette is taken from the fort", all(x in CSS for x in ["#8C3B20", "#C8912F", "#2FA39C", "#7A7A2E"]),
    "one of the fort's colours is missing")
chk("the notes keep indigo, not the teal that was hard to read",
    '--alt:#1F3F8F' in CSS, "the swars went back to teal")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
