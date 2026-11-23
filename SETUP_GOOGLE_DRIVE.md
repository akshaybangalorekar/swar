# Attaching files, and filing them in Google Drive

What this does: when you create a **raag** or a **bandish**, you can attach a file from the
device — an mp3, an mp4 — instead of pasting a link. The app puts the file in the right Google
Drive folder and keeps a playable copy with itself.

Why both copies: a browser **refuses to play audio from Drive**. Google sends
`Cross-Origin-Resource-Policy: same-site` on its download links and Chrome enforces it, which is
why भैरवी's मुक्त आलाप had to be self-hosted before it would play. Drive keeps the archive
organised; the copy in `audio/` is what actually plays and can be timed.

Videos are the exception — they play through Drive's iframe, which is not blocked. They still
get copied, so the two stay together.

---

## The folder structure

The app does **not** invent a structure. It asks you once for the folder you already use, and
from then on creates only the raag folders inside it:

```
<your folder>                           ← you choose this once; the app never renames or moves it
   Raag भैरवी/                          ← aaroh · mukt · laikari · tana files live here
      बंदिश Mahadev Maheshwara/         ← that bandish's files only
      बंदिश करण मोरि लागी/
   Raag दुर्गा/
      बंदिश सखी मोरी/
```

How it gets permission to use a folder you made: `drive.file` only reaches files the app created
itself, so it cannot see a folder you made by hand. Google's answer is the **Picker** - you point
at the folder once, that single act grants the app access to it, and the app then creates raag
folders inside it. Nothing else in your Drive becomes visible.

A file attached on **आरोह, मुक्त आलाप, लायकारी or तान** goes into the raag's own folder.
A file attached on a **bandish page** goes into that bandish's folder.

---

## Setting it up — about ten minutes, once

You need a Google Cloud project and an OAuth client ID. It is free.

### 1. Make a project

1. Go to **console.cloud.google.com**
2. Top bar → project selector → **New project**
3. Name it `riyaz` → **Create**, then make sure it is selected

### 2. Turn on the Drive API

1. Left menu → **APIs & Services** → **Library**
2. Search **Google Drive API** → open it → **Enable**

### 3. Configure the consent screen

1. **APIs & Services** → **OAuth consent screen**
2. User type **External** → **Create**
3. App name `Riyaz`, your email as support email and developer contact → **Save and continue**
4. **Scopes** → **Add or remove scopes** → find and add
   `https://www.googleapis.com/auth/drive.file` → **Update** → **Save and continue**
5. **Test users** → **Add users** → add **your own Google address** → **Save**

Leave the app in **Testing**. That is what keeps it free and avoids Google's review — only the
test users you list can sign in, which for a family app is exactly right.

`drive.file` is a **non-sensitive** scope. It only lets the app see and manage files **it
created itself**, plus anything you hand it through the Picker. It cannot read the rest of your
Drive. That is deliberate: it means a bug in this app can never touch your photographs,
documents or anything else.

### 4. Make an API key as well

The Picker needs one. **APIs & Services → Credentials → Create credentials → API key.** Then
click the key to restrict it: **Application restrictions → HTTP referrers**, and add
`https://akshaybangalorekar.github.io/*`. Under **API restrictions**, allow only
**Google Picker API**. An API key is not a secret once it is locked to your site like this.

Also enable **Google Picker API** in the Library, next to the Drive API.

### 5. Make the client ID

1. **APIs & Services** → **Credentials** → **Create credentials** → **OAuth client ID**
2. Application type: **Web application**
3. Name: `Riyaz web`
4. **Authorised JavaScript origins** → **Add URI** → `https://akshaybangalorekar.github.io`
   (the origin only — no `/riyaz/`, no trailing slash)
5. **Create** → copy the **Client ID** (it ends in `.apps.googleusercontent.com`)

Send me that client ID and the API key. Neither is a secret — it is designed to sit in a web page — so pasting
it here is fine. There is **no client secret** to keep, because the app runs entirely in the
browser.

### 6. What I do with it

Paste it into the app, and the first time you attach a file Google will ask you to allow access.
After that the app keeps a token and renews it quietly.

---

## What is still true after this

- **An mp3 must reach `audio/` to play.** The Drive copy is the archive, not the player.
- **A token expires after about an hour.** The app renews it silently while you are using it; if
  you have been away a long time, Google may ask once.
- **Only files the app created are visible to it.** Anything you add to those folders by hand in
  the Drive web interface is invisible to the app — it will not be listed, and it will not be
  deleted, but the app cannot see it. Move files with the app, not by hand.
- **Deleting a recording in the app does not delete the Drive file.** It hides it. The archive
  is kept on purpose.
