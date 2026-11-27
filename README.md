# रियाज़ (Riyaz)

Hindustani classical music practice app for a young learner —
**Guru: Viraj Salvi · Gwalior Gharana**.

Live: **https://riyaz.akshay-bangalorekar.workers.dev** — private, behind a Cloudflare Access
email login.

> **Working on this code?** Read **[AGENTS.md](AGENTS.md)** first. It carries the rules, the
> traps, and how to verify a change.

---

## What's inside

- **अलंकार · ताल · राग** — sargam notation in Devanagari, with the line you are hearing
  highlighted as the recording plays. Offsets are set per line in edit mode.
- **राग pages** — every raag has five: आरोह · अवरोह · पकड़, मुक्त आलाप, लयकारी, तान, and a
  बंदिश index with one sub-page per bandish.
- **मंच** — a list of past performances, grouped by year, played in place.
- **Export** — any raag's full notation as a PDF, from the rail.

## Architecture

Four flat layers. The top two never name a provider, so the app can move host without a
code change.

```
1  the app        index.html · assets/* · audio/           never changes
2  the contract   /api/* (planned)                          never changes
3  the server     Cloudflare Worker (+ D1, planned)         the only provider-specific part
4  media          audio/ in the repo · Drive & YouTube      moves with the app
```

## Media rules

- **Audio is self-hosted** in `audio/` — 68 mp3s. Google Drive **cannot** serve audio: it sends
  `Cross-Origin-Resource-Policy: same-site` and the browser refuses the file.
- **Video is a link** — Drive or YouTube, played in their own iframe. Never downloaded.
- **View mode** shows videos only. **Audio appears only in edit mode.**

## Data

Four JSON files at the repository root, written by the app through the GitHub API:

| File | Holds |
|---|---|
| `marks.json` | timings, keyed by lesson → media index → line index |
| `edits.json` | notation edits and added lines |
| `manch.json` | performances |
| `favs.json` | legacy — favourites were removed in v7.9.0, file kept for the old data |

The app also stores a copy in the browser, so it works offline and survives a bad deploy.

## Deploy

Push to `main`. GitHub Actions runs `wrangler deploy` and the site updates in about a minute.

```
.github/workflows/deploy.yml    the pipeline
wrangler.toml                   the Worker config
```

One repository secret is needed: `CLOUDFLARE_API_TOKEN`.

## Running it locally

No build step, no server required — open `index.html` in a browser.

## Version

`APP_VERSION` lives in `assets/app.js`; the cache-buster in `index.html` must match it.
Both are bumped in the same commit.

---

Part of the Gurukool family of learning apps.
