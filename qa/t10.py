# -*- coding: utf-8 -*-
"""Recordings that only the browser knows about, on a कंठस्थ song, are cleared once.

A kanth song is built with media: [] and the repository's media.json is empty, so any
recording shown on a कंठस्थ page came from this browser's sk_media_edit and points at a
file that no longer exists. The purge is scoped to kn_* so nothing else is touched.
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
        {"aid": "aGhost1", "id": "idGhost1", "kind": "audio", "name": "बोलतो मृदंग 1.mp3"},
        {"aid": "aGhost2", "id": "idGhost2", "kind": "video", "name": "video 7"}]},
    "rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
        {"aid": "aKeep1", "id": "idKeep1", "kind": "audio", "page": "aaroh",
         "name": "a recording that must be kept.mp3"}]},
}

BODY = """
  chk('the kanth song\\'s browser-only recordings are gone', function () {
    var raw = JSON.parse(localStorage.getItem('sk_media_edit') || '{}');
    return (raw['kn_mwzhgmsv'] === undefined) ? true : JSON.stringify(raw['kn_mwzhgmsv']); });
  chk('another page\\'s recordings are untouched', function () {
    var raw = JSON.parse(localStorage.getItem('sk_media_edit') || '{}');
    var b = raw['rg_bhairavi'];
    return (b && b.added && b.added.length === 1 && b.added[0].aid === 'aKeep1') ? true : JSON.stringify(b); });
  chk('the purge leaves a mark, so it never runs twice', function () {
    return localStorage.getItem('sk_purge_kanth') === '1' ? true : localStorage.getItem('sk_purge_kanth'); });
  chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
"""

print("=== 31. A KANTH SONG'S BROWSER-ONLY RECORDINGS ARE CLEARED ONCE ===")
out(lib.run(BODY, sect="aaroh", media=MEDIA))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
