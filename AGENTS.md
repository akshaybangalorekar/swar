# AGENTS.md — read this first

Instructions for any AI assistant or developer working on **Riyaz** (रियाज़).

This file exists because the person who maintains this app works through AI chats. Everything
learned in those chats that matters for the next one belongs here, not in a conversation that
gets lost.

---

## What this is

A Hindustani classical music practice app for one young learner.
**Guru: Viraj Salvi · Gwalior Gharana.** UI in Devanagari.

Static HTML/CSS/JS — no build step, no framework, no bundler. The files you see are the files
that run.

| | |
|---|---|
| **Live** | `riyaz.akshay-bangalorekar.workers.dev` — behind Cloudflare Access (email login) |
| **Host** | Cloudflare Worker, static assets only |
| **Deploy** | GitHub Actions on every push to `main` (`.github/workflows/deploy.yml`) |
| **Repo** | private |
| **Data** | `marks.json`, `edits.json`, `manch.json` at the repo root |
| **Audio** | `audio/*.mp3`, 68 files, self-hosted |
| **Video** | Drive / YouTube links — never downloaded |

---

## How to verify a change — this is mandatory

The owner has been burned repeatedly by changes reported as done that were not. **Never report
a change as working because the code looks right.**

1. **Fetch the live file by commit SHA**, not by branch name. `raw.githubusercontent.com` serves
   stale content for up to ten minutes on the branch URL; the SHA URL is reliable.
2. **Grep for the marker of your own change** in the fetched file. If it isn't there, the commit
   did not land — do not proceed.
3. **Run the app in a headless browser and read numbers, not screenshots.** Computed styles and
   element counts are trustworthy; screenshots of the same CSS differ between runs because of
   font loading.
4. **Check the version string** in `assets/app.js` and the cache-buster in `index.html` agree.
5. If a change cannot be verified — audio playback in a headless browser, anything on the live
   domain — **say so plainly**. Do not imply it was tested.

---

## Hard rules — do not break these

- **दुर्गा is final.** Its pages, notation and offsets must not be changed. Only तान and लयकारी
  are expected when the guru supplies them.
- **अलंकार 1–22 are final.** Alankar 23 exists in the data and is deliberately excluded.
- **तान are final.**
- **मुक्त आलाप and लयकारी content are final.** Layout may change; content may not.
- **A line of a bandish IS a row of the grid.** Adding a line must grow that grid, never create
  a separate section.
- **A bandish is ONE thing with two parts** — स्थाई and अंतरा share a name.
- **Every raag has five pages**: 1. आरोह · अवरोह · पकड़, 2. मुक्त आलाप, 3. लयकारी, 4. तान,
  5. बंदिश. Page 5 is an **index only** — no player, no recordings. Sub-pages 5a, 5b… sit under
  it and are added and named from page 5.
- **Version discipline**: bump `APP_VERSION` in `assets/app.js` **and** the `?v=` cache-buster in
  `index.html` in the same commit. This has been forgotten twice.
- **Tabs are in Devanagari**: मंच · अलंकार · ताल · राग. Internal keys stay English
  (`state.group === "Raag"`) — only the visible word is translated.
- **Favourites were removed entirely** in v7.9.0. Do not reintroduce them.

---

## The three bugs that cost the most — read before editing

**1. The `\\d` escape.** A Python patch that over-escaped a regex silently disabled the bandish
tag for months. When patching a regex through a script, verify the resulting JS with
`node -e` against a real input.

**2. The `dirty` flag.** `if (!getToken()) return;` placed *before* `editDirty = true` meant a
change made offline was saved locally and then forgotten — the app had no record it owed a push.
Any "defer if offline" logic must set the flag **first**.

**3. The tombstone.** `tidyJunkEdits` wrote deletion markers for entries that looked empty. A
tombstone carries a newer timestamp than the real entry, so it won **every** later merge,
permanently. Deleting data to tidy a display is never worth it. That cleanup no longer deletes.

---

## Where things live

```
index.html            the shell — cache-busters live here
assets/app.js         everything. ~330 KB. No modules, deliberately.
assets/data.js        the curriculum (raags, alankars, taals) — NOT strict JSON
assets/style.css      all styling
assets/prompt.js      the in-app project prompt (Settings → Project prompt)
assets/tools.js       small utilities
audio/                68 self-hosted mp3s — the only media in the repo
marks.json            timings, keyed by lesson → media index → line index
edits.json            notation edits and added lines
manch.json            performance list
wrangler.toml         Cloudflare deploy config
.github/workflows/    deploy pipeline
```

**Notation grammar** (the `~ ^ _ { } ( ) [ ] < > ! % @ & |` marks) is documented in the app
itself: **Settings → Help**. Read it there rather than guessing.

---

## How to deploy

Push to `main`. GitHub Actions runs `wrangler deploy` and it goes live in about a minute.
Watch it in the **Actions** tab.

The account id is written into the workflow file — it is an identifier, not a secret. Only
`CLOUDFLARE_API_TOKEN` is a repository secret.

---

## Known limits — say these out loud rather than working around them silently

- **Google Drive cannot serve audio.** It sends `Cross-Origin-Resource-Policy: same-site` and the
  browser refuses the file. Video works only because Drive's own player runs in an iframe.
- **A headless browser cannot play audio.** Sound and stop points can only be checked as numbers.
- **The repo is private**, so a device without a token cannot read data from GitHub.
- **`assets/data.js` is not strict JSON.** Validate with
  `node -e 'new Function("window", src)(win)'`.
- **`assets/prompt.js` ends with `].join("\n");`** — patching needs a comma on the last element.

---

## If you are picking this up cold

1. Read this file, then `README.md`, then the app's own Help (Settings → Help).
2. Run the app locally: open `index.html` — no server needed.
3. Make one small change and verify it by the method above before making a second.
4. When you finish, **update `assets/prompt.js`** and this file if you learned something that
   would have saved you time.
