# -*- coding: utf-8 -*-
"""Recordings that only the browser knows about are cleared once, on every page.

The repository holds no recordings at all - media.json is {}, data.js carries no media and
audio/ has no files - so every recording the app can still show came from this browser's
sk_media_edit and points at a file that no longer exists. The purge empties the added lists
once, and leaves renames, order and hidden flags alone.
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


MEDIA = {
    "kn_mwzhgmsv": {"hidden": [], "renamed": {}, "order": [], "added": [
        {"aid": "aGhost1", "id": "idGhost1", "kind": "audio", "name": "bolto mrudung 1.mp3"},
        {"aid": "aGhost2", "id": "idGhost2", "kind": "video", "name": "video 7"}]},
    "rg_bhairavi": {"hidden": [], "renamed": {"aKeep1": "a renamed recording"},
                    "order": ["aKeep1"], "added": [
        {"aid": "aKeep1", "id": "idKeep1", "kind": "audio", "page": "mukt",
         "name": "the mukt aalap recording.mp3"}]},
}

BODY = """
  function mediaEdit(){ return JSON.parse(localStorage.getItem('sk_media_edit') || '{}'); }

  chk('the kanth song has no browser-only recordings left', function () {
    var b = mediaEdit()['kn_mwzhgmsv'];
    return (!b || !b.added || b.added.length === 0) ? true : JSON.stringify(b.added); });

  chk('the raag page\\'s browser-only recording is gone too', function () {
    var b = mediaEdit()['rg_bhairavi'];
    return (!b || !b.added || b.added.length === 0) ? true : JSON.stringify(b.added); });

  chk('your rename survives the purge', function () {
    var b = mediaEdit()['rg_bhairavi'];
    return (b && b.renamed && b.renamed['aKeep1'] === 'a renamed recording') ? true : JSON.stringify(b); });

  chk('your saved order survives the purge', function () {
    var b = mediaEdit()['rg_bhairavi'];
    return (b && b.order && b.order.length === 1 && b.order[0] === 'aKeep1') ? true : JSON.stringify(b); });

  chk('the purge leaves a mark, so it never runs twice', function () {
    return localStorage.getItem('sk_purge_ghost') === '1' ? true : localStorage.getItem('sk_purge_ghost'); });

  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 31. BROWSER-ONLY RECORDINGS ARE CLEARED ONCE, ON EVERY PAGE ===")
out(lib.run(BODY, sect="aaroh", media=MEDIA, purged=False))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
