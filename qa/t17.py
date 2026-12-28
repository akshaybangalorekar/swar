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
    /* THE RULE (v8.151.13): a copy is cut when its offset is set, and at no other time.
       A timed line with no copy, opened in view mode and left alone, is not cut. */
    var sw = q('#btnEdit');
    if (sw) { sw.checked = false; sw.dispatchEvent(new Event('change')); }
    await wait(1400);
    chk('CONTROL - opening a page in view mode cuts nothing', function () {
      var n = clipCalls();
      return n === 0 ? true : (n + ' clip uploads on a page nobody touched'); });

    /* now set the offset: the clock, then the stop - and the cut starts by itself */
    if (sw) { sw.checked = true; sw.dispatchEvent(new Event('change')); }
    await wait(500);
    var a = q('#auHolder audio:not(#auClip)');
    var cl = q('.ln-btn.mark'), st = q('.ln-btn.mark.stopmark');
    if (a) a.currentTime = 4;
    if (cl) cl.click();
    await wait(300);
    if (a) a.currentTime = 6;
    if (st) st.click();
    await wait(2500);
    chk('CONTROL - setting an offset cuts its copy', function () {
      var n = clipCalls();
      return n >= 1 ? true : 'no clip upload after the offset was set';
    });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

# ---------- a clip that could not be cut says WHY ----------
# A failed cut says ONE thing, in one shape, and only for the line just timed:
# "No copy for this line - <why>". A refused upload, a start past the end of the recording
# and a file that is not an mp3 are three different things.
BODY_REFUSED = lib.MOCKGIT + """
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  return (async function () {
    await loadB64();
    window.__FAIL = ['clips'];               /* the repo refuses the clip file */
    var au = document.querySelector('#auHolder audio:not(#auClip)');
    var cl = document.querySelector('.ln-btn.mark');
    var st = document.querySelector('.ln-btn.mark.stopmark');
    if (!cl || !st) { chk('controls', function(){ return 'no clock or stop on the line'; }); return; }
    if (au) au.currentTime = 4;
    cl.click();
    await wait(300);
    if (au) au.currentTime = 9;
    st.click();
    await wait(2000);
    chk('a refused clip upload says so, in words', function () {
      var m = (document.querySelector('#mkMsg') || {}).textContent || '';
      if (!/No copy for this line/.test(m)) return 'message: ' + (m || '(none)');
      if (!/token cannot write/.test(m)) return 'the reason is not named: ' + m;
      /* the bare HTTP number is gone - it says what the answer means instead */
      return /HTTP|\b403\b/.test(m) ? ('a raw status is still printed: ' + m) : true; });
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 38. A CLIP IS CUT ONCE ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS_ALL_CUT))
out(lib.run(BODY_CONTROL, sect="aaroh", edit=True, media=MEDIA, marks=MARKS_NONE_CUT))
out(lib.run(BODY_REFUSED, sect="aaroh", edit=True, media=MEDIA, marks=MARKS_NONE_CUT))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
