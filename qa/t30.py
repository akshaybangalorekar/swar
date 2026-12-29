# -*- coding: utf-8 -*-
"""A name already in the repo: keep both, replace, or cancel.

The app used to add "-2" on its own. That is fine until you meant to replace a bad take, so
it asks now - and it uploads nothing until you answer.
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


def body(choice, extra, expect_ask=True):
    js = lib.MOCKGIT + """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function puts() {
    return (window.__SENT || []).filter(function (x) {
      return x.method === 'PUT' && /\\/contents\\/audio\\//.test(x.url); });
  }
  function paths() {
    return puts().map(function (x) { return decodeURIComponent(x.url.split('/contents/audio/')[1]); });
  }
  function tabs() {
    return [].slice.call(document.querySelectorAll('.sk-mtab')).map(function (b) { return b.textContent; }).join(' | ');
  }

  return (async function () {
    await loadB64();
    window.__TAKEN = ['first.mp3'];
    var input = q('#mtabFile');
    var dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([1])], 'first.mp3', { type: 'audio/mpeg' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
    await wait(1200);

ASK

EXTRA

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""
    if expect_ask:
        ask = ("chk('it asks instead of deciding for me', function () {"
               " return q('#clashBoth') ? true : 'no prompt appeared'; });"
               "chk('and nothing is on the page before I answer', function () {"
               " return !/first/.test(tabs()) ? true : ('tabs: ' + tabs()); });"
               "var btn = q('#" + choice + "');"
               "if (btn) btn.click();"
               "await wait(2000);")
    else:
        ask = ("chk('a file on no page is replaced without a question', function () {"
               " return !q('#clashBoth') ? true : 'it asked about an orphan file'; });"
               "chk('and the recording is on the page', function () {"
               " return /first/.test(tabs()) ? true : ('tabs: ' + tabs()); });")
    return js.replace("EXTRA", extra).replace("ASK", ask)



KEEP_BOTH = """
    chk('keep both uploads it under a second name', function () {
      return paths().some(function (p) { return /^first-2/.test(p); }) ? true : ('paths: ' + paths().join(',')); });
    chk('and both are on the page', function () {
      return /first/.test(tabs()) ? true : ('tabs: ' + tabs()); });
"""

REPLACE = """
    chk('replace uploads to the same path', function () {
      return paths().indexOf('first.mp3') >= 0 ? true : ('paths: ' + paths().join(',')); });
    chk('and it sends the old file\\u2019s sha, which is what makes it a replace', function () {
      var withSha = puts().filter(function (x) { return /"sha"\\s*:/.test(x.body || ''); });
      return withSha.length >= 1 ? true : 'no upload carried a sha'; });
"""

CANCEL = """
    chk('cancel uploads nothing more', function () {
      return paths().length <= 1 ? true : ('it uploaded: ' + paths().join(',')); });
    chk('and nothing is added to the page', function () {
      return !/first/.test(tabs()) ? true : ('tabs: ' + tabs()); });
"""

# THE FILE IS ON ANOTHER PAGE, so the app has to ask (v8.151.71: a file that NO page lists is
# replaced quietly instead - that is the last case below).
ON_OTHER = {"alkomal": {"hidden": [], "added": [
    {"kind": "audio", "id": "first.mp3", "aid": "f_first.mp3", "name": "first.mp3", "page": ""}]}}

print("=== 53. A NAME ALREADY IN THE REPO ===")
out(lib.run(body("clashBoth", KEEP_BOTH), sect="aaroh", edit=True, media=ON_OTHER, marks={}))
print("--- replace ---")
out(lib.run(body("clashReplace", REPLACE), sect="aaroh", edit=True, media=ON_OTHER, marks={}))
print("--- cancel ---")
out(lib.run(body("clashCancel", CANCEL), sect="aaroh", edit=True, media=ON_OTHER, marks={}))
print("--- a file on no page ---")
out(lib.run(body("clashBoth", "", expect_ask=False), sect="aaroh", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
