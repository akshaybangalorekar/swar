# -*- coding: utf-8 -*-
"""The two rules the owner asked for, checked against the real app.

  1. A recording shows on the page it is attached to, and on no other page.
  2. An offset never moves: not when another recording is inserted in front of it,
     not when it is reordered, not when the timed recording is deleted.

Both are proved by seeding media and marks, then reading what the page renders.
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


# Two recordings attached to the same raag, each to a different page. The first is attached
# to मुक्त आलाप although its NAME says nothing of the sort - that is the point: the page comes
# from the attachment, not from the file name.
MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "aMUKT1", "id": "idMUKT1", "kind": "audio", "page": "mukt",
     "name": "a recording with no helpful name.mp3"},
    {"aid": "aAAROH1", "id": "idAAROH1", "kind": "audio", "page": "aaroh",
     "name": "another one, named nothing in particular.mp3"}]}}

MARKS = {"rg_bhairavi": {
    "aMUKT1": {"3": {"takes": [{"name": "Take 1", "t": 42.5, "at": 1}], "cur": 0}},
    "aAAROH1": {"0": {"takes": [{"name": "Take 1", "t": 7.25, "at": 1}], "cur": 0}}}}

HEAD = """
  function tabsText(){ return $$('.sk-mtab').map(function(b){return b.textContent.trim();}).join(' | '); }
  function timesText(){ expandAll(); return $$('.ln-time').map(function(e){return e.textContent;}).join(' | '); }
"""

BODY_ON_MUKT = HEAD + """
  chk('the mukt recording is offered on the mukt page', function () {
    return tabsText().indexOf('no helpful name') >= 0 ? true : tabsText(); });
  chk('the aaroh recording is NOT offered on the mukt page', function () {
    return tabsText().indexOf('named nothing') < 0 ? true : tabsText(); });
  chk('the mukt offset is shown', function () {
    return timesText().indexOf('0:42') >= 0 ? true : timesText(); });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

BODY_ON_AAROH = HEAD + """
  chk('the aaroh recording is offered on the aaroh page', function () {
    return tabsText().indexOf('named nothing') >= 0 ? true : tabsText(); });
  chk('the mukt recording is NOT offered on the aaroh page', function () {
    return tabsText().indexOf('no helpful name') < 0 ? true : tabsText(); });
  chk('the aaroh offset is shown', function () {
    return timesText().indexOf('0:07') >= 0 ? true : timesText(); });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

# A third recording inserted in front of the timed one. Keyed by position this moves every
# offset; keyed by the attachment it must not move at all.
MEDIA_SHIFTED = {"rg_bhairavi": {"hidden": [], "renamed": {},
  "order": ["aNEW", "aAAROH1", "aMUKT1"], "added": [
    {"aid": "aNEW", "id": "idNEW", "kind": "audio", "page": "mukt",
     "name": "inserted in front.mp3"},
    {"aid": "aMUKT1", "id": "idMUKT1", "kind": "audio", "page": "mukt",
     "name": "a recording with no helpful name.mp3"},
    {"aid": "aAAROH1", "id": "idAAROH1", "kind": "audio", "page": "aaroh",
     "name": "another one, named nothing in particular.mp3"}]}}

BODY_AFTER_INSERT = HEAD + """
  chk('after a recording is inserted in front, the offset has not moved', function () {
    return timesText().indexOf('0:42') >= 0 ? true : timesText(); });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

# The timed attachment is deleted. Under the owner's model the LINE owns its offset, so the
# time must STAY on the line - it must simply never jump onto a different recording. The
# check below was written for the older rule, where a deleted recording took its time away;
# that is now the wrong behaviour, and the offset surviving is the point.
MEDIA_DELETED = {"rg_bhairavi": {"hidden": ["aMUKT1"], "renamed": {}, "order": [], "added": [
    {"aid": "aMUKT1", "id": "idMUKT1", "kind": "audio", "page": "mukt",
     "name": "a recording with no helpful name.mp3"},
    {"aid": "aOTHER", "id": "idOTHER", "kind": "audio", "page": "mukt",
     "name": "a different recording entirely.mp3"}]}}

BODY_AFTER_DELETE = HEAD + """
  chk('after the timed recording is deleted, the line KEEPS its offset', function () {
    return timesText().indexOf('0:42') >= 0 ? true : ('the time is gone: ' + timesText()); });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 24. A RECORDING SHOWS ONLY ON THE PAGE IT IS ATTACHED TO ===")
out(lib.run(BODY_ON_MUKT, sect="mukt", marks=MARKS, media=MEDIA))
out(lib.run(BODY_ON_AAROH, sect="aaroh", marks=MARKS, media=MEDIA))

print("=== 25. AN OFFSET NEVER MOVES ===")
out(lib.run(BODY_AFTER_INSERT, sect="mukt", marks=MARKS, media=MEDIA_SHIFTED))
out(lib.run(BODY_AFTER_DELETE, sect="mukt", marks=MARKS, media=MEDIA_DELETED))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
