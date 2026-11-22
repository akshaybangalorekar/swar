# -*- coding: utf-8 -*-
"""v5.7.0 - add a recording by choosing a file in the app, instead of pasting a link."""
import io, re, sys

A = 'assets/app.js'
s = io.open(A, encoding='utf-8').read()
for mk in ['function addMediaTo', 'function getToken', 'function ghHdr', 'function mnNameFromUrl']:
    if mk not in s:
        print("!! refusing - missing:", mk); sys.exit(1)

BLOCK = r'''
  /* --------------------------------------------------------------------------
     UPLOAD A RECORDING FROM THE APP

     Until now a recording could only be added by pasting a link, and a link is the
     one thing that cannot work for audio: a Drive address is refused by the browser,
     so the file had to be fetched from outside and put in audio/ by hand. That is a
     silly thing to ask of anyone.

     This reads the file straight out of the phone or laptop and writes it into the
     app's own audio folder through the same GitHub token the timings already use. The
     file then sits beside the app, plays, and can be timed.

     The browser cannot re-encode an MP3, so the file goes up as it is. GitHub takes
     files up to 100 MB; 20 MB is the practical ceiling here because it travels as
     base64 inside one request, so anything larger is refused with a plain reason
     rather than failing halfway.
     -------------------------------------------------------------------------- */
  var UPLOAD_MAX = 20 * 1024 * 1024;

  function mnSlug(name) {
    var s2 = String(name || "").replace(/\.[^.]+$/, "");
    s2 = s2.replace(/[^A-Za-z0-9\u0900-\u097F -]+/g, " ").trim().replace(/\s+/g, "-").toLowerCase();
    return (s2.slice(0, 48) || "recording");
  }

  function uploadRecording(l, file, statusEl, onDone) {
    var say = function (t, cls) {
      if (!statusEl) return;
      statusEl.textContent = t;
      statusEl.className = "mm-state" + (cls ? " " + cls : "");
    };
    var tok = getToken();
    if (!tok) {
      say("add your GitHub token in Settings first \u2014 that is what lets the app save the file", "bad");
      return;
    }
    if (!file) return;
    if (file.size > UPLOAD_MAX) {
      say("that file is " + Math.round(file.size / 1048576) + " MB \u2014 keep recordings under 20 MB", "bad");
      return;
    }
    var bm = /^bandish:(\d+)$/.exec(state.raagSect || "");
    if (/^bandish(:|$)/.test(state.raagSect || "") && !bm) {
      say("open the bandish itself first, then add its recording", "bad");
      return;
    }
    var id = mnSlug(file.name) + "-" + Date.now().toString(36).slice(-5);
    var api = "https://api.github.com/repos/akshaybangalorekar/riyaz/contents/audio/" + encodeURIComponent(id) + ".mp3";
    say("reading the file\u2026");
    var fr = new FileReader();
    fr.onerror = function () { say("could not read that file", "bad"); };
    fr.onload = function () {
      var b64s = String(fr.result || "").split(",")[1] || "";
      if (!b64s) { say("could not read that file", "bad"); return; }
      say("uploading\u2026 " + Math.round(file.size / 1024) + " KB");
      var h = ghHdr(tok); h["Content-Type"] = "application/json";
      var body = { message: "Add recording: " + file.name, branch: "main", content: b64s };
      fetch(api, { method: "PUT", headers: h, body: JSON.stringify(body) })
        .then(function (r) {
          if (!r) { say("upload failed", "bad"); return; }
          if (r.ok) {
            say("uploaded \u2014 it plays now", "ok");
            var kind = /\.(mp4|mov|webm|m4v)$/i.test(file.name) ? "video" : "audio";
            addMediaTo(l, kind, id, file.name);
            if (onDone) onDone(id);
            return;
          }
          return r.text().then(function (t) {
            var why = "";
            try { why = (JSON.parse(t) || {}).message || ""; } catch (e) {}
            if (r.status === 401 || r.status === 403) why = "the GitHub token cannot write to this repo \u2014 it needs Contents: Read and write";
            say("upload failed" + (why ? ": " + why : " (HTTP " + r.status + ")"), "bad");
          });
        })
        .catch(function () { say("upload failed \u2014 check the connection", "bad"); });
    };
    fr.readAsDataURL(file);
  }
'''
a = '  /* the panel itself, editing only */'
if s.count(a) != 1:
    print("!! panel anchor:", s.count(a)); sys.exit(1)
s = s.replace(a, BLOCK + "\n" + a, 1)

# ---- the upload row, above the link row ----
old = '''    var addRow = document.createElement("div");
    addRow.className = "mm-add";'''
new = '''    /* choose a file from this device - the route that actually works for audio */
    var upRow = document.createElement("div");
    upRow.className = "mm-add mm-up";
    var fileIn = document.createElement("input");
    fileIn.type = "file"; fileIn.accept = "audio/*,video/*";
    fileIn.className = "mm-file";
    var upStatus = document.createElement("span");
    upStatus.className = "mm-state";
    upStatus.textContent = "choose a file to put it in the app";
    fileIn.onchange = function () {
      var f = fileIn.files && fileIn.files[0];
      if (!f) return;
      uploadRecording(l, f, upStatus, function () { fileIn.value = ""; });
    };
    upRow.appendChild(fileIn);
    upRow.appendChild(upStatus);
    body.appendChild(upRow);

    var addRow = document.createElement("div");
    addRow.className = "mm-add";'''
if s.count(old) != 1:
    print("!! addrow anchor:", s.count(old)); sys.exit(1)
s = s.replace(old, new, 1)

s = re.sub(r'var APP_VERSION = "[^"]+";', 'var APP_VERSION = "5.7.0";', s)
io.open(A, 'w', encoding='utf-8').write(s)
print("upload added")
