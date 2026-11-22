# -*- coding: utf-8 -*-
"""v5.6.0 - rename a recording, and say plainly whether its audio can actually play."""
import io, re, sys

A = 'assets/app.js'
s = io.open(A, encoding='utf-8').read()
for mk in ['function applyMediaEdits', 'function pageMediaAll', 'function appendMediaManager', 'function addMediaTo']:
    if mk not in s:
        print("!! refusing - missing:", mk); sys.exit(1)

# ---------------------------------------------------------------- 1. renames
# A name decides which page a recording belongs to, so a rename must not move it.
# The original name is kept as m.cls and every classification reads that.
s = s.replace('raagSects(m.name).indexOf("bandish") < 0', 'raagSects(m.cls || m.name).indexOf("bandish") < 0')
s = s.replace('raagSects(m.name).indexOf(sect) < 0', 'raagSects(m.cls || m.name).indexOf(sect) < 0')
s = s.replace('raagSects(m.name).indexOf(k) >= 0', 'raagSects(m.cls || m.name).indexOf(k) >= 0')
print("  classification now reads the original name")

old_apply = '''    (l.media || []).forEach(function (m) { if (m) m.hidden = (e.hidden || []).indexOf(m.id) >= 0; });'''
new_apply = '''    (l.media || []).forEach(function (m) {
      if (!m) return;
      m.hidden = (e.hidden || []).indexOf(m.id) >= 0;
      /* m.cls is the name the recording was filed under. A rename changes what is shown,
         never where the recording belongs - otherwise renaming "Mukt Aalap 3" to something
         friendlier would silently move it to another page. */
      if (!m.cls) m.cls = m.name || "";
      var rn = e.renamed && e.renamed[m.id];
      if (rn) m.name = rn;
    });'''
if s.count(old_apply) != 1:
    print("!! apply anchor:", s.count(old_apply)); sys.exit(1)
s = s.replace(old_apply, new_apply, 1)

# the added ones need a cls too
old_add = '''      var copy = {}; for (var k in m) copy[k] = m[k];
      l.media = l.media || [];
      l.media.push(copy);'''
new_add = '''      var copy = {}; for (var k in m) copy[k] = m[k];
      if (!copy.cls) copy.cls = copy.name || "";
      l.media = l.media || [];
      l.media.push(copy);'''
if s.count(old_add) != 1:
    print("!! added anchor:", s.count(old_add)); sys.exit(1)
s = s.replace(old_add, new_add, 1)

RENAME = r'''
  /* Renaming a recording changes only what is shown. m.cls keeps the name it was filed
     under, so the page it belongs to cannot move because of a rename. */
  function renameMedia(l, id, newName) {
    var e = mediaEditFor(l.id);
    e.renamed = e.renamed || {};
    var nn = String(newName || "").trim();
    if (!nn) return;
    pushHistory("renamed a recording to " + nn);
    e.renamed[id] = nn;
    mediaEditSave();
    applyMediaEdits(l);
    renderList(); renderStage(l);
    mkMsg("Renamed.");
  }

  /* Can this recording actually play? Audio has to be a file in the app's own audio folder:
     a browser refuses to load Drive audio because of the cross-origin policy Drive sends, so
     a Drive link looks fine and plays nothing. Say which it is rather than leaving a silent
     player. Videos are different - they go through Drive's iframe, which does work. */
  function mediaPlayStatus(m, el) {
    if (!m) return;
    if (m.kind === "video") { el.textContent = "plays in Drive\u2019s player"; el.className = "mm-state ok"; return; }
    var probe = "audio/" + encodeURIComponent(m.id) + ".mp3";
    el.textContent = "checking\u2026"; el.className = "mm-state";
    fetch(probe, { method: "HEAD", cache: "no-store" }).then(function (r) {
      if (r && r.ok) { el.textContent = "plays here"; el.className = "mm-state ok"; return; }
      el.textContent = "cannot play \u2014 the file is not in the app\u2019s audio folder";
      el.className = "mm-state bad";
      el.title = "A browser will not load audio from Google Drive, so this file has to live in " +
                 "the app's own audio folder as audio/" + m.id + ".mp3. Until then it cannot play " +
                 "and its timings cannot be set.";
    }).catch(function () {
      el.textContent = "cannot play \u2014 the file is not in the app\u2019s audio folder";
      el.className = "mm-state bad";
    });
  }
'''
a = '  /* the panel itself, editing only */'
if s.count(a) != 1:
    print("!! panel anchor:", s.count(a)); sys.exit(1)
s = s.replace(a, RENAME + "\n" + a, 1)

# ---------------------------------------------------------------- 2. the row: rename + status
old_row = '''      var nm = document.createElement("span");
      nm.className = "mm-name";
      nm.textContent = m.name || m.id;
      nm.title = m.name || m.id;
      row.appendChild(nm);
      var b = document.createElement("button");'''
new_row = '''      var nm = document.createElement("span");
      nm.className = "mm-name";
      nm.textContent = m.name || m.id;
      nm.title = m.name || m.id;
      row.appendChild(nm);

      /* rename */
      var pen = document.createElement("button");
      pen.type = "button"; pen.className = "sk-btn mm-btn mm-pen"; pen.textContent = "\\u270e";
      pen.title = "Rename this recording";
      pen.onclick = function () {
        var inp = document.createElement("input");
        inp.className = "mm-in mm-rename"; inp.type = "text";
        inp.value = m.name || m.id;
        row.replaceChild(inp, nm);
        row.replaceChild((function () {
          var ok = document.createElement("button");
          ok.type = "button"; ok.className = "sk-btn mm-btn"; ok.textContent = "Save";
          ok.onclick = function () { renameMedia(l, m.id, inp.value); };
          return ok;
        })(), pen);
        inp.onkeydown = function (ev) {
          if (ev.key === "Enter") { ev.preventDefault(); renameMedia(l, m.id, inp.value); }
          if (ev.key === "Escape") { renderStage(l); }
        };
        setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 30);
      };
      row.appendChild(pen);

      /* and whether it can play at all */
      var st = document.createElement("span");
      st.className = "mm-state";
      row.appendChild(st);
      setTimeout(function () { try { mediaPlayStatus(m, st); } catch (e) {} }, 60);

      var b = document.createElement("button");'''
if s.count(old_row) != 1:
    print("!! row anchor:", s.count(old_row)); sys.exit(1)
s = s.replace(old_row, new_row, 1)

# ---------------------------------------------------------------- 3. accept a bare filename
old_add2 = '''    var id = (typeof driveId === "function" && driveId(url)) || url;'''
new_add2 = '''    /* A bare name means a file in the app's own audio folder, which is the only place audio
       can play from. A link is read for a Drive id, as before. */
    var bare = /^[A-Za-z0-9._-]+$/.test(url) && /\\.mp3$/i.test(url);
    var id = bare ? url.replace(/\\.mp3$/i, "")
                  : ((typeof driveId === "function" && driveId(url)) || url);'''
if s.count(old_add2) != 1:
    print("!! add anchor:", s.count(old_add2)); sys.exit(1)
s = s.replace(old_add2, new_add2, 1)

s = re.sub(r'var APP_VERSION = "[^"]+";', 'var APP_VERSION = "5.6.0";', s)
io.open(A, 'w', encoding='utf-8').write(s)
print("app.js written")
