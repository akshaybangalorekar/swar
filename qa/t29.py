# -*- coding: utf-8 -*-
"""Several files in one go, in the order they were picked.

The picker takes many files and uploads them one after another - a parallel batch would make
the progress message meaningless and trips GitHub's rate limit.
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
  function pick(names) {
    var input = q('#mtabFile');
    var dt = new DataTransfer();
    names.forEach(function (n) { dt.items.add(new File([new Uint8Array([1])], n, { type: 'audio/mpeg' })); });
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
  }

  return (async function () {
    await loadB64();
    chk('the picker accepts more than one file', function () {
      return q('#mtabFile').multiple ? true : 'it only takes one'; });

    pick(['first.mp3', 'second.mp3', 'third.mp3']);
    await wait(4000);

    var sent = puts();
    chk('all three were uploaded', function () {
      return sent.length === 3 ? true : ('uploads: ' + sent.length); });

    chk('in the order they were picked', function () {
      var names = sent.map(function (x) { return decodeURIComponent(x.url.split('/contents/audio/')[1]); });
      return (names.join(',') === 'first.mp3,second.mp3,third.mp3') ? true : names.join(','); });

    chk('each landed on its own path', function () {
      var names = sent.map(function (x) { return x.url; });
      return new Set(names).size === 3 ? true : 'two uploads shared a path'; });

    chk('all three are tabs on the page', function () {
      var tabs = [].slice.call(document.querySelectorAll('.sk-mtab')).map(function (b) { return b.textContent; });
      var want = ['first', 'second', 'third'];
      var got = want.filter(function (w) { return tabs.some(function (t) { return t.indexOf(w) >= 0; }); });
      return got.length === 3 ? true : ('tabs: ' + tabs.join(' | ')); });

    /* a recording was already selected on this page, so the app keeps you where you were
       instead of yanking the player onto a file you did not ask to hear */
    chk('it does not move you off the recording you were on', function () {
      var on = document.querySelector('.sk-mtab.on');
      var t = on ? on.textContent : '';
      return !/first|second|third/.test(t) ? true : ('it jumped to: ' + t); });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

BODY_ONE_FAILS = lib.MOCKGIT + """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function puts() {
    return (window.__SENT || []).filter(function (x) {
      return x.method === 'PUT' && /\\/contents\\/audio\\//.test(x.url); });
  }

  return (async function () {
    await loadB64();
    window.__FAIL = ['second.mp3'];
    var input = q('#mtabFile');
    var dt = new DataTransfer();
    ['first.mp3', 'second.mp3', 'third.mp3'].forEach(function (n) {
      dt.items.add(new File([new Uint8Array([1])], n, { type: 'audio/mpeg' })); });
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
    await wait(5000);

    var sent = puts();
    var names = sent.map(function (x) { return decodeURIComponent(x.url.split('/contents/audio/')[1]); });
    chk('a failure does not stop the rest', function () {
      return (names.indexOf('first.mp3') >= 0 && names.indexOf('third.mp3') >= 0) ? true : names.join(','); });

    chk('the other two are tabs on the page', function () {
      var tabs = [].slice.call(document.querySelectorAll('.sk-mtab')).map(function (b) { return b.textContent; });
      return (tabs.some(function (t) { return /first/.test(t); }) &&
              tabs.some(function (t) { return /third/.test(t); })) ? true : ('tabs: ' + tabs.join(' | ')); });

    chk('the one that failed is not on the page', function () {
      var tabs = [].slice.call(document.querySelectorAll('.sk-mtab')).map(function (b) { return b.textContent; });
      return !tabs.some(function (t) { return /second/.test(t); }) ? true : 'it is there anyway'; });

    chk('the message names how many got through', function () {
      var m = (q('#mtabNote') || {}).textContent || '';
      return /2 of 3/.test(m) ? true : ('it says: ' + m); });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 50. SEVERAL FILES AT ONCE, IN ORDER ===")
out(lib.run(BODY, sect="aaroh", edit=True, media={}, marks={}))
print("=== 51. ONE OF SEVERAL FAILS, THE REST STILL LAND ===")
out(lib.run(BODY_ONE_FAILS, sect="aaroh", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
