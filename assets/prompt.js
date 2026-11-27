/* The project prompt. Shown in Settings so it can be copied into a new chat and work can
   carry on from there. Keep this up to date as the app changes.

   Stored as one template literal rather than an array of strings: the array form needed a
   comma on every line and broke twice when a line was added without one. */
window.RIYAZ_PROMPT = `
RIYAZ — a Hindustani riyaz app. Project handover prompt. v7.16.2.

READ AGENTS.md AT THE REPO ROOT FIRST. It is the short version — the rules, the traps, and how
to verify a change. This is the long version.

WHAT THIS IS
A single-page web app (no build step, no framework, no bundler) for practising Hindustani
classical music — swar, taal, raag. The files you see are the files that run.

WHERE IT RUNS
Cloudflare Worker, static assets only, behind Cloudflare Access (an email login, about once a
month per device). Repository akshaybangalorekar/riyaz, branch main, PRIVATE.
Live: riyaz.akshay-bangalorekar.workers.dev

Audio is 68 self-hosted mp3s in audio/. Google Drive CANNOT serve audio — it sends
Cross-Origin-Resource-Policy: same-site and the browser refuses the file. Video is a Drive or
YouTube link, played in their own iframe, never downloaded.

FILES
index.html          the shell. Loads data.js, prompt.js, tools.js, app.js. Cache-busters live here.
assets/app.js       all the logic: rendering, notation, editors, sync, settings, help. ~330 KB.
assets/data.js      the content: window.SANGEET = { lessons: [...] }. NOT strict JSON — it is JS.
                    Validate with: node -e 'new Function("window", src)(win)'
assets/style.css    all styling.
assets/prompt.js    this text.
assets/tools.js     small utilities.
audio/              the recordings. The only media in the repo.
marks.json          timings, keyed by lesson -> media index -> line index.
edits.json          notation edits and added lines.
manch.json          the performance list.
wrangler.toml       the Worker config.
.github/workflows/deploy.yml   push to main -> wrangler deploy.

DEPLOYING A CHANGE
1. Edit the file, then bump that file's cache-buster in index.html (?v=...). Assets are cached;
   index.html is not.
2. Bump APP_VERSION in app.js. BOTH, in the same commit. This has been forgotten twice.
3. Commit every changed file in ONE commit, then push.
4. GitHub Actions runs wrangler and deploys. Watch the Actions tab.
5. VERIFY the commit landed by fetching the file BY COMMIT SHA, not by branch — the branch URL on
   raw.githubusercontent.com serves stale content for up to ten minutes, the SHA URL does not.
   Grep the fetched file for the marker of your own change. If it is not there, the commit did
   not land: stop and fix that before anything else.

HOW TO VERIFY — MANDATORY
Never report a change as working because the code looks right. This app has been broken silently
more than once by a change that was announced as done.
- Fetch by SHA and grep for your own marker (above).
- Run the page in a headless browser and READ NUMBERS: element counts, computed styles, text
  content. Do NOT compare screenshots — the same stylesheet rendered twice differed by 81.772%
  of pixels because of web-font loading variance.
- Check APP_VERSION and the index.html cache-buster agree.
- If something cannot be verified — audio playback in a headless browser, anything on the live
  domain — say so plainly. Do not imply it was tested.

ARCHITECTURE AND PORTABILITY (the project in progress)
The aim is to move host without touching the app. Four flat layers:
  1  the app        plain files, relative paths only        never changes
  2  the contract   /api/... — six endpoints                never changes
  3  the server     the ONLY provider-specific part         this is what gets rewritten
  4  media          audio/ in the repo, Drive/YouTube links moves with layer 1
Rules that make a move cheap:
- The app only ever calls RELATIVE /api/... paths, with plain fetch, and no vendor SDK. A relative
  path names no provider.
- All provider-specific code sits in ONE adapter file of about forty lines (all, put, remove,
  health). Everything else — routing, auth, merge rules, JSON shapes — is provider-neutral.
- Ship adapters for D1, Postgres, SQLite and plain files; let the server detect which from its
  environment (env.DB -> D1, env.DATABASE_URL -> Postgres, else files).
- Write API.md before any code. Provide GET /api/export so the data is never trapped.
- Auth stays server-side. The app must never know HOW someone signed in.
NOT YET BUILT. The data still lives in JSON files on GitHub, written through a token.

THE TOKEN PROBLEM
The owner wants the GitHub token gone. Plan: D1 plus the Access identity that already exists —
Access tells the Worker who signed in, so no token is needed. Until then, a device WITHOUT a
token reads edits.json from the DEPLOYED snapshot, which is stale until the next deploy. That is
why a bandish can be on GitHub and missing on a phone.

DATA MODEL
window.SANGEET.lessons = [ { id, group, title, media:[...], lines:[...] } ]
A line is either a sung line { label, text } or a grid:
  { label, bandish:{ taal, matras, vibhag:[...], rows:[{swar:[], lyric:[], arc:[]}] } }
A raag page shows one section at a time; sections are keyed "aaroh", "mukt", "laikari", "tana",
"bandish", and a bandish sub-page as "bandish:2".
User edits live in localStorage and in edits.json, merged newest-wins per line index:
  { lessonId: { "<lineIndex>": { t, label, sect, b, bd, at } } }
  added lines use index >= 1000; tombstones are { del:true, at }.
Timings live in marks.json keyed by MEDIA POSITION: { lessonId: { "<mediaIndex>": { "<lineIndex>":
  { t, at } } } }. Inserting or removing a media entry shifts every later index, so saved timings
move with it — always check this when media changes.

NOTATION SYNTAX (identical in the swar lane and the bol lane)
~ komal   ^ tar   _ mandra   ^^ ati-tar   __ ati-mandra   + tivra
{ } murki (curve below)   ( ) kan   [n] shruti   < > meend (arch above)
! khatka   % zamzama   @ aandolan   & gamak
| bar   / separator   - a lone - leaves the matra blank; -- shows a dash
s becomes the avagraha, but sa is sa and sha is sha.
NO SPACE between two swar means they share one matra.
Latin letters are transliterated to Devanagari: sa→सा, re→रे, ma→म, maa→मा, dha→ध.
A mark applies only to the swar it sits before.

SPREADING A GROUP OVER SEVERAL MATRAS
{2.re.ma.pa.dha}    count first, swar separated by dots — the preferred form
{re ma pa dha}2     count after the closing brace
{remapadhamapadha}2 a run with no spaces is divided by swar count
The group sits in the first matra it claims; the rest are left blank and filled by the renderer.

THE TABS, left to right
नित्य साधना · अलंकार · ताल · राग · कंठस्थ · मंच

नित्य साधना is today's practice: a date, a progress bar, and a list of LINES THE FAMILY WRITES. Each
line has a HEADLINE and a NOTE, both editable, because what gets practised changes from week to
week. Add a line, rename it, write what it means. Ticks are per calendar day in sk_daily, and a
streak counts back from today. The lines live in sk_sadhana / sadhana.json; six defaults are
seeded on first open, and an empty sadhana.json on the server must never wipe a device's lines.

LANDING RULE. Opening the app lands on नित्य साधना. REFRESHING keeps the page you were on. The signal
is sessionStorage: it survives a reload but clears when the tab or app closes, so its absence
means a fresh open. A ?lesson= deep link wins over both. Do not replace this with a timer - a
30-minute rule was tried first and it broke "refresh keeps your page".
कंठस्थ holds songs learnt by ear, outside what the guru teaches. A song is a page like any
other: a taal chosen above the grids, a स्थाई and an अंतरा grid built to that taal's matras, and
the same media panel. Only the name and the taal live in sk_kanth / kanth.json; the swar and bol
are written into edits.json exactly like a bandish, so nothing about them is special-cased.

THE PAGES OF A RAAG — five, in this order
1. आरोह · अवरोह · पकड़      2. मुक्त आलाप      3. लयकारी      4. तान
5. बंदिश — an INDEX ONLY: a table of bandishes (name, the taal each is set to), a rename field
   per bandish, and "Add a bandish". No player, no recordings panel, no audio banner, no "add a
   row". The index SHOWS the taal; it is CHANGED on the bandish's own page, because every grid
   page carries its taal control above the grids and the index is not a form.
   Sub-pages 5a, 5b... sit under it in the rail, are created and named from page 5, and each
   starts with an empty स्थाई and अंतरा collapsible grid. A sub-page heading reads
   "Raag <raag>: <bandish name>".

PAGE RULES
- A line of a bandish IS a row of the grid. Adding a line grows that grid; it never creates a
  separate section.
- A bandish is ONE thing with two parts — स्थाई and अंतरा share a name. pairBandishParts keeps them
  together.
- A new raag gets: Aaroh, Avroh, Pakad, Mukt Aalap 1, Sthayi Laikari 1, Antara Laikari 1, Tana 1,
  Bandish (Sthayi), Bandish (Antara). The bandish sub-page markings come from the taal chosen on
  the index.
- A note line (label "Note") is PROSE, not music. It belongs to the first page and is drawn as a
  sentence — never through the swar renderer, which would transliterate English into gibberish.
- Transport controls (play, -5, +5) are hidden on an untimed page in view mode, and always on the
  bandish index. In edit mode they stay, because that is when times get set.
- The rail can be swiped: right from the very left edge brings it out, left from over the list
  pushes it back. Both are narrow on purpose - the notation scrolls sideways.
- A line's controls are ONE quiet row (play, -5, +5, clock, pen, offset) at caption size. They
  were a three-row grid of 34px boxes that pushed the notation down the page.
- A page whose lines are GRIDS (तान, and a बंदिश sub-page) carries a taal selector above them, in
  edit mode. Changing it reshapes every grid on that page at once - matra count, vibhag, row
  length - keeping the swar already written: truncated if shorter, padded if longer. A grid is
  meaningless without its taal, so the taal is chosen first and the swar filled after.
- View mode shows videos only. Audio appears only in edit mode. Offsets are visible in both.
- The tab labels are Devanagari (मंच · अलंकार · ताल · राग); the internal keys stay English
  (state.group === "Raag"). GROUP_LABEL + groupLabel() translate only the visible word.
- Favourites were removed entirely in v7.9.0 — sun buttons, favs.json sync, the lot.

STANDING PREFERENCES (do not change without being asked)
- Devanagari for swar, taal and raag names. File names shown verbatim.
- Minimal chrome; grouped and collapsible lists; no long flat lists.
- The left rail must NOT auto-hide or auto-show. Only the pull tab toggles it.
- Nishad written deergh (नी).
- मुक्त आलाप, लयकारी, तान and अलंकार 1–22 are FINAL. Do not touch their content.
- दुर्गा is final — its pages, notation and offsets. Only तान and लयकारी are expected later.
- Offsets must never break. Set them per line, in edit mode, against a chosen recording.
- Save buttons read "Saved" for four seconds after a save, then revert to "Save".
- Editing switches itself off after fifteen minutes of no use.

GOTCHAS WE HAVE HIT
A TOMBSTONE OUTRANKS THE REAL THING. An edit entry {del:true, at} carries the current time, so it
beats the real entry on every later merge, for ever. A cleanup that tombstoned entries which
merely looked empty deleted a bandish in the cloud that could not come back. Nothing deletes data
to tidy a display any more.

A NOTE IS PROSE. raagSect() files any label it does not recognise under "bandish". A line
labelled Note therefore landed on the bandish page and was drawn as sargam, turning English into
Devanagari nonsense. isNoteLine() keeps notes on the first page.

THE DIRTY FLAG MUST BE SET FIRST. A push guarded by "if (!getToken()) return;" placed BEFORE the
dirty flag meant a change made offline was saved locally and then forgotten.

AN OVER-ESCAPED REGEX silently disabled the bandish tag for months. When patching a regex through
a script, verify the resulting JS against a real input.

THE CONTAINER MATTERS. Making secHasLines false for the bandish page removed the box the bandish
list is appended into, and the list vanished. Suppress the thing you mean to suppress.

LOCALSTORAGE KEYS
sk_group, sk_lesson, sk_sect, sk_seg_<lessonId>, sk_gh_token, sk_marks_saved/pushed/pulled,
sk_raag_order, sk_shared_marks, sk_shared_at, sk_edits, sk_edits_pushed, sk_last_push, sk_raags,
sk_t, sk_files, sk_can_edit, sk_photos, sk_media_edit, sk_noaudio, sk_theme, sk_seen, sk_manch,
sk_manch_filter, sk_manch_sort.

HOW TO TEST
- A headless browser cannot play audio. Sound and stop points can only be checked as numbers and
  code paths.
- The page needs ~4.5 s of virtual time before the UI exists; FileReader needs ~8 s.
- Check element counts and computed styles, not screenshots.
- Test at 1400, 820 and 390 px. Watch for horizontal page scroll and clipped text.

WHAT IS STILL OUTSTANDING
0. Portability, above. Not started. The app still reads data from GitHub with a token.
0b. The token removal, via D1 + Access identity. Not started.
1. Multi-file upload and one media panel on every page, so an existing page can have video and
   audio added and removed the way a newly created one can. Careful: an offset belongs to a FILE,
   not a page.
2. The stylesheet consolidation. NOT done, and an automated pass is the wrong tool — two attempts
   failed their own verification. This is a hand-rewrite of roughly 500 rules with a computed-style
   check after each section, done when no feature work is in flight.
3. दुर्गा's तान and लयकारी, waiting on the guru.
4. About 1 MB of unreferenced files at the repo root (b2.html, t.html, ren.py, up.py, several
   PNGs) which are currently published as public assets.

WHEN YOU PICK THIS UP
1. Read AGENTS.md, then this, then the app's own Help (Settings → Help).
2. Open index.html — no server needed.
3. Make one small change and verify it properly before making a second.
4. When you finish, update this prompt and AGENTS.md with anything that would have saved you time.
`.trim();
