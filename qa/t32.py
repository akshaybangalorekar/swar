# -*- coding: utf-8 -*-
"""Code-shape guards for things the page cannot show.

The player's -5/+5 were "fixed" in v7.90 and the fix was not in the file: the commit said
seekTo/seekWhenReady, the code still assigned currentTime once, and t26 passed anyway
because the test file is fully loaded and an assignment works on a loaded file. These
checks read the source, so a change that quietly does not land is caught.
"""
import io
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = io.open(os.path.join(ROOT, "assets", "app.js"), encoding="utf-8").read()

P = 0
F = 0


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name)
        P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else ""))
        F += 1


print("=== 55. CODE SHAPE: THE THINGS A PAGE CANNOT SHOW ===")

chk("the player's back button seeks through seekWhenReady",
    'seekTo(au, t); seekWhenReady(au, t); upd();' in SRC,
    "the handler assigns currentTime directly again")

chk("the player's back button is not a bare currentTime assignment",
    'au.currentTime = Math.max(0, au.currentTime - 5)' not in SRC,
    "the old one-shot assignment is back")

chk("the transport buttons carry icons, not -5 / +5 text",
    ">\u22125</button>" not in SRC and ">+5</button>" not in SRC,
    "a text transport button is back")

chk("every stop sign uses the icon set",
    'innerHTML = "\u25a0"' not in SRC,
    "a stop sign is drawn as a black square again")

chk("the theme list is the two bandhani themes plus Light and Dark",
    'var THEMES = ["gwalior", "sage", "light", "dark"];' in SRC,
    "the theme list changed")

chk("Gwalior is the default theme",
    'var t = "gwalior";' in SRC and 'sk_theme") || "gwalior"' in SRC,
    "the default theme is not Gwalior")

CSS = io.open(os.path.join(ROOT, "assets", "style.css"), encoding="utf-8").read()
chk("both bandhani palettes exist in the stylesheet",
    'html[data-theme="gwalior"]' in CSS and 'html[data-theme="sage"]' in CSS,
    "a theme block is missing")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
