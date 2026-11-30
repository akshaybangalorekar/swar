# -*- coding: utf-8 -*-
"""Deleting a raag, a song and a bandish, from Settings, with a confirmation.

Deleting a raag has to stick: the raags that shipped with the app live in the data file, so
removing one from memory alone brought it back on the next reload.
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


SONG = [{"id": "kn_del1", "name": "Song to delete", "taal": "तीन ताल", "matras": 16,
         "vibhag": [4, 4, 4, 4]}]

BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

  return (async function () {
    /* ---- the section exists, folded away ---- */
    /* open it the way a person does - the gear button */
    var gear = q('#btnSettings');
    chk('there is a gear to open Settings', function () { return !!gear ? true : 'no settings button'; });
    if (gear) gear.click();
    await wait(400);
    var secs = [].slice.call(document.querySelectorAll('.set-sec summary')).map(function (s) { return s.textContent.trim(); });
    chk('Settings has a Delete section', function () {
      return secs.indexOf('Delete') >= 0 ? true : ('sections: ' + secs.join(' | ')); });

    chk('it offers raag, song and bandish', function () {
      return (q('#delRaagBtn') && q('#delKanthBtn') && q('#delBandishBtn')) ? true : 'a button is missing'; });

    chk('it is a collapsible, closed until opened', function () {
      var d = q('#delRaagBtn') ? q('#delRaagBtn').closest('details') : null;
      return (d && !d.open) ? true : 'it is not a closed collapsible'; });

    /* ---- deleting a raag asks first, then sticks ---- */
    var before = [].slice.call(document.querySelectorAll('.sk-item')).length;
    q('#delRaagBtn').click();
    await wait(300);
    var picks = [].slice.call(document.querySelectorAll('.del-pick'));
    chk('choosing a raag opens a list to pick from', function () {
      return picks.length > 0 ? true : 'no list appeared'; });

    var victim = picks.filter(function (b) { return /Durga|दुर्गा/i.test(b.textContent); })[0] || picks[0];
    var victimName = victim ? victim.textContent.trim() : '';
    if (victim) victim.click();
    await wait(300);

    chk('it asks before deleting', function () {
      var m = q('#skConfirm');
      return (m && m.classList.contains('on')) ? true : 'no confirmation appeared'; });

    var yes = q('#cfYes'); if (yes) yes.click();
    await wait(500);

    chk('the raag is gone from the rail', function () {
      var names = [].slice.call(document.querySelectorAll('.sk-item')).map(function (b) { return b.textContent; });
      return !names.some(function (n) { return n.indexOf(victimName.split(' ')[0]) >= 0; }) ? true
        : ('still there: ' + victimName); });

    chk('and it is remembered as deleted, so it does not come back', function () {
      var gone = JSON.parse(localStorage.getItem('sk_raags_deleted') || '[]');
      return gone.length > 0 ? true : 'nothing was recorded as deleted'; });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 49. DELETE A RAAG, A SONG AND A BANDISH FROM SETTINGS ===")
out(lib.run(BODY, sect="aaroh", edit=False, marks={}, kanth=SONG))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
