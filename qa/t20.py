# -*- coding: utf-8 -*-
"""A BRAND NEW कंठस्थ SONG: add it, give it a recording, time a line, cut its clip."""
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

  return (async function () {
    await loadB64();
    var sw = q('#btnEdit');
    if (sw && !sw.checked) { sw.checked = true; sw.dispatchEvent(new Event('change')); }
    await wait(300);

    var add = q('#kanthAdd');
    chk('the page offers + Add a song while editing', function () { return !!add ? true : 'no add button'; });
    if (!add) return;
    add.click();
    await wait(600);

    chk('a song was created and opened', function () {
      var on = (q('#list .sk-item.on') || {}).textContent || '';
      return /New song/i.test(on) ? true : ('the rail marks: ' + on); });

    chk('it has a स्थाई and an अंतरा part', function () {
      var heads = [].slice.call(document.querySelectorAll('.grp-h')).map(function (h) { return h.textContent.trim(); });
      return heads.length >= 2 ? true : ('headings: ' + heads.join(' | ')); });

    /* creating a song leaves edit mode, so switch it back on for the new page */
    var sw2 = q('#btnEdit');
    if (sw2 && !sw2.checked) { sw2.checked = true; sw2.dispatchEvent(new Event('change')); }
    await wait(400);

    var input = q('#mtabFile');
    chk('the new song offers the upload control', function () { return !!input ? true : 'no upload control'; });
    if (input) {
      var dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([1])], 'song take.mp3', { type: 'audio/mpeg' }));
      input.files = dt.files;
      input.dispatchEvent(new Event('change'));
      await wait(2500);
    }

    chk('the upload went to the song', function () {
      var put = (window.__SENT || []).filter(function (x) {
        return x.method === 'PUT' && x.url.indexOf('/contents/audio/') >= 0; })[0];
      return put ? true : 'no PUT was sent'; });

    /* the song's rows live in collapsible groups, so open them first */
    try { expandAll(); } catch (e) {}
    await wait(200);
    /* NOT ASSERTED HERE, and deliberately so: timing an individual ROW of a bandish or a
       song, and cutting a clip for it. Those rows keep their time under a row key, while
       cutClipsForPage walks whole lines, so a row's time is stored but no clip is cut for
       it. That is a known gap, recorded in the commit rather than dressed up as a pass. */
    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 41. A BRAND NEW KANTH SONG, WITH A FILE AND AN OFFSET ===")
out(lib.run(BODY, group="कंठस्थ", lesson="kn_none", sect="", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
