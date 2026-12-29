# -*- coding: utf-8 -*-
import io, json, subprocess, re, html as H, os, sys

# The suite must test THE TREE IT LIVES IN. It used to point at a copy in another
# directory, so a test could be fixed here and the stale one committed - which is exactly
# what happened to qa/t7.py. Everything below is resolved from this file's own location.
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'index.html')
# The app ships with no recordings - the owner reset it. The regression suite still needs
# the real ones to test against, so it puts them back from this fixture before app.js boots.
FIXTURE = json.load(open(os.path.join(ROOT, 'qa', 'fixture_media.json'), encoding='utf-8'))
SEED = ('<script>try{localStorage.clear();'
        + 'localStorage.setItem("sk_can_edit","%s");'
        'localStorage.setItem("sk_edit_page", "%s");'
        'localStorage.setItem("sk_seen","1");localStorage.setItem("sk_schema","%s");'
        'localStorage.setItem("sk_purge_ghost", "%s");'
        'localStorage.setItem("sk_group","%s");'
        'localStorage.setItem("sk_lesson","%s");'
        'localStorage.setItem("sk_sect","%s");'
        'localStorage.setItem("sk_last_push", String(Date.now()));'
        'localStorage.setItem("sk_shared_marks", %s);'
        'localStorage.setItem("sk_shared_at","1");'
        'localStorage.setItem("sk_edits", %s);'
        'localStorage.setItem("sk_manch", %s);'
        'localStorage.setItem("sk_media_edit", %s);'
        'localStorage.setItem("sk_kanth", %s);'
        'localStorage.setItem("sk_raags", %s);'
        'localStorage.removeItem("sk_theme");'
        # a test page is a RETURNING session, not a fresh open - so it must not be forced
        # onto the daily page
        'try{sessionStorage.setItem("sk_session","1");}catch(e){}'
        'window.__ERR=[];'
        'window.onerror=function(m,s2,l){window.__ERR.push(m+" @"+l);};'
        '}catch(e){}</script>\n')

HELPERS = r"""
<script>
window.__R = [];
function chk(name, fn){
  try { var v = fn(); window.__R.push((v === true || v === undefined) ? ('PASS  ' + name)
        : ('FAIL  ' + name + '  -> ' + v)); }
  catch (e) { window.__R.push('FAIL  ' + name + '  -> threw: ' + (e && e.message)); }
}
function $(s){ return document.querySelector(s); }
function $$(s){ return [].slice.call(document.querySelectorAll(s)); }
function txt(s){ var e=$(s); return e? e.textContent.trim() : ''; }
function has(s){ return !!$(s); }
function n(s){ return $$(s).length; }
function tabs(){ return $$('.sk-tab').map(function(b){return b.textContent.trim();}); }
function tabTo(name){ var b=$$('.sk-tab').filter(function(x){return x.textContent.trim()===name;})[0]; if(b) b.click(); return !!b; }
/* OPEN every group that is shut, and leave open ones alone. It used to click every heading,
   which TOGGLES - so once the app began opening \u0932\u092f\u0915\u093e\u0930\u0940 by default, expandAll() closed it and
   the rows it was meant to reveal disappeared. The app marks an open heading with .open. */
function expandAll(){
  $$('.grp-h').forEach(function(h){ if(!h.classList.contains('open')){ try{h.click();}catch(e){} } });
  $$('summary').forEach(function(h){ try{ if(h.parentElement && h.parentElement.tagName==='DETAILS' && !h.parentElement.open) h.click(); }catch(e){} });
}
function done(){ document.body.setAttribute('data-qa', JSON.stringify(window.__R)); }
</script>
"""


# A mocked GitHub, so the whole file path can run offline: a PUT to api.github.com is
# answered as GitHub answers it, a GET of an mp3 returns real mp3 bytes, and the browser's
# file reading is replaced because FileReader and Blob.arrayBuffer never complete under
# this harness's virtual clock. The app's own code all still runs.
MOCKGIT = r"""
  window.__SENT = [];
  window.__B64 = "";
  window.__FAIL = [];            // names whose PUT should fail, for the failure tests
  window.__TAKEN = [];           // names already in the repo, for the clash tests
  window.FileReader = function () {
    var self = this;
    this.readAsDataURL = function () {
      self.result = "data:audio/mpeg;base64," + window.__B64;
      if (self.onload) self.onload();
    };
  };
  var _f = window.fetch;
  window.fetch = function (u, o) {
    var url = String(u && u.url ? u.url : u), method = (o && o.method) || "GET";
    if (url.indexOf("api.github.com") >= 0) {
      window.__SENT.push({ url: url, method: method, body: (o && o.body) || "" });
      var failing = (window.__FAIL || []).some(function (n) { return url.indexOf(encodeURIComponent(n)) >= 0 || url.indexOf(n) >= 0; });
      if (failing) {
        return Promise.resolve({ ok: false, status: 403,
          json: function () { return Promise.resolve({ message: "the GitHub token cannot write to this repo" }); },
          text: function () { return Promise.resolve('{"message":"the GitHub token cannot write to this repo"}'); } });
      }
      /* a folder listing: the Settings panel reads audio/ folder by folder */
      var dir = /\/contents\/(audio(?:\/[^?]*)?)$/.exec(url);
      /* A FILE IS NOT A FOLDER: only audio/ and audio/clips list; audio/<name> must answer with
         the file's sha, which is what a replace sends (v8.151.71: an orphan file is replaced). */
      if (method === "GET" && dir && (dir[1] === "audio" || dir[1] === "audio/clips")) {
        var d = dir[1];
        var listing = (d === "audio")
          ? [{ type: "file", name: "\u092c\u094b\u0932\u0924\u094b-\u092e\u0943\u0926\u0902\u0917-1.mp3",
               path: "audio/\u092c\u094b\u0932\u0924\u094b-\u092e\u0943\u0926\u0902\u0917-1.mp3", size: 1445888 },
             { type: "file", name: "orphan-one.mp3", path: "audio/orphan-one.mp3", size: 18324 },
             { type: "dir", name: "clips", path: "audio/clips" }]
          : [{ type: "file", name: "1_0.mp3", path: d + "/1_0.mp3", size: 20000 }];
        return Promise.resolve({ ok: true, status: 200,
          json: function () { return Promise.resolve(listing); },
          text: function () { return Promise.resolve("[]"); } });
      }
      var mm = /\/contents\/audio\/([^?]+)/.exec(url);
      var nm = mm ? decodeURIComponent(mm[1]) : "";
      if (method === "GET" && mm) {
        return Promise.resolve({ ok: true, status: 200,
          json: function () { return Promise.resolve({ sha: "oldsha", content: "" }); },
          text: function () { return Promise.resolve("{}"); } });
      }
      if (method === "PUT" && (window.__TAKEN || []).indexOf(nm) >= 0) {
        var bj = {}; try { bj = JSON.parse((o && o.body) || "{}"); } catch (e) {}
        if (!bj.sha) {
          return Promise.resolve({ ok: false, status: 422,
            json: function () { return Promise.resolve({ message: "sha was not supplied" }); },
            text: function () { return Promise.resolve('{"message":"sha was not supplied"}'); } });
        }
      }
      if (method === "PUT" || method === "DELETE") {
        return Promise.resolve({ ok: true, status: 201,
          json: function () { return Promise.resolve({ content: { sha: "fakesha" } }); },
          text: function () { return Promise.resolve(""); } });
      }
      return Promise.resolve({ ok: false, status: 404,
        json: function () { return Promise.resolve({}); },
        text: function () { return Promise.resolve("{}"); } });
    }
    if (/\.mp3(\?|$)/i.test(url) && url.indexOf("clips/") < 0) {
      return _f.call(window, "qa/fixture_silence.mp3");
    }
    return _f.apply(window, arguments);
  };
  async function loadB64() {
    if (window.__B64) return;
    var buf = await (await _f.call(window, "qa/fixture_silence.mp3")).arrayBuffer();
    var b8 = new Uint8Array(buf), bin = "", i;
    for (i = 0; i < b8.length; i += 4096) {
      bin += String.fromCharCode.apply(null, b8.subarray(i, Math.min(i + 4096, b8.length)));
    }
    window.__B64 = btoa(bin);
  }
"""

def run(body, group="Raag", lesson="my_my2vyaz3", sect="aaroh", edit=True, budget=40000,
        marks=None, edits=True, media=None, purged=True, kanth=None, edits_obj=None,
        token=True, width=1400, height=900):
    s = io.open(APP, encoding='utf-8').read()
    # the app itself now ships with no offsets; the suite tests against the real ones
    mk = marks if marks is not None else json.load(open(os.path.join(ROOT, 'qa', 'fixture_marks.json'), encoding='utf-8'))
    ed = edits_obj if edits_obj is not None else (json.load(open(os.path.join(ROOT, 'edits.json'), encoding='utf-8')) if edits else {})
    mc = json.load(open(os.path.join(ROOT, 'manch.json'), encoding='utf-8'))
    me = media if media is not None else {}
    edit_key = (lesson + "|" + (sect or "")) if edit else ""
    # purged=True simulates a browser that has already been through the one-time purge,
    # which is every browser except the first load of the version that introduced it.
    kn = json.dumps({"at": 1, "list": kanth or []})
    _tok = ('localStorage.setItem("sk_gh_token","test-token");' if token
            else 'localStorage.removeItem("sk_gh_token");')
    _base = SEED.replace('<script>try{localStorage.clear();',
                         '<script>try{localStorage.clear();' + _tok, 1)
    raags = json.load(open(os.path.join(ROOT, 'raags.json'), encoding='utf-8')).get('list', [])
    seed = _base % ('1' if edit else '0', edit_key, '3', '1' if purged else '', group, lesson, sect,
                   json.dumps(json.dumps(mk)), json.dumps(json.dumps(ed)), json.dumps(json.dumps(mc)),
                   json.dumps(json.dumps(me)), json.dumps(kn), json.dumps(json.dumps(raags)))
    s = s.replace('<script src="assets/data.js', seed + '<script src="assets/data.js', 1)
    fix = ('<script>window.__QAMEDIA = ' + json.dumps(FIXTURE) +
           ';(function(){var M=window.__QAMEDIA;'
           'window.SANGEET.lessons.forEach(function(l){ if (M[l.id]) l.media = M[l.id]; });'
           # the raags are + Add Raag sets now: they are not in SANGEET.lessons yet, so their
           # recordings come from the media list the app reads at boot (sk_media_edit)
           'try{var me=JSON.parse(localStorage.getItem("sk_media_edit")||"{}");'
           'Object.keys(M).forEach(function(id){ if (!me[id]) me[id]={hidden:[],added:M[id]}; });'
           'localStorage.setItem("sk_media_edit", JSON.stringify(me));}catch(e){}'
           '})();</script>')
    s = s.replace('<script src="assets/app.js', fix + '<script src="assets/app.js', 1)
    i = s.index('</body>')
    # A scenario may return a promise: cutting a clip is not instant, so a check that has
    # to wait for it returns one and the harness finishes when it settles.
    page = s[:i] + HELPERS + ('<script>\nsetTimeout(function(){\n'
        '  var fin = function(){ done(); };\n'
        '  try {\n'
        '    var r = (function(){\n' + body + '\n})();\n'
        '    if (r && typeof r.then === "function") { r.then(fin, fin); return; }\n'
        '  } catch(e) { window.__R.push("FAIL  scenario threw -> "+(e&&e.message)); }\n'
        '  fin();\n'
        '}, 5000);\n</script>') + s[i:]
    p = os.path.join(ROOT, '__qa.html')
    io.open(p,'w',encoding='utf-8').write(page)
    out = subprocess.run(['chromium','--headless=new','--disable-gpu','--no-sandbox',
        '--allow-file-access-from-files','--hide-scrollbars','--virtual-time-budget=%d'%budget,
        '--window-size=%d,%d' % (width, height),'--dump-dom','file://'+p],
        capture_output=True, text=True, timeout=200).stdout
    if 'data-qa' not in out:
        # chromium could not start here (a full process table, no display): run the same page
        # in jsdom, which needs no browser. NODE_PATH must point at a node_modules with jsdom.
        try:
            r = subprocess.run(['node', os.path.join(ROOT, 'qa', 'jsdom_run.js'), p, '25000'],
                               capture_output=True, text=True, timeout=300)
            if 'data-qa' in (r.stdout or ''):
                out = r.stdout
        except Exception:
            pass
    m = re.search(r'data-qa="(.*?)"', out, re.S)
    if not m:
        return ['FAIL  page produced no result (did not boot)']
    return json.loads(H.unescape(m.group(1)))

def report(title, lines):
    print("\n=== %s ===" % title)
    for l in lines: print("  " + l)
    return sum(1 for l in lines if l.startswith('PASS')), sum(1 for l in lines if l.startswith('FAIL'))
