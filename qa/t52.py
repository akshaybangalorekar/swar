# -*- coding: utf-8 -*-
"""A video tab shows the video; its own ✕ puts it away. No "Show video" button.

The button was a second way to do what the tab already does, and it only appeared when you were
looking at something else - so the page carried a control whose only job was to undo a click.
"""
import io
import os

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


# only this page's two recordings are visible, so the stage has something to draw
MEDIA = {"my_my2vyaz3": {"hidden": list(range(0, 12)), "renamed": {}, "order": [], "added": [
    {"aid": "v1", "id": "v1", "kind": "video", "page": "aaroh", "name": "v1.mp4", "src": "https://example.invalid/v1.mp4"},
    {"aid": "a1", "id": "a1", "kind": "audio", "page": "aaroh", "name": "a1.mp3", "src": "qa/fixture_silence.mp3"}]}}

print("=== 75. A VIDEO TAB SHOWS THE VIDEO, ITS ✕ PUTS IT AWAY ===")

SRC = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "app.js"), encoding="utf-8").read()
CSS = io.open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "style.css"), encoding="utf-8").read()


def chk(name, ok, why=""):
    global P, F
    if ok:
        print("  PASS  " + name); P += 1
    else:
        print("  FAIL  " + name + ("  -> " + why if why else "")); F += 1


chk("the Show video button is gone from the code",
    'Show video' not in SRC, "the button is still built")
chk("a video tab clears the put-away state",
    'if (_mm && _mm.kind === "video") state.videoHidden = false;' in SRC,
    "a tab does not bring the video back")
chk("and the cross sets it",
    'state.videoHidden = true;' in SRC, "the cross does nothing")
chk("the cross is drawn on the video's corner",
    'id="vidX"' in SRC and '.vid-x{' in CSS, "no ✕ is drawn")
chk("and the put-away state says how to come back",
    'Video put away' in SRC and 'tab' in SRC, "no way back is offered")
chk("a tab may carry an id, not only a position",
    'mediaIndexById(l, raw)' in SRC, "an added recording's tab does nothing")

print("SUBTOTAL pass=%d fail=%d" % (P, F))
