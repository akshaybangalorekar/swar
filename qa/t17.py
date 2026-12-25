# -*- coding: utf-8 -*-
"""A clip is cut once. Leaving edit mode again does not cut it again.

Cutting costs an upload and a commit per line, so a page of twenty lines used to cost forty
writes every time edit mode was switched off, whether or not anything had changed. A line
that already has its copy is skipped; changing its start or its end clears the copy, so a
line that really changed is cut again and nothing else is touched.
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


MEDIA = {"my_my2vyaz3": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_sample", "id": "sample", "kind": "audio", "page": "aaroh",
     "name": "sample.mp3", "src": "qa/fixture_silence.mp3"}]}}

# every timed line already has its own copy
MARKS_ALL_CUT = {"my_my2vyaz3": {"L": {
    "0": {"takes": [{"name": "Take 1", "t": 4, "end": 6,
                     "clip": "audio/clips/my_my2vyaz3/0.mp3", "at": 1}], "cur": 0}}}}

# one timed line with no copy yet
MARKS_NONE_CUT = {"my_my2vyaz3": {"L": {
    "0": {"takes": [{"name": "Take 1", "t": 4, "end": 6, "at": 1}], "cur": 0}}}}

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  /* watch what the app actually sends, rather than what it says: the message is
     overwritten by the push report a moment later */
  window.__URLS = [];
  var _f = window.fetch;
  window.fetch = function (u) {
    try { window.__URLS.push(String(u && u.url ? u.url : u)); } catch (e) {}
    return _f.apply(this, arguments);
  };
  function clipCalls() {
    return (window.__URLS || []).filter(function (u) { return /clips/.test(u); }).length;
  }

  return (async function () {
    var sw = q('#btnEdit');
    if (sw) { sw.checked = false; sw.dispatchEvent(new Event('change')); }
    await wait(700);
    chk('leaving edit mode cuts NOTHING again', function () {
      var n = clipCalls();
      return n === 0 ? true : (n + ' clip uploads attempted again'); });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

BODY_CONTROL = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  /* watch what the app actually sends, rather than what it says: the message is
     overwritten by the push report a moment later */
  window.__URLS = [];
  var _f = window.fetch;
  window.fetch = function (u) {
    try { window.__URLS.push(String(u && u.url ? u.url : u)); } catch (e) {}
    return _f.apply(this, arguments);
  };
  function clipCalls() {
    return (window.__URLS || []).filter(function (u) { return /clips/.test(u); }).length;
  }

  return (async function () {
    var sw = q('#btnEdit');
    if (sw) { sw.checked = false; sw.dispatchEvent(new Event('change')); }
    await wait(700);
    chk('CONTROL - a line with no copy IS cut', function () {
      var n = clipCalls();
      return n >= 1 ? true : 'no clip upload was attempted for a line that has none'; });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 38. A CLIP IS CUT ONCE ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS_ALL_CUT))
out(lib.run(BODY_CONTROL, sect="aaroh", edit=True, media=MEDIA, marks=MARKS_NONE_CUT))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
