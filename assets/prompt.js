/* The project prompt. Shown in Settings so it can be copied into a new chat and work can
   carry on from there. Keep this up to date as the app changes.

   Stored as one template literal rather than an array of strings: the array form needed a
   comma on every line and broke twice when a line was added without one. */
window.RIYAZ_PROMPT = `
SWARASADHANA (स्वरसाधना) — a Hindustani riyaz practice book. Project handover prompt. v9.1.1.

READ AGENTS.md AT THE REPO ROOT FIRST. It is the short version — the rules, the traps, and how
to verify a change. This is the long version.

WHAT THIS IS
A single-page web app (no build step, no framework, no bundler) for practising Hindustani
classical music — swar, taal, raag. The files you see are the files that run.
Guru: Viraj Salvi · Gwalior Gharana. The owner is one family; the app is his son's practice book.
The UI is in Devanagari; the internal keys stay English.

WHERE IT RUNS
GitHub Pages: https://akshaybangalorekar.github.io/swar/ — served straight from the repo
akshaybangalorekar/swar, branch main (private). Push to main and Pages publishes it within a
minute or two. There is no workflow to watch.
Offline: sw.js is a service worker. It stores the shell (index.html, the assets, manifest) under
the cache name riyaz-shell-<version>; the recordings and the JSON data are not cached.
The old Cloudflare Worker at riyaz.akshay-bangalorekar.workers.dev is gone.

THE VERSION RULE — THREE PLACES, ONE COMMIT
  assets/app.js   var APP_VERSION = "x.y.z"
  index.html      assets/style.css?v=x.y.z and assets/app.js?v=x.y.z  (the cache-busters)
  sw.js           var CACHE = "riyaz-shell-x.y.z"
All three in the same commit as the change. The footer shows APP_VERSION, so the owner can see
what he is running after a hard-reload.

FILES
index.html          the shell. Loads data.js, prompt.js, tools.js, clipcut.js, app.js.
assets/app.js       all the logic: rendering, notation, editors, sync, settings, help. ~11,700 lines.
assets/data.js      the content: window.SANGEET = { lessons: [...] }. NOT strict JSON — it is JS.
                    Validate with: node -e 'new Function("window", src)(win)'
assets/style.css    all styling. ~2,900 lines.
assets/clipcut.js   reads mp3 frames, cuts a clip from start to end (no re-encoding).
assets/prompt.js    this text.
assets/tools.js     the वाद्य (tanpura / manjeera / tabla) synth. NOTHING MOUNTS IT any more —
                    the panel it was written for is no longer in index.html. Dead weight.
sw.js               the service worker (offline shell).
audio/              the recordings — about 98 files, .mp3 and a few .m4a.
audio/clips/<page>/ the copies cut for a line's offset (al18-0.mp3, 0.mp3 …).
marks.json          the offsets.
edits.json          the notation corrections and the added lines.
media.json          which recordings belong to each page (added / hidden / order / renamed …).
kanth.json          the कंठस्थ songs (name, taal).
manch.json          the performance list.
sadhana.json        the lines of नित्य साधना, and its tick marks (field "ticks").
photos.json         the reference photos of each page (data URLs; over 4 MB the push is skipped).
raags.json          the raags (the owner's own are made here).
taals.json          the ताल pages the owner made from the dropdown.
qa/                 the regression suite: qa/t1.py … qa/t64.py, run with sh qa/run-all.sh.

THE DATA MODEL
window.SANGEET.lessons = [ { id, group, title, media:[...], lines:[...] } ]
group is "Raag", "Alankar" or "Taal".
A line is either a sung line { label, text } or a grid:
  { label, bandish:{ taal, matras, vibhag:[...], rows:[{swar:[], lyric:[], arc:[]}] } }
A raag page shows one section at a time: "aaroh", "mukt", "laikari", "tana", "bandish",
and a bandish sub-page as "bandish:2".

EDITS (edits.json) — the notation
  { pageId: { "<key>": { t, label, sect, b, bd, at } } }
  key is the line index ("3") on an ordinary page, "3.1" for a कंठस्थ row, and on an ALANKAR page
  it is the alankar and its line — "al18-0". Added lines use index >= 1000; tombstones are
  { del:true, at }. Merged newest-wins by key.

OFFSETS (marks.json) — the timings
  { pageId: { "L": { "<key>": { takes:[{ name, t, at, end, clip }], cur, of } } } }
  Same keys as edits. "of" is the recording the offset was set from, and the card plays THAT
  file; "end" is the owner's end; "clip" is the cut copy in audio/clips/.
  Merged newest-wins by key. A tombstone is { del:true, at }.

THE ALANKAR PAGES — the newest and most delicate part (v9.0.x)
Three pages: Komal (22 cards), Shuddha (24), Alankar + Taal (21), plus any page the owner made.
A card is DERIVED from its alankar lesson at render time (alankarPageLines / alankarPageLine);
the page stores no text of its own. Each line carries srcLesson (al18) and srcLine (0).
EVERYTHING THE OWNER CHANGES ON A PAGE BELONGS TO THAT PAGE ALONE:
  notation  edits.json, key "al18-0" (editKeyFor)
  offsets   marks.json, key "al18-0" (lineKeyFor) in that page's own store
  numbers   media.json, page.alnum = { al18: 20 }  (alNumOf; the alankar's title is only the fallback)
  removed   media.json, page.gone = ["al18", …]
  recording media.json, page.alrec = { al18: "f_अलंकार-१८-कोमल" } — which file that card was given
The recording for a card is found by the number the alankar was BORN with (its id, al18 -> 18),
then the remembered one, then the number on the card (pageRecordingForAlankar). Renumbering a
card therefore cannot move it to another alankar's file.
The three pages share only the alankar itself: its lines in data.js, its unit, its takes.
Renumbering is per page (askAlankarNumber writes page.alnum); two cards MAY carry the same
number — the owner asked for no rules. The clock on a line that already has an offset asks
before it replaces it. A card can be removed from a page in edit mode; its offsets and notation
go with it, its recordings stay.

THE NOTATION SYNTAX (identical in the swar lane and the bol lane)
~ komal   ^ tar   _ mandra   ^^ ati-tar   __ ati-mandra   + tivra
{ } murki (curve below)   ( ) kan — (ka)ma draws the small note BELOW ma, ma(ka) ABOVE it
[n] shruti   < > meend   ! khatka   % zamzama   @ aandolan   & gamak
| bar   / separator   - a lone - leaves the matra blank; -- shows a dash
Latin letters are transliterated to Devanagari: sa→सा, re→रे, ma→म, maa→मा, dha→ध.
A mark applies only to the swar it sits before. NO SPACE between two swar = one matra.

THE TABS, left to right
नित्य साधना · अलंकार · ताल · राग · कंठस्थ · मंच
नित्य साधना is today's practice: a date, a progress bar, a list of lines the family writes
(sadhana.json; ticks per day in sk_daily; the lines move up and down in edit mode).
कंठस्थ holds songs learnt by ear — a song is a page with स्थाई and अंतरा grids.
मंच is the performance list.
A raag has five pages: 1. आरोह · अवरोह · पकड़  2. मुक्त आलाप  3. लयकारी  4. तान  5. बंदिश —
page 5 is an INDEX ONLY; sub-pages 5a, 5b sit under it.

LANDING RULE (v9.1.17). The app always opens on the page you were last on - tab, raag and
part - however the tab was closed or put in the background. Only a first ever open (no saved
tab at all) lands on नित्य साधना. There is no sessionStorage test any more: the phone clears
sessionStorage when a tab is put away, so the same tap opened नित्य साधना one time and a raag
the next. A ?lesson= deep link still wins. Editing belongs to the page in front: pageKeyNow()
names that page (daily, manch, or lesson|section), and rerenderPageNow() redraws it.

HOW THE DATA IS SYNCED
Everything is read and written through the GitHub contents API with a token the owner pastes
in Settings (sk_gh_token, in this browser only). Without a token the app reads the published
copy, which is stale until the next push. Pushes are queued and merged newest-wins; the app
never deletes data to tidy a display.

WHAT IS KNOWN TO BE DEAD OR STALE (as of v9.1.1)
- assets/tools.js (679 lines) is loaded by index.html and nothing mounts it.
- app.js still holds mountShruti and the वाद्य / श्रुति / स्वर wiring for panels that are not
  in index.html; about 115 CSS rules name classes that appear in no file; bandishTaalOf is
  defined and never called.
- The qa/ suite: 612 pass, 44 fail. The failures are stale tests written for older UI shapes
  (the old row transport, the old raag shape, hard-coded card counts) — not live bugs.
- AGENTS.md and README.md still describe the Cloudflare Worker and the "riyaz" name.

HOW TO VERIFY — MANDATORY
Never report a change as working because the code looks right.
- Fetch the file by COMMIT SHA and grep for your marker (raw.githubusercontent.com serves the
  branch URL stale for up to ten minutes; the SHA URL is reliable).
- Run the app in a headless browser and READ NUMBERS: element counts, computed styles, text.
  Do NOT compare screenshots.
- Check APP_VERSION, the ?v= in index.html and sw.js CACHE agree.
- Run the suite: sh qa/run-all.sh (needs chromium on PATH; ~2 minutes).
- If something cannot be verified — audio playback in a headless browser, the live domain, the
  owner's own screen — say so plainly. Do not imply it was tested.

STANDING PREFERENCES (do not change without being asked)
- Devanagari for swar, taal and raag names; file names shown verbatim.
- Minimal chrome; grouped, collapsible lists; no long flat lists.
- The left rail must not auto-hide; only the pull tab toggles it.
- Nishad written deergh (नी).
- मुक्त आलाप, लयकारी, तान and अलंकार 1–22 are FINAL. दुर्गा is final.
- Offsets must never break. One transport everywhere: no offset, no buttons.
- Editing switches itself off after fifteen minutes of no use.
- A card heading carries no number; the circled number is the only number.
- The owner's action is the answer: no rule refuses a number, a recording or an edit.

GOTCHAS WE HAVE HIT
A TOMBSTONE OUTRANKS THE REAL THING. {del:true, at} carries the current time and beats the real
entry on every later merge, for ever. Never delete data to tidy a display.
A NOTE IS PROSE. isNoteLine() keeps notes on the first page; the swar renderer would
transliterate English into gibberish.
THE DIRTY FLAG MUST BE SET FIRST — before any "if (!getToken()) return".
A FIELD CAN BE SILENTLY DROPPED BY THE MERGE. normalizeLesson rebuilt each marks entry and
dropped "of", so the recording a card was timed with was forgotten every load (fixed in 9.0.12).
INDEX KEYS MOVE WHEN THE PAGE RE-SORTS. Alankar page edits were keyed by line index; a
renumbering slid them onto the next card (fixed in 9.0.4 — key by alankar id now).
ONE SOURCE OF TRUTH PER PIECE OF STATE. Anything that is per page must be keyed by the page.

LOCALSTORAGE KEYS (the main ones)
sk_group, sk_lesson, sk_sect, sk_seg_<pageId>, sk_gh_token, sk_marks_saved/pushed/pulled,
sk_shared_marks, sk_edits, sk_raags, sk_kanth, sk_sadhana, sk_manch, sk_media_edit, sk_taals,
sk_alankars, sk_myAlCats, sk_lastAl, sk_photos, sk_theme, sk_can_edit, sk_daily, sk_files.

WHEN YOU PICK THIS UP
1. Read AGENTS.md, then this, then the app's own Help (Settings → Help).
2. Open index.html — no server needed.
3. Make one small change and verify it properly before making a second.
4. When you finish, update this prompt and AGENTS.md with anything that would have saved you time.
`.trim();
