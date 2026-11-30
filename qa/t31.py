# -*- coding: utf-8 -*-
"""A file that does not reach the repo says so, and retries by itself.

It is not left on the page pretending to be a recording - a tab that looks uploaded but is
not is worse than no tab. It is retried while the page stays open, and nothing is stored on
the device, because the original file is still where it was picked from.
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


BODY = lib.MOCKGIT + """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function puts() {
    return (window.__SENT || []).filter(function (x) {
      return x.method === 'PUT' && /\\/contents\\/audio\\//.test(x.url); });
  }
  function tabs() {
    return [].slice.call(document.querySelectorAll('.sk-mtab')).map(function (b) { return b.textContent; }).join(' | ');
  }
  function msg() { return (((q('#mtabNote') || q('#mkMsg')) || {}).textContent || ''); }

  return (async function () {
    await loadB64();
    chk('there is no token', function () { return !localStorage.getItem('sk_gh_token') ? true : 'a token is set'; });

    var input = q('#mtabFile');
    var dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array([1])], 'lost.mp3', { type: 'audio/mpeg' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
    await wait(1500);

    chk('nothing was uploaded', function () {
      return puts().length === 0 ? true : ('it uploaded ' + puts().length); });

    chk('no tab is left pretending it uploaded', function () {
      return !/lost/.test(tabs()) ? true : ('tabs: ' + tabs()); });

    chk('it says plainly that the file did not reach the repo', function () {
      var m = msg();
      return /did not reach the repo/i.test(m) ? true : ('it said: "' + m + '"'); });

    chk('and it says what happens next', function () {
      var m = msg();
      return /try again|pick the file again/i.test(m) ? true : ('it said: "' + m + '"'); });

    /* the token arrives: the file must go up on its own, with no second pick */
    var gear = q('#btnSettings'); if (gear) gear.click();
    await wait(300);
    var ti = q('#setToken'), sv = q('#setSave');
    if (ti && sv) { ti.value = 'ghp_test_token'; sv.click(); }
    await wait(2500);

    chk('once a token is saved, it uploads by itself', function () {
      return puts().length >= 1 ? true : 'it did not retry'; });

    chk('and only then does it become a tab', function () {
      return /lost/.test(tabs()) ? true : ('tabs: ' + tabs()); });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 54. A FILE THAT DOES NOT REACH THE REPO SAYS SO AND RETRIES ===")
out(lib.run(BODY, sect="aaroh", edit=True, media={}, marks={}, token=False))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
