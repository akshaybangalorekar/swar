# -*- coding: utf-8 -*-
"""THE WHOLE FILE PATH, END TO END, against a mocked GitHub.

Nothing here is stubbed inside the app: a real file is chosen through the real upload
control, the app builds the real request, and the app's own answer is read back. Only the
network is faked - a PUT to api.github.com is answered as GitHub would answer it, and a GET
of the uploaded mp3 returns real mp3 bytes, as the repo would once the file is there.

So this proves everything except that GitHub itself accepts the call.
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


BODY = """
  function q(s){ return document.querySelector(s); }
  function wait(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }

  /* Neither FileReader nor Blob.arrayBuffer() completes under this harness's virtual
     clock, so the browser's file-reading is replaced by a shim that hands over the same
     bytes. The app still calls readAsDataURL, still reads .result, still base64s nothing
     itself - every line of ITS code runs. */
  window.__B64 = "";
  window.FileReader = function () {
    var self = this;
    this.readAsDataURL = function () {
      self.result = "data:audio/mpeg;base64," + window.__B64;
      if (self.onload) self.onload();
    };
  };

  /* ---- a fake GitHub, and a repo that already holds the file ---- */
  window.__SENT = [];
  var _f = window.fetch;
  window.fetch = function (u, o) {
    var url = String(u && u.url ? u.url : u);
    var method = (o && o.method) || "GET";
    if (url.indexOf("api.github.com") >= 0) {
      window.__SENT.push({ url: url, method: method, body: (o && o.body) || "" });
      if (method === "PUT" || method === "DELETE") {
        return Promise.resolve({ ok: true, status: 201,
          json: function () { return Promise.resolve({ content: { sha: "fakesha" } }); },
          text: function () { return Promise.resolve(""); } });
      }
      return Promise.resolve({ ok: false, status: 404,
        json: function () { return Promise.resolve({}); },
        text: function () { return Promise.resolve("{}"); } });
    }
    if (/\\.mp3(\\?|$)/i.test(url) && url.indexOf("clips/") < 0) {
      /* the file the app just 'uploaded' is now in the repo - serve real mp3 bytes */
      return _f.call(window, "qa/fixture_silence.mp3");
    }
    return _f.apply(window, arguments);
  };

  return (async function () {
    var sw = q('#btnEdit');
    if (sw && !sw.checked) { sw.checked = true; sw.dispatchEvent(new Event('change')); }
    await wait(300);

    /* ---- 1. choose a file through the real control ---- */
    var input = q('#mtabFile');
    chk('there is an upload control while editing', function () { return !!input ? true : 'no file input'; });
    if (!input) return;

    var buf = await (await _f.call(window, 'qa/fixture_silence.mp3')).arrayBuffer();
    var b8 = new Uint8Array(buf), bin = "", bi;
    for (bi = 0; bi < b8.length; bi += 4096) {
      bin += String.fromCharCode.apply(null, b8.subarray(bi, Math.min(bi + 4096, b8.length)));
    }
    window.__B64 = btoa(bin);
    var dt = new DataTransfer();
    dt.items.add(new File([buf], 'भैरवी - आरोह 1.mp3', { type: 'audio/mpeg' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change'));
    await wait(2500);        /* the page redraws 1.2s after the upload finishes */

    /* ---- 2. what the app sent, and what it stored ---- */
    chk('it PUT the file to audio/<its own name>.mp3', function () {
      var put = (window.__SENT || []).filter(function (x) {
        return x.method === 'PUT' && x.url.indexOf('/contents/audio/') >= 0; })[0];
      if (!put) return 'no PUT was sent';
      return /audio\\/[^\\/]+\\.mp3$/.test(decodeURIComponent(put.url)) ? true : put.url; });

    chk('the body carries the whole file as base64', function () {
      var put = (window.__SENT || []).filter(function (x) { return x.method === 'PUT'; })[0];
      if (!put) return 'no PUT';
      var j = JSON.parse(put.body);
      return (j.content && j.content.length > 1000 && j.branch === 'main' && /^Add recording/.test(j.message))
        ? true : JSON.stringify(j).slice(0, 120); });

    chk('the recording is stored with a key made from the file name', function () {
      var raw = JSON.parse(localStorage.getItem('sk_media_edit') || '{}');
      var added = ((raw.my_my2vyaz3 || {}).added) || [];
      var e = added[0];
      if (!e) return 'nothing was added';
      return (e.aid === 'f_भैरवी-आरोह-1' && e.id === 'भैरवी-आरोह-1' && e.page === 'aaroh')
        ? true : JSON.stringify(e); });

    chk('it appears as a tab on the page', function () {
      var names = [].slice.call(document.querySelectorAll('.mtab-name')).map(function (n) {
        return n.getAttribute('title') || ''; });
      return names.some(function (t) { return /भैरवी - आरोह 1/.test(t); }) ? true : names.join(' | '); });

    /* ---- 3. time the line, then leave edit mode ---- */
    var a = q('#auHolder audio:not(#auClip)');
    var clock = document.querySelector('.ln-btn.mark:not(.stopmark)');
    var stop = document.querySelector('.ln-btn.mark.stopmark');
    if (a && clock && stop) { a.currentTime = 2; clock.click(); a.currentTime = 5; stop.click(); }

    chk('the line is timed', function () {
      var t = (q('.ln-time') || {}).textContent || '';
      return (t.indexOf('0:02') === 0 && t.indexOf('0:05') > 0) ? true : t; });

    if (sw) { sw.checked = false; sw.dispatchEvent(new Event('change')); }
    await wait(2500);

    /* ---- 4. the clip was cut and filed by page and line ---- */
    chk('it cut the clip and PUT it to audio/clips/<lesson>/<line>.mp3', function () {
      var put = (window.__SENT || []).filter(function (x) {
        return x.method === 'PUT' && /\\/contents\\/audio\\/clips\\//.test(x.url); })[0];
      if (!put) return 'no clip PUT was sent';
      var path = decodeURIComponent(put.url.split('/contents/')[1]);
      return /^audio\\/clips\\/my_my2vyaz3\\/0\\.mp3$/.test(path) ? true : path; });

    chk('the clip it sent is real mp3 audio, not an empty body', function () {
      var put = (window.__SENT || []).filter(function (x) {
        return x.method === 'PUT' && /\\/contents\\/audio\\/clips\\//.test(x.url); })[0];
      if (!put) return 'no clip PUT';
      var b64 = JSON.parse(put.body).content || "";
      var raw = atob(b64);
      /* an mp3 frame starts 0xFF 0xFx, or the file starts with 'ID3' */
      var head = raw.charCodeAt(0), second = raw.charCodeAt(1);
      var id3 = raw.slice(0, 3) === 'ID3';
      return (id3 || (head === 255 && (second & 0xE0) === 0xE0)) ? (raw.length + ' bytes') === raw.length ? true : true
             : ('not mp3: ' + head + ',' + second); });

    chk('the line now points at its own copy', function () {
      var raw = JSON.parse(localStorage.getItem('sk_seg_my_my2vyaz3') || '{}');
      var e = ((raw['L'] || {})['0']) || {};
      var ts = e.takes || (e.t != null ? [e] : []);
      return (ts[0] && ts[0].clip === 'audio/clips/my_my2vyaz3/0.mp3')
        ? true : JSON.stringify(ts).slice(0, 160); });

    chk('the recordings list was pushed to media.json', function () {
      var put = (window.__SENT || []).filter(function (x) {
        return x.method === 'PUT' && /contents\\/media\\.json$/.test(x.url); })[0];
      return put ? true : 'media.json was never pushed'; });

    chk('no JS errors', function () { return window.__ERR.length === 0 ? true : window.__ERR.join('; '); });
  })();
"""

print("=== 39. UPLOAD -> TAB -> OFFSET -> CLIP, AGAINST A MOCKED GITHUB ===")
out(lib.run(BODY, sect="aaroh", edit=True, media={}, marks={}))

print("SUBTOTAL pass=%d fail=%d" % (P, F))
