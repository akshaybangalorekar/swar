# -*- coding: utf-8 -*-
"""While a new copy is being made, the line says so.

Overwriting an offset throws away the copy cut for the old span. A new one has to be cut and
pushed before it can be heard, which takes a few seconds - and nothing said so: the line just
played the old audio until it changed.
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


MARKS = {"rg_bhairavi": {"L": {"0": {"takes": [
    {"name": "T", "t": 8, "end": 12, "at": 1}], "cur": 0}}}}
MEDIA = {"rg_bhairavi": {"hidden": [], "renamed": {}, "order": [], "added": [
    {"aid": "f_s", "id": "s", "kind": "audio", "page": "aaroh",
     "name": "s.mp3", "src": "qa/fixture_silence.mp3"}]}}

BODY = lib.MOCKGIT + """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  function chip(){ var c = q('.ln-copy'); return c ? c.textContent : ''; }
  function clipPuts() {
    return (window.__SENT || []).filter(function (x) {
      return x.method === 'PUT' && /\\/contents\\/audio\\/clips\\//.test(x.url); });
  }

  return (async function () {
    await loadB64();
    chk('the line shows its time to begin with', function () {
      var t = (q('.ln-time') || {}).textContent || '';
      return /0:08/.test(t) ? true : ('it reads: ' + t); });

    /* overwrite the start */
    var a = q('#auHolder audio:not(#auClip)');
    if (a) a.currentTime = 3;
    var clock = q('.sk-line .ln-btn.mark:not(.stopmark)');
    if (clock) clock.click();
    await wait(700);

    chk('the line says a new copy is coming', function () {
      var c = chip();
      return /(new|fresh) copy/i.test(c) ? true : ('the chip says: "' + c + '"'); });

    /* finish editing: the copy is cut now */
    var sw = q('#btnEdit');
    if (sw) { sw.checked = false; sw.dispatchEvent(new Event('change')); }
    await wait(4000);

    chk('a new copy was actually cut', function () {
      return clipPuts().length >= 1 ? true : 'no copy was cut'; });

    chk('and the line stops saying so once it is made', function () {
      var c = chip();
      return (!/making|fresh copy|new copy is cut/i.test(c)) ? true : ('it still says: "' + c + '"'); });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 68. WHILE A NEW COPY IS MADE, THE LINE SAYS SO ===")
out(lib.run(BODY, sect="aaroh", edit=True, media=MEDIA, marks=MARKS))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
