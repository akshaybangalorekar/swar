/* Swarasadhana (स्वरसाधना) — Gurukool sargam practice
   Notation (Devanagari) + audio from Google Drive + a moving underline
   and per-line timings you set by ear with the stopwatch button. */
(function () {
  "use strict";
  var D = window.SANGEET || { lessons: [] };
  /* the converter is exposed for the tests: it is a pure function, and the rule it follows -
     English in, Devanagari out, Devanagari untouched - is worth pinning exactly */
  try { window.__toDev = function (x) { return toDev(x); }; } catch (e) {}
  var GROUPS = ["Alankar", "Taal", "Raag"];
  var DAILY = "नित्य साधना";   // नित्य साधना - the daily riyaz page
  var TABS = [DAILY].concat(GROUPS).concat(["कंठस्थ", "मंच"]);

  var state = {
    /* A stored group that is not one of the tabs would leave the app with nothing selected
       and an empty rail, so anything not in TABS falls back to Alankar. */
    group: (function () {
      var g = "Alankar";
      try { g = localStorage.getItem("sk_group") || "Alankar"; } catch (e) {}
      return TABS.indexOf(g) >= 0 ? g : "Alankar";
    })(),
    lessonId: localStorage.getItem("sk_lesson") || null,
    mediaIdx: 0,
    cur: -1,
    raf: 0,
    audio: null,
    video: null,     // when the page is showing a video, this is it
    segments: {},     // lessonId -> { lineIndex: {track, t} }   (local overrides)
    photos: {},       // "lessonId|sect" -> data URL of the reference page
    mediaEdit: {},    // lessonId -> { hidden: [id], added: [recording] }
    segPlay: null,     // {line, start, end, loop}
    /* A line plays from its start to its end and then STOPS. It must not repeat: a line
       heard over and over makes it hard to tell where it finished. */
    segLoop: false,
    uploadNote: null,
    clipState: {},
    videoHidden: false,
    /* files that did not reach the repo, retried while this page stays open */
    retryFiles: [],
    lineRows: [],
    sharedMarks: null, // marks.json loaded from the repo (shared across devices)
    cleared: {},       // lessons whose marks were cleared in this session
    edits: {},         // user corrections to the written notation
    editMode: false,   // set from the pen below
    editOpen: {},      // which lines have their editor open — each ✎ toggles one
    /* EDITING BELONGS TO ONE PAGE. editPage holds the page that is being edited -
       "<lessonId>|<section>" - or "" for none. canEdit is derived from it, so it always
       answers "is THIS page being edited", never "is the app in edit mode". Every one of the
       places that reads canEdit keeps working unchanged; what changed is where it comes from. */
    editPage: (function () { try { return localStorage.getItem("sk_edit_page") || ""; } catch (e) { return ""; } })(),
    canEdit: false,
    grp: {},           // which Sthayi / Antara headings are folded away
    raagSect: null,    // which part of a raag is showing (aaroh / mukt / …)
    raagOpen: {},      // which raags are expanded in the rail
    playingLine: -1,   // which line the play button is currently running
    clipLine: -1,      // which line is playing its own clip, -1 for none
    lineBtns: {}       // lineIndex -> its play button
  };

  var $ = function (s, r) { return (r || document).querySelector(s); };

  function esc(s){ return String(s).replace(/[&<>]/g, function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;"}[c];}); }

  /* ---------- when was it last saved to GitHub ---------- */
  var APP_VERSION = "9.1.2";   // the page says why the app did not start
  var MELB = "Australia/Melbourne";
  function melbTime(ts) {
    try {
      return new Date(ts).toLocaleString("en-AU", {
        timeZone: MELB, day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit", hour12: true
      }).replace(/\u202f/g, " ") + " Melbourne";
    } catch (e) {
      try { return new Date(ts).toLocaleString() + " (local)"; } catch (e2) { return ""; }
    }
  }
  function savedAtValue() { try { return +localStorage.getItem("sk_last_push") || 0; } catch (e) { return 0; } }
  function showVersion() {
    var el = document.getElementById("appVer");
    if (el) el.textContent = "v" + APP_VERSION;
  }
  function showSavedAt() {
    var el = document.getElementById("savedAt");
    if (!el) return;
    var t = savedAtValue();
    var offline = false;
    try { offline = (navigator.onLine === false); } catch (e) {}
    var key = activeProblem();
    if (key && benignSync(key)) offline = true;
    if (offline) {
      el.textContent = "Offline \u00b7 using the timings saved here";
      el.title = "No connection. Your timings are safe on this device and will sync when you are back online.";
      return;
    }
    el.textContent = t ? ("Last saved " + melbTime(t)) : "Not saved to GitHub yet";
    el.title = t ? ("Last push to GitHub: " + new Date(t).toISOString()) : "Nothing has been pushed from this device yet";
  }
  // a save from any device counts, so take the newest stamp we ever see
  function noteSavedAt(t) {
    t = +t || 0;
    if (!t) return;
    if (t > savedAtValue()) { try { localStorage.setItem("sk_last_push", String(t)); } catch (e) {} }
    showSavedAt();
  }
  function newestAt(o) {
    var best = 0;
    (function walk(x) {
      if (!x || typeof x !== "object") return;
      Object.keys(x).forEach(function (k) {
        if (k === "at") { var v = +x[k]; if (v > best) best = v; return; }
        walk(x[k]);
      });
    })(o);
    return best;
  }

  /* ---------- notation tokeniser ---------- */
  /* ---------- Latin letters in, Devanagari out ----------
     You can write in English letters and it comes out in Devanagari: sa re ga ma, or
     whole words like mahadev. The seven swar keep the spellings the app uses, so sa
     gives सा and ni gives नी rather than the bare स and नि. Anything already written
     in Devanagari is left exactly as it is. */
  var DEV_H = "\u094d";
  var TRANSLIT_C = [
    /* "Shri" is the honorific श्री - a long ई, and a PALATAL श, not the retroflex ष that a
       capital Sh gives elsewhere. "Shr"/"shr" is श्र. These come first because the table is
       read in order. */
    ["Shri","\u0936\u094d\u0930\u0940"],["shri","\u0936\u094d\u0930\u0940"],
    ["Shree","\u0936\u094d\u0930\u0940"],["shree","\u0936\u094d\u0930\u0940"],
    ["Shr","\u0936\u094d\u0930"],["shr","\u0936\u094d\u0930"],
    ["chh","\u091b"],["Ch","\u091b"],["kh","\u0916"],["gh","\u0918"],["ch","\u091a"],
    ["jh","\u091d"],["Th","\u0920"],["Dh","\u0922"],["th","\u0925"],["dh","\u0927"],
    ["ph","\u092b"],["bh","\u092d"],["sh","\u0936"],["Sh","\u0937"],
    ["ks","\u0915\u094d\u0937"],["tr","\u0924\u094d\u0930"],["gy","\u091c\u094d\u091e"],
    ["k","\u0915"],["g","\u0917"],["j","\u091c"],["T","\u091f"],["D","\u0921"],["N","\u0923"],
    ["t","\u0924"],["d","\u0926"],["n","\u0928"],["p","\u092a"],["b","\u092c"],["m","\u092e"],
    ["y","\u092f"],["r","\u0930"],["l","\u0932"],["v","\u0935"],["w","\u0935"],
    ["s","\u0938"],["h","\u0939"],["L","\u0933"]
  ];
  var TRANSLIT_V = [                      // the sign that follows a consonant
    ["ai","\u0948"],["au","\u094c"],["aa","\u093e"],["ii","\u0940"],["ee","\u0940"],
    ["uu","\u0942"],["oo","\u0942"],["A","\u093e"],["I","\u0940"],["U","\u0942"],
    ["i","\u093f"],["u","\u0941"],["e","\u0947"],["o","\u094b"],
    ["M","\u0902"],["H","\u0903"],["a",""]
  ];
  var TRANSLIT_VI = [                     // a vowel standing on its own
    ["ai","\u0910"],["au","\u0914"],["aa","\u0906"],["ii","\u0908"],["ee","\u0908"],
    ["uu","\u090a"],["oo","\u090a"],["A","\u0906"],["I","\u0908"],["U","\u090a"],
    ["i","\u0907"],["u","\u0909"],["e","\u090f"],["o","\u0913"],["a","\u0905"]
  ];
  var SARGAM = { sa: "\u0938\u093e", re: "\u0930\u0947", ri: "\u0930\u0947", ga: "\u0917",
                 ma: "\u092e", pa: "\u092a", dha: "\u0927", ni: "\u0928\u0940" };
  function pickTrans(list, str, i) {
    /* AN EXACT MATCH WINS FIRST, so a capital that means something - "Shri" is श्री, not the
       retroflex "shri" - keeps its meaning. Only then is the same stretch tried in lower case,
       which is what lets a line typed "Sa Re Ga Ma" convert at all: the tables are written in
       lower case, and a capital S used to fall through as a literal letter. */
    for (var k = 0; k < list.length; k++) {
      var p = list[k][0];
      if (str.substr(i, p.length) === p) return list[k];
    }
    for (var k2 = 0; k2 < list.length; k2++) {
      var p2 = list[k2][0];
      var got = str.substr(i, p2.length);
      if (got.length === p2.length && got.toLowerCase() === p2) return list[k2];
    }
    return null;
  }
  function toDev(str) {
    str = String(str == null ? "" : str);
    /* DEVANAGARI IS CARRIED AS WRITTEN. If a line already contains any Devanagari character,
       it is left exactly as it is - no transliteration, no cleaning, no rules. The converter
       is only for a line written in English letters. A mixed line counts as Devanagari: the
       owner's instruction is that what he typed in Devanagari comes back untouched. */
    if (/[\u0900-\u097F]/.test(str)) return str;
    if (!/[a-zA-Z]/.test(str)) return str;          // nothing to convert
    var out = "", i = 0, n = str.length;
    while (i < n) {
      var ch = str.charAt(i);
      if (!/[a-zA-Z]/.test(ch)) { out += ch; i++; continue; }
      /* s on its own is the avagraha ऽ — the sign for an अ swallowed by sandhi.
         स is written sa, and श is written sha. */
      /* "ng" is the anusvara, not न् + ग: rang is रंग, not रन्ग */
      if ((ch === "n" || ch === "N") && (str.charAt(i + 1) === "g" || str.charAt(i + 1) === "G")) {
        out += "\u0902"; i += 1; continue;      // the n becomes the dot; the g still sounds
      }
      if (ch === "s" || ch === "S") {
        var nx = str.charAt(i + 1);
        /* the avagraha is a STANDALONE s. Before another consonant it is a real स - this
           used to turn "sri" into ऽरि and "stri" into ऽत्रि. */
        if (!/[a-zA-Z]/.test(nx)) { out += "\u093d"; i++; continue; }
      }
      var c = pickTrans(TRANSLIT_C, str, i);
      if (c) {
        out += c[1]; i += c[0].length;
        var v = pickTrans(TRANSLIT_V, str, i);
        if (v) { out += v[1]; i += v[0].length; }
        else if (i < n && /[a-zA-Z]/.test(str.charAt(i)) &&
                 !/[\u093e-\u094c\u0962\u0963]$/.test(c[1])) out += DEV_H;   // kya -> क्य
        continue;                                    // a word-final consonant keeps its short a
      }
      var vi = pickTrans(TRANSLIT_VI, str, i);
      if (vi) { out += vi[1]; i += vi[0].length; continue; }
      out += ch; i++;
    }
    return out;
  }
  function devSwar(t) {
    var low = String(t == null ? "" : t).toLowerCase();
    var out = SARGAM[low] || toDev(t);
    /* NISHAD IS ALWAYS DEERGHA. ni already maps to नी, but text written as नि - by hand, or
       by the transliterator when two swar share one token ("nisa") - came out short. Every
       nishad is normalised here, so the note is written the same way wherever it is drawn,
       whatever the stored text says. Only sargam passes through this function; names and tab
       labels do not, so नित्य साधना is left alone. */
    return out.split("\u0928\u093f").join("\u0928\u0940");
  }

  /* The marks in front of a swar — ~ + ^ _ and the four ornaments. Split out so it can be
     run twice: once before the brackets are read, and once after, because "(re)~ga" puts the
     grace note first and the komal mark after it. Reading the marks only once left the ~
     unparsed and it was drawn as a literal tilde in front of the swar. */
  function takeMarks(t, st) {
    var g = 0;
    while (g++ < 12) {
      if (t.slice(0, 2) === "^^") { st.octUp = true; st.oct = 1; st.dbl = true; t = t.slice(2); continue; }
      if (t.slice(0, 2) === "__") { st.octDn = true; st.oct = -1; st.dbl = true; t = t.slice(2); continue; }
      if (t[0] === "^") { st.octUp = true; st.oct = 1; t = t.slice(1); continue; }
      if (t[0] === "_") { st.octDn = true; st.oct = -1; t = t.slice(1); continue; }
      if (t[0] === "~") { st.komal = true; t = t.slice(1); continue; }
      if (t[0] === "+") { st.tivra = true; t = t.slice(1); continue; }
      if (t[0] === "!") { st.orn = "\u0916\u091f\u0915\u093e"; t = t.slice(1); continue; }
      if (t[0] === "%") { st.orn = "\u091c\u093c\u092e\u091c\u093c\u092e\u093e"; t = t.slice(1); continue; }
      if (t[0] === "@") { st.orn = "\u0906\u0902\u0926\u094b\u0932\u0928"; t = t.slice(1); continue; }
      if (t[0] === "&") { st.orn = "\u0917\u092e\u0915"; t = t.slice(1); continue; }
      break;
    }
    return t;
  }
  
  function tokenize(text) {
    return text.split(/\s+/).filter(Boolean).map(function (tok) {
      var t = tok, mkOpen = false, mkClose = false, mkSpan = 1, mdOpen = false, mdClose = false, kanMk = false;
      /* If the braces sit inside the brackets — र({गरे}) — the murki belongs to the small
         note above, not to the whole swar. Only a brace outside the brackets wraps the
         main swar. */
      var pmk = /\(([^)]*)\)$/.exec(t);
      if (pmk && /[{}]/.test(pmk[1])) {
        kanMk = true;
        t = t.replace(/[{}]/g, "");           // keep the braces out of the kan text
      } else if (t.indexOf("{") >= 0 || t.indexOf("}") >= 0) {
        /* { ... }2 — the count after the closing brace says the group spreads over that
           many matras, so a long murki is not squeezed into a single beat. */
        var sp = /\}\s*[x\u00d7]?\s*(\d+)\s*$/.exec(t);
        if (sp) { mkSpan = parseInt(sp[1], 10); t = t.replace(/\}\s*[x\u00d7]?\s*\d+\s*$/, "}"); }
        mkOpen = t.indexOf("{") >= 0;
        mkClose = t.indexOf("}") >= 0;
        t = t.replace(/[{}]/g, "");
        /* {2.re.ma.pa} — the count comes first and the dots separate the swar */
        var lead = /^\s*(\d+)\s*[.\s]/.exec(t);
        if (lead) { mkSpan = parseInt(lead[1], 10); t = t.replace(/^\s*\d+\s*[.\s]/, ""); }
        t = t.replace(/\./g, " ");
      }
      /* < > wrap a meend — a slide from one swar to the next. Its curve is drawn above,
         so it is never confused with a murki's curve below. */
      if (t.indexOf("<") >= 0 || t.indexOf(">") >= 0) {
        mdOpen = t.indexOf("<") >= 0;
        mdClose = t.indexOf(">") >= 0;
        t = t.replace(/[<>]/g, "");
      }
      /* One dash on its own is an empty matra — leave the cell blank. Two or more
         dashes ask for a single dash to be shown instead. Every page, like the avagraha. */
      if (/^[-\u2010-\u2015\u2212]{2,}$/.test(t)) {
        return { sep: true, t: "\u2013", mkOpen: mkOpen, mkClose: mkClose, mkSpan: mkSpan, mdOpen: mdOpen, mdClose: mdClose };
      }
      if (/^[-\u2010-\u2015\u2212]$/.test(t)) {
        return { sep: false, t: "", oct: 0, komal: false, kan: "", kanKomal: false, kanOct: 0,
                 shruti: "", mkOpen: mkOpen, mkClose: mkClose, mkSpan: mkSpan, mdOpen: mdOpen, mdClose: mdClose };
      }
      if (t === "|" || t === "/" || t === "।" || t === ",") {
        return { sep: true, t: t === "," ? "," : "|", mkOpen: mkOpen, mkClose: mkClose, mkSpan: mkSpan, mdOpen: mdOpen, mdClose: mdClose };
      }
      if (!t) {                       // a brace standing on its own
        return { sep: false, t: "", oct: 0, komal: false, kan: "", kanKomal: false, kanOct: 0,
                 shruti: "", mkOpen: mkOpen, mkClose: mkClose, mkSpan: mkSpan, mdOpen: mdOpen, mdClose: mdClose };
      }
      var MK = { oct: 0, komal: false, octUp: false, octDn: false, dbl: false, tivra: false, orn: "" };
      t = takeMarks(t, MK);
      var kan = "", kanBelow = false, shruti = "", g2 = 0;
      while (g2++ < 4) {                                          // a swar may carry either or both
        /* WHERE THE BRACKETS SIT SAYS WHERE THE NOTE SITS.
             (ka)ma   the brackets come first, so the small note is drawn BELOW ma
             ma(ka)   the brackets come last, so it is drawn ABOVE ma
           The order is the whole notation: nothing extra to remember or type. */
        var kp = /^\(([^)]*)\)/.exec(t);
        if (kp) { kanBelow = true; kan = kp[1]; t = t.slice(kp[0].length); continue; }
        var km = /\(([^)]*)\)$/.exec(t);
        if (km) { kan = km[1]; t = t.slice(0, km.index); continue; }
        var sm = /\[([0-9\u0966-\u096f]*)\]$/.exec(t);               // shruti — which microtone of the 22
        if (sm) { shruti = sm[1]; t = t.slice(0, sm.index); continue; }
        break;
      }

        /* the brackets may come first, with the marks after them: (re)~ga */
        t = takeMarks(t, MK);
      if (t.indexOf("\u093c") >= 0) { MK.oct = -1; t = t.replace(/\u093c/g, ""); }
      // the small kan note can itself be komal, or sit in another octave
      var kanKomal = false, kanOct = 0, kanOctUp = false, kanOctDn = false, g4 = 0, kt = kan;
      while (g4++ < 4) {
        if (kt[0] === "~") { kanKomal = true; kt = kt.slice(1); continue; }
        if (kt[0] === "^") { kanOctUp = true; kanOct = 1; kt = kt.slice(1); continue; }
        if (kt[0] === "_") { kanOctDn = true; kanOct = -1; kt = kt.slice(1); continue; }
        break;
      }
      kan = kt;
      /* whatever was typed in English letters becomes Devanagari here */
      return { sep: false, t: devSwar(t), oct: MK.oct, octUp: MK.octUp, octDn: MK.octDn, komal: MK.komal,
               dbl: MK.dbl, tivra: MK.tivra, orn: MK.orn,
               kan: devSwar(kan), kanKomal: kanKomal, kanOct: kanOct, kanOctUp: kanOctUp, kanOctDn: kanOctDn,
               kanMk: kanMk, kanBelow: kanBelow, shruti: shruti, mkOpen: mkOpen, mkClose: mkClose, mkSpan: mkSpan, mdOpen: mdOpen, mdClose: mdClose };
    });
  }

  // one swar, with any of the three marks it may carry
  /* A token may hold more than one swar — two swar on a single matra, say.
     Each marker that follows a letter starts a new swar, so ~ग~रे is two komal
     swar rather than one swar with a stray tilde. */
  /* Split a group into its individual swar. It splits before every marker and
     before every swar letter, so ~गम becomes two swar that each carry the komal
     underline — the mark applies to the whole group, and each swar shows it. */
  var SWAR_START = /[\u0938\u0930\u0917\u092e\u092a\u0927\u0928]/;   // स र ग म प ध न
  function splitSwar(t) {
    /* Take each swar together with the marks written just before it, so a mark stays
       with its own swar: ग~म gives ["ग", "~म"] and the ~ marks म, while ~गम gives
       ["ग", "म"] and the ~ (lifted off the front) marks only ग. */
    var bits = t.match(/[~^_]*[\u0938\u0930\u0917\u092e\u092a\u0927\u0928][\u093e-\u094d\u0901\u0902]*/g);
    if (!bits || bits.length < 2) return null;   // a bar or a rest has no swar to split
    /* ONLY A TOKEN THAT IS ENTIRELY SARGAM IS SPLIT. This ran on the WORDS lane as well as
       the swar lane, and it dropped whatever its pattern did not match: "श्रीरंग" matched
       only र, रं and ग, so it was drawn as "रीरंग" - the श् and the ी thrown away. If the
       matches do not add up to the whole token, the token is not sargam and is left alone. */
    if (bits.join("") !== t) return null;
    var out = [];
    bits.forEach(function (b) {
      var komal = false, oct = 0, g = 0;
      while (g++ < 4) {
        if (b[0] === "~") { komal = true; b = b.slice(1); continue; }
        if (b[0] === "^") { oct = 1; b = b.slice(1); continue; }
        if (b[0] === "_") { oct = -1; b = b.slice(1); continue; }
        break;
      }
      if (b) out.push({ t: b, komal: komal, oct: oct });
    });
    return out.length > 1 ? out : null;
  }
  function swarEl(tk, unit, noteN, cgrp) {
    var parts = splitSwar(tk.t);
    if (parts) {                        // several swar inside one token
      var grp = document.createElement("span");
      grp.className = "sk-sw-grp";
      parts.forEach(function (p, i) {
        var sub = {};
        for (var k in tk) { if (Object.prototype.hasOwnProperty.call(tk, k)) sub[k] = tk[k]; }
        sub.t = p.t;
        /* A mark belongs to the swar it sits before. The marks the tokeniser lifted
           off the front were written before the first swar, so only that one takes
           them — ~गम underlines ग alone, and ~ग~म underlines both. */
        sub.komal = p.komal || (i === 0 && tk.komal);
        sub.tivra = (i === 0) && tk.tivra;
        sub.dbl = (i === 0) && tk.dbl;
        sub.orn = (i === 0) ? tk.orn : "";
        sub.oct = p.oct || (i === 0 ? tk.oct : 0);
        sub.octUp = (i === 0) && tk.octUp;      // the octave flags are separate fields,
        sub.octDn = (i === 0) && tk.octDn;      // so they must be cleared per part too
        if (p.oct === 1) { sub.octUp = true; sub.octDn = false; }
        if (p.oct === -1) { sub.octDn = true; sub.octUp = false; }
        sub.kan = ""; sub.shruti = "";            // a mark belongs to one swar
        grp.appendChild(oneSwar(sub, unit, noteN + i, cgrp));
      });
      return grp;
    }
    return oneSwar(tk, unit, noteN, cgrp);
  }
  /* the Devanagari name of a mark, shown when you hover it */
  function markName(tk) {
    var out = [];
    if (tk.tivra) out.push("\u0924\u0940\u0935\u094d\u0930");
    if (tk.komal) out.push("\u0915\u094b\u092e\u0932");
    if (tk.octUp || tk.oct === 1) out.push(tk.dbl ? "\u0905\u0924\u093f \u0924\u093e\u0930" : "\u0924\u093e\u0930 \u0938\u092a\u094d\u0924\u0915");
    if (tk.octDn || tk.oct === -1) out.push(tk.dbl ? "\u0905\u0924\u093f \u092e\u0902\u0926\u094d\u0930" : "\u092e\u0902\u0926\u094d\u0930 \u0938\u092a\u094d\u0924\u0915");
    if (tk.orn) out.push(tk.orn);
    if (tk.kan) out.push("\u0915\u0923");
    if (tk.t === "\u093d") return "\u0905\u0935\u0917\u094d\u0930\u0939";
    if (!out.length) return "\u0936\u0941\u0926\u094d\u0927 \u0938\u094d\u0935\u0930";
    return out.join(" ");
  }
  function oneSwar(tk, unit, noteN, cgrp) {
    var sw = document.createElement("span");
    sw.className = "sk-sw" + ((tk.octUp || tk.oct === 1) ? (tk.dbl ? " oct1 oct2" : " oct1") : "") +
      ((tk.octDn || tk.oct === -1) ? (tk.dbl ? " octm octm2" : " octm") : "") +
      (tk.komal ? " komal" : "") + (tk.tivra ? " tivra" : "") +
      ((tk.kan || tk.orn || tk.shruti) ? " has-mark" : "");
    sw.setAttribute("data-mark", markName(tk));
    /* THE ALTERNATING COLOURS NEED A GROUP TO DIVIDE BY. They were only applied when a taal
       said how many matras a vibhag holds, so a line with no taal - every alankar - came out
       in one colour. Four swars to a group when there is no taal to say otherwise. */
    /* THE COLOUR CHANGES AT EACH | IN THE NOTATION (v8.151.22). The caller counts the bars
       and hands the group number in; a line with no bar keeps the old rule - every unit
       swars, or four when the line carries no unit. */
    var _byBar = (typeof cgrp === "number");
    var _u = (unit > 1) ? unit : 4;
    var g = _byBar ? cgrp : Math.floor(noteN / _u);
    sw.className += (g % 2 ? " grpB" : " grpA") + (!_byBar && noteN % _u === 0 ? " gstart" : "");
    sw.textContent = tk.t;
    if (tk.kan) {                       // the small note rides above the main one
      sw.className += tk.kanBelow ? " kan-host kan-below" : " kan-host";
      var k = document.createElement("span");
      k.className = "kan" + (tk.kanBelow ? " below" : "") + (tk.kanKomal ? " komal" : "") +
        ((tk.kanOctUp || tk.kanOct === 1) ? " oct1" : "") +
        ((tk.kanOctDn || tk.kanOct === -1) ? " octm" : "") +
        (tk.kanMk ? " kan-mk" : "");       // a murki over the small notes themselves
      var kparts = splitSwar(tk.kan);
      if (kparts) {                        // the small note may hold two swar with their own marks
        kparts.forEach(function (p, i) {
          var ks = document.createElement("span");
          ks.className = "kan-p" + (p.komal || (i === 0 && tk.kanKomal) ? " komal" : "") +
            (((i === 0) && (tk.kanOctUp || tk.kanOct === 1)) || p.oct === 1 ? " oct1" : "") +
            (((i === 0) && (tk.kanOctDn || tk.kanOct === -1)) || p.oct === -1 ? " octm" : "");
          ks.textContent = p.t;
          k.appendChild(ks);
        });
      } else {
        k.textContent = tk.kan;
      }
      sw.appendChild(k);
    }
    if (tk.orn) {                       // khatka, zamzama, andolan, gamak — named above the swar
      sw.className += " orn-host";
      var ornEl = document.createElement("span");
      ornEl.className = "orn"; ornEl.textContent = tk.orn;
      ornEl.setAttribute("data-mark", tk.orn);
      sw.appendChild(ornEl);
    }
    if (tk.shruti) {                    // the shruti number sits at the top right
      sw.className += " shr-host";
      var sh = document.createElement("span");
      sh.className = "shr"; sh.textContent = tk.shruti;
      sh.setAttribute("data-mark", "\u0936\u094d\u0930\u0941\u0924\u093f");
      sw.appendChild(sh);
    }
    return sw;
  }
  function sepEl(txt) {
    var sp = document.createElement("span");
    sp.className = "sk-sep"; sp.textContent = txt;
    sp.setAttribute("data-mark", txt === "|" ? "\u0935\u093f\u092d\u093e\u0917" : "\u0935\u093f\u0936\u094d\u0930\u093e\u092e");
    return sp;
  }

  /* ---------- media url ---------- */
  /* WHICH AUDIO FILES ARE IN THE REPO (v8.15150). A recording whose file is not there cannot
     play, so it is not shown: the repo's audio folder is read (with the token when there is
     one) and every recording of our own whose file is missing is marked. Only files of our
     own are checked - a recording that is a direct link or a Drive id plays from there. */
  var AUDIO_LIST_URL = "https://api.github.com/repos/akshaybangalorekar/swar/contents/audio";
  var AUDIO_FILES = null;                       // { at, names: {file: 1} }
  function audioListingLoad() {
    try {
      var j = JSON.parse(localStorage.getItem("sk_audio_list") || "null");
      if (j && j.names) AUDIO_FILES = j;
    } catch (e) {}
  }
  function audioListingNote(fname) {
    if (!AUDIO_FILES || !AUDIO_FILES.names || !fname) return;
    AUDIO_FILES.names[fname] = 1;
    try { localStorage.setItem("sk_audio_list", JSON.stringify(AUDIO_FILES)); } catch (e) {}
  }
  function audioListingRefresh() {
    var tok = getToken();
    var h = tok ? ghHdr(tok) : { "Accept": "application/vnd.github+json" };
    return fetch(AUDIO_LIST_URL + "?t=" + Date.now(), { headers: h, cache: "no-store" })
      .then(function (r) { return r && r.ok ? r.json() : null; })
      .then(function (arr) {
        if (!arr || !arr.length) return null;
        var names = {};
        arr.forEach(function (x) { if (x && x.type === "file" && x.name) names[x.name] = 1; });
        AUDIO_FILES = { at: Date.now(), names: names };
        try { localStorage.setItem("sk_audio_list", JSON.stringify(AUDIO_FILES)); } catch (e) {}
        try { markMissingAudio(); } catch (e) {}
        try { renderStage(lesson(state.lessonId)); } catch (e) {}
        return names;
      })
      .catch(function () { return null; });
  }
  function audioFileOf(m) {
    var id = String((m && m.id) || "");
    if (!id) return "";
    return /\.(mp3|m4a|aac|ogg|wav|webm)$/i.test(id) ? id : id + ".mp3";
  }
  function isOwnAudioFile(m) { return !m.src && /^f_/.test(String(m.aid || "")); }
  function markMissingAudio() {
    if (!AUDIO_FILES || !AUDIO_FILES.names) return;
    D.lessons.forEach(function (l) {
      (l.media || []).forEach(function (m) {
        if (!m || m.kind !== "audio" || !isOwnAudioFile(m)) return;
        m.missing = !AUDIO_FILES.names[audioFileOf(m)];
      });
    });
  }
  function audioSources(m) {
    /* a file you added may be a direct link to the audio itself, like the pre-loaded ones.
       Those can be seeked and timed; a Drive page cannot. */
    if (m && m.src) return [m.src];
    /* A FILE WHOSE NAME CARRIES ITS OWN EXTENSION (v8.151.30). अलंकार १५ शुद्ध was added as
       "अलंकार-१५-शुद्ध.m4a": the extension is part of its id, and the file in the repo is
       अलंकार-१५-शुद्ध.m4a. ".mp3" was appended to that, giving …-शुद्ध.m4a.mp3, which is
       nowhere - so the recording never loaded and its offset never played. */
    var id = String((m && m.id) || "");
    var file = /\.(mp3|m4a|aac|ogg|wav|webm)$/i.test(id) ? id : id + ".mp3";
    return [
      "audio/" + encodeURIComponent(file),   // a Devanagari name is not a valid URL as it stands
      "https://raw.githubusercontent.com/akshaybangalorekar/swar/main/audio/" + encodeURIComponent(file),
      "https://drive.usercontent.google.com/download?id=" + encodeURIComponent(id) + "&export=download&confirm=t"
    ];
  }
  function videoSrc(m) {
    /* A YOUTUBE VIDEO HAS NO FILE TO STREAM HERE - it plays in YouTube's own player
       (mediaURL), so there is no src for a <video> element. */
    if (m && m.yt) return "";
    return "https://drive.usercontent.google.com/download?id=" + m.id + "&export=download&confirm=t";
  }
  function mediaURL(m) {
    if (m.kind === "video") {
      /* ONE PLACE THAT KNOWS WHERE A VIDEO LIVES: Google Drive or YouTube (v8.151.0). */
      if (m.yt) return "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(m.id) +
                       "?rel=0&modestbranding=1&iv_load_policy=3&playsinline=1";
      return "https://drive.google.com/file/d/" + m.id + "/preview";
    }
    return audioSources(m)[0];
  }


  /* ---------- making the right file impossible to get wrong ----------
     The rule decides which recording a line belongs to; this is the belt to that braces. The
     saved times themselves are put where they belong, on every device, every time the app
     opens. A time sitting on a recording whose own name says it does not hold that line is
     moved to the recording that does. So even if some later version of the app lost the rule,
     or a device still carried times from an older set of files, the sound and the offset
     beside it would still agree. Nothing is deleted - a time is only ever moved, and only
     when another recording's name claims that line. */
  function tidyMarks() {
    var moved = 0;
    Object.keys(state.sharedMarks || {}).forEach(function (lid) {
      var l = lesson(lid); if (!l) return;
      var byLesson = state.sharedMarks[lid];
      Object.keys(byLesson).forEach(function (tr) {
        var m = l.media[+tr]; if (!m) return;
        var rng = mnRange(m.name); if (!rng) return;
        var lines = byLesson[tr];
        Object.keys(lines).forEach(function (li) {
          var num = mnLineNo((l.lines[+li] || {}).label);
          if (num == null) return;
          if (num >= rng.lo && num <= rng.hi) return;
          var dest = null;
          Object.keys(l.media).forEach(function (t2) {
            var r2 = mnRange((l.media[+t2] || {}).name);
            if (r2 && num >= r2.lo && num <= r2.hi) dest = t2;
          });
          if (dest == null || dest === tr) return;
          byLesson[dest] = byLesson[dest] || {};
          if (!byLesson[dest][li]) byLesson[dest][li] = lines[li];
          delete lines[li];
          moved++;
        });
      });
    });
    if (moved) {
      try { localStorage.setItem("sk_shared_marks", JSON.stringify(state.sharedMarks)); } catch (e) {}
      try { localStorage.setItem("sk_shared_at", String(Date.now())); } catch (e) {}
      try { if (typeof marksSchedulePush === "function") marksSchedulePush(); } catch (e) {}
    }
    return moved;
  }
  /* ---------- मंच: the performance record ----------
     Each entry is one past performance: { id (the YouTube video), name, by, date, place, at }.
     Stored on this device and pushed to the repo, so it reaches
     every device and survives a cleared browser. */
  var MANCH = "https://api.github.com/repos/akshaybangalorekar/swar/contents/manch.json";
  function manchLoad() {
    try {
      var raw = JSON.parse(localStorage.getItem("sk_manch") || "null");
      if (raw && raw.list) { state.manch = raw.list || []; state.manchAt = raw.at || 0; }
      else { state.manch = []; state.manchAt = 0; }
    } catch (e) { state.manch = []; state.manchAt = 0; }
    try { state.manchSort = localStorage.getItem("sk_manch_sort") || "date"; } catch (e) { state.manchSort = "date"; }
  try { state.manchFilter = localStorage.getItem("sk_manch_filter") || "all"; } catch (e) { state.manchFilter = "all"; }
  }
  function manchWriteLocal() {
    try { localStorage.setItem("sk_manch", JSON.stringify({ at: state.manchAt, list: state.manch })); } catch (e) {}
  }
  function manchSave() { state.manchAt = Date.now(); manchWriteLocal(); manchSchedulePush(); }
  /* one debounce shared by all three list files */
  var listTimers = {};
  function listSchedulePush(key, fn) {
    if (!getToken() || listTimers[key]) return;
    listTimers[key] = setTimeout(function () { listTimers[key] = 0; fn(); }, 2500);
  }

  function manchSchedulePush() { listSchedulePush("manch", manchPush); }
  function manchPush(cb) {
    listPush(MANCH, "Update \u092e\u0902\u091a", function () { return state.manch || []; }, cb);
  }
  function manchPull(cb) {
    listPull(MANCH, "manch.json", function (j) {
    noteSavedAt(j.at);
    if ((j.at || 0) > (state.manchAt || 0)) {
    state.manch = j.list || []; state.manchAt = j.at || 0;
    manchWriteLocal();
    if (state.group === "\u092e\u0902\u091a") { renderList(); renderManchStage(); }
  }
    }, cb);
  }


  /* A performance video is usually named with everything in it:
       "Atharv - Bada Khayal - Pune - 12 Aug 2024"
     So the year, the place and the details can be read from the name itself. */
  var MN_CITIES = ["pune","mumbai","bombay","bengaluru","bangalore","delhi","new delhi","chennai","madras",
    "kolkata","calcutta","hyderabad","nashik","nasik","nagpur","kolhapur","indore","bhopal","jaipur",
    "ahmedabad","surat","lucknow","varanasi","banaras","goa","panaji","kochi","cochin","mysore","mysuru",
    "thane","aurangabad","sangli","satara","belgaum","belagavi","hubli","mangalore","mangaluru",
    "coimbatore","madurai","visakhapatnam","vizag","bhubaneswar","patna","ranchi","guwahati","amritsar",
    "chandigarh","dehradun","shimla","jodhpur","udaipur","gwalior","jabalpur","rajkot","vadodara",
    "solapur","amravati","akola","latur","nanded","dharwad","davangere","shivamogga","tumkur","kerala",
    "london","dubai","singapore","toronto","new jersey","california","houston","london uk"];
  function mnTitleParts(title) {
    var t = String(title || "");
    var parts = t.split(/\s*[|\u2022\u00b7\u2013\u2014]\s*|\s+-\s+|\s*,\s*/).map(function (x) { return x.trim(); })
                 .filter(function (x) { return x.length; });
    var year = "", place = "", rest = [];
    parts.forEach(function (p) {
      var y = p.match(/\b(19|20)\d{2}\b/);
      if (y && !year) { year = y[0]; }
      var low = p.toLowerCase();
      var hit = null;
      for (var i = 0; i < MN_CITIES.length; i++) {
        if (low === MN_CITIES[i] || new RegExp("\\b" + MN_CITIES[i] + "\\b").test(low)) { hit = p; break; }
      }
      if (hit && !place) {
        /* when the name has no separators the whole thing matches, so take just the city */
        var w = low.match(new RegExp("\\b(" + MN_CITIES[i] + ")\\b", "i"));
        var city = w ? w[1] : (low === MN_CITIES[i] ? p : "");
        if (city) place = city.charAt(0).toUpperCase() + city.slice(1);
      }
      if (!y && !hit) rest.push(p);
    });
    /* if no separator was used, still try to pull the year out of the whole name */
    if (!year) { var m = t.match(/\b(19|20)\d{2}\b/); if (m) year = m[0]; }
    var name = rest.join(" \u00b7 ") || t;
    /* the year and the place out of the name itself */
    name = name.replace(/\b(19|20)\d{2}\b/g, "").replace(/\s{2,}/g, " ").replace(/^[\s\u00b7-]+|[\s\u00b7-]+$/g, "");
    return { year: year, place: place, name: name || t };
  }
  /* the video id out of any shape of YouTube link */
  function ytId(u) {
    u = String(u || "").trim();
    var m1 = u.match(/[?&]v=([A-Za-z0-9_-]{6,})/);
    if (m1) return m1[1];
    var m2 = u.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/);
    if (m2) return m2[1];
    var m3 = u.match(/\/embed\/([A-Za-z0-9_-]{6,})/);
    if (m3) return m3[1];
    var m4 = u.match(/\/shorts\/([A-Za-z0-9_-]{6,})/);
    if (m4) return m4[1];
    return /^[A-Za-z0-9_-]{11}$/.test(u) ? u : "";
  }

  /* the year of an entry's date, for grouping. Anything unreadable sorts last. */
  function manchYear(e) {
    var m = String(e.date || "").match(/(\d{4})/);
    return m ? m[1] : "";
  }
  /* grouped by year, newest first when sorting by date */
  function manchRemove(i) {
    var e = state.manch[i] || {};
    askConfirm("Remove the performance \u201c" + (e.name || "this one") + "\u201d?\n\nYou can put it back with Revert.",
      function () {
        pushHistory("removed the performance \u201c" + (e.name || "unnamed") + "\u201d");
        state.manch.splice(i, 1); manchSave(); renderList(); renderManchStage();
        mkMsg("Removed \u201c" + (e.name || "that performance") + "\u201d \u2014 press Revert to put it back.");
      });
  }
  /* ask YouTube for the title and the channel - it allows this app's address to read them */
  function manchFetchTitle(id, then) {
    fetch("https://www.youtube.com/oembed?url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id) + "&format=json")
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (then) then(j || null); })
      .catch(function () { if (then) then(null); });
  }

  /* the page: a player for the chosen performance, then the list grouped by year */

  /* --------------------------------------------------------------------------
     मंच - the performance shelf.

     The rail is a list of YEARS, not of performances: the page already lists the
     performances, and showing the same sixteen names twice, once in a narrow column
     and once on the page, was noise. "All" is the first entry and shows everything;
     picking a year narrows the shelf to that year.
     -------------------------------------------------------------------------- */
  function mnCleanName(n) {
    /* one title still carried a pasted YouTube address inside it */
    return String(n || "").replace(/https?:\/\/\S+/gi, "").replace(/\s{2,}/g, " ").trim();
  }
  function mnYears() {
    var seen = {}, out = [];
    state.manch.forEach(function (e) {
      var y = manchYear(e);
      if (y && !seen[y]) { seen[y] = 1; out.push(y); }
    });
    out.sort(function (a, b) { return (+b) - (+a); });   // newest first
    return out;
  }
  function mnFilter() { return state.manchFilter || "all"; }
  function mnFiltered() {
    var f = mnFilter();
    if (f === "all") return state.manch.slice();
    return state.manch.filter(function (e) { return manchYear(e) === f; });
  }
  function mnThumb(id) { return "https://img.youtube.com/vi/" + encodeURIComponent(id) + "/mqdefault.jpg"; }
  function mnSetFilter(y) {
    state.manchFilter = y;
    try { localStorage.setItem("sk_manch_filter", y); } catch (e) {}
    /* a performance from another year is no longer on the shelf */
    var cur = state.manchIdx != null ? state.manch[state.manchIdx] : null;
    if (cur && y !== "all" && manchYear(cur) !== y) state.manchIdx = null;
    renderList(); renderManchStage();
  }

  function renderManchStage() {
    var st = $("#stage"); if (!st) return;
    var f = mnFilter();
    var shown = mnFiltered();
    var cur = state.manchIdx != null ? state.manch[state.manchIdx] : null;
    if (cur && f !== "all" && manchYear(cur) !== f) cur = null;

    var html = '<div class="mn-head"><div class="mn-h1">\u092e\u0902\u091a</div>' +
      '<div class="mn-count">' +
        (f === "all"
          ? state.manch.length + " performance" + (state.manch.length === 1 ? "" : "s")
          : shown.length + " in " + f) +
      '</div></div>';

    if (!state.manch.length) {
      html += '<div class="mn-empty">No performances yet.' +
        (state.canEdit ? " Add one below \u2014 paste a YouTube link." : "") + "</div>";
      st.innerHTML = html;
      return;
    }

    /* the player, when one has been chosen */
    if (cur) {
      html += '<div class="mn-now-card">' +
        '<div class="mn-vid"><iframe id="mnFrame" src="https://www.youtube-nocookie.com/embed/' + cur.id +
          '?rel=0&modestbranding=1&iv_load_policy=3&playsinline=1" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" ' +
          'allowfullscreen loading="lazy"></iframe></div>' +
        '<div class="mn-now-meta">' +
          '<div class="mn-now-t">' + esc(mnCleanName(cur.name) || "Untitled performance") + '</div>' +
          '<div class="mn-now-s">' + esc([manchYear(cur), cur.place].filter(Boolean).join(" \u00b7 ")) + '</div>' +
          '<a class="mn-yt" href="https://www.youtube.com/watch?v=' + cur.id +
            '" target="_blank" rel="noopener">Open on YouTube \u2197</a>' +
        '</div></div>';
    }

    /* THE ADD FORM IS IN THE RAIL NOW, with every other + Add in the app. A form sitting on the
       page was the only one that worked that way. */

    /* the shelf: a card per performance, grouped by year when showing everything */
    var groups = [];
    if (f === "all") {
      var seen = {};
      shown.forEach(function (e) {
        var y = manchYear(e) || "\u2014";
        if (!seen[y]) { seen[y] = { year: y, items: [] }; groups.push(seen[y]); }
        seen[y].items.push(e);
      });
      groups.sort(function (a, b) { return (+b.year) - (+a.year); });
    } else {
      groups.push({ year: "", items: shown });
    }

    groups.forEach(function (g) {
      html += '<section class="mn-sec">' +
        (g.year ? '<h2 class="mn-yr-h">' + esc(g.year) + '</h2>' : "") +
        '<div class="mn-grid">' +
        g.items.map(function (e) {
          var i = state.manch.indexOf(e);
          var on = (state.manchIdx === i) ? " on" : "";
          return '<div class="mn-card' + on + '">' +
            '<button class="mn-hit" data-i="' + i + '" title="Play this performance">' +
              '<span class="mn-thumb" style="background-image:url(\'' + mnThumb(e.id) + '\')">' +
                '<span class="mn-play">' + ico("play") + '</span></span>' +
              '<span class="mn-body">' +
                '<span class="mn-t">' + esc(mnCleanName(e.name) || "Untitled performance") + '</span>' +
                '<span class="mn-s">' + esc([manchYear(e), e.place].filter(Boolean).join(" \u00b7 ")) + '</span>' +
              '</span>' +
            '</button>' +
            (state.canEdit ? '<button class="mn-del" data-i="' + i + '" title="Remove this performance">' + ico("close") + '</button>' : "") +
          '</div>';
        }).join("") + '</div></section>';
    });

    st.innerHTML = html;

    Array.prototype.forEach.call(st.querySelectorAll(".mn-hit"), function (b) {
      b.onclick = function () {
        var i = +b.dataset.i;
        state.manchIdx = (state.manchIdx === i) ? null : i;
        renderManchStage();
        if (state.manchIdx != null) {
          try { $("#stage").scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) {}
        }
      };
    });
    Array.prototype.forEach.call(st.querySelectorAll(".mn-del"), function (b) {
      b.onclick = function () { manchRemove(+b.dataset.i); };
    });
    var go = $("#mnGo");
    if (go) go.onclick = function () {
      var link = ($("#mnLink") || {}).value || "";
      var date = ($("#mnDate") || {}).value || "";
      var place = ($("#mnPlace") || {}).value || "";
      var id = ytId(link);
      if (!id) { mkMsg("That does not look like a YouTube link."); return; }
      state.manch.push({ id: id, name: "", by: "", date: date, place: place, at: Date.now() });
      var i = state.manch.length - 1;
      manchSave(); renderList(); renderManchStage();
      manchFetchTitle(id, function (j) {
        if (!j || !j.title) return;
        var p = mnTitleParts(j.title);
        state.manch[i].name = p.name || j.title;
        if (!state.manch[i].date && p.year) state.manch[i].date = p.year;
        if (!state.manch[i].place && p.place) state.manch[i].place = p.place;
        state.manch[i].by = "";
        manchSave(); renderList(); renderManchStage();
      });
    };
  }

  /* ---------- + ADD A PERFORMANCE, FROM THE RAIL ---------- */
  function askNewManch() {
    wizardOpen(
      '<div class="set-h">Add a performance</div>' +
      '<div class="set-lab">Paste the YouTube link. The name, the year and the place are read from the video title.</div>' +
      '<label class="wiz-l">YouTube link</label>' +
      '<input id="wizMnLink" class="set-input" type="url" placeholder="https://www.youtube.com/watch?v=..." autocomplete="off">' +
      '<div class="wiz-row">' +
        '<div><label class="wiz-l">Date (optional)</label><input id="wizMnDate" class="set-input" type="text" placeholder="e.g. 2024"></div>' +
        '<div><label class="wiz-l">Place (optional)</label><input id="wizMnPlace" class="set-input" type="text" placeholder="e.g. Gwalior"></div>' +
      '</div>' +
      '<div class="set-actions">' +
        '<button class="sk-btn wiz-go" id="wizMnGo">Add it</button>' +
        '<button class="sk-btn" id="wizCancel">Cancel</button>' +
      '</div><div class="set-msg" id="wizMsg"></div>'
    );
    var go = $("#wizMnGo");
    if (go) go.onclick = function () {
      var link = ($("#wizMnLink") || {}).value || "";
      var id = ytId(link);
      if (!id) { mkMsg("That does not look like a YouTube link."); return; }
      var date = ($("#wizMnDate") || {}).value || "";
      var place = ($("#wizMnPlace") || {}).value || "";
      wizardClose();
      state.manch.push({ id: id, name: "", by: "", date: date, place: place, at: Date.now() });
      var i = state.manch.length - 1;
      manchSave(); renderList(); renderManchStage();
      manchFetchTitle(id, function (j) {
        if (!j || !j.title) return;
        var p = mnTitleParts(j.title);
        state.manch[i].name = p.name || j.title;
        if (!state.manch[i].date && p.year) state.manch[i].date = p.year;
        if (!state.manch[i].place && p.place) state.manch[i].place = p.place;
        manchSave(); renderList(); renderManchStage();
      });
      try { mkMsg("Added the performance."); } catch (e) {}
    };
  }

  function renderManchRail() {
    var el = $("#list"); if (!el) return;
    el.classList.add("sections");
    /* the मंच page has no lesson id, so its edit key is empty - editing is "on" for it whenever
       the switch is on for anything, which is what state.editPage records */
    var canAdd = state.canEdit || !!state.editPage;
    var addBtn = canAdd
      ? '<div class="sk-sec"><button class="sk-btn sk-addraag" id="btnAddManch" type="button">+ Add a performance</button></div>'
      : "";
    if (!state.manch.length) {
      el.innerHTML = '<div class="sk-sec"><div class="sk-empty" style="padding:24px 8px">No performances yet.</div></div>' + addBtn;
      var mb0 = el.querySelector("#btnAddManch");
      if (mb0) mb0.onclick = function () { askNewManch(); };
      return;
    }
    var f = mnFilter(), years = mnYears();
    var total = state.manch.length;
    el.innerHTML =
      '<div class="sk-sec"><div class="sk-sec-h">\u092e\u0902\u091a</div>' +
        '<div class="sk-row"><button class="sk-item mn-yr' + (f === "all" ? " on" : "") + '" data-y="all">' +
          'All <span class="mn-yrn">' + total + '</span></button></div>' +
        years.map(function (y) {
          var n = state.manch.filter(function (e) { return manchYear(e) === y; }).length;
          return '<div class="sk-row"><button class="sk-item mn-yr' + (f === y ? " on" : "") +
            '" data-y="' + y + '">' + esc(y) + ' <span class="mn-yrn">' + n + '</span></button></div>';
        }).join("") +
      '</div>';
    el.innerHTML += addBtn;
    var mb = el.querySelector("#btnAddManch");
    if (mb) mb.onclick = function () { askNewManch(); };
    Array.prototype.forEach.call(el.querySelectorAll(".mn-yr"), function (b) {
      b.onclick = function () { mnSetFilter(b.dataset.y); };
    });
  }

  /* ==========================================================================
     GUIDED CREATION - adding a raag or a bandish without touching code.

     The one thing a new bandish needs and cannot guess is its taal, because the taal
     decides the matra count and where the vibhag bars fall. So the app asks. Picking a
     taal fills in the matras and the vibhag, and both stay editable, because a family's
     version of a taal can differ from the book's.
     ========================================================================== */
  var TAALS = [
    { n: "तीन ताल",        m: 16, v: [4, 4, 4, 4] },
    { n: "झप ताल",         m: 10, v: [2, 3, 2, 3] },
    { n: "एक ताल",         m: 12, v: [4, 4, 4] },
    { n: "चौ ताल",         m: 12, v: [4, 4, 4] },
    { n: "आड़ा चौताल",     m: 14, v: [2, 4, 4, 4] },
    { n: "सूल ताल",        m: 10, v: [2, 2, 2, 2, 2] },
    { n: "दादरा",          m: 6,  v: [3, 3] },
    { n: "केहेरवा",        m: 8,  v: [4, 4] },
    { n: "रूपक",           m: 7,  v: [3, 2, 2] },
    { n: "तीव्रा",         m: 7,  v: [3, 2, 2] },
    { n: "पंजाबी",         m: 16, v: [4, 4, 4, 4] },
    { n: "भजन",            m: 8,  v: [4, 4] }
  ];
  /* The data writes "तीनताल" while the taal list writes "तीन ताल". They are the same taal, and
     an exact comparison left the index's dropdown blank for every bandish that came with a
     raag. Spaces are ignored now. */
  function taalKey(n) { return String(n == null ? "" : n).replace(/\s+/g, "").trim(); }
  function taalByName(n) {
    var k = taalKey(n);
    for (var i = 0; i < TAALS.length; i++) if (taalKey(TAALS[i].n) === k) return TAALS[i];
    return null;
  }
  function vibhagText(v) { return (v || []).join("+"); }
  function parseVibhag(t) {
    var parts = String(t || "").split(/[+,]/).map(function (x) { return parseInt(x, 10); })
      .filter(function (x) { return x > 0; });
    var sum = 0;
    parts.forEach(function (x) { sum += x; });
    return { parts: parts, sum: sum };
  }

  /* one modal, used by both flows */
  function wizardOpen(html) {
    var m = $("#skWizard");
    if (!m) {
      m = document.createElement("div");
      m.id = "skWizard"; m.className = "sk-modal";
      m.innerHTML = '<div class="sk-modal-box wiz-box" id="wizBox"></div>';
      document.body.appendChild(m);
    }
    $("#wizBox").innerHTML = html;
    m.classList.add("on");
    m.onclick = function (ev) { if (ev.target === m) wizardClose(); };
    var first = $("#wizBox input, #wizBox select");
    if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 60);
  }
  function wizardClose() { var m = $("#skWizard"); if (m) m.classList.remove("on"); }

  function taalOptions(sel) {
    return TAALS.map(function (t) {
      return '<option value="' + esc(t.n) + '"' + (t.n === sel ? " selected" : "") + ">" +
        esc(t.n) + "  \u00b7  " + t.m + " \u092e\u093e\u0924\u094d\u0930\u093e</option>";
    }).join("");
  }
  /* the little line that confirms what will be built */
  function wizSummary(m, v) {
    var p = parseVibhag(v);
    var ok = p.sum === (+m || 0);
    return '<div class="wiz-sum' + (ok ? "" : " bad") + '" id="wizSum">' +
      (ok ? "\u2713 " : "\u26a0 ") + p.sum + " of " + m + " matras" +
      (ok ? "" : " \u2014 the vibhag must add up to the matra count") + "</div>";
  }
  function wizWire() {
    var sel = $("#wizTaal"), mIn = $("#wizMatras"), vIn = $("#wizVibhag"), sum = $("#wizSum");
    function refresh() {
      var m = parseInt(mIn.value, 10) || 0;
      sum.outerHTML = wizSummary(m, vIn.value);
    }
    if (sel) sel.onchange = function () {
      var t = taalByName(sel.value);
      if (t) { mIn.value = t.m; vIn.value = vibhagText(t.v); }
      refresh();
    };
    if (mIn) mIn.oninput = refresh;
    if (vIn) vIn.oninput = refresh;
  }

  /* ---------- Add a bandish ---------- */
  function askNewBandish(l) {
    if (!l) return;
    var sib = null;
    (l.lines || []).forEach(function (ln) { if (!sib && ln.bandish) sib = ln.bandish; });
    var startTaal = sib && sib.taal ? sib.taal : "\u0924\u0940\u0928 \u0924\u093e\u0932";
    var t = taalByName(startTaal) || TAALS[0];
    var m = sib ? (sib.matras || t.m) : t.m;
    var v = sib && sib.vibhag && sib.vibhag.length ? sib.vibhag : t.v;

    wizardOpen(
      '<div class="set-h">Add a bandish</div>' +
      '<div class="set-lab">It is numbered for you \u2014 change the name if you like.</div>' +
      '<label class="wiz-l">Name</label>' +
      '<input id="wizName" class="set-input" type="text" value="' + esc(nextBandishName(l)) + '" placeholder="e.g. Sakhi Mori" autocomplete="off">' +
      '<label class="wiz-l">Taal</label>' +
      '<select id="wizTaal" class="set-input">' + taalOptions(t.n) + "</select>" +
      '<div class="wiz-row">' +
        '<div><label class="wiz-l">Matras</label>' +
        '<input id="wizMatras" class="set-input" type="number" min="2" max="64" value="' + m + '"></div>' +
        '<div><label class="wiz-l">Vibhag</label>' +
        '<input id="wizVibhag" class="set-input" type="text" value="' + esc(vibhagText(v)) + '"></div>' +
      "</div>" +
      wizSummary(m, vibhagText(v)) +
      '<div class="wiz-sep">Recordings for this bandish only \u2014 optional</div>' +
      '<label class="wiz-l">Video link</label>' +
      '<input id="wizVideo" class="set-input" type="url" placeholder="YouTube or Drive link \u2014 plays in the app">' +
      '<label class="wiz-l">Audio link</label>' +
      '<input id="wizAudio" class="set-input" type="url" placeholder="mp3 link \u2014 this is what sets the offsets">' +
      '<label class="wiz-l">Reference photo (optional)</label>' +
      '<input id="wizPhoto" class="set-input wiz-file" type="file" accept="image/*">' +
      '<div class="set-actions">' +
        '<button class="sk-btn wiz-go" id="wizGo">Create the bandish</button>' +
        '<button class="sk-btn" id="wizCancel">Cancel</button>' +
      "</div>" +
      '<div class="set-msg" id="wizMsg"></div>'
    );
    wizWire();
    $("#wizCancel").onclick = wizardClose;
    $("#wizGo").onclick = function () {
      var nm = ($("#wizName").value || "").trim();
      var mm = parseInt($("#wizMatras").value, 10) || 0;
      var vv = parseVibhag($("#wizVibhag").value);
      var msg = $("#wizMsg");
      /* numbered by default, so an empty box is not an error */
      if (!nm) nm = nextBandishName(l);
      if (mm < 2) { msg.textContent = "The matra count must be at least 2."; return; }
      if (vv.sum !== mm) {
        msg.textContent = "The vibhag adds up to " + vv.sum + ", but you said " + mm + " matras.";
        return;
      }
      var chosenTaal = ($("#wizTaal") || {}).value || startTaal;   // the taal actually picked
      var phInp = $("#wizPhoto");
      var phFile = phInp && phInp.files && phInp.files[0];
      var vLink = ($("#wizVideo") || {}).value || "";
      var aLink = ($("#wizAudio") || {}).value || "";
      wizardClose();
      addBandishWith(l, { name: nm, taalName: chosenTaal, matras: mm, vibhag: vv.parts,
                          video: vLink.trim(), audio: aLink.trim(), photo: phFile });
    };
  }

  /* build the two parts with the chosen taal */
  function addBandishWith(l, spec) {
    spec = spec || {};
    var nm = spec.name || nextBandishName(l);
    var taalName = spec.taalName || (spec.taal ? spec.taal.n : "\u0924\u0940\u0928 \u0924\u093e\u0932");
    var m = spec.matras || 16;
    var vib = (spec.vibhag && spec.vibhag.length ? spec.vibhag : [4, 4, 4, 4]).slice();
    pushHistory("added the bandish " + nm);
    histQuiet(function () { ["Sthayi", "Antara"].forEach(function (part) {
      var idx = nextAddIndex(l.id), sw = [], ly = [];
      for (var i = 0; i < m; i++) { sw.push("-"); ly.push(""); }
      setLineEdit(l.id, String(idx), {
        t: "", label: "Bandish " + nm + " (" + part + ")", sect: "bandish",
        bd: { taal: taalName, matras: m, vibhag: vib },
        b: { "0": { swar: sw, lyric: ly } }
      });
    }); });
    applyAdds();

    /* Attach the recordings to THIS bandish only, tagged with its number so no other
       bandish inherits them. The audio is what the offsets are set against; the video
       plays in the app. */
    var num = String(bandishNames(l).length);
    var added = 0;
    function attach(kind, url) {
      var id = driveId(url) || url;
      if (!id) return;
      l.media = l.media || [];
      l.media.push({ kind: kind, id: id, name: nm + " (" + kind + ")", bnd: num });
      added++;
    }
    if (spec.video) attach("video", spec.video);
    if (spec.audio) attach("audio", spec.audio);
    if (added) { try { if (typeof marksSchedulePush === "function") marksSchedulePush(); } catch (e) {} }

    if (spec.photo) {
      var bKey = "bandish:" + num;
      shrinkPhoto(spec.photo, function (data) {
        if (!data) return;
        state.photos = state.photos || {};
        state.photos[l.id + "|" + bKey] = [data];
        photoSaveLocal();
        try { renderStage(l); } catch (e) {}
      });
    }

    renderList(); renderStage(l);
    try {
      mkMsg("Added \u201c" + nm + "\u201d \u2014 " + m + " matras of " + taalName +
            (added ? ", with " + added + " recording" + (added > 1 ? "s" : "") : "") + ".");
    } catch (e) {}
  }

  /* ---------- Add a raag ---------- */
  /* ==========================================================================
     ONE WAY TO MAKE A PAGE
     Every creator ends here: the record is pushed once, opened once, and the rail is redrawn
     once. A page made tomorrow goes through this same door, so whatever a page must have is
     decided here and nowhere else.
     ========================================================================== */
  function createPage(l, msg, openId) {
    /* A PAGE YOU JUST MADE STAYS IN EDIT MODE. Editing is switched on per page, so opening the
       new one switched it off - and the controls that only appear while editing (the + Add on an
       \u0905\u0932\u0902\u0915\u093e\u0930 page, the x that removes a \u0924\u093e\u0932 you made) vanished the moment they were needed. */
    var wasEditing = false;
    try { wasEditing = editingNow(); } catch (e) {}
    if (!lesson(l.id)) D.lessons.push(l);
    try { saveAllLocal(); } catch (e) {}
    /* openId: the page to open when the new record is not itself a page - an alankar card is
       added to the page you are on, which is the one that opens again. */
    try { open(openId || l.id); } catch (e) {}
    if (wasEditing) {
      try { setEditPage(pageKeyNow()); } catch (e) {}
      try { renderStage(lesson(state.lessonId)); } catch (e) {}   /* it needs the lesson */
    }
    try { renderList(); } catch (e) {}
    if (msg) { try { mkMsg(msg); } catch (e) {} }
    return l;
  }

  /* ---------- A NEW ताल ----------
     It arrives with its theka line to fill in, and with the structure the trainer needs, so the
     cycle, the beat band and the tap game work from the first minute. */
  function askNewTaal() {
    /* A DROPDOWN, NOT A FORM (v8.151.37). Pick the \u0924\u093e\u0932 and its \u091a\u0915\u094d\u0930, \u092e\u093e\u0924\u094d\u0930\u093e band and \u0920\u0947\u0915\u093e
       come with it - nothing to type. A \u0924\u093e\u0932 already on the tab can be added again:
       that is how a second \u0920\u0947\u0915\u093e of the same \u0924\u093e\u0932 (another laya) gets its page. */
    var opts = TAAL_CATALOG.map(function (t) {
      return '<option value="' + t.n + '">' + t.n + " \u2014 " + t.matras + " \u092e\u093e\u0924\u094d\u0930\u093e</option>";
    }).join("");
    wizardOpen(
      '<div class="set-h">Add a \u0924\u093e\u0932</div>' +
      '<div class="set-lab">Pick the \u0924\u093e\u0932. Its \u091a\u0915\u094d\u0930, \u092e\u093e\u0924\u094d\u0930\u093e band and \u0920\u0947\u0915\u093e are filled in for you.</div>' +
      '<label class="wiz-l">\u0924\u093e\u0932</label>' +
      '<select id="wizTaalPick" class="set-input">' + opts + '</select>' +
      '<div class="wiz-what">You get the page, its \u091a\u0915\u094d\u0930 and \u092e\u093e\u0924\u094d\u0930\u093e band, its \u0920\u0947\u0915\u093e, and the trainer with its metronome and tap game.</div>' +
      '<div class="set-actions">' +
        '<button class="sk-btn wiz-go" id="wizTaalGo">Add this \u0924\u093e\u0932</button>' +
        '<button class="sk-btn" id="wizCancel">Cancel</button>' +
      '</div><div class="set-msg" id="wizMsg"></div>'
    );
    var go = $("#wizTaalGo");
    if (go) go.onclick = function () {
      var nm = ($("#wizTaalPick") || {}).value || "";
      var t = TAAL_CATALOG.filter(function (x) { return x.n === nm; })[0];
      if (!t) { mkMsg("Pick a \u0924\u093e\u0932 first."); return; }
      var have = lessonsOf("Taal").filter(function (l) { return (l.taal || "") === nm; });
      var id = "tl_" + nm;
      if (D.lessons.some(function (l) { return l.id === id; })) id = "tl_" + nm + "_" + Date.now().toString(36);
      var l = {
        id: id, group: "Taal", taal: nm, title: have.length ? "Theka " + (have.length + 1) : "Theka",
        sub: t.matras + " matra",
        taalMeta: { matras: t.matras, vib: t.vib.slice(), tali: t.tali.slice(), khali: t.khali.slice() },
        lines: [{ label: "Common theka", text: t.theka }],
        media: []
      };
      wizardClose();
      /* THE PAGE IS KEPT (v8.151.61) - in this device's store and in taals.json, so the next
         reload does not take it away and the video link and theka on it stay. */
      try { myTaalsAdd(l); } catch (e0) {}
      createPage(l, "Added \u0924\u093e\u0932 \u201c" + nm + "\u201d \u2014 its \u091a\u0915\u094d\u0930, \u092e\u093e\u0924\u094d\u0930\u093e and \u0920\u0947\u0915\u093e are in.");
    };
  }

  /* ---------- A NEW अलंकार ----------
     It joins the fourth category, which is named the first time something is put in it, and it
     starts with the two lines every alankar has. */
  /* ---------- ADDING AND REMOVING AN ALANKAR ON THE PAGE ITSELF ----------
     The rail's + Add makes a new group. These two work on the page you are looking at: the card
     joins this page, and leaving it takes it off this page only. */
  function alankarAddTo(l) {
    var cat = alankarCatOf(l.id);
    if (!cat) return;
    var next = 1;
    lessonsOf("Alankar").forEach(function (x) {
      /* the numbers as THIS page shows them (v9.0.6) - a page numbers its own cards */
      var n = alNumOf(l, x);
      /* ONLY THE ALANKARS THE APP SHOWS COUNT (v8.151.28). Alankar 23 sits in the data but is
         kept out of the rail (ALANKAR_LAST = 22), so counting it gave the first new alankar 24
         - a gap after the last one the owner can see. */
      if (n && !alankarInScope(x) && !x.mine) return;
      if (n >= next) next = n + 1;
    });
    var id = "al_" + Date.now().toString(36);
    var made = {
      id: id, group: "Alankar", title: "Alankar " + next,
      takes: [cat.k], mine: true,
      lines: [
        { label: "Aaroh", text: "", unit: 3 },
        { label: "Avroh", text: "", unit: 3 }
      ]
    };
    /* THROUGH createPage (v8.151.3): the alankar is added, and the page you are on is the one
       that opens again - openId is the page, not the alankar. */
    var kept = myAlankars();
    kept.push({ id: made.id, title: made.title, takes: made.takes, lines: made.lines });
    myAlankarsSave(kept);
    createPage(made, "Added " + made.title + " to " + cat.h + ". Write its \u0906\u0930\u094b\u0939 and \u0905\u0935\u0930\u094b\u0939.", l.id);
  }
  function askAlankarNumber(o) {
    if (!o) return;
    var pgNow = lesson(state.lessonId);
    var onPage = !!(pgNow && alankarCatOf(pgNow.id));
    var cur = onPage ? alNumOf(pgNow, o) : alNumber(o);
    var ans = window.prompt("Number for this \u0905\u0932\u0902\u0915\u093e\u0930", cur ? String(cur) : "");
    if (ans == null) return;
    var n = parseInt(String(ans).replace(/[^0-9]/g, ""), 10);
    if (!n || n < 1) { mkMsg("That is not a number \u2014 the number is left as it was."); return; }
    /* ONE ALANKAR PER NUMBER ON A PAGE (v9.0.4). Numbering a card to a number another card
       on this page already has left two cards with the same number in the rail of numbers. */
    try {
      var pg0 = lesson(state.lessonId);
      if (pg0 && alankarCatOf(pg0.id)) {
        /* NO RULE ABOUT A NUMBER BEING UNIQUE (v9.0.9). The owner's action is the answer:
           two cards may carry the same number if that is what he sets. */
        /* THE NUMBER IS THIS PAGE'S OWN (v9.0.6): the alankar's title, and so the other two
           pages, are left exactly as they are. */
        var en = mediaEditFor(pg0.id);
        en.alnum = en.alnum || {};
        en.alnum[o.id] = n;
        try { mediaEditSaveAndPush(); } catch (e2) {}
        try { renderList(); } catch (e) {}
        try { renderStage(lesson(state.lessonId)); } catch (e) {}
        mkMsg("Numbered " + n + " on " + ((alankarCatOf(pg0.id) || {}).h || "this page") + ".");
        return;
      }
    } catch (e1) {}
    /* THE CARD KEEPS ITS RECORDING (v9.0.3): fix the match under the alankar's own id before
       the number it was matched by changes. */
    try {
      var pg = lesson(state.lessonId);
      if (pg && alankarCatOf(pg.id)) {
        var pi = pageRecordingForAlankar(pg, o);
        if (pi >= 0) { var pm = (pg.media || [])[pi]; alRecRemember(pg, o.id, pm.aid || pm.id); }
      }
    } catch (e0) {}
    o.title = "Alankar " + n;
    /* a made alankar is kept in sk_alankars; its title goes with the record. A data alankar's
       new number is kept there too, or it would be back to its old one on the next load. */
    var kept = myAlankars(), found = false;
    kept.forEach(function (r) { if (r && r.id === o.id) { r.title = o.title; found = true; } });
    if (!found) kept.push({ id: o.id, title: o.title });
    myAlankarsSave(kept);
    try { renderList(); } catch (e) {}
    try { renderStage(lesson(state.lessonId)); } catch (e) {}
    mkMsg("Numbered " + n + ".");
  }
  /* THE CARDS TAKEN OFF THIS PAGE (v9.0.10). A list of alankar ids kept with the page in
     media.json, so removing a card is the page's own doing - the alankar stays on the pages
     it is still on, and Revert puts the card back. */
  function pageGone(pageId) {
    var e = (state.mediaEdit || {})[pageId] || {};
    return Array.isArray(e.gone) ? e.gone : [];
  }
  function alankarDropFrom(l, alId) {
    var cat = alankarCatOf(l.id);
    var al = lesson(alId);
    if (!cat || !al) return;
    askConfirm("Remove \u201c" + alankarNameOn(l, al) + "\u201d from " + cat.h
               + "? Its offsets and its notation go with it. The recordings stay. It stays on the other pages.",
      function () {
      pushHistory("removed a \u0905\u0932\u0902\u0915\u093e\u0930 from " + cat.h);
      /* THE CARD'S OFFSETS AND ITS NOTATION GO WITH IT (v9.0.11). Its lines are filed under
         al18-0, al18-1 ... - every one of them is dropped from this page's marks and from its
         edits. THE RECORDINGS ARE NOT TOUCHED: the file the offset was set from stays where
         it is, on this page and in audio/. */
      var pref = alId + "-";
      [state.segments, state.sharedMarks].forEach(function (bag) {
        if (!bag) return;
        var b = bag[l.id];
        var L = b && b[LINE_KEY];
        if (!L) return;
        Object.keys(L).forEach(function (k) { if (k.indexOf(pref) === 0) delete L[k]; });
        if (!Object.keys(L).length) delete b[LINE_KEY];
        if (!Object.keys(b).length) delete bag[l.id];
      });
      try {
        var ed = state.edits[l.id];
        if (ed) Object.keys(ed).forEach(function (k) { if (k.indexOf(pref) === 0) delete ed[k]; });
        Object.keys(state.clipState || {}).forEach(function (k) {
          if (k.indexOf(pref) === 0) delete state.clipState[k];
        });
      } catch (e7) {}
      var e = mediaEditFor(l.id);
      e.gone = Array.isArray(e.gone) ? e.gone : [];
      if (e.gone.indexOf(alId) < 0) e.gone.push(alId);
      /* the number and the remembered recording were the card's own notes too */
      try { if (e.alnum) delete e.alnum[alId]; } catch (e8) {}
      try { if (e.alrec) delete e.alrec[alId]; } catch (e9) {}
      try { saveAllLocal(); } catch (e1) {}
      try { saveEdits(); scheduleEditsPush(); } catch (e2) {}
      try { marksSchedulePush(); } catch (e3) {}
      try { mediaEditSaveAndPush(); } catch (e0) {}
      try { renderList(); } catch (e) {}
      try { open(l.id); } catch (e) {}
      try { mkMsg("Removed from " + cat.h + ". Revert puts it back."); } catch (e) {}
    });
  }
  /* ---------- THE RAIL ADDS A PAGE ----------
     Two adds, in two places, doing two different things:
       the rail      makes a new PAGE - another group in the rail, with its own cards
       the page      adds a CARD to the page you are looking at
     This is the first. */
  function askNewAlCat() {
    wizardOpen(
      '<div class="set-h">Add an \u0905\u0932\u0902\u0915\u093e\u0930 page</div>' +
      '<div class="set-lab">A new group in the rail, of its own. You add the \u0905\u0932\u0902\u0915\u093e\u0930s to it from the page.</div>' +
      '<label class="wiz-l">Page name</label>' +
      '<input id="wizCatName" class="set-input" type="text" placeholder="e.g. \u092e\u0947\u0930\u0947 \u0905\u0932\u0902\u0915\u093e\u0930" autocomplete="off">' +
      '<div class="wiz-what">The 19, 22 and 21 are untouched. This is a page of your own, and it can be deleted from the rail in Edit mode.</div>' +
      '<div class="set-actions">' +
        '<button class="sk-btn wiz-go" id="wizCatGo">Create the page</button>' +
        '<button class="sk-btn" id="wizCancel">Cancel</button>' +
      '</div><div class="set-msg" id="wizMsg"></div>'
    );
    var go = $("#wizCatGo");
    if (go) go.onclick = function () {
      var nm = (($("#wizCatName") || {}).value || "").trim();
      if (!nm) { mkMsg("Give the page a name."); return; }
      var list = myAlCats();
      if (list.some(function (c) { return c.h === nm; }) ||
          ALANKAR_CATS.some(function (c) { return !c.own && c.h === nm; })) {
        mkMsg("There is already a page called \u201c" + nm + "\u201d."); return;
      }
      var n = 1;
      list.forEach(function (c) { var m = /^m(\d+)$/.exec(c.k); if (m && +m[1] >= n) n = +m[1] + 1; });
      list.push({ k: "m" + n, h: nm, id: "alm" + n });
      myAlCatsSave(list);
      wizardClose();
      /* the new page is built, then opened on the next tick so the rail and the stage are
         drawn from the same state */
      /* THROUGH createPage, LIKE EVERY OTHER PAGE THAT GETS MADE (v8.151.3): the page lesson is
         built first (ensureAlankarPages), then the one door opens it and keeps edit mode on. */
      setTimeout(function () {
        try { syncMyAlCat(); } catch (e) {}
        try { ensureAlankarPages(); } catch (e) {}
        var pg = lesson("alm" + n);
        if (pg) createPage(pg, "Added the page \u201c" + nm + "\u201d. Add \u0905\u0932\u0902\u0915\u093e\u0930s to it from the page.");
        else { try { renderList(); } catch (e) {} }
      }, 0);
    };
  }

  function askNewRaag() {
    var t = TAALS[0];
    wizardOpen(
      '<div class="set-h">Add a raag</div>' +
      '<div class="set-lab">Name it, and choose the taal its bandish will be set to. ' +
        'All five pages are created for you.</div>' +
      '<label class="wiz-l">Raag name</label>' +
      '<input id="wizName" class="set-input" type="text" placeholder="e.g. Bhoopali" autocomplete="off">' +
      '<label class="wiz-l">Taal for its bandish</label>' +
      '<select id="wizTaal" class="set-input">' + taalOptions(t.n) + "</select>" +
      '<div class="wiz-row">' +
        '<div><label class="wiz-l">Matras</label>' +
        '<input id="wizMatras" class="set-input" type="number" min="2" max="64" value="' + t.m + '"></div>' +
        '<div><label class="wiz-l">Vibhag</label>' +
        '<input id="wizVibhag" class="set-input" type="text" value="' + esc(vibhagText(t.v)) + '"></div>' +
      "</div>" +
      wizSummary(t.m, vibhagText(t.v)) +
      '<label class="wiz-l">Reference photo (optional)</label>' +
      '<input id="wizPhoto" class="set-input wiz-file" type="file" accept="image/*">' +
      '<div class="wiz-what">You get: \u0906\u0930\u094b\u0939 \u00b7 \u0905\u0935\u0930\u094b\u0939 \u00b7 \u092a\u0915\u0921, ' +
        '\u092e\u0941\u0915\u094d\u0924 \u0906\u0932\u093e\u092a, \u0932\u092f\u0915\u093e\u0930\u0940, \u0924\u093e\u0928, \u092c\u0902\u0926\u093f\u0936 \u2014 all empty and ready.</div>' +
      '<div class="set-actions">' +
        '<button class="sk-btn wiz-go" id="wizGo">Create the raag</button>' +
        '<button class="sk-btn" id="wizCancel">Cancel</button>' +
      "</div>" +
      '<div class="set-msg" id="wizMsg"></div>'
    );
    wizWire();
    $("#wizCancel").onclick = wizardClose;
    $("#wizGo").onclick = function () {
      var nm = ($("#wizName").value || "").trim();
      var mm = parseInt($("#wizMatras").value, 10) || 0;
      var vv = parseVibhag($("#wizVibhag").value);
      var msg = $("#wizMsg");
      if (!nm) { msg.textContent = "Give the raag a name first."; return; }
      if (mm < 2) { msg.textContent = "The matra count must be at least 2."; return; }
      if (vv.sum !== mm) {
        msg.textContent = "The vibhag adds up to " + vv.sum + ", but you said " + mm + " matras.";
        return;
      }
      var sel = $("#wizTaal");
      var phInp2 = $("#wizPhoto");
      var phFile2 = phInp2 && phInp2.files && phInp2.files[0];
      wizardClose();
      addRaagWith(nm, { taalName: sel ? sel.value : t.n, matras: mm, vibhag: vv.parts, photo: phFile2 });
    };
  }

  function addRaagWith(title, spec) {
    spec = spec || {};
    pushHistory("added the raag " + title);
    var id = "my_" + Date.now().toString(36);
    var list = userRaags();
    list.push({ id: id, title: title });
    saveUserRaags(list);
    try { raagsSchedulePush(); } catch (e) {}
    var l = raagLesson(id, title);
    /* the bandish grids get the taal that was chosen */
    (l.lines || []).forEach(function (ln) {
      if (ln.bandish) {
        ln.bandish.taal = spec.taalName || "\u0924\u0940\u0928 \u0924\u093e\u0932";
        ln.bandish.matras = spec.matras || 16;
        ln.bandish.vibhag = (spec.vibhag || [4, 4, 4, 4]).slice();
        var sw = [], ly = [];
        for (var i = 0; i < ln.bandish.matras; i++) { sw.push("-"); ly.push(""); }
        ln.bandish.rows = [{ swar: sw, lyric: ly, arc: [] }];
      }
    });
    /* THROUGH createPage, LIKE EVERY OTHER PAGE THAT GETS MADE. Adding the lesson here instead
       meant a new raag opened in VIEW mode while a new ताल or अलंकार page opened ready to write -
       the one door carries the edit state, and this went around it. */
    state.raagOpen[id] = true;
    createPage(l, "Added raag \u201c" + title + "\u201d. Its pages are ready to fill.");
    if (spec.photo) {
      shrinkPhoto(spec.photo, function (data) {
        if (!data) return;
        state.photos = state.photos || {};
        state.photos[id] = [data];
        photoSaveLocal();
        try { renderStage(l); } catch (e) {}
      });
    }
  }

  /* ==========================================================================
     REFERENCE PHOTOS - the handwritten page for a raag or a bandish.

     A photo is kept per page, so a bandish's photo does not appear on its sibling.
     Phone photos are 2-4 MB and the browser's simple storage holds about 5 MB in all,
     so each one is shrunk to fit before it is kept: longest side 1400px, and if the
     result is still large it is re-encoded smaller. Readable for practice, not archival.
     ========================================================================== */
  var PHOTO_MAX_SIDE = 1400, PHOTO_BUDGET = 900000;   // ~900 KB of data URL per photo

  function photoLoad() {
    try {
      var raw = JSON.parse(localStorage.getItem("sk_photos") || "null");
      state.photos = (raw && typeof raw === "object") ? raw : {};
    } catch (e) { state.photos = {}; }
    /* ONE PHOTO PER PAGE BECAME A LIST (v8.151.67). A page used to keep a single data URL
       under its key; it now keeps an array, and a page saved the old way is read as a list
       of one so no photo is lost. */
    Object.keys(state.photos || {}).forEach(function (k) {
      var v = state.photos[k];
      if (typeof v === "string") state.photos[k] = v ? [v] : [];
    });
  }
  function photoSaveLocal() {
    try { localStorage.setItem("sk_photos", JSON.stringify(state.photos || {})); return true; }
    catch (e) { return false; }
  }
  /* the page a photo belongs to: the raag itself, or one bandish of it */
  function photoKey(l, sect) {
    var k = sect || state.raagSect || "";
    return k ? (l.id + "|" + k) : l.id;
  }
  /* EVERY PHOTO OF THE PAGE, in the order they were attached (v8.151.67). */
  function photoList(l, sect) {
    var v = (state.photos || {})[photoKey(l, sect)];
    if (!v) return [];
    if (typeof v === "string") return v ? [v] : [];
    return Array.isArray(v) ? v.slice() : [];
  }

  /* Shrink a chosen file to something that fits, then hand back a data URL. */
  function shrinkPhoto(file, cb) {
    var fr = new FileReader();
    fr.onerror = function () { cb(null, "That file could not be read."); };
    fr.onload = function () {
      var img = new Image();
      img.onerror = function () { cb(null, "That does not look like an image."); };
      img.onload = function () {
        /* A FAILURE HERE USED TO BE SILENT (v8.151.43): anything the canvas threw left the
           toast on "Preparing the photo…" for ever and nothing was said. */
        try {
          var w = img.width, h = img.height, scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(w, h));
          /* two more steps down, so a very detailed photo still fits the device's storage */
          var tries = [[scale, 0.72], [scale * 0.8, 0.6], [scale * 0.6, 0.5],
                       [scale * 0.45, 0.45], [scale * 0.35, 0.4]];
          var out = null, i = 0;
          while (i < tries.length) {
            var cv = document.createElement("canvas");
            cv.width = Math.round(w * tries[i][0]); cv.height = Math.round(h * tries[i][0]);
            var cx = cv.getContext("2d");
            if (!cx) { out = null; break; }
            cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height);
            cx.drawImage(img, 0, 0, cv.width, cv.height);
            try { out = cv.toDataURL("image/jpeg", tries[i][1]); } catch (e) { out = null; }
            if (out && out.length <= PHOTO_BUDGET) break;
            i++;
          }
          if (!out) { cb(null, "That image could not be prepared."); return; }
          if (out.length > PHOTO_BUDGET * 1.6) {
            cb(null, "That photo is too detailed to keep. Try a smaller one."); return;
          }
          cb(out, null);
        } catch (e) { cb(null, "That image could not be prepared."); }
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }

  var PH_OPEN = false;      // the reference-photo section, kept open while you stay on the page
  /* THE PAGE'S WHOLE LIST OF PHOTOS, written in one place (v8.151.67). A page may carry
     several reference photos now; the list is what is kept, and an empty list removes the key. */
  function photoStoreList(l, sect, list, label) {
    pushHistory(label || "attached a photo");
    state.photos = state.photos || {};
    var key = photoKey(l, sect), had = Object.prototype.hasOwnProperty.call(state.photos, key);
    var before = state.photos[key];
    if (list && list.length) state.photos[key] = list.slice();
    else delete state.photos[key];
    if (!photoSaveLocal()) {
      /* THE DEVICE'S STORAGE IS FULL (v8.151.43). The save used to fail in silence, the photo
         vanished on the next load and nothing had been said. */
      if (had) state.photos[key] = before; else delete state.photos[key];
      photoSaveLocal();
      renderStage(l);
      mkMsg("The photo could not be saved \u2014 this device\u2019s storage is full. Remove another photo first.");
      return false;
    }
    PH_OPEN = true;
    renderStage(l);
    return true;
  }
  function addPhotos(l, sect, urls, label) {
    if (!urls || !urls.length) return;
    if (photoStoreList(l, sect, photoList(l, sect).concat(urls), label)) {
      mkMsg(urls.length > 1 ? urls.length + " photos attached." : "Photo attached.");
    }
  }
  function removePhotoAt(l, sect, i, label) {
    var list = photoList(l, sect);
    if (i < 0 || i >= list.length) return;
    list.splice(i, 1);
    if (photoStoreList(l, sect, list, label)) mkMsg("Photo removed \u2014 press Revert to put it back.");
  }

  /* The photos, as a folded section so they never crowd the notation. A page may hold
     several (v8.151.67): each one is shown with its own Save a copy and Remove, and the
     file picker takes more than one at a time. */
  function appendPhotoSection(l) {
    var urls = photoList(l);
    if (!urls.length && !editingNow()) return;
    var st = $("#stage"); if (!st) return;
    var d = document.createElement("details");
    d.className = "ph-sec";
    /* THE SECTION STAYED OPEN (v8.151.43): attaching a photo redrew the page and the section
       folded itself up again, so the photo that had just been attached was nowhere in sight. */
    if (PH_OPEN) d.setAttribute("open", "");
    d.addEventListener("toggle", function () { PH_OPEN = d.open; });
    var sm = document.createElement("summary");
    sm.className = "ph-sum";
    sm.textContent = "\ud83d\udcf7 Reference photos" +
      (urls.length ? (urls.length > 1 ? " (" + urls.length + ")" : "") : " \u2014 none yet");
    d.appendChild(sm);
    var body = document.createElement("div");
    body.className = "ph-body";
    urls.forEach(function (url, i) {
      var box = document.createElement("div");
      box.className = "ph-item";
      var im = document.createElement("img");
      im.className = "ph-img"; im.src = url; im.alt = "Reference page" + (urls.length > 1 ? " " + (i + 1) : "");
      box.appendChild(im);
      var row = document.createElement("div");
      row.className = "ph-row";
      var a = document.createElement("a");
      a.className = "sk-btn"; a.href = url; a.download = "reference" + (urls.length > 1 ? "-" + (i + 1) : "") + ".jpg";
      a.textContent = "Save a copy";
      row.appendChild(a);
      if (editingNow()) {
        var rm = document.createElement("button");
        rm.className = "sk-btn ph-rm"; rm.type = "button"; rm.textContent = "\u2715 Remove photo";
        rm.onclick = (function (ix) { return function () {
          askConfirm("Remove this reference photo from the page?\n\nYou can put it back with Revert.",
            function () { removePhotoAt(l, state.raagSect, ix, "removed a reference photo"); });
        }; })(i);
        row.appendChild(rm);
      }
      box.appendChild(row);
      body.appendChild(box);
    });
    if (editingNow()) {
      var lab = document.createElement("label");
      lab.className = "sk-btn ph-add";
      lab.textContent = urls.length ? "Add another photo" : "Add a photo";
      var inp = document.createElement("input");
      inp.type = "file"; inp.accept = "image/*"; inp.className = "ph-in"; inp.multiple = true;
      inp.onchange = function () {
        var fs = Array.prototype.slice.call(inp.files || []);
        if (!fs.length) return;
        var got = [], i = 0;
        (function next() {
          if (i >= fs.length) {
            if (got.length) addPhotos(l, state.raagSect, got, got.length > 1 ? "attached reference photos" : "attached a reference photo");
            return;
          }
          var f = fs[i++];
          mkMsg("Preparing the photo\u2026");
          shrinkPhoto(f, function (data, err) {
            if (err) mkMsg(err); else got.push(data);
            next();
          });
        })();
      };
      lab.appendChild(inp);
      body.appendChild(lab);
      var note = document.createElement("div");
      note.className = "sk-dim ph-note";
      note.textContent = "Shrunk to fit the device's storage \u2014 readable for practice, not full resolution.";
      body.appendChild(note);
    }
    d.appendChild(body);
    st.appendChild(d);
  }

  /* ==========================================================================
     A PAGE'S RECORDINGS - add and remove them.

     Removal HIDES a recording rather than deleting it from the list. That is
     deliberate: saved timings are keyed by a recording's POSITION, so splicing one
     out would shift every later recording and silently re-point every offset. Hiding
     leaves every position exactly where it was, so no offset can move. A hidden
     recording can be brought back, and the whole thing is revertable.
     ========================================================================== */
  function mediaEditLoad() {
    try {
      var raw = JSON.parse(localStorage.getItem("sk_media_edit") || "null");
      state.mediaEdit = (raw && typeof raw === "object") ? raw : {};
    } catch (e) { state.mediaEdit = {}; }
  }
  function mediaEditSave() {
    try { localStorage.setItem("sk_media_edit", JSON.stringify(state.mediaEdit || {})); } catch (e) {}
  }
  /* any change to the list goes to the repo at once */
  function mediaEditSaveAndPush() { mediaEditSave(); mediaSchedulePush(); }
  /* A RECORDING'S FILE NAME ON THE PAGE (v8.151.42). In edit mode a switch sits on each
     recording's tab; with it on, that recording's file - the same chip a video carries - is
     shown on the page itself. Kept per page and per recording, so one file can be shown and
     its neighbour left alone. */
  function mediaShowOn(l, m) {
    var e = ((state.mediaEdit || {})[l.id]) || {};
    var k = aidOf(m) || m.id;
    return (e.shown || []).indexOf(k) >= 0;
  }
  function mediaShowSet(l, m, on) {
    var e = mediaEditFor(l.id);
    e.shown = e.shown || [];
    var k = aidOf(m) || m.id;
    var i = e.shown.indexOf(k);
    if (on && i < 0) e.shown.push(k);
    if (!on && i >= 0) e.shown.splice(i, 1);
    mediaEditSaveAndPush();
  }
  function mediaEditFor(id) {
    state.mediaEdit = state.mediaEdit || {};
    if (!state.mediaEdit[id]) state.mediaEdit[id] = { hidden: [], added: [] };
    var e = state.mediaEdit[id];
    if (!e.hidden) e.hidden = [];
    if (!e.added) e.added = [];
    return e;
  }
  /* put the edits onto the lesson: hidden ones flagged, added ones appended */
  function applyMediaEdits(l) {
    if (!l) return l;
    var e = (state.mediaEdit || {})[l.id];
    if (!e) return l;
    (l.media || []).forEach(function (m) {
      if (!m) return;
      /* keyed by the attachment, so hiding one of two attachments of the same file
         does not hide both */
      m.hidden = (e.hidden || []).indexOf(aidOf(m)) >= 0 || (e.hidden || []).indexOf(m.id) >= 0;
      /* m.cls is the name the recording was filed under. A rename changes what is shown,
         never where the recording belongs - otherwise renaming "Mukt Aalap 3" to something
         friendlier would silently move it to another page. */
      if (!m.cls) m.cls = m.name || "";
      var rn = (e.renamed && (e.renamed[aidOf(m)] || e.renamed[m.id]));
      /* keep the file's OWN name before it is renamed for the app: it is the only way to
         tell two recordings apart once they have been given app names */
      if (!m.orig) m.orig = m.name;
      if (rn) m.name = rn;
    });
    /* added recordings are appended once, and keep their own flag */
    var have = {};
    (l.media || []).forEach(function (m) { if (m) have[aidOf(m) || m.id] = 1; });
    (e.added || []).forEach(function (m) {
      if (!m || !m.id) return;
      if (!m.aid) m.aid = newAid();          // an entry saved before attachments had ids
      if (have[m.aid]) return;
      var copy = {}; for (var k in m) copy[k] = m[k];
      if (!copy.cls) copy.cls = copy.name || "";
      l.media = l.media || [];
      l.media.push(copy);
      have[m.aid] = 1;
    });
    /* A saved order, if there is one. Reordering is remembered by recording id, never by
       position - the positions are what the offsets are keyed to, so they are rebuilt from
       the order each time rather than stored. */
    try {
      var _ord = (e && e.order) || null;
      if (_ord && _ord.length && l.media && l.media.length > 1) {
        var _by = {}, _out = [];
        l.media.forEach(function (mm) { if (mm) _by[aidOf(mm) || mm.id] = mm; });
        _ord.forEach(function (id) { if (_by[id]) { _out.push(_by[id]); delete _by[id]; } });
        l.media.forEach(function (mm) { if (mm && _by[aidOf(mm) || mm.id]) { _out.push(mm); delete _by[aidOf(mm) || mm.id]; } });
        if (_out.length === l.media.length) l.media = _out;
      }
    } catch (e2) {}
    return l;
  }
  /* the page's recordings, including removed ones, so the panel can offer "Bring back" */
  function pageMediaAll(l) {
    var out = [];
    if (!l) return out;
    var sect = state.raagSect || "";
    var bm = /^bandish:(\d+)$/.exec(sect);
    (l.media || []).forEach(function (m, i) {
      if (!m) return;
      if (l.group === "Raag" && sect) {
        if (sect === "bandish") return;                       // the index carries no recording
        if (bm) {
          if (raagSects(m.cls || m.name).indexOf("bandish") < 0) return;
          if ((m.bnd == null ? "1" : String(m.bnd)) !== bm[1]) return;
        } else if (raagSects(m.cls || m.name).indexOf(sect) < 0) return;
      }
      out.push(i);
    });
    return out;
  }
  function mediaVisible(l) { return (l.media || []).map(function (m, i) { return m && !m.hidden ? i : -1; }).filter(function (i) { return i >= 0; }); }

  /* Delete an uploaded mp3 from the repo, but only when the owner says so. A recording
     added as a LINK has no file of ours to delete, so it is never offered. */
  function deleteRepoFile(id, cb) {
    var tok = getToken();
    if (!tok) { mkMsg("No GitHub token, so the file was left in the repo."); if (cb) cb(false); return; }
    /* THE FILE IN THE REPO IS <name>.mp3; THE APP'S OWN ID FOR IT HAS NO EXTENSION.
       Asking for contents/audio/<name> therefore always answered 404 - "that file is not in the
       repo, so there was nothing to delete" - for every file, from the x on a recording as well
       as from the repo list. The extension is put back here, once, for both callers. */
    var fname = /\.mp3$/i.test(id) ? id : id + ".mp3";
    var path = "https://api.github.com/repos/akshaybangalorekar/swar/contents/audio/" + encodeURIComponent(fname);
    var h = ghHdr(tok);
    fetch(path, { headers: h, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.sha) { mkMsg("That file is not in the repo, so there was nothing to delete."); if (cb) cb(false); return; }
        return fetch(path, {
          method: "DELETE", headers: h,
          body: JSON.stringify({ message: "Remove recording: " + fname, branch: "main", sha: j.sha })
        }).then(function (r2) {
          var good = !!(r2 && r2.ok);
          /* say WHAT the repo answered: "refused" with no reason leaves nothing to act on */
          mkMsg(good ? "Deleted the file from the repo too."
                     : "Could not delete the file \u2014 " + ghWhy(r2 && r2.status) + ".");
          if (cb) cb(good);
        });
      })
      .catch(function () { mkMsg("Could not reach the repo to delete the file."); if (cb) cb(false); });
  }

  function hideMedia(l, idx, label) {
    var m = (l.media || [])[idx]; if (!m) return;
    var e = mediaEditFor(l.id);
    pushHistory("removed the recording " + (label || m.name || ""));
    if (e.hidden.indexOf(m.id) < 0) e.hidden.push(m.id);
    /* an added one can simply go */
    e.added = (e.added || []).filter(function (x) { return x.id !== m.id; });
    mediaEditSaveAndPush();
    if (String(state.mediaIdx) === String(idx)) {
      var vis = mediaVisible(l);
      state.mediaIdx = vis.length ? vis[0] : 0;
    }
    applyMediaEdits(l);
    renderList(); renderStage(l);
    mkMsg("Removed that recording. The timings stay on their lines \u2014 they never belonged to the file.");
  }

  /* The kind of a recording can be read from its link, so a dropdown should not decide it.
     Video is the first option and therefore the default, and a pasted .mp3 stored as a video
     is played through Drive's iframe, where it shows nothing. */


  /* A recording needs a name a person can read. It used to take the last piece of the link,
     which for a Drive address is the word "view" - so a file added from Drive was called
     "view?usp=drive_link". Take a real filename when there is one, and otherwise name it after
     the bandish or page it was added to, with a number. */
  function mnNameFromUrl(url, kind, l) {
    var u = String(url || "").trim();
    /* A YouTube link's last segment is the word "watch" or a video id - neither is a name.
       It used to produce a recording literally called "watch". */
    var isYT = /youtube\.com|youtu\.be/i.test(u);
    var last = u.split(/[?#]/)[0].split("/").filter(Boolean).pop() || "";
    if (!isYT && last && !/^(view|edit|preview|open|file|d|watch|shorts|embed)$/i.test(last)) {
      try { return decodeURIComponent(last); } catch (e) { return last; }
    }
    var base = "";
    try {
      var bm = /^bandish:(\d+)$/.exec(state.raagSect || "");
      base = bm ? ((bandishNames(l) || [])[+bm[1] - 1] || "") : (raagSectLabel(state.raagSect) || "");
    } catch (e) {}
    var n = 1;
    try { n = (((state.mediaEdit || {})[l.id] || {}).added || []).length + 1; } catch (e) {}
    return (base ? base + " \u2014 " : "") + (kind === "video" ? "video " : "recording ") + n;
  }

  /* ---------- A COPY BELONGS TO THE RECORDING IT WAS CUT FROM ----------
     A line's cut copy lives at audio/clips/<lesson>/<line>.<take>.mp3. Nothing recorded which
     recording it came from, so after a file was deleted and uploaded again the old copy was
     still there and still played - the card's play button gave you audio from a file that no
     longer exists, which is exactly "it plays something different, not from the file and not
     from the offset". Whenever a recording is added, replaced or removed, the copies for that
     page are dropped so the next play works from the recording that is actually there. */
  function invalidateClips(lessonId) {
    if (!lessonId) return;
    try {
      var store = localStoreFor(LINE_KEY, lessonId) || {};
      var touched = 0;
      Object.keys(store).forEach(function (k) {
        var e = store[k], ts = takesOf(e);
        if (!ts) return;
        ts.forEach(function (tk) { if (tk && tk.clip) { delete tk.clip; touched++; } });
      });
      if (touched) { saveAllLocal(); }
      state.clipState = {};
      state.clipLine = null;
    } catch (e) {}
  }

  function addMediaTo(l, kind, url, name, quiet) {
    url = (url || "").trim(); if (!url) return false;
    /* A bare name means a file in the app's own audio folder, which is the only place audio
       can play from. A link is read for a Drive id, as before. */
    /* A name of our own file, not a link. This used to demand plain ASCII, so a file called
       "भैरवी-आरोह-1-4.mp3" kept its ".mp3" inside the id and the player then asked for
       "audio/भैरवी-आरोह-1-4.mp3.mp3" - a file that never exists. */
    /* A BARE NAME IS ONE OF OUR OWN FILES. This also demanded a ".mp3" on the end, and an
       upload passes the id with the extension already stripped - so every uploaded file was
       treated as a LINK, given a random attachment id, and its tombstone from an earlier delete
       no longer matched it. That is why a file uploaded again came back already hidden, why the
       same file uploaded twice made two entries, and why the page could not offer to delete its
       own mp3 from the repo. */
    var bare = !/^https?:/i.test(url);
    /* A VIDEO LINK IS DRIVE OR YOUTUBE (v8.151.0). This is the one place that decides: a
       YouTube link is kept as its video id and marked yt, so it plays in YouTube's player. */
    var yt = (!bare && kind === "video") ? ytId(url) : "";
    var id = bare ? url.replace(/\.mp3$/i, "")
                  : (yt || (typeof driveId === "function" && driveId(url)) || url);
    var e = mediaEditFor(l.id);
    /* which bandish does this belong to, if we are on a bandish page? */
    var bnd = null;
    /* A BANDISH'S OWN SUB-PAGES TAKE RECORDINGS TOO (v8.151.38). लयकारी and तान are
       "bandish:1|laikari" and "bandish:1|tana", and this only let "bandish:1" through - so
       adding a recording on a लयकारी page said "open the bandish itself first" and nothing
       could be added there. Only the bandish INDEX (plain "bandish") has no recordings. */
    var bm = /^bandish:(\d+)(\||$)/.exec(state.raagSect || "");
    if (bm) bnd = bm[1];
    /* The bandish index has no recordings of its own. Adding one there used to file it under
       bandish 1, silently. Say so instead. */
    if (/^bandish(:|$)/.test(state.raagSect || "") && !bm) {
      mkMsg("Open a bandish first, then add its recording \u2014 the index has no recordings of its own.");
      return false;
    }
    /* THE KEY AN OFFSET IS STORED UNDER MUST SURVIVE THE FILE BEING DELETED AND ADDED
       AGAIN. It used to be newAid(), a random string made fresh on every add, so deleting a
       recording left its offsets in storage under a key nothing could ever point at again -
       and re-uploading the same file made a new key, so the timings never came back.
       For a file of our own the key is now derived from the file's own name, which is the
       same every time that file is uploaded. A link keeps a random key, because a Drive or
       YouTube id is already stable and two links can share a name. */
    /* `bare` already means "a file of ours, not a link" - testing the id for ".mp3" was
       wrong because the extension has been stripped off it by this point. */
    var entry = { kind: kind, id: id, aid: bare ? ("f_" + id) : newAid(),
                  name: (name && String(name).trim()) || mnNameFromUrl(url, kind, l) };
    if (yt) entry.yt = true;
    /* A LINK THAT POINTS STRAIGHT AT AN AUDIO FILE PLAYS FROM THERE. Without this the id
       became the whole URL and the player looked for audio/https://... .mp3 - a file that
       cannot exist - so 'Add audio' produced a recording that never played. */
    try {
      if (!bare && /^https?:/i.test(url) &&
          /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)(\?|#|$)/i.test(url)) entry.src = url;
    } catch (e1) {}
    /* The page this recording belongs to, written down at the moment it is attached. Until
       now it was inferred later by matching the file name, which is how a लयकारी recording
       turned up on other pages and how a rename could move one. */
    try { entry.page = (l.group === "Raag" && state.raagSect) ? String(state.raagSect) : ""; } catch (e0) {}
    /* An alankar is practised in komal and in shuddha, and the recording belongs to the
       take you were looking at when you added it. */
    try {
      if (l.group === "Alankar" && /^(komal|shuddha)$/.test(state.raagSect || "")) entry.tr = state.raagSect;
    } catch (e1) {}

    /* A recording added from a page belongs to THAT page. Which part it was filed under used
       to be decided by its file name alone, so an upload called anything other than
       "मुक्त आलाप" landed under बंदिश and never appeared on the page it was added from. */
    try {
      if (l.group === "Raag" && state.raagSect && !/^bandish/.test(state.raagSect)) {
        var _sec = { aaroh: "Aaroh", mukt: "Mukt Aalap", laikari: "Laikari", tana: "Tana" }[state.raagSect];
        if (_sec && raagSects(entry.name).indexOf(state.raagSect) < 0) entry.cls = _sec + " " + entry.name;
      }
    } catch (e) {}
    /* A pasted link keeps the name the owner gave it; it is not renamed from the
       provider any more. */
    if (bnd) entry.bnd = bnd;
    pushHistory("added a " + kind + " recording");
    /* ONE RECORDING PER FILE. The key is derived from the file's own name, so uploading the
       same file twice used to leave two entries sharing one key - two chips that played the
       same audio and fought over the same timings. The second upload now replaces the first. */
    /* A FILE UPLOADED AGAIN IS A NEW RECORDING. An earlier delete leaves a tombstone under the
       file's id, and without clearing it the fresh upload would be hidden the moment it was
       drawn - which is why a re-uploaded file seemed not to arrive at all. */
    e.hidden = (e.hidden || []).filter(function (x) {
      return x !== entry.id && x !== entry.aid;
    });
    var sameKey = function (x) { return x && x.aid === entry.aid; };
    if (e.added.some(sameKey)) {
      e.added = e.added.map(function (x) { return sameKey(x) ? entry : x; });
    } else {
      e.added.push(entry);
    }
    /* a new or replaced recording makes every copy on this page stale */
    try { invalidateClips(l.id); } catch (e0) {}
    mediaEditSaveAndPush();
    applyMediaEdits(l);
    /* A page that had no recording had nothing selected, so the one just added played
       nothing until its tab was clicked. On a brand new raag that is every first file. */
    try {
      var hasSel = (state.mediaIdx != null && state.mediaIdx >= 0 && l.media && l.media[state.mediaIdx]);
      if (!hasSel) {
        var nix = mediaIndexById(l, entry.aid);
        if (nix >= 0) state.mediaIdx = nix;
      }
    } catch (e0) {}
    /* In a batch, render once at the end. Rebuilding the page after every file
       destroyed the element the progress message was written into, so a batch
       of six showed nothing about the five that followed the first. */
    if (!quiet) { renderList(); renderStage(l); }
    mkMsg("Added the " + kind + " recording.");
    return true;
  }


  /* say where a new recording will be filed, so it can never be a surprise */


  /* Renaming a recording changes only what is shown. m.cls keeps the name it was filed
     under, so the page it belongs to cannot move because of a rename. */
  /* Move a recording up or down the list. THE OFFSETS ARE KEYED BY POSITION, so the two
     positions swap their saved times along with the recordings - a time never changes which
     recording it belongs to. The order itself is stored by id, so it survives a reload. */
  /* Drag a recording to a new position. The order is stored by id, and the offsets that
     belong to each position are carried across, exactly as moveMedia does - otherwise a
     drag would silently move everybody's timings. */
  function moveMediaTo(l, from, to) {
    if (!l || !l.media || from === to) return;
    var a = l.media[from];
    if (!a || !l.media[to]) return;
    pushHistory("moved " + (a.name || a.id));
    var e = mediaEditFor(l.id);
    var ord = (e.order && e.order.length === l.media.length) ? e.order.slice()
                                                           : l.media.map(function (m) { return m.id; });
    var at = ord.indexOf(a.id);
    if (at < 0) { ord = l.media.map(function (m) { return m.id; }); at = from; }
    ord.splice(at, 1);
    ord.splice(Math.min(to, ord.length), 0, a.id);
    e.order = ord;
    mediaEditSaveAndPush();
    /* carry the times with the recording: swap the stored entries for the two positions */
    try {
      var _k = "sk_seg_" + l.id;
      var _raw = JSON.parse(localStorage.getItem(_k) || "{}") || {};
      var _sa = _raw[String(from)], _sb = _raw[String(to)];
      if (_sb) _raw[String(from)] = _sb; else delete _raw[String(from)];
      if (_sa) _raw[String(to)] = _sa; else delete _raw[String(to)];
      localStorage.setItem(_k, JSON.stringify(_raw));
    } catch (e2) {}
    state.mediaIdx = to;
    applyAdds(); renderList(); renderStage(l);
    mkMsg("Moved that recording.");
  }

  function moveMedia(l, idx, dir) {
    var to = idx + dir;
    if (!l || !l.media || to < 0 || to >= l.media.length) return;
    var a = l.media[idx], b = l.media[to];
    if (!a || !b) return;
    pushHistory("moved " + (a.name || a.id) + (dir < 0 ? " up" : " down"));
    var e = mediaEditFor(l.id);
    var ord = (e.order && e.order.length) ? e.order.slice() : l.media.map(function (m) { return m.id; });
    var pa = ord.indexOf(a.id), pb = ord.indexOf(b.id);
    if (pa < 0 || pb < 0) { ord = l.media.map(function (m) { return m.id; }); pa = idx; pb = to; }
    ord[pa] = b.id; ord[pb] = a.id;
    e.order = ord;
    mediaEditSaveAndPush();
    /* Swap the saved times of the two positions. Done on the STORED copy as well as the one
       in memory: the in-memory map is only what this page has touched, so a swap against it
       alone could move nothing and lose both. */
    try {
      var _k = "sk_seg_" + l.id;
      var _raw = JSON.parse(localStorage.getItem(_k) || "{}") || {};
      var _sa = _raw[String(idx)], _sb = _raw[String(to)];
      if (_sb) _raw[String(idx)] = _sb; else delete _raw[String(idx)];
      if (_sa) _raw[String(to)] = _sa; else delete _raw[String(to)];
      localStorage.setItem(_k, JSON.stringify(_raw));
      state.segments[l.id] = _raw;
    } catch (e3) {}
    try { saveAllLocal(); } catch (err) {}
    try { saveSharedCache(); } catch (err) {}
    schedulePush();
    applyMediaEdits(l);
    if (String(state.mediaIdx) === String(idx)) state.mediaIdx = to;
    else if (String(state.mediaIdx) === String(to)) state.mediaIdx = idx;
    renderList(); renderStage(l);
    mkMsg("Moved. Every offset stayed with its own recording.");
  }
  function renameMedia(l, id, newName) {
    var e = mediaEditFor(l.id);
    e.renamed = e.renamed || {};
    var nn = String(newName || "").trim();
    if (!nn) return;
    pushHistory("renamed a recording to " + nn);
    e.renamed[id] = nn;
    mediaEditSaveAndPush();
    applyMediaEdits(l);
    renderList(); renderStage(l);
    mkMsg("Renamed.");
  }

  /* Can this recording actually play? Audio has to be a file in the app's own audio folder:
     a browser refuses to load Drive audio because of the cross-origin policy Drive sends, so
     a Drive link looks fine and plays nothing. Say which it is rather than leaving a silent
     player. Videos are different - they go through Drive's iframe, which does work. */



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
  var UPLOAD_MAX = 50 * 1024 * 1024;

  /* Upload one file. onEnd(ok) is called on EVERY path - success, refusal, network failure -
     so a queue can move to the next file without guessing. Without that, a single bad file
     stalled a batch forever. */
var UPLOAD_SEQ = 0;
  /* A file's own name, made safe for a URL. Devanagari is kept: it is valid in a path once
     percent-encoded, and the owner wants to recognise his files in the repository. */
  function safeAudioName(name, n) {
    var base = String(name || "recording");
    var m = /\.([A-Za-z0-9]{1,5})$/.exec(base);
    var ext = m ? m[1].toLowerCase() : "mp3";
    if (m) base = base.slice(0, -m[0].length);
    base = base.replace(/[\\/:*?"<>|#%&{}$!'@+`=,;]/g, " ")
               .replace(/\s+/g, "-")
               .replace(/-+/g, "-")
               .replace(/^[-.]+|[-.]+$/g, "");
    if (!base) base = "recording";
    base = base.slice(0, 80);
    return base + (n ? "-" + (n + 1) : "") + "." + ext;
  }

  /* A NAME THAT IS ALREADY IN THE REPO IS YOUR DECISION, NOT THE APP'S.
     It used to add "-2" on its own, which is fine until you meant to replace a bad take. */
  /* IS THIS FILE ON ANY PAGE? (v8.151.71)
     A recording belongs to the page it was added to - its entry sits in that page's list in
     media.json. A file in audio/ that no page lists is an orphan: left behind when a recording
     was taken off a page and "Delete the mp3 from the repo as well" was not answered yes. */
  function fileOnAPage(id) {
    var me = state.mediaEdit || {};
    var hit = false;
    var bare = String(id).replace(/\.mp3$/i, "");
    Object.keys(me).forEach(function (lid) {
      var e = me[lid] || {};
      (e.added || []).forEach(function (a) {
        if (!a) return;
        if (String(a.id) === String(id) || String(a.id) === bare || String(a.aid) === "f_" + id) hit = true;
      });
    });
    return hit;
  }
  function askNameClash(name, nextName, cb) {
    /* THE FILE MAY ALREADY BE THERE FROM AN EARLIER UPLOAD (v8.151.70). Taking a recording
       off a page hides it; the mp3 stays in audio/ unless "Delete the mp3 from the repo as
       well" was answered yes. Uploading the same file again on another page then met the old
       file and asked a question with no good answer. The first choice is now to use the file
       that is already in the repo - no second copy, no replacement, nothing uploaded. */
    wizardOpen('<div class="set-h">That name is already in the repo</div>' +
      '<div class="set-lab">\u201c' + esc(name) + '\u201d is already in audio/ \u2014 from an earlier upload. ' +
      'Nothing has been uploaded yet.</div>' +
      '<div class="set-actions" style="flex-direction:column;align-items:stretch">' +
        '<button class="sk-btn" id="clashUse" type="button">Use the file already in the repo \u2014 add it to this page</button>' +
        '<button class="sk-btn" id="clashBoth" type="button">Upload it as a second copy \u2014 ' + esc(nextName) + '</button>' +
        '<button class="sk-btn" id="clashReplace" type="button">Replace the old file with this one</button>' +
        '<button class="sk-btn ghost" id="clashCancel" type="button">Cancel \u2014 upload nothing</button>' +
      '</div>');
    $("#clashUse").onclick = function () { wizardClose(); cb("use"); };
    $("#clashBoth").onclick = function () { wizardClose(); cb("both"); };
    $("#clashReplace").onclick = function () { wizardClose(); cb("replace"); };
    $("#clashCancel").onclick = function () { wizardClose(); cb("cancel"); };
  }

  /* ---------- a file that did not reach the repo ----------
     It is NOT left on the page pretending to be a recording: a tab that looks uploaded but
     is not is worse than no tab. It is kept in memory for as long as this page is open and
     retried by itself, and you are told plainly that it did not go up.
     Nothing is stored on the device: your original file is still where you picked it from,
     so the worst case is picking it again. */
  function queueRetry(l, file, reason) {
    if (!file) return;
    var already = (state.retryFiles || []).some(function (x) { return x.file === file; });
    if (!already) state.retryFiles.push({ file: file, lessonId: l.id });
    var t = "\u201c" + (file.name || "that file") + "\u201d did not reach the repo \u2014 " + reason +
      ". It will try again by itself while this page is open; if you close it, pick the file again.";
    /* the upload note, not the general message line: that one is not on the page everywhere,
       and this is an upload's own news */
    state.uploadNote = { t: t, cls: "bad" };
    var el = document.getElementById("mtabNote");
    if (el) { el.textContent = t; el.className = "mm-state bad"; }
    else mkMsg(t);
  }
  function retryQueued() {
    if (!getToken()) return;
    (state.retryFiles || []).slice().forEach(function (item) {
      var l = lesson(item.lessonId) || (state.lessonId && lesson(state.lessonId));
      if (!l) return;
      uploadRecordings(l, [item.file], null, function (added) {
        if (!added) return;
        state.retryFiles = (state.retryFiles || []).filter(function (x) { return x !== item; });
        try { renderList(); renderStage(l); } catch (e) {}
        mkMsg("\u201c" + item.file.name + "\u201d reached the repo at last.");
      }, true);
    });
  }

  /* ONE UPLOADER (v8.151.5): a single file is a list of one. One at a time, deliberately: the
     GitHub API rate-limits bursts and a parallel batch also makes the progress message
     meaningless. Files are APPENDED to the page's recordings, never inserted, because saved
     timings are keyed by media position - inserting in the middle would shift every later
     recording and play each line against the wrong file. */
  var uploadFailReason = "";
  function uploadRecordings(l, files, statusEl, onAllDone, isRetry) {
    uploadFailReason = "";
    function one(file, statusEl, onDone, onEnd, isRetry) {
      var ended = false;
      var end = function (ok2) { if (!ended) { ended = true; if (onEnd) onEnd(!!ok2); } };
      var say = function (t, cls) {
        /* FRESH LOOKUP, AND REMEMBERED. A redraw replaces this element, so the message at the
           end was written into the discarded one and never appeared; and a redraw that came
           afterwards wiped it anyway. */
        state.uploadNote = { t: t, cls: cls || "" };
        /* THE REASON IS KEPT (v8.151.66). In a batch of files each one's message was replaced
           by the next "uploading 2 of 5 …" and by the summary at the end, so "5 could not be
           added" was all that was left on screen. */
        if (cls === "bad") uploadFailReason = t;
        var el = document.getElementById("mtabNote") || statusEl;
        if (!el) return;
        el.textContent = t;
        el.className = "mm-state" + (cls ? " " + cls : "");
      };
      var tok = getToken();
      if (!tok) {
        say("add your GitHub token in Settings first \u2014 that is what lets the app save the file", "bad");
        if (!isRetry) queueRetry(l, file, "there is no GitHub token, so nothing could be sent");
        return end(false);
      }
      if (!file) return end(false);
      /* Only audio is uploaded. A video is a LINK - Drive or YouTube - because the app plays it in
         that provider's own player. The uploader used to accept video and write it to
         audio/<id>.mp3, which produced a file nothing could play. */
      if (!/^audio\//i.test(file.type || "") && !/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i.test(file.name || "")) {
        say("\u201c" + (file.name || "that file") + "\u201d is not audio \u2014 videos are added as a link, not an upload", "bad");
        return end(false);
      }
      if (file.size > UPLOAD_MAX) {
        say("\u201c" + file.name + "\u201d is " + Math.round(file.size / 1048576) + " MB \u2014 keep recordings under 50 MB", "bad");
        return end(false);
      }
      /* the same guard as addMediaTo: a bandish's लयकारी / तान sub-page is "bandish:1|laikari"
         and takes a recording just as the bandish page does (v8.151.38) */
      var bm = /^bandish:(\d+)(\||$)/.exec(state.raagSect || "");
      if (/^bandish(:|$)/.test(state.raagSect || "") && !bm) {
        say("open a bandish first, then add its recording", "bad");
        return end(false);
      }
      /* THE FILE KEEPS ITS OWN NAME in the repo, only made safe for a URL: spaces and the few
         characters that break a path become dashes, Devanagari is left alone (it is valid once
         percent-encoded). A suffix is added only if that name is already taken, so two files
         with the same name never overwrite each other. */
      var id = safeAudioName(file.name);
      var attempt = 0, asked = false;
      say("reading the file\u2026");
      var fr = new FileReader();
      fr.onerror = function () { say("could not read that file", "bad"); end(false); };
      fr.onload = function () {
        var b64s = String(fr.result || "").split(",")[1] || "";
        if (!b64s) { say("could not read that file", "bad"); return end(false); }
        var h = ghHdr(tok); h["Content-Type"] = "application/json";
        function putFile(useId, sha) {
          var theId = useId || id;
          say("uploading\u2026 " + Math.round(file.size / 1024) + " KB" + (attempt ? " (as " + theId + ")" : ""));
          var api = "https://api.github.com/repos/akshaybangalorekar/swar/contents/audio/" + encodeURIComponent(theId);
          var body = { message: (sha ? "Replace recording: " : "Add recording: ") + file.name, branch: "main", content: b64s };
          if (sha) body.sha = sha;
          return fetch(api, { method: "PUT", headers: h, body: JSON.stringify(body) })
            .then(function (r) {
              if (!r) { say("upload failed", "bad"); return end(false); }
              if (r.ok) {
                say("uploaded \u2014 it plays now", "ok");
                try { audioListingNote(audioFileOf({ id: id })); } catch (e0) {}
                /* the repo's own listing, so the new file is known to be there even before the
                   site publishes it (v8.151.68) */
                try { audioListingRefresh(); } catch (e1) {}
                MEDIA.add(l, "audio", id, file.name, true);
                if (onDone) onDone(id);
                return end(true);
              }
              /* 422 without a sha means that name is already in the repo. Ask. */
              if (r.status === 422 && !asked) {
                asked = true;
                /* replacing needs the sha of the file that is already there */
                function replaceOld() {
                  say("looking up the old file\u2026");
                  var api2 = "https://api.github.com/repos/akshaybangalorekar/swar/contents/audio/" + encodeURIComponent(id);
                  return fetch(api2, { headers: ghHdr(tok), cache: "no-store" })
                    .then(function (r2) { return r2 && r2.ok ? r2.json() : null; })
                    .then(function (j) {
                      if (!j || !j.sha) { say("could not find the old file to replace", "bad"); return end(false); }
                      return putFile(id, j.sha);
                    })
                    .catch(function () { say("could not reach the repo to replace it", "bad"); end(false); });
                }
                /* A FILE NO PAGE USES IS AN ORPHAN (v8.151.71) - left in audio/ when a recording
                   was taken off its page and the mp3 was not deleted with it. Uploading the same
                   file again on another page met that orphan and asked a question with no good
                   answer: a file that belongs to no page belongs to this one, so it is simply
                   replaced by this upload. A file another page still shows is asked about. */
                if (!fileOnAPage(id)) {
                  say("the old copy is on no page \u2014 replacing it", "ok");
                  return replaceOld();
                }
                return askNameClash(file.name, safeAudioName(file.name, 1), function (choice) {
                  if (choice === "use") {
                    /* the file is already in audio/ - put it on this page as it is */
                    say("using the file already in the repo", "ok");
                    try { audioListingNote(audioFileOf({ id: id })); } catch (e0) {}
                    try { audioListingRefresh(); } catch (e1) {}
                    MEDIA.add(l, "audio", id, file.name, true);
                    if (onDone) onDone(id);
                    return end(true);
                  }
                  if (choice === "both") { attempt = 1; id = safeAudioName(file.name, 1); return putFile(); }
                  if (choice === "replace") return replaceOld();
                  say("left it alone \u2014 nothing was uploaded", "");
                  return end(false);
                });
              }
              return r.text().then(function (t) {
                var why = "";
                try { why = (JSON.parse(t) || {}).message || ""; } catch (e) {}
                /* THE FILE CHANGED UNDER US. GitHub answers 409 "does not match <sha>" when the sha
                   sent is not the one the file has now - which happens when the same upload went
                   through twice, or two tabs are open on the page. Reading the sha again and
                   sending it once more settles it; without this the upload failed and was retried
                   with the same stale sha for as long as the page stayed open. */
                if ((r.status === 409 || r.status === 422) && /does not match|sha/i.test(why) && !window.__shaRetry) {
                  window.__shaRetry = true;
                  return fetch("https://api.github.com/repos/akshaybangalorekar/swar/contents/audio/" + encodeURIComponent(id),
                               { headers: ghHdr(tok), cache: "no-store" })
                    .then(function (r3) { return r3 && r3.ok ? r3.json() : null; })
                    .then(function (j3) {
                      window.__shaRetry = false;
                      if (j3 && j3.sha) { asked = true; return putFile(id, j3.sha); }
                      say("upload failed \u2014 " + (why || ghWhy(r.status)), "bad");
                      end(false);
                    })
                    .catch(function () { window.__shaRetry = false; end(false); });
                }
                if (r.status === 401 || r.status === 403) why = ghWhy(r.status);
                say("upload failed \u2014 " + (why || ghWhy(r.status)), "bad");
                if (!isRetry) queueRetry(l, file, why || ghWhy(r.status));
                end(false);
              });
            })
            .catch(function () {
              say("upload failed \u2014 check the connection", "bad");
              if (!isRetry) queueRetry(l, file, "the connection failed");
              end(false);
            });
        }
        putFile();
      };
      fr.readAsDataURL(file);
    }

    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    if (list.length === 1) {
      /* onAllDone(added) either way, so the caller can tell a refusal from an upload.
         The redraw matters: a single file used to get one from the caller a second later,
         and when that was removed the new tab did not appear until something else redrew
         the page. */
      one(list[0], statusEl, null, function (good) {
        if (good) { try { renderList(); renderStage(l); } catch (e) {} }
        if (onAllDone) onAllDone(good ? 1 : 0);
      }, isRetry);
      return;
    }
    var i = 0, added = 0, failed = 0, bad = [];
    var say = function (t, cls) {
      state.uploadNote = { t: t, cls: cls || "" };
      var el = document.getElementById("mtabNote") || statusEl;
      if (!el) return;
      el.textContent = t;
      el.className = "mm-state" + (cls ? " " + cls : "");
    };
    function step() {
      if (i >= list.length) {
        try { renderList(); renderStage(l); } catch (e) {}
        say("added " + added + " of " + list.length +
          (failed ? " \u2014 " + failed + " could not be added: " + bad.join(", ") +
                    (uploadFailReason ? " \u2014 " + uploadFailReason : "") : ""), failed ? "bad" : "ok");
        if (onAllDone) onAllDone(added);
        return;
      }
      var f = list[i];
      say("uploading " + (i + 1) + " of " + list.length + " \u2014 " + f.name);
      i++;
      one(f, null, function () { added++; }, function (good) {
        if (!good) { failed++; bad.push(f.name); }
        setTimeout(step, 300);
      });
    }
    step();
  }

  /* the panel itself, editing only */
  /* The single place a recording is added: choose a file, or paste a link. It sits with the
     tabs, because the tabs are where the recordings are. */
  function mediaAddRow(l) {
    return '<div class="mtab-add">' +
      '<label class="sk-btn ghost mtab-upload" title="Upload one or more audio files from this device">Upload audio' +
        '<input type="file" id="mtabFile" class="mtab-file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" multiple></label>' +
      /* The link field is for VIDEOS only. Audio is uploaded, never linked: a linked mp3
         depends on somebody else's server staying up, and cannot be cut into clips. */
      '<input type="url" id="mtabLink" class="mm-in" placeholder="Paste a Google Drive or YouTube link">' +
      '<button class="sk-btn ghost" id="mtabVideo" type="button">Add video</button>' +
      '<span class="mm-state" id="mtabNote"></span>' +
    '</div>';
  }


  /* THE ONE PLACE A RECORDING IS ADDED (v8.150.1).
     mediaAddRow(l) draws the row (upload audio / paste a video link) and this wires it. Every
     page with recordings - every section of a raag, ताल, अलंकार, कंठस्थ - draws that same row
     and calls this same function. मंच has no page recordings (a performance is a YouTube link,
     added in its own wizard) and नित्य साधना is a checklist, so neither has the row. */
  function wireMediaAdd(l) {
    var mf = $("#mtabFile");
    if (mf) mf.onchange = function () {
      var fs = mf.files; if (!fs || !fs.length) return;
      /* uploadRecordings redraws once when it has finished and then says how many got
         through. This used to redraw again a second later, which wiped that message before
         anyone could read it. */
      MEDIA.upload(l, fs, $("#mtabNote"), function () {});
    };
    var mlink = $("#mtabLink");
    var mv = $("#mtabVideo");
    if (mv) mv.onclick = function () {
      var v = (mlink && mlink.value || "").trim();
      if (!v) { mkMsg("Paste a link first."); return; }
      if (MEDIA.add(l, "video", v, "")) { mlink.value = ""; renderStage(l); }
    };
  }

  /* ==========================================================================
     MEDIA — ONE METHOD FOR A PAGE'S RECORDINGS (v8.151.1)
     Everything that adds or removes a recording goes through this object:
       MEDIA.row(l)                                 the add row - the HTML
       MEDIA.wire(l)                                wires that row
       MEDIA.upload(l, files, statusEl, onAllDone)  files from the device
       MEDIA.add(l, kind, url, name, quiet)         a link (Drive / YouTube) or one of our own files
       MEDIA.remove(l, idx)                         the x on a tab: off the page, then ask about the mp3
       MEDIA.deleteFile(id, cb)                     the mp3 itself, from the repo
     ========================================================================== */
  var MEDIA = {
    /* the aliases point straight at the functions - no wrapper closures (v8.151.4) */
    row: mediaAddRow,
    wire: wireMediaAdd,
    upload: uploadRecordings,
    add: addMediaTo,
    deleteFile: deleteRepoFile,
    remove: function (l, idx) {
      var m = (l.media || [])[idx];
      if (!m) return;
      askConfirm("Take this recording off the page?\n\n" + (m.name || m.id) +
        "\n\nThe timings on this page stay on their lines \u2014 they belong to the line, not to this file.",
        function () {
          hideMedia(l, idx, m.name);
          /* A FILE WE UPLOADED CAN ALSO GO FROM THE REPO - ask, never assume. Our own files are
             marked by an aid that starts with "f_"; a link has a random aid. */
          if (String(m.aid || "").indexOf("f_") === 0) {
            setTimeout(function () {
              askConfirm("Delete the mp3 from the repo as well?\n\n" + (m.name || m.id) +
                "\n\nIf you keep it, the file stays in audio/ with nothing pointing at it.",
                function () {
                  MEDIA.deleteFile(m.id, function (ok) {
                    /* the Settings card is the other half of the same list - keep it true */
                    try { if (document.getElementById("repoFiles")) renderRepoFiles(); } catch (e) {}
                    if (ok) { try { mkMsg("Deleted the mp3 from the repo too."); } catch (e2) {} }
                  });
                }, "Delete the file");
            }, 500);
          }
        }, "Yes, remove it");
    }
  };

  /* ==========================================================================
     EXPORT A RAAG - every page of it in one document, for print or PDF.

     Built with the app's own notation renderer (swarRun), so komal, tivra, saptak
     dots, murki and meend come out exactly as they look on screen - the export is
     not a second, simplified way of writing the swars.

     No PDF library: the browser's own print dialog produces the PDF, which keeps the
     app dependency-free and working offline, and on a phone its share sheet can send
     the file straight on.
     ========================================================================== */

  /* one line of plain notation - aaroh, avroh, pakad, a mukt aalap line, a laikari line */
  function exLine(label, text) {
    var sw = text ? swarRun(text).outerHTML : '<span class="ex-empty">\u2014</span>';
    return '<div class="ex-line"><span class="ex-lbl">' + esc(label) + '</span>' +
           '<span class="ex-sw">' + sw + '</span></div>';
  }

  /* a grid - tana or bandish - as a table: matra numbers, swars, bols, with the vibhag bars */
  function exGrid(l, li, title) {
    var ln = (l.lines || [])[li] || {};
    var b = ln.bandish || {};
    var N = b.matras || 16, vib = b.vibhag || [4, 4, 4, 4];
    var rows = [];
    try { rows = bandishRows(l, li) || []; } catch (e) { rows = []; }
    if (!rows.length) return "";

    /* where a vibhag ends, counting from 1 */
    var ends = {}, run = 0;
    vib.forEach(function (v) { run += v; ends[run] = 1; });

    var out = '<div class="ex-grid"><div class="ex-gt"><b>' + esc(title || b.taal || "") + '</b>' +
      '<span>' + N + ' \u092e\u093e\u0924\u094d\u0930\u093e \u00b7 ' + esc((vib || []).join("+")) + '</span></div>';
    out += '<table class="ex-tbl"><thead><tr><th class="ex-c0"></th>';
    for (var i = 1; i <= N; i++) out += '<th class="ex-n' + (ends[i] ? " ex-vib" : "") + '">' + i + '</th>';
    out += '</tr></thead><tbody>';
    rows.forEach(function (r, ri) {
      var sw = r.swar || [], ly = r.lyric || [];
      out += '<tr><td class="ex-c0">' + (rows.length > 1 ? (ri + 1) : "\u0938\u094d\u0935\u0930") + '</td>';
      for (var c = 0; c < N; c++) {
        out += '<td class="ex-cell' + (ends[c + 1] ? " ex-vib" : "") + '">' +
          (sw[c] && sw[c] !== "-" ? swarRun(sw[c]).outerHTML : "") + '</td>';
      }
      out += '</tr>';
      if (ly.some(function (x) { return (x || "").trim(); })) {
        out += '<tr class="ex-bol"><td class="ex-c0">\u092c\u094b\u0932</td>';
        for (var c2 = 0; c2 < N; c2++) {
          out += '<td class="ex-cell ex-lyr' + (ends[c2 + 1] ? " ex-vib" : "") + '">' +
            esc((ly[c2] || "").replace(/[{}^~_+]/g, "")) + '</td>';
        }
        out += '</tr>';
      }
    });
    out += '</tbody></table></div>';
    return out;
  }

  /* THE LINE'S NAME ON PAPER: the same words the page shows. An alankar line's label is
     "Alankar 3 (Komal) Aaroh" - on paper it reads "अलंकार 3 · आरोह"; a taal's "Common theka"
     reads "ठेका". */
  function exportLabel(lab) {
    var m = /^Alankar\s+(\d+)\s*\(([^)]*)\)\s*(.*)$/i.exec(lab || "");
    if (m) return "\u0905\u0932\u0902\u0915\u093e\u0930 " + m[1] + " \u00b7 " + (CARD_LABEL[(m[3] || "").trim()] || m[3]);
    var t = String(lab || "").trim();
    return CARD_LABEL[t] || t;
  }

  /* build the whole document */
  function exportBuild(l) {
    /* ANY PAGE THAT IS NOT A RAAG (v8.151.2): its lines, in order - a taal's theka, an
       alankar page, a kanth song (its grids). One builder for every page. */
    if (l.group !== "Raag") {
      var h0 = '<div class="ex-doc"><div class="ex-head"><h1>' + esc(l.title || "") + '</h1>' +
        '<div class="ex-sub">\u0938\u094d\u0935\u0930\u0938\u093e\u0927\u0928\u093e \u00b7 exported ' + new Date().toLocaleDateString() + '</div></div>';
      (l.lines || []).forEach(function (ln, i) {
        if (ln.bandish) h0 += exGrid(l, i, exportLabel(ln.label || ""));
        /* the page's own text - an alankar page keeps its copy in an edit, not in .text */
        else h0 += exLine(exportLabel(ln.label || ""), lineText(l, i) || "");
      });
      h0 += '</div>';
      return h0;
    }
    var secs = [
      { k: "aaroh",  t: "\u0906\u0930\u094b\u0939 \u00b7 \u0905\u0935\u0930\u094b\u0939 \u00b7 \u092a\u0915\u0921\u093c" },
      { k: "mukt",   t: "\u092e\u0941\u0915\u094d\u0924 \u0906\u0932\u093e\u092a" },
      { k: "laikari",t: "\u0932\u092f\u0915\u093e\u0930\u0940" },
      { k: "tana",   t: "\u0924\u093e\u0928" }
    ];
    var html = '<div class="ex-doc"><div class="ex-head"><h1>' + esc(l.title || "Raag") + '</h1>' +
      '<div class="ex-sub">स्वरसाधना \u00b7 exported ' + new Date().toLocaleDateString() + '</div></div>';

    secs.forEach(function (sc) {
      var idx = [];
      (l.lines || []).forEach(function (ln, i) { if (lineSection(l, ln.label) === sc.k) idx.push(i); });
      if (!idx.length) return;
      html += '<section class="ex-sec"><h2>' + sc.t + '</h2>';
      if (sc.k === "tana") {
        /* tana is one continuous table: a row per tana */
        idx.forEach(function (i, n) {
          html += exGrid(l, i, "\u0924\u093e\u0928 " + (n + 1));
        });
      } else {
        idx.forEach(function (i) {
          var ln = l.lines[i] || {};
          var lab = (ln.label || "").replace(/^Raag\s+\S+\s*[-–]\s*/i, "");
          html += exLine(lab, ln.text || "");
        });
      }
      html += '</section>';
    });

    /* the bandish, one section per bandish, स्थाई then अंतरा */
    var names = [];
    try { names = bandishNames(l) || []; } catch (e) {}
    if (names.length) {
      html += '<section class="ex-sec"><h2>\u092c\u0902\u0926\u093f\u0936</h2>';
      names.forEach(function (nm, bi) {
        if (names.length > 1) html += '<h3 class="ex-bnd">' + esc(nm) + '</h3>';
        (l.lines || []).forEach(function (ln, i) {
          var m = /^\s*bandish\s*(.*?)\s*\((Sthayi|Antara|\u0938\u094d\u0925\u093e\u0908|\u0905\u0902\u0924\u0930\u093e)\)/i.exec(ln.label || "");
          if (!m) return;
          var partName = m[2];
          var isAntara = /^(antara|\u0905\u0902\u0924\u0930\u093e)$/i.test(partName);
          html += exGrid(l, i, (isAntara ? "\u0905\u0902\u0924\u0930\u093e" : "\u0938\u094d\u0925\u093e\u0908") +
            (ln.bandish && ln.bandish.taal ? " \u00b7 " + ln.bandish.taal : ""));
        });
      });
      html += '</section>';
    }
    html += '</div>';
    return html;
  }

  var PRINT_CSS = ''
    + '.ex-doc{font-family:"Noto Sans Devanagari","Baloo 2",serif;color:#000;background:#fff}'
    + '.ex-head{border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:18px}'
    + '.ex-head h1{font-size:26pt;margin:0;line-height:1.1}'
    + '.ex-sub{font-size:9pt;color:#555;margin-top:4px}'
    + '.ex-sec{margin:0 0 20px;page-break-inside:avoid}'
    + '.ex-sec h2{font-size:13pt;margin:0 0 8px;padding-bottom:3px;border-bottom:1px solid #999;text-transform:uppercase;letter-spacing:.06em}'
    + '.ex-bnd{font-size:11pt;margin:14px 0 6px}'
    + '.ex-line{display:flex;gap:10px;align-items:baseline;padding:3px 0;border-bottom:1px dotted #ddd}'
    + '.ex-lbl{flex:0 0 128px;font-size:9.5pt;color:#444}'
    + '.ex-sw{flex:1 1 auto;font-size:13pt;line-height:2.1;white-space:normal}'
    + '.ex-doc .sk-sw{font-size:inherit}'
    + '.ex-empty{color:#bbb}'
    + '.ex-grid{margin:8px 0 14px;page-break-inside:avoid}'
    + '.ex-gt{font-size:9.5pt;color:#333;margin-bottom:3px;display:flex;gap:8px;align-items:baseline}'
    + '.ex-gt b{font-size:10.5pt}'
    + '.ex-tbl{width:100%;border-collapse:collapse;table-layout:fixed}'
    + '.ex-tbl th,.ex-tbl td{border:1px solid #bbb;text-align:center;padding:1px 0;font-size:9pt;overflow:hidden}'
    + '.ex-tbl thead th{background:#eee;font-size:7.5pt;color:#333;font-weight:600}'
    + '.ex-tbl .ex-c0{width:34px;background:#f4f4f4;font-size:7.5pt;color:#555}'
    + '.ex-tbl .ex-vib{border-left:2px solid #000}'
    + '.ex-cell{font-size:12pt;line-height:1.5}'
    + '.ex-bol .ex-lyr{font-size:9pt;color:#333;font-style:italic}'
    /* the swar spans the app already draws, toned down for paper */
    /* ---- the Bhatkhande marks, mirrored from the app so the paper matches the screen ----
       The export already draws each swar with the app's own renderer, so the classes are
       all there; what was missing was the rules that give them their marks. Everything is
       black on paper, where the screen uses the accent colour. */
    + '.ex-doc .sk-sw{position:relative; display:inline-block; padding:1px 7px}'
    + '.ex-doc .sk-sw.komal{text-decoration:underline; text-decoration-thickness:2px; text-underline-offset:3px}'
    + '.ex-doc .sk-sw.tivra::before{content:""; position:absolute; left:3px; right:3px; top:-3px; height:2px; background:currentColor; border-radius:2px}'
    + '.ex-doc .sk-sw.oct1::after{content:"\u2022"; position:absolute; left:50%; top:-6px; transform:translateX(-50%); font-size:.5em}'
    + '.ex-doc .sk-sw.octm::before{content:"\u2022"; position:absolute; left:50%; bottom:-9px; transform:translateX(-50%); font-size:.5em}'
    + '.ex-doc .sk-sw.oct1.oct2::after{content:"\u2022\u2022"; letter-spacing:2px; top:-9px}'
    + '.ex-doc .sk-sw.octm.octm2::before{content:"\u2022\u2022"; letter-spacing:2px; bottom:-11px}'
    + '.ex-doc .sk-sw.kan-host{padding-top:20px}'
    + '.ex-doc .sk-sw .kan{position:absolute; left:50%; transform:translateX(-50%); top:16px; padding-bottom:2px; font-size:.62em; line-height:1; font-weight:700; white-space:nowrap; color:#000}'
    + '.ex-doc .sk-sw .kan.komal{text-decoration:underline; text-decoration-thickness:1.5px; text-underline-offset:2px}'
    + '.ex-doc .sk-sw .kan.oct1::after{content:"\u2022"; position:absolute; left:50%; transform:translateX(-50%); top:-9px; font-size:.62em; line-height:1}'
    + '.ex-doc .sk-sw .kan.octm::before{content:"\u2022"; position:absolute; left:50%; transform:translateX(-50%); bottom:0; font-size:.62em; line-height:1}'
    + '.ex-doc .sk-sw .kan .kan-p{padding:0 1px}'
    + '.ex-doc .sk-sw .kan .kan-p.komal{text-decoration:underline; text-decoration-thickness:1.5px; text-underline-offset:2px}'
    + '.ex-doc .sk-sw .shr{position:absolute; right:-2px; top:-1px; font-size:8pt; line-height:1; font-weight:700}'
    + '.ex-doc .sk-sw.orn-host{padding-top:15px}'
    + '.ex-doc .sk-sw .orn{position:absolute; left:50%; transform:translateX(-50%); top:-3px; font-size:8pt; line-height:1; white-space:nowrap}'
    + '.ex-doc .mk-grp{position:relative; display:inline-block; padding-bottom:15px}'
    + '.ex-doc .mk-grp::before{content:""; position:absolute; left:1px; right:1px; bottom:1px; height:11px; border:2px solid #000; border-top:0; border-radius:0 0 11px 11px}'
    + '.ex-doc .md-grp{position:relative; display:inline-block; padding-top:12px}'
    + '.ex-doc .md-grp::before{content:""; position:absolute; left:0; right:0; top:2px; height:7px; border-top:2px solid #000; border-radius:50% 50% 0 0 / 100% 100% 0 0}'
    + '.ex-doc .sk-sep{display:inline-block; padding:1px 6px; color:#444; font-weight:700}'
    /* the swars inherit the app's own padding, so the gaps between them are the gaps on
       screen rather than a second, invented spacing */
    + '.ex-doc .sk-sw, .ex-doc .sk-sep{color:#000}';

  function exportOpen(l) {
    var w = window.open("", "_blank");
    if (!w) { mkMsg("Your browser blocked the print window. Allow pop-ups for this site and try again."); return; }
    var css = PRINT_CSS;
    var doc = '<!DOCTYPE html><html lang="hi"><head><meta charset="utf-8">' +
      '<title>' + esc(l.title || "Raag") + ' \u2014 स्वरसाधना</title>' +
      '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;600;700&family=Baloo+2:wght@400;600;800&display=swap" rel="stylesheet">' +
      '<style>@page{size:A4;margin:14mm 12mm}' +
      'body{margin:0;padding:0;background:#fff}' + css + '</style></head><body>' +
      exportBuild(l) +
      '<script>window.onload=function(){setTimeout(function(){window.print();},600);};<\/script>' +
      '</body></html>';
    w.document.open(); w.document.write(doc); w.document.close();
  }

  /* the little dialog the rail button opens */
  function exportAsk(l) {
    var wiz =
      '<div class="set-h">Export ' + esc(l.title || "this raag") + '</div>' +
      '<div class="set-lab">' + (l.group === "Raag"
        ? 'Every page of this raag \u2014 \u0906\u0930\u094b\u0939 \u00b7 \u0905\u0935\u0930\u094b\u0939 \u00b7 \u092a\u0915\u0921, \u092e\u0941\u0915\u094d\u0924 \u0906\u0932\u093e\u092a, ' +
          '\u0932\u092f\u0915\u093e\u0930\u0940, \u0924\u093e\u0928 and every \u092c\u0902\u0926\u093f\u0936 \u2014 in one document, with the notation, the taal and the matra columns.'
        : 'This page \u2014 its notation, in order, in one document.') + '</div>' +
      '<div class="ex-ask">' +
        '<button class="sk-btn wiz-go" id="exGo">Open the print view</button>' +
        '<button class="sk-btn" id="exCancel">Cancel</button>' +
      '</div>' +
      '<div class="set-msg" id="exMsg"></div>' +
      '<div class="ex-note">A print window opens and your browser asks what to do with it. ' +
        'Choose <b>Save as PDF</b> to keep the file, or on a phone use the share button to send it on. ' +
        'Nothing leaves this device.</div>';
    wizardOpen(wiz);
    $("#exCancel").onclick = wizardClose;
    $("#exGo").onclick = function () { wizardClose(); exportOpen(l); };
  }

  /* ==========================================================================
     THREE SMALL THINGS, all additive.

     1. A first-run card, because the sun, the pen, the five-second buttons and
        edit mode itself were all carried by memory. Shown once, dismissed for good.
     2. An editing indicator, because edit mode changes the rail, adds pens and
        reveals audio - and nothing said so.
     3. Self-check assertions, so a broken rule announces itself instead of waiting
        to be noticed on the wrong recording.
     ========================================================================== */


  /* --------------------------------------------------------------------------
     THEME - Slate & saffron for dark, Cream & vermilion for light.

     Three choices, not two: Dark, Light, and Auto. Auto follows the device and
     keeps following it, so a phone that dims itself at night takes the app with it.
     The choice is remembered on this device.
     -------------------------------------------------------------------------- */
  var THEMES = ["gwalior", "sage", "light", "dark"];
  var THEME_NAMES = { gwalior: "Coral & Aqua", sage: "Sage & Terracotta", light: "Light", dark: "Dark" };
  function themePref() {
    /* Warm paper is the default now. A device in dark mode no longer decides it - the app
       has a look of its own, and the picker is still there for anyone who wants the dark one. */
    /* Gwalior is the default: it is the look the app is meant to have. Dark and Light stay
       for anyone who wants them, and a saved choice is always kept. */
    var t = "gwalior";
    try { t = localStorage.getItem("sk_theme") || "gwalior"; } catch (e) {}
    if (t === "auto") t = "gwalior";
    return THEMES.indexOf(t) >= 0 ? t : "gwalior";
  }
  function themeResolved() {
    var p = themePref();
    if (p !== "auto") return p;
    try { return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; } catch (e) { return "dark"; }
  }
  function applyTheme() {
    var r = themeResolved();
    document.documentElement.setAttribute("data-theme", r);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", r === "light" ? "#faf5ec" : "#14171a");
    var i = document.getElementById("themePick");
    if (i) [].slice.call(i.querySelectorAll("button")).forEach(function (b) {
      b.classList.toggle("on", b.dataset.theme === themePref());
    });
  }
  function setTheme(t) {
    try { localStorage.setItem("sk_theme", t); } catch (e) {}
    applyTheme();
    mkMsg("Theme: " + (t === "auto" ? "follows your device" : t));
  }
  function themePicker() {
    var cur = themePref();
    return '<div class="set-lab">Theme</div>' +
      '<div class="theme-pick" id="themePick">' +
        THEMES.map(function (t) {
          return '<button type="button" class="theme-btn' + (t === cur ? ' on' : '') +
            '" data-theme="' + t + '">' +
            (THEME_NAMES[t] || t) + '</button>';
        }).join('') +
      '</div>';
  }
  /* one listener for the whole document: the settings box is rebuilt on every open,
     so wiring each render would leave dead handlers behind */
  try {
    document.addEventListener("click", function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest(".theme-btn") : null;
      if (b && b.dataset && b.dataset.theme) { ev.preventDefault(); setTheme(b.dataset.theme); }
    });
  } catch (e) {}

  /* THE EDITING PILL IS GONE. It sat at the bottom of the screen and counted down - a reminder
     that editing was on, which the Edit switch at the top already says. */
  /* ---------------------------------------------------------------------------
     SELF-CHECK - the things that silently went wrong before.

     Each check is one of the faults that actually happened: a line pointing at a
     recording outside its own part, an offset beyond the length of its recording,
     a media index that no longer exists, a bandish whose parts disagree on a name.
     They run quietly; only a real problem is reported.
     --------------------------------------------------------------------------- */
  function selfCheck(quiet) {
    var problems = [];
    function add(what) { problems.push(what); }

    D.lessons.forEach(function (l) {
      if (!l || l.group !== "Raag") return;
      /* a media index that does not exist */
      (l.lines || []).forEach(function (ln, li) {
        if (!ln) return;
        var sec = "";
        try { sec = lineSection(l, ln.label); } catch (e) {}
        if (!sec) return;
        var parts = null;
        try { parts = raagSectParts(l, sec === "bandish" ? "bandish" : sec); } catch (e) {}
        if (!parts || !parts.media || !parts.media.length) return;
        var pick = null;
        try { pick = trackForLine(l, li); } catch (e) {}
        if (pick && parts.media.indexOf(+pick.t) < 0) {
          add("\u201c" + (ln.label || "a line") + "\u201d in " + (l.title || l.id) +
              " is timed on a recording that is not part of its page");
        }
      });
      /* bandish parts that disagree on the name - PER BANDISH. A raag may hold more than one
         bandish (भैरवी has two, each with its own name), so the check is that one bandish's own
         स्थाई and अंतरा agree, not that every part in the raag carries the same name. */
      var names = [];
      try { names = bandishNames(l); } catch (e) {}
      var parts2 = {};
      (l.lines || []).forEach(function (ln) {
        var m = /^\s*bandish\s*(.*?)\s*\((Sthayi|Antara|\u0938\u094d\u0925\u093e\u0908|\u0905\u0902\u0924\u0930\u093e)\)/i.exec(ln.label || "");
        if (!m) return;
        var nm = (m[1] || "").trim() || "1";
        var bk = bandishKey(ln.label, names) || "bandish:1";
        parts2[bk] = parts2[bk] || {};
        parts2[bk][nm] = true;
      });
      Object.keys(parts2).forEach(function (bk) {
        var ns = Object.keys(parts2[bk]);
        if (ns.length > 1) {
          add((l.title || l.id) + " bandish " + bk.split(":")[1] +
              " has parts filed under more than one name: " + ns.join(", "));
        }
      });
    });

    if (problems.length) {
      try { console.warn("Riyaz self-check:", problems); } catch (e) {}
      if (!quiet) mkMsg("Self-check found " + problems.length + " thing" + (problems.length > 1 ? "s" : "") +
                        " worth a look \u2014 details in the browser console.");
    }
    return problems;
  }

  /* Tab names in Devanagari, with the internal key left alone.
     state.group is compared to these English words all through the app, so changing the key
     would break navigation; only the visible word changes. */
  var GROUP_LABEL = {
    "\u092e\u0902\u091a": "\u092e\u0902\u091a",                       // मंच
    "Alankar": "\u0905\u0932\u0902\u0915\u093e\u0930",                // अलंकार
    "Taal": "\u0924\u093e\u0932",                                     // ताल
    "Raag": "\u0930\u093e\u0917"                                      // राग
  };
  function groupLabel(g) { return GROUP_LABEL[g] || g; }

  /* ---------- chrome ---------- */
  function renderTabs() {
    var el = $("#tabs");
    /* A TAB IS A CELL: an icon over a small-caps label, side by side with its neighbours and
       separated by a hairline - the strip reads as one piece of furniture, not six pills.
       The icons are chosen BY POSITION: the six tabs are a fixed order, and matching Devanagari
       strings across two files is a way to get the wrong icon without noticing. */
    var TAB_ICON = ["home", "grid", "clock", "music", "audio", "video"];
    el.innerHTML = TABS.map(function (g, gi) {
      return '<button class="sk-tab' + (g === state.group ? " on" : "") + '" data-g="' + g + '">' +
        ico(TAB_ICON[gi] || "music") + '<span class="sk-tab-lb">' + groupLabel(g) + "</span></button>";
    }).join("");
    try { syncHeadHeight(); } catch (e) {}   /* the strip is drawn now, so its height is real */
    Array.prototype.forEach.call(el.children, function (b) {
      b.onclick = function () {
        state.group = b.dataset.g;
        localStorage.setItem("sk_group", state.group);
        renderTabs();
        renderList();
        if (state.group === "\u092e\u0902\u091a") { renderManchStage(); return; }
        if (state.group === DAILY) { renderDailyStage(); return; }
        if (state.group === "\u0915\u0902\u0920\u0938\u094d\u0925") {
          var songs0 = kanthList();
          if (songs0[0]) { open(songs0[0].id, null, null); return; }
          $("#stage").innerHTML = "";
          return;
        }
        /* THE ALANKAR TAB OPENS THE CATEGORY YOU WERE LAST IN, not the first alankar record.
           lessonsOf("Alankar")[0] is al1 - an individual alankar, which is now only a source of
           notation and has no page of its own - so the tab kept landing on a stale single
           alankar instead of the rail's Komal / Shuddha / Alankar + Taal. */
        if (state.group === "Alankar") {
          var want = "";
          try { want = localStorage.getItem("sk_alCat") || ""; } catch (e) {}
          var okCat = ALANKAR_CATS.filter(function (c) { return c.id === want; })[0];
          open((okCat || ALANKAR_CATS[0]).id);
          return;
        }
        var first = lessonsOf(state.group)[0];
        if (first) open(first.id);
      };
    });
  }
  function lessonsOf(g) { return D.lessons.filter(function (l) { return l.group === g; }); }

  /* ---------- raag parts ---------- */
  var RAAG_SECS = [
    { k: "aaroh",   t: "आरोह · अवरोह · पकड़" },
    { k: "mukt",    t: "मुक्त आलाप" },
    { k: "laikari", t: "लयकारी" },
    { k: "tana",    t: "तान" },
    { k: "bandish", t: "बंदिश" }
  ];
  /* ---------- bandish are sub pages ----------
     A raag's बंदिश page is an index and nothing else. Each bandish is a sub page of it, and a
     bandish line is named "Bandish One (Sthayi)" / "Bandish One (Antara)" — the middle word is
     the name, edited on the index, and it is what the rail and the page heading show. */

  /* ==========================================================================
     A bandish is ONE thing made of two parts, स्थाई and अंतरा. Its name lives on
     both lines. If only one part carries the name - which is what happens when a
     line's label is edited directly rather than through the bandish index - the two
     parts look like two different bandishes and the rail grows a second sub-page for
     the same music. भैरवी's Mahadev Maheshwara did exactly that: the Antara was
     renamed and the Sthayi was not.

     So after the lines are assembled, each स्थाई part is paired with the अंतरा that
     follows it and the two are given the same name: the named one if either has a
     name, otherwise the default. Nothing else about them changes.
     ========================================================================== */
  var PART_RE = /^\s*bandish\s*(.*?)\s*\((Sthayi|Antara|\u0938\u094d\u0925\u093e\u0908|\u0905\u0902\u0924\u0930\u093e)\)\s*$/i;
  /* "Bandish : Mahadev Maheshwara (Antara)" - the colon was a separator, not part of the
     name. Strip leading and trailing punctuation so the rail reads cleanly. */
  /* Marathi numerals, so a bandish can be known by its place in the list without anyone
     having to think of a name for it. */
  var MAR_NUM = ["\u0966","\u0967","\u0968","\u0969","\u096a","\u096b","\u096c","\u096d","\u096e","\u096f"];
  function marathiNum(n) {
    n = Math.max(0, Math.floor(+n || 0));
    if (n < 10) return MAR_NUM[n];
    return String(n).split("").map(function (c) { return MAR_NUM[+c] || c; }).join("");
  }
  function cleanBandishName(n) {
    return String(n || "").replace(/^[\s:\-\u2013\u2014\u00b7|,]+/, "")
                          .replace(/[\s:\-\u2013\u2014\u00b7|,]+$/, "").trim();
  }
  function isAntaraPart(p) { return /^(antara|\u0905\u0902\u0924\u0930\u093e)$/i.test(p || ""); }
  function pairBandishParts(l) {
    var lines = l.lines || [], i, j;
    for (i = 0; i < lines.length; i++) {
      var a = PART_RE.exec(lines[i].label || "");
      if (!a || isAntaraPart(a[2])) continue;              // start from a स्थाई part
      var aName = cleanBandishName(a[1]);
      /* find the next अंतरा part, skipping anything else in between */
      var bIdx = -1, bName = "";
      for (j = i + 1; j < lines.length; j++) {
        var b = PART_RE.exec(lines[j].label || "");
        if (b && isAntaraPart(b[2])) { bIdx = j; bName = cleanBandishName(b[1]); break; }
      }
      if (bIdx < 0) continue;
      /* the name to use: whichever part actually has one */
      var name = aName || bName;
      if (!name) continue;                                  // both unnamed: leave the default
      if (aName === bName) continue;                        // already in step
      var want = "Bandish " + name + " ";
      lines[i].label = want + "(" + a[2] + ")";
      lines[bIdx].label = want + "(" + PART_RE.exec(lines[bIdx].label)[2] + ")";
    }
    return l;
  }
  function bandishNames(l) {
    var out = [];
    function scan(list) {
      (list || []).forEach(function (ln) {
        var m = /^\s*bandish\s*(.*?)\s*\(/i.exec(ln.label || "");
        if (!m) return;
        var nm = cleanBandishName(m[1]) || "1";   // the unnamed bandish that came with a raag is 1
        if (out.indexOf(nm) < 0) out.push(nm);
      });
    }
    scan(l.lines);
    /* if the live list has somehow lost them, read the raag's own sheet, which cannot be empty */
    if (!out.length) scan(l._base);
    return out;
  }
  function bandishKey(label, names) {
    var m = /^\s*bandish\s*(.*?)\s*\(/i.exec(label || "");
    if (!m) return null;
    var nm = m[1].trim() || "1";
    var idx = names.indexOf(nm);
    return "bandish:" + (idx < 0 ? 1 : idx + 1);
  }
  /* A line called "Note" is prose. raagSect() files anything it does not recognise under
     "bandish", which dragged भीमपलसी's note - "No written notation for this raag — only a
     video recording." - onto the बंदिश page and drew it as sargam, where the transliterator
     turned it into णो रि न नो न f ओर थिऽ राग ... A note belongs with the first page. */
  function isNoteLine(label) {
    return /^\s*(note|notes|\u0928\u094b\u091f)\s*$/i.test(label || "");
  }
  function lineSection(l, label) {
    if (isNoteLine(label)) return "aaroh";
    var k = bandishKey(label, bandishNames(l));
    if (k) return k;
    /* a bandish line whose name cannot be read still belongs to bandish 1 */
    if (/^\s*bandish\s*\(/i.test(label || "")) return "bandish:1";
    var base = raagSect(label);
    /* LAIKARI AND TANA BELONG TO A BANDISH, NOT TO THE RAAG. A bandish owns three pages:
       स्थाई · अंतरा (its own), लयकारी and तान. A line says which bandish by its own "bnd"
       field; without one it belongs to the first bandish, which is what every line written
       before this rule means. */
    if (base === "laikari" || base === "tana") {
      var ln = null;
      (l.lines || []).forEach(function (x) { if (!ln && x && x.label === label) ln = x; });
      var bn = (ln && ln.bnd != null) ? String(ln.bnd) : "1";
      return "bandish:" + bn + "|" + base;
    }
    return base;
  }
  function bandishNameOfKey(l, k) {
    var m = /^bandish:(\d+)$/.exec(k || "");
    if (!m) return "";
    return bandishNames(l)[+m[1] - 1] || "";
  }
  function raagSects(x) {
    var t = (x || "").toLowerCase(), out = [];
    if (/aaroh|avroh|pakad|\u0906\u0930\u094b\u0939|\u0905\u0935\u0930\u094b\u0939|\u092a\u0915\u0921/.test(t)) out.push("aaroh");
    if (/mukt aalap|\u092e\u0941\u0915\u094d\u0924\s*\u0906\u0932\u093e\u092a/.test(t)) out.push("mukt");
    if (/laikari|\u0932\u0948\u0915\u093e\u0930\u0940|\u0932\u092f\u0915\u093e\u0930\u0940/.test(t)) out.push("laikari");
    if (/tana|\u0924\u093e\u0928/.test(t)) out.push("tana");
    return out.length ? out : ["bandish"];
  }
  function raagSect(x) { return raagSects(x)[0]; }
  function raagSectParts(l, k) {
  var lines = [], media = [];
  /* A page that is not part of a raag - a kanth song - owns every recording it has and
     every line on it. Without this the lookup matched nothing for it, so a song with six
     recordings offered no tabs and only the first could ever be reached to be timed. */
  if (!k) {
    (l.lines || []).forEach(function (ln, i) { lines.push(i); });
    (l.media || []).forEach(function (m, i) { if (m && !m.hidden) media.push(i); });
    return { lines: lines, media: media };
  }
    (l.lines || []).forEach(function (ln, i) { if (lineSection(l, ln.label) === k) lines.push(i); });
    /* The बंदिश page itself is an index, so it carries no recording at all. */
    if (k === "bandish") return { lines: lines, media: media };

    /* a bandish's लयकारी or तान page: that bandish's lines, and only that bandish's recordings */
    var bpart = /^bandish:(\d+)\|(laikari|tana)$/.exec(k || "");
    if (bpart) {
      var wantB = bpart[1], kindB = bpart[2];
      (l.media || []).forEach(function (m, i) {
        if (!m || m.hidden) return;
        if (m.page) {
          /* THE BANDISH'S OWN RECORDINGS BELONG ON ITS लयकारी AND तान PAGES TOO (v8.151.62).
             A recording filed on the bandish page itself (page "bandish:2") was offered on that
             page only, so the लयकारी / तान page said "listen to the recording" with no
             recording to listen to - and a file switched on with the eye was nowhere on them. */
          if (m.page === k || (m.page === "bandish:" + wantB && m.kind === "audio")) media.push(i);
          return;
        }
        var ownB = (m.bnd == null ? "1" : String(m.bnd));
        if (ownB !== wantB) return;
        if (raagSects(m.cls || m.name).indexOf(kindB) >= 0) media.push(i);
      });
      return { lines: lines, media: media };
    }

    /* A bandish sub page ("bandish:2") must show ONLY that bandish's own recordings.
       Every bandish recording is filed under "bandish" by name, so without the "bnd" tag
       every sub page saw every recording - adding a second bandish inherited the first
       one's video and audio. A recording with no tag predates this and belongs to the
       first bandish. */
    var bm = /^bandish:(\d+)$/.exec(k || "");
    if (bm) {
      var want = bm[1];
      (l.media || []).forEach(function (m, i) {
        if (!m || m.hidden) return;                      // a removed recording is not offered
        /* attached to a page by name: that page, and no other */
        if (m.page) { if (m.page === k) media.push(i); return; }
        if (raagSects(m.cls || m.name).indexOf("bandish") < 0) return;
        var own = (m.bnd == null ? "1" : String(m.bnd));
        if (own === want) media.push(i);
      });
      return { lines: lines, media: media };
    }

    (l.media || []).forEach(function (m, i) {
      if (!m || m.hidden) return;
      /* A recording attached to a page says which page. That is the whole rule: it appears
         there and nowhere else, whatever it is called and whatever it is renamed to. */
      if (m.page) { if (m.page === k) media.push(i); return; }
      if (raagSects(m.cls || m.name).indexOf(k) >= 0) media.push(i);
    });
    return { lines: lines, media: media };
  }
  function raagSections(l) {
    var out = [];
    RAAG_SECS.forEach(function (x) {
      if (x.k === "bandish") {
        /* NO INDEX ROW IN THE RAIL. The bandish is the group; its three pages hang under it,
           which is the shape the proposal drew. The index page still exists if it is opened. */
        bandishNames(l).forEach(function (nm, i) {
          /* the sub page is already nested under बंदिश, so repeating the word in front of
             every name only made the list harder to scan. It reads "१ · नवीन नाव". */
          var rn = marathiNum(i + 1);
          var rnNamed = nm && nm !== String(i + 1) && nm !== rn && !/^\d+$/.test(nm);
          var bk = "bandish:" + (i + 1);
          out.push({ head: true, t: "बंदिश · " + (rnNamed ? nm : rn), b: l.id, nm: nm });
          /* THE THREE PAGES OF A BANDISH. Its own is स्थाई · अंतरा; the other two are लयकारी
             and तान, which exist even when empty - करण मोरि लागी has neither written. */
          out.push({ k: bk,              t: "स्थाई · अंतरा", sub: true });
          out.push({ k: bk + "|laikari", t: "लयकारी",        sub: true });
          out.push({ k: bk + "|tana",    t: "तान",           sub: true });
        });
        /* the index page is no longer in the rail, so its + Add a bandish lives here */
        if (editingNow()) out.push({ addb: true });
        return;
      }
      var p = raagSectParts(l, x.k);
      if (p.lines.length || p.media.length) out.push(x);
    });
    return out;
  }
  function raagOrderList() {
    var ids = lessonsOf("Raag").map(function (l) { return l.id; });
    var saved = [];
    try { saved = JSON.parse(localStorage.getItem("sk_raag_order") || "[]") || []; } catch (e) {}
    var out = saved.filter(function (id) { return ids.indexOf(id) >= 0; });
    ids.forEach(function (id) { if (out.indexOf(id) < 0) out.push(id); });
    return out;
  }
  function moveRaag(id, dir) {
    var list = raagOrderList(), i = list.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    list.splice(j, 0, list.splice(i, 1)[0]);
    try { localStorage.setItem("sk_raag_order", JSON.stringify(list)); } catch (e) {}
    renderList();
  }
  function raagSectLabel(k) {
    var bp = /^bandish:\d+\|(laikari|tana)$/.exec(k || "");
    if (bp) return bp[1] === "laikari" ? "लयकारी" : "तान";
    if (/^bandish:/.test(k || "")) return "बंदिश";
    var hit = RAAG_SECS.filter(function (x) { return x.k === k; })[0];
    return hit ? hit.t : "";
  }

  /* FINAL TANAS — the fifteen tanas of Raag भैरवी are settled and signed off.
     Nothing in them is provisional any more, so no tana line carries a review
     note. Do not change them without being asked. */
  /* FINAL ALANKARS — alankars 1 to 22 are settled and signed off, and that is the
     end of the list. Alankar 23 exists in the data but is deliberately kept out of
     the rail, so nothing after 22 is ever offered. Do not change this without
     being asked. */
  var ALANKAR_LAST = 22;
  /* ---------- THE THREE ALANKAR PAGES ----------
     Komal, Shuddha and Alankar + Taal are three REAL lessons, made once at boot, each holding
     every alankar of its category one after another. Real, because everything that matters
     hangs off a real lesson: Edit, the file attach, the player, the offsets.
     Each line remembers the alankar it came from (srcLesson), so its timing and its recording
     stay that alankar's own - the page is a reading order, not a new home for the data. */
  var ALANKAR_CATS = [
    { k: "komal",   h: "Komal",          id: "alkomal" },
    { k: "shuddha", h: "Shuddha",        id: "alshuddha" },
    { k: "video",   h: "Alankar + Taal", id: "alvideo" }
  ];
  /* THE FOURTH GROUP IS YOURS. Its name is chosen the first time an alankar is put in it, and
     the three settled pages - 19, 22 and 21 - are never touched by it. */
  /* THE PAGES THE OWNER MADE. There used to be room for one - a single name in storage - so the
     rail could only ever add cards to the same fourth page. A list lets him make a page, and
     another, and another. The old single name is read as the first of them. */
  function myAlCats() {
    var raw = "";
    try { raw = localStorage.getItem("sk_myAlCats") || ""; } catch (e) {}
    var list = [];
    try { list = raw ? JSON.parse(raw) : []; } catch (e) { list = []; }
    if (!list.length) {
      var one = "";
      try { one = localStorage.getItem("sk_myAlCat") || ""; } catch (e) {}
      if (one) list = [{ k: "m1", h: one, id: "alm1" }];
    }
    return list.filter(function (c) { return c && c.h; });
  }
  /* THE ALANKARS THE OWNER MADE ARE KEPT (v8.151.28). alankarAddTo put the new alankar into
     D.lessons and nowhere else, so it was gone on the next reload - and the next alankar made
     got the same number again. They are kept in this device's store (sk_alankars) and put
     back at boot, the way the raags are. */
  function myAlankars() {
    try { return JSON.parse(localStorage.getItem("sk_alankars") || "[]") || []; } catch (e) { return []; }
  }
  function myAlankarsSave(list) {
    try { localStorage.setItem("sk_alankars", JSON.stringify(list || [])); } catch (e) {}
  }
  function mergeMyAlankars() {
    myAlankars().forEach(function (rec) {
      if (!rec || !rec.id) return;
      var have = lesson(rec.id);
      /* a record for an alankar that is already here carries its number, and nothing else */
      if (have) { if (rec.title) have.title = rec.title; return; }
      D.lessons.push({ id: rec.id, group: "Alankar", title: rec.title, mine: true,
                       takes: rec.takes || [],
                       lines: rec.lines || [{ label: "Aaroh", text: "", unit: 3 },
                                            { label: "Avroh", text: "", unit: 3 }] });
    });
  }
  /* THE OFFSETS OF AN अलंकार PAGE LIVE ON THE PAGE NOW (v8.151.31). The copies filed on the
     alankar itself are dead - this device still holds them and would push them back, so they
     go. Nothing reads them any more. */
  function dropAlankarOwnMarks() {
    var ids = {}, pages = {};
    /* EVERY ALANKAR, the made ones too (v8.151.36): al_my6mxgr8 is an alankar as much as al18
       is, and its offsets were filed on it the same way - so they were left behind when the
       pages took their own, and the cards 23, 24, 25 lost their offsets. */
    lessonsOf("Alankar").forEach(function (x) { if (x && x.id && !alankarCatOf(x.id)) ids[x.id] = 1; });
    /* ALSO THE OLD PAGE KEYS (v8.151.32). Before a page kept its own offsets the time was filed
       on the alankar, and before that on the page under the line's number. A key that is not
       "al18-0" is a leftover and the page reads none of it - the Alankar + Taal page was still
       showing its old ones this way. */
    (D.lessons || []).forEach(function (x) { if (x && x.id && alankarCatOf(x.id)) pages[x.id] = 1; });
    [state.segments, state.sharedMarks].forEach(function (bag) {
      if (!bag) return;
      Object.keys(ids).forEach(function (id) {
        var b = bag[id];
        if (b && b[LINE_KEY]) { delete b[LINE_KEY]; if (!Object.keys(b).length) delete bag[id]; }
      });
      Object.keys(pages).forEach(function (id) {
        var b = bag[id] && bag[id][LINE_KEY];
        if (!b) return;
        Object.keys(b).forEach(function (k) { if (!/^al[0-9a-z_]+-\d+$/i.test(k)) delete b[k]; });
        if (!Object.keys(b).length) { delete bag[id][LINE_KEY]; if (!Object.keys(bag[id]).length) delete bag[id]; }
      });
    });
  }
  /* STALE OFFSETS ARE DROPPED AT BOOT (v8.151.40).
     An offset is filed under its page and its line - "al18-0" on an alankar page, the line's
     number on a raag, taal or kanth page ("0.3" for a kanth row). Anything else in a page's
     store is a leftover from an older scheme: a time filed on the alankar, on the recording,
     or under a bare line number on an alankar page. The old fallback readers still found
     those, so edit mode showed offsets nobody had set any more. */
  function sweepStaleOffsets() {
    var cat = {};
    (D.lessons || []).forEach(function (x) { if (x && x.id && alankarCatOf(x.id)) cat[x.id] = 1; });
    var gone = 0;
    [state.segments, state.sharedMarks].forEach(function (bag) {
      if (!bag) return;
      Object.keys(bag).forEach(function (lid) {
        var b = bag[lid];
        if (!b || typeof b !== "object") { delete bag[lid]; gone++; return; }
        /* A lesson that is gone is pruneGoneLessons()'s business, after the raags and songs
           lists have been read - deleting one here could take a page that is only slow to
           load, so this sweep only ever drops KEYS, never a lesson. */
        Object.keys(b).forEach(function (k) { if (k !== LINE_KEY) { delete b[k]; gone++; } });
        var L = b[LINE_KEY];
        if (L && typeof L === "object") {
          var re = cat[lid] ? /^al[0-9a-z_]+-\d+$/i : /^\d+(\.\d+)?$/;
          Object.keys(L).forEach(function (k) { if (!re.test(k)) { delete L[k]; gone++; } });
          if (!Object.keys(L).length) delete b[LINE_KEY];
        }
        if (!Object.keys(b).length) delete bag[lid];
      });
    });
    if (gone) {
      /* the device's own copies go too, or loadAllLocal brings them straight back */
      try {
        Object.keys(localStorage).forEach(function (kk) {
          if (kk.indexOf("sk_seg_") === 0 && !state.segments[kk.slice(7)]) localStorage.removeItem(kk);
        });
      } catch (e) {}
      try { saveAllLocal(); } catch (e) {}
      try { localStorage.setItem("sk_shared_marks", JSON.stringify(state.sharedMarks || {})); } catch (e) {}
      try { marksSchedulePush(); } catch (e) {}
    }
    return gone;
  }
  function myAlCatsSave(list) {
    try { localStorage.setItem("sk_myAlCats", JSON.stringify(list)); } catch (e) {}
    try { localStorage.removeItem("sk_myAlCat"); } catch (e) {}
    try { syncMyAlCat(); } catch (e) {}
  }
  /* THE ALANKAR PAGES EACH GET THEIR OWN COPY OF THE NOTATION (v9.0.2).
     Before v9.0.1 a correction on an alankar page was filed on the ALANKAR itself, so one
     edit showed on Komal, Shuddha and Alankar + Taal alike. Every alankar page now takes a
     copy of what it shows today (its own edit under its own id), and the edits filed on the
     alankar are dropped - from then on a page's notation is its own and a change on one page
     can never reach another. Runs once per device. */
  function splitAlankarPages() {
    try { if (localStorage.getItem("sk_al_split") === "1") return; } catch (e) { return; }
    var touched = 0, gone = 0;
    (D.lessons || []).forEach(function (page) {
      if (!page || page.group !== "Alankar" || !alankarCatOf(page.id)) return;
      var lines = page.lines || [];
      for (var li = 0; li < lines.length; li++) {
        var ln = lines[li];
        if (!ln || !ln.srcLesson) continue;
        var key = editKeyFor(page, li);
        var mine = (state.edits[page.id] || {})[key];
        if (mine && !mine.del) continue;                       // already its own
        var o = lesson(ln.srcLesson);
        /* the alankar's own text BEFORE any edit - applyAdds writes an edit into .text, so
           the untouched copy is the one it kept in _base */
        var bl = (o && ((o._base && o._base[ln.srcLine]) || (o.lines && o.lines[ln.srcLine]))) || null;
        var base = (bl && bl.text) || "";
        var cur = lineText(page, li);
        if (cur === base) continue;                            // nothing to copy
        editsFor(page.id)[key] = { t: cur, at: Date.now() };
        touched++;
      }
    });
    /* the edits filed on the alankar are no longer anyone's copy */
    Object.keys(state.edits || {}).forEach(function (id) {
      if (alankarCatOf(id)) return;
      var l = lesson(id);
      if (l && l.group === "Alankar") { delete state.edits[id]; gone++; }
    });
    /* THE FLAG IS SET ONLY WHEN THERE WAS SOMETHING TO SPLIT. At boot this device's edits may
       still be empty and the repo's arrive a moment later; the call after the pull does the
       work then. */
    if (touched || gone) {
      try { localStorage.setItem("sk_al_split", "1"); } catch (e) {}
      try { saveEdits(); } catch (e) {}
      try { schedulePush(); } catch (e) {}
    }
  }

  /* THE ALANKAR PAGE EDITS ARE RE-KEYED BY THE ALANKAR (v9.0.4).
     v9.0.2 filed them under the line's place on the page. Renumbering a card re-sorts the
     page, so those edits slid onto their neighbours - 19 reading as 20 and 20 as 19. Each
     one is moved to the key of the alankar whose text it holds (the alankar's own text, or
     the place it sits in now if it holds a correction of its own). Runs once per device. */
  function alankarKeyEdits() {
    try { if (localStorage.getItem("sk_al_keyed") === "1") return; } catch (e) { return; }
    var moved = 0;
    (D.lessons || []).forEach(function (page) {
      if (!page || page.group !== "Alankar" || !alankarCatOf(page.id)) return;
      var e = state.edits[page.id];
      if (!e || typeof e !== "object") return;
      var lines = page.lines || [];
      var byText = {};
      lines.forEach(function (ln) {
        if (!ln || !ln.srcLesson) return;
        var o = lesson(ln.srcLesson);
        if (!o) return;
        var own = lineText(o, (typeof ln.srcLine === "number") ? ln.srcLine : 0);
        if (own && !byText[own]) byText[own] = ln.srcLesson + "-" + ((typeof ln.srcLine === "number") ? ln.srcLine : 0);
      });
      Object.keys(e).forEach(function (k) {
        if (/^al/.test(k)) return;                    // already keyed by the alankar
        var v = e[k];
        if (!v || v.del) return;
        var li = +k, ln = lines[li];
        if (!ln || !ln.srcLesson) return;
        var want = (typeof v.t === "string" && byText[v.t]) ||
                   (ln.srcLesson + "-" + ((typeof ln.srcLine === "number") ? ln.srcLine : 0));
        if (e[want]) { delete e[k]; moved++; return; }  // that alankar already has its own
        e[want] = v;
        delete e[k];
        moved++;
      });
    });
    if (moved) {
      try { localStorage.setItem("sk_al_keyed", "1"); } catch (e) {}
      try { saveEdits(); } catch (e) {}
      try { schedulePush(); } catch (e) {}
    }
  }

  /* THE OLD RENUMBERING IS UNDONE (v9.0.8). Before v9.0.6 the circled number was the
     alankar's title, one for all three pages, so a renumbering on one page changed them all
     and a card could be left showing a number that belongs to another alankar. The number is
     the page's own now: a data alankar goes back to the number it was born with (al18 -> 18)
     and the pages keep whatever numbers they have been given since. Runs once per device. */
  function alankarNumbersHome() {
    try { if (localStorage.getItem("sk_al_num_home") === "1") return; } catch (e) { return; }
    var fixed = 0;
    (D.lessons || []).forEach(function (l) {
      if (!l || l.group !== "Alankar") return;
      var m = /^al(\d+)$/.exec(String(l.id || ""));
      if (!m) return;
      var n = +m[1];
      if (alNumber(l) !== n) { l.title = "Alankar " + n; fixed++; }
    });
    var kept = myAlankars().filter(function (r) { return !(r && /^al\d+$/.test(String(r.id || ""))); });
    myAlankarsSave(kept);
    try { localStorage.setItem("sk_al_num_home", "1"); } catch (e) {}
    return fixed;
  }

  /* THE FOURTH GROUP IS PUT INTO THE ONE ARRAY every reader already walks, so the rail, the
     stage, the tab's memory and the delete list all see it without being taught about it. */
  function syncMyAlCat() {
    /* every page he made goes into the one array every reader already walks */
    for (var i = ALANKAR_CATS.length - 1; i >= 0; i--) {
      if (ALANKAR_CATS[i].own) ALANKAR_CATS.splice(i, 1);
    }
    myAlCats().forEach(function (c) {
      ALANKAR_CATS.push({ k: c.k, h: c.h, id: c.id, own: true });
    });
  }
  try { syncMyAlCat(); } catch (e) {}
  function alankarCatLabel(k) {
    var c = ALANKAR_CATS.filter(function (x) { return x.k === k; })[0];
    return c ? c.h : k;
  }
  function alankarHasTake(l, k) {
    /* ALANKAR + TAAL IS A SET OF ALANKARS, NOT A SET OF RECORDINGS. The owner's three pages
       hold 19, 22 and 21 alankars: Komal and Shuddha are the takes an alankar carries, but the
       third is alankars 1 to 21 practised with the taal - and only 5 to 21 happen to have a
       video take, which is why that page began at 5 and held 17. */
    if (k === "video") {
      /* THE ALANKAR'S OWN NUMBER DECIDES (v9.0.8), not the one its card shows: renumbering a
         card on this page must not take it off the page. */
      var mv = /^al(\d+)$/.exec(String((l && l.id) || ""));
      var vn = mv ? +mv[1] : alNumber(l);
      return vn >= 1 && vn <= ALANKAR_WITH_TAAL;
    }
    if ((l.takes || []).indexOf(k) >= 0) return true;
    return mediaIdxFor(l, k) >= 0;
  }
  /* ONE LINE ON AN ALANKAR PAGE, read from the alankar it belongs to. The page keeps no
     text of its own - lineText() asks the alankar - so there is nothing here that can fall
     out of step with the alankar's own notation. */
  function alankarPageLine(ref, cat) {
    var o = lesson(ref.srcLesson);
    var ln = o && o.lines && o.lines[ref.srcLine];
    if (!ln) return null;
    /* THE LINE'S OWN FLAGS COME WITH IT. "3 taal theka" is marked onlyVideo - it is the
       theka for the video take, and it belongs on the page only while a video is playing. */
    var v = {
      label: "Alankar " + alNumOf(cat.id, o) + " (" + cat.h + ") " + (ln.label || ""),
      srcLesson: ref.srcLesson, srcLine: ref.srcLine
    };
    if (ln.onlyVideo) v.onlyVideo = true;
    if (typeof ln.unit === "number") v.unit = ln.unit;
    if (ln.bandish) v.bandish = ln.bandish;
    return v;
  }
  function alankarPageLines(cat) {
    var out = [];
    var gone = pageGone(cat.id);
    lessonsOf("Alankar")
      .filter(function (l) {
        if (l.id === cat.id) return false;
        if (gone.indexOf(l.id) >= 0) return false;        // taken off this page (v9.0.10)
        /* a new alankar has no number in the 1-22 range, so it is let in by its take */
        var mine = (l.takes || []).indexOf("mine") >= 0 || l.mine === true;
        return (mine || alankarInScope(l)) && alankarHasTake(l, cat.k);
      })
      .sort(function (a, b) { return alNumOf(cat.id, a) - alNumOf(cat.id, b); })
      .forEach(function (l) {
        (l.lines || []).forEach(function (ln, si) {
          if (isNoteLine(ln.label)) return;
          var v = alankarPageLine({ srcLesson: l.id, srcLine: si }, cat);
          if (v) out.push(v);
        });
      });
    return out;
  }
  /* THE PAGE IS A VIEW OF THE ALANKARS, NOT A COPY OF THEM (v8.148).
     Its lines are read from the alankars every time the page asks for them, so a correction
     made on the page and a correction made on the alankar are the one correction - there is
     no second copy of the notation to drift from the first. */
  function ensureAlankarPages() {
    ALANKAR_CATS.forEach(function (cat) {
      var cur = D.lessons.filter(function (x) { return x.id === cat.id; })[0];
      var page = cur || { id: cat.id, group: "Alankar", media: [], takes: [] };
      page.title = "\u0905\u0932\u0902\u0915\u093e\u0930 \u2014 " + cat.h;
      Object.defineProperty(page, "lines", {
        configurable: true, enumerable: true,
        get: function () { return alankarPageLines(cat); }
      });
      if (!cur) D.lessons.push(page);
    });
  }

  /* alankars 1..21 are the ones practised with a taal */
  var ALANKAR_WITH_TAAL = 21;
  function alNumber(l) { var m = /(\d+)/.exec(l.title || ""); return m ? +m[1] : 0; }
  /* THE NUMBER A CARD SHOWS IS THAT PAGE'S OWN (v9.0.6). It used to be the alankar's title,
     one number for all three pages, so renumbering a card on Komal renumbered it on Shuddha
     and on Alankar + Taal too. A page now keeps its own number for each alankar; the title
     is only what a page shows when it has not been given a number of its own. */
  function alNumMap(pageId) {
    var e = (state.mediaEdit || {})[pageId] || {};
    return (e.alnum && typeof e.alnum === "object") ? e.alnum : {};
  }
  function alNumOf(page, o) {
    if (!o) return 0;
    var pid = (page && page.id) ? page.id : page;
    if (pid) {
      var n = alNumMap(pid)[o.id];
      if (n) return +n;
    }
    return alNumber(o);
  }
  /* THE RECORDING A CARD WAS TIMED WITH (v9.0.9). Pressing the clock writes down which
     recording was selected at that moment ("of"); the card plays that recording from then on,
     whatever its number or its file's name says. Time it again from another recording and that
     one takes over - nothing is refused and nothing is checked against another card. */
  function recByOffsetOf(page, of) {
    var nm = String(of || "");
    if (!nm) return null;
    var ms = (page && page.media) || [];
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (!m || m.hidden) continue;
      if (String(m.name || m.cls || "") === nm) return m;
    }
    return null;
  }
  /* what a card is called in a message: the number THIS page shows, not the alankar's title */
  function alankarNameOn(page, o) {
    var n = alNumOf(page, o);
    return n ? ("Alankar " + n) : ((o && o.title) || "this alankar");
  }
  function alankarInScope(l) {
    /* THE DATA'S OWN NUMBER DECIDES (v8.151.41), not the one on the card: renumbering a card
       must not push it out of the app - al23 is the one kept out, whatever its card says. */
    var m = /^al(\d+)$/.exec(String((l && l.id) || ""));
    var n = m ? +m[1] : alNumber(l);
    return n >= 1 && n <= ALANKAR_LAST;
  }
  function bestOf(list, lid) {        // of several recordings serving one part, the one you timed
    if (!list || !list.length) return -1;
    var best = list[0], bestN = marksOn(lid, list[0]);
    for (var i = 1; i < list.length; i++) {
      var n = marksOn(lid, list[i]);
      if (n > bestN) { best = list[i]; bestN = n; }
    }
    /* Nothing timed yet, so nothing to prefer. Open an AUDIO recording if there is one:
       a video cannot be timed, and a page that opens on a video shows no clock, so there
       was no way to set the first offset on a bandish that had never been timed. */
    if (bestN === 0) {
      var l = null;
      try { l = lesson(lid); } catch (e) {}
      if (l && l.media) {
        for (var j = 0; j < list.length; j++) {
          var m = l.media[list[j]];
          if (m && m.kind === "audio") { best = list[j]; break; }
        }
      }
    }
    return best;
  }
  function marksOn(lid, i) {          // how many lines carry a time on this recording
    var l = lesson(lid), n = 0;
    if (!l) return 0;
    [state.sharedMarks && state.sharedMarks[lid], state.segments && state.segments[lid]].forEach(function (src) {
      var t = trackOf(src, l, mediaIdOf(l, i));
      if (!t) return;
      Object.keys(t).forEach(function (k) {
        var e = t[k];
        if (e && !e.del && (e.takes || typeof e.t === "number")) n++;
      });
    });
    return n;
  }
  function mediaIdxFor(l, kind) {
    /* Several recordings can serve one part — an alankar has a komal take and
       more than one shuddha take. Open the one you actually timed, so your
       offsets are on screen when the page comes up. */
    var ms = l.media || [], best = -1, bestN = -1;
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i], ok = (kind === "video") ? (m.kind === "video") : (m.kind === "audio" && m.tr === kind);
      if (!ok) continue;
      var n = marksOn(l.id, i);
      if (best < 0 || n > bestN) { best = i; bestN = n; }
    }
    return best;
  }
  /* Every rail is drawn by renderListRaw; this wrapper gives the result the same look. */
  function renderList() {
    renderListRaw();
    try { decorateRail(); } catch (e) {}
    try { wireExportBtns(); } catch (e) {}
  }

  /* THE EXPORT BUTTON IN ANY RAIL ROW (v8.151.2): every page can be exported, not only a raag.
     The raag rail wires its own (they share the .mv handler); this catches the rest. */
  function wireExportBtns() {
    Array.prototype.forEach.call(document.querySelectorAll("#list .ex-btn"), function (b) {
      if (b.dataset.wired) return;
      b.dataset.wired = "1";
      b.onclick = function (e) {
        if (e) e.stopPropagation();
        var l = lesson(b.dataset.export);
        if (l) exportAsk(l);
      };
    });
  }

  /* ---------- ONE LOOK FOR EVERY LEFT RAIL ----------
     The raag rail is the reference: a card of sections, each with a heading you can fold
     away. Rather than teach each rail to draw that itself, every rail is decorated after it
     is drawn - which means ताल, कंठस्थ, मंच and नित्य साधना all get it, and a rail added
     later gets it for free. Folding is a class on the section, so nothing is re-rendered. */
  function railClosedKey(txt) {
    return "sk_rail_closed:" + (state.group || "") + ":" + String(txt || "").trim().slice(0, 40);
  }
  function decorateRail() {
    var el = $("#list"); if (!el) return;
    Array.prototype.forEach.call(el.querySelectorAll(".sk-sec"), function (sec) {
      var head = sec.querySelector(".sk-sec-h");
      if (!head || head.dataset.railReady) return;
      head.dataset.railReady = "1";
      var txt = head.textContent || "";
      if (!head.querySelector(".car")) {
        var car = document.createElement("span");
        car.className = "car";
        car.innerHTML = ico("chevD");
        head.insertBefore(car, head.firstChild);
      }
      head.classList.add("foldable");
      /* A RAAG HEADING IS ITS OWN BUTTON: it opens that raag, and it already draws its own
         chevron. Decorating it used to REPLACE the handler with one that returned for exactly
         this heading, so the raag list was dead - clicking भैरवी did nothing at all, and every
         page looked like the one already open. */
      if (head.classList.contains("raagtoggle")) return;
      var closed = false;
      try { closed = localStorage.getItem(railClosedKey(txt)) === "1"; } catch (e) {}
      sec.classList.toggle("closed", closed);
      head.onclick = function (ev) {
        if (ev && ev.target && ev.target.closest && ev.target.closest(".sk-move")) return;
        var now = !sec.classList.contains("closed");
        sec.classList.toggle("closed", now);
        try { localStorage.setItem(railClosedKey(txt), now ? "1" : "0"); } catch (e) {}
      };
    });
  }

  function renderListRaw() {
    var el = $("#list");
    if (state.group === "मंच") { renderManchRail(); return; }
    if (state.group === DAILY) {
      /* the day's lines in the rail too, so they can be ticked from either side */
      el.classList.add("sections");
      var sl = sadhanaList();
      var dd = 0;
      sl.forEach(function (x) { if (dailyDone(x.id)) dd++; });
      var dh = '<div class="sk-sec"><div class="sk-sec-h"><span>' + dd + " / " + sl.length + ' \u092a\u0942\u0930\u094d\u0923</span></div>';
      sl.forEach(function (x) {
        var on = dailyDone(x.id);
        dh += '<div class="sk-row"><button class="sk-item sd-rail' + (on ? " on" : "") + '" data-id="' + x.id + '">' +
              (on ? "\u2713 " : "") + esc(x.head || "") + "</button></div>";
      });
      dh += "</div>";
      el.innerHTML = dh;
      Array.prototype.forEach.call(el.querySelectorAll(".sd-rail"), function (b) {
        b.onclick = function () { dailyToggle(b.dataset.id); };
      });
      return;
    }
    if (state.group === "\u0915\u0902\u0920\u0938\u094d\u0925") {
      /* Songs learnt by ear. Each row is a song: open it, or while editing, rename or remove it.
         The page itself is an ordinary page with a स्थाई and an अंतरा grid. */
      el.classList.add("sections");
      var songs = kanthList();
      var kh = '<div class="sk-sec">';
      if (!songs.length) {
        kh += '<div class="sk-empty" style="padding:20px 8px">No songs yet.' +
          (editingNow() ? '<br><span class="sk-dim">Tap \u201cAdd a song\u201d below.</span>' : '') + '</div>';
      } else {
        /* NO \u0917\u0940\u0924 HEADING ABOVE THE SONGS (v8.151.65). The rail was one group called
           \u0917\u0940\u0924 with every song under it; the songs are the pages, so they stand on the
           rail as they are. */
        songs.forEach(function (song) {
          var on = (song.id === state.lessonId) ? " on" : "";
          var sl = lesson(song.id);
          var nm = (sl && sl.title) || song.name || "Song";
          /* THE SAME ROW AS THE RAAG AND ताल RAILS (v8.151.45). It carried a live text box with
             the name in it beside the name - the song written twice - and the move and remove
             buttons were plain buttons that stretched to the height of the row. The rename is
             the small pen the raag rail uses, and the buttons are the rail's own .mv. */
          kh += '<div class="sk-row"><button class="sk-item' + on + '" data-id="' + song.id + '">' +
                esc(nm) + "</button>" +
                '<button class="mv ex-btn" data-export="' + song.id + '" title="Export this song as a PDF">\u2913</button>';
          if (editingNow()) {
            kh += '<button class="mv kn-ren" data-id="' + song.id + '" title="Rename this song">\u270e</button>' +
                  '<button class="mv kn-mv" data-id="' + song.id + '" data-d="-1" title="Move up">' + ico("up") + '</button>' +
                  '<button class="mv kn-mv" data-id="' + song.id + '" data-d="1" title="Move down">' + ico("down") + '</button>' +
                  '<button class="mv kn-x" data-id="' + song.id + '" title="Remove this song">\u2715</button>';
          }
          kh += "</div>";
        });
      }
      kh += "</div>";
      /* Shown when editing - and ALWAYS when the list is empty. Editing belongs to a page,
         and with no song there is no page to edit, so the button that creates the first
         song could never appear: a brand new कंठस्थ was a dead end. */
      if (editingNow() || !songs.length) kh += '<button class="ed-addbtn" id="kanthAdd">+ Add a song</button>';
      el.innerHTML = kh;
      Array.prototype.forEach.call(el.querySelectorAll(".sk-item"), function (b) {
        b.onclick = function () { open(b.dataset.id, null, null); };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".kn-ren"), function (b) {
        b.onclick = function (ev) {
          if (ev) ev.stopPropagation();
          var sl = lesson(b.dataset.id);
          var name = window.prompt("Name this song", (sl && sl.title) || "");
          if (name == null) return;
          name = name.trim(); if (!name) return;
          kanthRename(b.dataset.id, name);
        };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".kn-mv"), function (b) {
        b.onclick = function () { kanthMove(b.dataset.id, +b.dataset.d); };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".kn-x"), function (b) {
        b.onclick = function () {
          var sl = lesson(b.dataset.id);
          askConfirm("Remove the song \u201c" + ((sl && sl.title) || "this song") +
            "\u201d?\n\nIts \u0938\u094d\u0925\u093e\u0908 and \u0905\u0902\u0924\u0930\u093e go with it. You can put it back with Revert.",
            function () { kanthRemove(b.dataset.id); });
        };
      });
      var kab = $("#kanthAdd");
      if (kab) kab.onclick = kanthAdd;
      return;
    }
    if (state.group === "Alankar") {
      el.classList.add("sections");
      /* THE RAIL WALKS THE LIVE CATEGORIES, so the fourth group - named by the owner - appears
         the moment it exists, and a category added later needs no change here. */
      var secs = ALANKAR_CATS.map(function (c) { return { k: c.k, h: c.h, own: !!c.own }; });
      /* THE NOTATION DOES NOT NEED A RECORDING. Those three headings are the takes a lesson
         has RECORDINGS for. With no recordings at all - which is the state of the app now -
         every heading filtered out and the whole अलंकार tab went blank. When there is
         nothing to divide by, list the alankars themselves. */
      var anyMedia = lessonsOf("Alankar").some(function (l) {
        return mediaIdxFor(l, "komal") >= 0 || mediaIdxFor(l, "shuddha") >= 0 || mediaIdxFor(l, "video") >= 0;
      });
      var anyTakes = lessonsOf("Alankar").some(function (l) { return (l.takes || []).length; });
      if (!anyMedia && !anyTakes) secs = [{ k: "all", h: "Alankars" }];
      /* WHICH TAKES A LESSON HAS IS NOT THE SAME QUESTION AS WHICH RECORDINGS IT HAS.
         Komal and Shuddha are how an alankar is practised, and that is written on the
         lesson as l.takes. Deriving the headings from the recordings alone emptied the
         whole tab the moment the recordings were removed. */
      /* one rule for which alankars belong to a category, shared with the pages, so the
         count in the rail and the list on the page can never disagree */
      function hasTake(l, k) { return alankarHasTake(l, k); }
      var html = "";
      secs.forEach(function (sec) {
        var items = lessonsOf("Alankar")
          .filter(function (l) {
            var mine = (l.takes || []).indexOf("mine") >= 0 || l.mine === true;
            if (!mine && !alankarInScope(l)) return false;
            if (sec.k === "all") return (l.lines || []).length > 0;   // the content itself
            return hasTake(l, sec.k);
          })
          .sort(function (a, b) { return alNumOf(sec.id || "", a) - alNumOf(sec.id || "", b); });
        /* A PAGE YOU MADE STAYS IN THE RAIL EVEN WHEN IT IS EMPTY. Skipping empty categories
           hid a brand-new page, so there was no way to open it and add its first card. */
        if (!items.length && !sec.own) return;
        var sc = { kind: "alankarSec", key: sec.k };
        /* ROWS, NOT A GRID OF NUMBERS. The raag rail is the reference: one line per thing,
           under a heading you can fold. The heading already says which category it is, so
           the row is just the number. */
        /* THREE ROWS, AND NOTHING ELSE: Komal, Shuddha, Alankar + Taal. The alankars
           themselves are on the page, not in the rail. */
        /* THE ONE YOU ARE IN IS MARKED. Three rows and no mark meant you could not tell from
           the rail which category the page belonged to. */
        var _curCat = (ALANKAR_CATS.filter(function (c) { return c.id === state.lessonId; })[0] || {}).k;
        var _cid = (ALANKAR_CATS.filter(function (c) { return c.k === sec.k; })[0] || {}).id || "";
        html += '<div class="sk-sec"><div class="sk-row"><button class="sk-item al-cat' +
          (sec.k === _curCat ? " on" : "") + '" data-cat="' + sec.k + '">' +
          sec.h + ' <span class="sk-sub">' + items.length + "</span></button>" +
          (_cid ? '<button class="mv ex-btn" data-export="' + _cid + '" title="Export this page as a PDF">\u2913</button>' : "") +
          "</div></div>";
      });
      /* + ADD अलंकार, in the rail, in edit mode */
      if (editingNow()) {
        html += '<div class="sk-sec"><button class="sk-btn sk-addraag" id="btnAddAl" type="button">+ Add \u0905\u0932\u0902\u0915\u093e\u0930 page</button></div>';
      }
      el.innerHTML = html;
      var aal = el.querySelector("#btnAddAl");
      if (aal) aal.onclick = function () { askNewAlCat(); };
      Array.prototype.forEach.call(el.querySelectorAll(".al-cat"), function (b) {
        b.onclick = function () {
          var c = alankarCatLabel(b.dataset.cat);
          var pg = ALANKAR_CATS.filter(function (x) { return x.k === b.dataset.cat; })[0];
          if (pg) open(pg.id, null, null);
        };
      });
      return;
    }
    if (state.group === "Taal") {
      el.classList.add("sections");
      var tl = lessonsOf("Taal"), count = {};
      tl.forEach(function (l) { var k = l.taal || "Taal"; count[k] = (count[k] || 0) + 1; });
      var order = [], groups = {};
      tl.forEach(function (l) {
        var k = l.taal || "Taal";
        if (!groups[k]) { groups[k] = []; order.push(k); }
        groups[k].push(l);
      });
      el.innerHTML = order.map(function (k) {
        var g = groups[k];
        if (g.length === 1) {                       // single file: name – matras on one row
          var l = g[0];
          /* a \u0924\u093e\u0932 the owner made can be removed from here, in edit mode - the same
             small x the \u0930\u093e\u0917 rows carry. The five that came with the app are not offered,
             because they are his notation, not something the app invented. */
          var mineTaal = !!l.taalMeta;
          /* THE SAME ROW AS EVERY OTHER RAIL (v8.151.15): the name, then its second line in
             .sk-sub - as a ताल in a group, an अलंकार category and a raag's own pages read. This
             one row used .sk-big / .sk-dash / .sk-small, so the ताल rail was the only rail in
             bold 17px with "– 10 matra" beside the name. */
          return '<div class="sk-sec"><div class="sk-row"><button class="sk-item' + (l.id === state.lessonId ? " on" : "") + '" data-id="' + l.id + '">' +
            esc(k) + (l.sub ? '<span class="sk-sub">' + esc(l.sub) + "</span>" : "") +
            "</button>" +
            '<button class="mv ex-btn" data-export="' + l.id + '" title="Export this \u0924\u093e\u0932 as a PDF">\u2913</button>' +
            ((editingNow() || state.canEdit) && mineTaal ? '<button class="bndx-x taal-x" data-id="' + l.id + '" title="Remove this \u0924\u093e\u0932">' + ico("close") + "</button>" : "") +
            "</div></div>";
        }
        return '<div class="sk-sec"><div class="sk-sec-h"><span>' + esc(k) + "</span>" +
          "</div>" +
          g.map(function (l) {
            return '<button class="sk-item' + (l.id === state.lessonId ? " on" : "") + '" data-id="' + l.id + '">' +
              esc(l.title) + (l.sub ? '<span class="sk-sub">' + esc(l.sub) + "</span>" : "") + "</button>" +
              '<button class="mv ex-btn" data-export="' + l.id + '" title="Export this \u0924\u093e\u0932 as a PDF">\u2913</button>';
          }).join("") + "</div>";
      }).join("");
      /* + ADD ताल, in the rail, in edit mode - the same place राग and कंठस्थ keep theirs */
      if (editingNow()) {
        el.innerHTML += '<div class="sk-sec"><button class="sk-btn sk-addraag" id="btnAddTaal" type="button">+ Add \u0924\u093e\u0932</button></div>';
        var at = el.querySelector("#btnAddTaal");
        if (at) at.onclick = function () { askNewTaal(); };
      }
      Array.prototype.forEach.call(el.querySelectorAll(".taal-x"), function (b) {
        b.onclick = function (e) {
          if (e) e.stopPropagation();
          var l = lesson(b.dataset.id);
          askConfirm("Remove \u201c" + ((l && l.taal) || "this \u0924\u093e\u0932") + "\u201d? Its page and any timing on it go with it.", function () {
            D.lessons = D.lessons.filter(function (x) { return x.id !== b.dataset.id; });
            try { myTaalsRemove(b.dataset.id); } catch (er0) {}
            try { saveAllLocal(); } catch (er) {}
            if (state.lessonId === b.dataset.id) {
              var nxt = lessonsOf("Taal")[0];
              if (nxt) open(nxt.id); else renderStage();
            }
            renderList();
            try { mkMsg("Removed."); } catch (er) {}
          });
        };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".sk-item"), function (b) {
        b.onclick = function () { open(b.dataset.id); };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".sk-addbandish"), function (b) {
        b.onclick = function () { var ll = lesson(b.dataset.b); if (ll) askNewBandish(ll); };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".sun"), function (b) {
      });
      return;
    }
    if (state.group === "Raag") {
      el.classList.add("sections");
      el.innerHTML = raagOrderList().map(function (id) { return lesson(id); }).filter(Boolean).map(function (l) {
        var open = state.raagOpen[l.id];
        if (open === undefined) open = (l.id === state.lessonId);
        return '<div class="sk-sec">' +
          '<div class="sk-raagh">' +
          '<button class="sk-sec-h raag raagtoggle" data-r="' + l.id + '">' +
            '<span class="car">' + (open ? ico("chevD") : ico("chevR")) + "</span>" + esc(l.title) + "</button>" +
          '<span class="sk-move">' +
            /* Export belongs on EVERY raag and in both modes: it only reads, it changes
               nothing, and wanting the notes on paper is not an editing job. */
            '<button class="mv ex-btn" data-export="' + l.id + '" title="Export this raag as a PDF">\u2913</button>' +
            (l.mine && editingNow()
              ? '<button class="mv" data-name="' + l.id + '" title="Rename this raag">\u270e</button>' +
                '<button class="mv" data-drop="' + l.id + '" title="Remove this raag">\u2715</button>'
              : "") +
            /* THE MOVE ARROWS ARE AN EDITING CONTROL (v8.151.6): in view mode the rail is just
               the list, and the two arrows beside every raag name were the loudest thing on it.
               The export button above stays in both modes - it only reads. */
            (editingNow()
              ? '<button class="mv" data-r="' + l.id + '" data-d="-1" title="Move up">' + ico("up") + '</button>' +
                '<button class="mv" data-r="' + l.id + '" data-d="1" title="Move down">' + ico("down") + '</button>'
              : "") +
          "</span></div>" +
          (open ? (function () {
            /* THE BANDISH IS A CARD IN THE RAIL, as the proposal drew it: its name on top, its
               three pages inside, and the whole card lit when any one of them is the page you
               are on - the same way मुक्त आलाप lights up. */
            var out = "", inBnd = false;
            raagSections(l).forEach(function (x) {
            var on = (l.id === state.lessonId && state.raagSect === x.k) ? " on" : "";
            if (x.head && inBnd) { out += "</div>"; inBnd = false; }
            if (x.head) {
              out += '<div class="sk-bnd"><div class="sk-row sk-row-head"><span class="sk-item-head">' +
                esc(x.t) + "</span>" +
                (editingNow() ? '<button class="mv sk-bndx-ren" data-b="' + x.b + '" data-nm="' + esc(x.nm || "") +
                  '" type="button" title="Rename this bandish">\u270e</button>' : "") + "</div>";
              inBnd = true;
              return;
            }
            if (x.addb) {
              out += '<div class="sk-row sk-row-sub"><button class="sk-btn sk-addbandish" data-b="' + l.id +
                     '" type="button">+ Add a bandish</button></div>';
              return;
            }
            /* THE COUNT, UNDER THE NAME - the alankar rail's shape. A section says how many
               lines it holds, so the rail tells you the size of a page before you open it. */
            var cnt = "";
            if (!x.sub || x.deep) {
              try {
                var pp = raagSectParts(l, x.k);
                var n = (pp.lines || []).length;
                if (x.k === "bandish") n = bandishNames(l).length;
                if (n) cnt = '<span class="sk-sub">' + n + "</span>";
              } catch (e) {}
            }
            var cls = "sk-item" + on + (x.sub ? " sub" : "") + (inBnd ? " inbnd" : "");
            out += '<div class="sk-row' + (x.sub ? " sk-row-sub" : "") + (inBnd ? " inbnd" : "") +
              '"><button class="' + cls + '" data-id="' + l.id + '" data-s="' + x.k + '">' +
              esc(x.t) + cnt + "</button></div>";
            });
            if (inBnd) out += "</div>";
            /* OPTION C: the raag's pages sit inside a saffron spine, so आरोह, मुक्त आलाप and the
               bandish read as belonging to the raag above them. */
            return '<div class="sk-inset">' + out + "</div>";
          })() : "") + "</div>";
      }).join("");
      if (editingNow()) {                        // adding a raag is an editing job
        el.innerHTML += '<div class="sk-sec"><button class="sk-btn sk-addraag" id="btnAddRaag" type="button">+ Add Raag</button></div>';
        var ar = el.querySelector("#btnAddRaag");
        if (ar) ar.onclick = function () { askNewRaag(); };   /* guided */
      }
      Array.prototype.forEach.call(el.querySelectorAll(".mv"), function (b) {
        b.onclick = function (e) {
          if (e) e.stopPropagation();
          if (b.dataset.export) { exportAsk(lesson(b.dataset.export)); return; }
          if (b.dataset.name) { renameRaag(b.dataset.name); return; }
          if (b.dataset.drop) { removeRaag(b.dataset.drop); return; }
          moveRaag(b.dataset.r, +b.dataset.d);
        };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".raagtoggle"), function (b) {
        b.onclick = function () {
          var id = b.dataset.r, cur = state.raagOpen[id];
          if (cur === undefined) cur = (id === state.lessonId);
          state.raagOpen[id] = !cur;
          renderList();
        };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".sk-item"), function (b) {
        b.onclick = function () { open(b.dataset.id, -1, b.dataset.s); };
      });
      /* the bandish index page is no longer listed in the rail, so its two controls - add a
         bandish, rename one - live on the bandish heading instead */
      Array.prototype.forEach.call(el.querySelectorAll(".sk-addbandish"), function (b) {
        b.onclick = function () { var ll = lesson(b.dataset.b); if (ll) askNewBandish(ll); };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".sk-bndx-ren"), function (b) {
        b.onclick = function (ev) {
          ev.stopPropagation();
          var ll = lesson(b.dataset.b); if (!ll) return;
          var cur = b.dataset.nm || "";
          var name = window.prompt("Name this bandish", (cur && !/^\d+$/.test(cur)) ? cur : "");
          if (name == null) return;
          name = name.trim(); if (!name) return;
          renameBandish(ll, cur, name);
        };
      });
      Array.prototype.forEach.call(el.querySelectorAll(".sun"), function (b) {
        b.onclick = function (e) {
          e.stopPropagation();
        };
      });
      return;
    }
    el.classList.remove("sections");
    el.innerHTML = lessonsOf(state.group).map(function (l) {
      return '<button class="sk-item' + (l.id === state.lessonId ? " on" : "") + '" data-id="' + l.id + '">' +
        esc(l.title) + (l.sub ? '<span class="sk-sub">' + esc(l.sub) + "</span>" : "") + "</button>";
    }).join("");
    Array.prototype.forEach.call(el.children, function (b) {
      b.onclick = function () { open(b.dataset.id); };
    });
  }

  /* ---------- lesson ---------- */
  function lesson(id) { return D.lessons.filter(function (l) { return l.id === id; })[0]; }

  /* ---------- raags you add yourself ----------
     A raag you add is one lesson holding a blank line for each part, ready to fill in
     with the notation editor. Its name lives in sk_raags, so it can be renamed from
     the rail; its lines are edited like any other page. */
  function userRaags() {
    try { return JSON.parse(localStorage.getItem("sk_raags") || "[]") || []; } catch (e) { return []; }
  }
  function saveUserRaags(list) {
    try { localStorage.setItem("sk_raags", JSON.stringify(list)); } catch (e) {}
  }
  function blankBandish() {                 // a 16-matra grid, empty, ready to fill
    var sw = [], ly = [];
    for (var i = 0; i < 16; i++) { sw.push("-"); ly.push(""); }
    return { taal: "\u0924\u0940\u0928\u0924\u093e\u0932", matras: 16, vibhag: [4, 4, 4, 4],
             rows: [{ swar: sw, lyric: ly, arc: [] }] };
  }
  function raagLesson(id, title) {
    /* Every part works the same way it does in the built-in raags: the sung parts are
       written lines, and the tana and bandish are 16-matra grids. */
    return {
      id: id, group: "Raag", title: title || "New Raag", mine: true, media: [],
      lines: [
        { label: "Aaroh", text: "" },
        { label: "Avroh", text: "" },
        { label: "Pakad", text: "" },
        { label: "Mukt Aalap 1", text: "" },
        { label: "Sthayi Laikari 1", text: "" },
        { label: "Tana 1", text: "", bandish: blankBandish() },
        { label: "Bandish (Sthayi)", text: "", bandish: blankBandish() },
        { label: "Bandish (Antara)", text: "", bandish: blankBandish() }
      ]
    };
  }
  /* ==========================================================================
     कंठस्थ — songs learnt by ear, outside what the guru teaches.
     A song is a page like any other: a taal, a स्थाई grid and an अंतरा grid, and the same
     media panel. Only the name and the taal live here; the swar and bol are written into
     edits.json exactly like a bandish, so nothing about them is special-cased.
     ========================================================================== */

  /* ==========================================================================
     साधना — the daily riyaz page.

     The app used to open wherever you last were. A practice app should open with today: what
     to do, in order, and what is already done. Every row opens the page it names, so the page
     is a way in rather than a second copy of the app.

     Ticks are stored per calendar day, so yesterday's marks do not carry over, and the streak
     counts back from today.
     ========================================================================== */
  /* ==========================================================================
     साधना — the daily riyaz page.

     The lines are the family's own. Each has a HEADLINE they write and a NOTE they fill in,
     because what gets practised changes from week to week and no fixed list can know it. Add a
     line, rename it, write what it means today.

     The ticks are per calendar day, so yesterday's marks do not carry over, and the streak
     counts back from today.
     ========================================================================== */
  function sadhanaSeed() {
    return [
      { id: "sd1", head: "\u0905\u0932\u0902\u0915\u093e\u0930", note: "warm up the voice" },
      { id: "sd2", head: "\u0906\u0930\u094b\u0939 \u00b7 \u0905\u0935\u0930\u094b\u0939", note: "the raag, in tune" },
      { id: "sd3", head: "\u092e\u0941\u0915\u094d\u0924 \u0906\u0932\u093e\u092a", note: "let it unfold" },
      { id: "sd4", head: "\u0932\u092f\u0915\u093e\u0930\u0940", note: "stay with the taal" },
      { id: "sd5", head: "\u0924\u093e\u0928", note: "speed, and land on sam" },
      { id: "sd6", head: "\u092c\u0902\u0926\u093f\u0936", note: "the composition" }
    ];
  }
  var SADHANA = "https://api.github.com/repos/akshaybangalorekar/swar/contents/sadhana.json";
  function sadhanaList() {
    try {
      var raw = JSON.parse(localStorage.getItem("sk_sadhana") || "null");
      if (!raw) { var seed = sadhanaSeed(); return seed; }
      if (Array.isArray(raw)) return raw;
      return Array.isArray(raw.list) ? raw.list : sadhanaSeed();
    } catch (e) { return sadhanaSeed(); }
  }
  function sadhanaSet(list) {
    try { localStorage.setItem("sk_sadhana", JSON.stringify({ at: Date.now(), list: list })); } catch (e) {}
    renderList();
    try { sadhanaSchedulePush(); } catch (e) {}
  }
  function sadhanaSchedulePush() { listSchedulePush("sadhana", sadhanaPush); }
  function sadhanaPush(cb) {
    listPush(SADHANA, "Update \u0938\u093e\u0927\u0928\u093e", sadhanaList, cb);
  }
  function sadhanaPull(cb) {
    listPull(SADHANA, "sadhana.json", function (j) {
    /* An empty file on the server must not wipe what this device has - and neither must an
       OLDER one. This used to replace the local list with whatever the server held, so a
       pull arriving before this device’s push went out deleted what had just been added,
       leaving its edits behind with no page to show them. */
    var mine = sadhanaList();
    if (!j.list.length && mine.length) return;
    var byId = {};
    mine.forEach(function (s) { if (s && s.id) byId[s.id] = s; });              // this device wins
    j.list.forEach(function (s) { if (s && s.id && !byId[s.id]) byId[s.id] = s; });   // add what is missing
    try { localStorage.setItem("sk_sadhana", JSON.stringify({ at: j.at || Date.now(),
      list: Object.keys(byId).map(function (k) { return byId[k]; }) })); } catch (e) {}
    if (state.group === DAILY) { renderList(); renderDailyStage(); }
    }, cb);
  }
  function sadhanaAdd() {
    var list = sadhanaList();
    list.push({ id: "sd" + Date.now().toString(36), head: "New line", note: "", link: "" });
    sadhanaSet(list);
    renderDailyStage();
  }
  function sadhanaRemove(id) {
    sadhanaSet(sadhanaList().filter(function (x) { return x.id !== id; }));
    renderDailyStage();
  }
  function sadhanaEdit(id, field, val) {
    var list = sadhanaList();
    list.forEach(function (x) { if (x.id === id) x[field] = val; });
    sadhanaSet(list);
  }
  /* THE LINES OF \u0928\u093f\u0924\u094d\u092f \u0938\u093e\u0927\u0928\u093e MOVE UP AND DOWN (v9.1.1) - the order is the order you
     practise them in. */
  function sadhanaMove(id, dir) {
    var list = sadhanaList(), i = -1;
    list.forEach(function (x, k) { if (x.id === id) i = k; });
    var j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    var t = list[i]; list[i] = list[j]; list[j] = t;
    sadhanaSet(list);
    renderDailyStage();
  }

  function dailyDay() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }
  function dailyAll() {
    try { return JSON.parse(localStorage.getItem("sk_daily") || "{}") || {}; } catch (e) { return {}; }
  }
  function dailyDone(k) {
    var a = dailyAll()[dailyDay()];
    return !!(a && a.indexOf(k) >= 0);
  }
  function dailyToggle(k) {
    var all = dailyAll(), day = dailyDay();
    var a = all[day] || [];
    var i = a.indexOf(k);
    if (i >= 0) a.splice(i, 1); else a.push(k);
    all[day] = a;
    /* keep a fortnight, no more */
    var keys = Object.keys(all).sort();
    while (keys.length > 14) { delete all[keys.shift()]; }
    try { localStorage.setItem("sk_daily", JSON.stringify(all)); } catch (e) {}
    renderList(); renderDailyStage();
  }
  function dailyStreak() {
    var all = dailyAll(), n = 0, d = new Date();
    for (var i = 0; i < 400; i++) {
      var key = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      var a = all[key];
      if (a && a.length) { n++; d.setDate(d.getDate() - 1); }
      else if (i === 0) { d.setDate(d.getDate() - 1); }      // today may not be done yet
      else break;
    }
    return n;
  }
  /* A LINE'S VIDEO (v8.151.39): a YouTube or Google Drive link, played in the row itself. */
  function sadhanaVideoURL(link) {
    var y = ytId(link);
    if (y) return "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(y) +
                  "?rel=0&modestbranding=1&iv_load_policy=3&playsinline=1";
    var d = driveId(link);
    if (d) return "https://drive.google.com/file/d/" + encodeURIComponent(d) + "/preview";
    return "";
  }
  var sdOpen = {};        // which daily lines are open for editing
  var sdVid = {};         // which daily lines have their video open
  function renderDailyStage() {
    var st = $("#stage"); if (!st) return;
    var d = new Date();
    var days = ["\u0930\u0935\u093f", "\u0938\u094b\u092e", "\u092e\u0902\u0917\u0932", "\u092c\u0941\u0927", "\u0917\u0941\u0930\u0941", "\u0936\u0941\u0915\u094d\u0930", "\u0936\u0928\u093f"];
    var months = ["\u091c\u0928\u0935\u0930\u0940", "\u092b\u093c\u0930\u0935\u0930\u0940", "\u092e\u093e\u0930\u094d\u091a", "\u0905\u092a\u094d\u0930\u0948\u0932", "\u092e\u0908", "\u091c\u0942\u0928", "\u091c\u0941\u0932\u093e\u0908", "\u0905\u0917\u0938\u094d\u0924", "\u0938\u093f\u0924\u0902\u092c\u0930", "\u0905\u0915\u094d\u091f\u0942\u092c\u0930", "\u0928\u0935\u0902\u092c\u0930", "\u0926\u093f\u0938\u0902\u092c\u0930"];
    var list = sadhanaList();
    var done = 0;
    list.forEach(function (x) { if (dailyDone(x.id)) done++; });
    var streak = dailyStreak();
    var pct = list.length ? Math.round(done / list.length * 100) : 0;

    var h = '<div class="sd-h">' +
      '<div class="sd-date">' + days[d.getDay()] + ", " + d.getDate() + " " + months[d.getMonth()] + "</div>" +
      '<div class="sd-h1">\u0906\u091c \u0915\u093e \u0930\u093f\u092f\u093e\u091c</div>' +
      "</div>";
    h += '<div class="sd-bar"><div class="sd-bar-fill" style="width:' + pct + '%"></div></div>';
    h += '<div class="sd-meta">' + done + " of " + list.length + " done" +
         (streak > 1 ? ' \u00b7 <b>' + streak + " days running</b>" : "") + "</div>";

    if (!list.length) {
      h += '<div class="sk-dim" style="padding:18px 2px">No lines yet.' +
           (state.canEdit ? " Press \u201cAdd a line\u201d." : "") + "</div>";
    }

    h += '<div class="sd-list">';
    list.forEach(function (x) {
      var on = dailyDone(x.id);
      var open = !!sdOpen[x.id] && state.canEdit;
      h += '<div class="sd-row' + (on ? " on" : "") + (open ? " open" : "") + '" data-id="' + x.id + '">' +
        '<button class="sd-tick" data-id="' + x.id + '" aria-label="' + (on ? "mark not done" : "mark done") + '">' +
          (on ? ico("check") : "") + "</button>";
      if (open) {
        h += '<div class="sd-body sd-editing">' +
          '<input class="sd-in sd-in-head" data-id="' + x.id + '" data-f="head" value="' +
            esc(x.head || "").replace(/"/g, "&quot;") + '" placeholder="headline">' +
          '<input class="sd-in sd-in-note" data-id="' + x.id + '" data-f="note" value="' +
            esc(x.note || "").replace(/"/g, "&quot;") + '" placeholder="what to practise">' +
          '<input class="sd-in sd-in-link" data-id="' + x.id + '" data-f="link" value="' +
            esc(x.link || "").replace(/"/g, "&quot;") + '" placeholder="YouTube or Google Drive link">' +
          "</div>" +
          '<button class="sd-done" data-id="' + x.id + '" title="Done">' + ico("check") + "</button>" +
          '<button class="sd-mv" data-id="' + x.id + '" data-d="-1" title="Move up">' + ico("up") + "</button>" +
          '<button class="sd-mv" data-id="' + x.id + '" data-d="1" title="Move down">' + ico("down") + "</button>" +
          '<button class="sd-x" data-id="' + x.id + '" title="Remove this line">' + ico("close") + "</button>";
      } else {
        var _vu = x.link ? sadhanaVideoURL(x.link) : "";
        h += '<div class="sd-body">' +
          '<div class="sd-t">' + esc(x.head || "") + "</div>" +
          (x.note ? '<div class="sd-s">' + esc(x.note) + "</div>" : "") +
          (_vu && sdVid[x.id]
            ? '<div class="sd-vidwrap"><iframe class="sd-iframe" src="' + _vu +
              '" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe></div>'
            : "") +
          "</div>";
        if (_vu) {
          h += '<button class="sd-vid" data-id="' + x.id + '" title="' +
               (sdVid[x.id] ? "Put the video away" : "Play the video for this line") + '">' + ico("play") + "</button>";
        }
        if (state.canEdit) {
          h += '<button class="sd-mv" data-id="' + x.id + '" data-d="-1" title="Move up">' + ico("up") + "</button>" +
               '<button class="sd-mv" data-id="' + x.id + '" data-d="1" title="Move down">' + ico("down") + "</button>" +
               '<button class="sd-edit" data-id="' + x.id + '" title="Edit this line">' + ico("pen") + "</button>";
        }
      }
      h += "</div>";
    });
    h += "</div>";
    if (state.canEdit) h += '<button class="ed-addbtn" id="sdAdd">+ Add a line</button>';

    st.innerHTML = h;

    Array.prototype.forEach.call(st.querySelectorAll(".sd-tick"), function (b) {
      b.onclick = function (e) { e.stopPropagation(); dailyToggle(b.dataset.id); };
    });
    Array.prototype.forEach.call(st.querySelectorAll(".sd-mv"), function (b) {
      b.onclick = function (e) { e.stopPropagation(); sadhanaMove(b.dataset.id, +b.dataset.d || 0); };
    });
    Array.prototype.forEach.call(st.querySelectorAll(".sd-edit"), function (b) {
      b.onclick = function (e) { e.stopPropagation(); sdOpen[b.dataset.id] = true; renderDailyStage(); };
    });
    Array.prototype.forEach.call(st.querySelectorAll(".sd-done"), function (b) {
      b.onclick = function (e) { e.stopPropagation(); sdOpen[b.dataset.id] = false; renderDailyStage(); };
    });
    Array.prototype.forEach.call(st.querySelectorAll(".sd-x"), function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        askConfirm("Remove this line?\n\nYou can put it back with Revert.", function () { sadhanaRemove(b.dataset.id); });
      };
    });
    Array.prototype.forEach.call(st.querySelectorAll(".sd-vid"), function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        sdVid[b.dataset.id] = !sdVid[b.dataset.id];
        renderDailyStage();
      };
    });
    Array.prototype.forEach.call(st.querySelectorAll(".sd-in"), function (inp) {
      inp.onchange = function () {
        var v = inp.value.trim();
        /* A LINK THAT IS NOT YOUTUBE OR DRIVE WOULD NEVER PLAY - say so and keep the old one. */
        if (inp.dataset.f === "link" && v && !sadhanaVideoURL(v)) {
          mkMsg("That does not look like a YouTube or Google Drive link \u2014 the link is left as it was.");
          var cur = sadhanaList().filter(function (x) { return x.id === inp.dataset.id; })[0] || {};
          inp.value = cur.link || "";
          return;
        }
        sadhanaEdit(inp.dataset.id, inp.dataset.f, v);
      };
      inp.onkeydown = function (ev) {
        if (ev.key === "Enter") { ev.preventDefault(); inp.blur(); }
        if (ev.key === "Escape") { sdOpen[inp.dataset.id] = false; renderDailyStage(); }
      };
    });
    var ab = $("#sdAdd");
    if (ab) ab.onclick = sadhanaAdd;
  }

  var KANTH = "https://api.github.com/repos/akshaybangalorekar/swar/contents/kanth.json";
  /* THE RAAGS THE OWNER ADDED, in the repo. They lived only in this browser - sk_raags - so a
     raag made with + Add Raag never reached the repository and never appeared on another
     device. The list is { id, title } per raag, the same shape the button writes. */
  var RAAGS = "https://api.github.com/repos/akshaybangalorekar/swar/contents/raags.json";
  function raagsPush(cb) { listPush(RAAGS, "Update raags", userRaags, cb); }
  function raagsSchedulePush() { listSchedulePush("raags", raagsPush); }
  function raagsPull(cb) {
    listPull(RAAGS, "raags.json", function (j) {
      var mine = userRaags(), have = {};
      mine.forEach(function (r) { if (r && r.id) have[r.id] = 1; });
      (j.list || []).forEach(function (r) { if (r && r.id && !have[r.id]) { mine.push(r); have[r.id] = 1; } });
      saveUserRaags(mine);
      /* THIS DEVICE HAS RAAGS THE REPO DOES NOT - push them. A raag added while the push was
         missed (offline, a failed call) otherwise stayed only in this browser for ever. */
      if (mine.length > (j.list || []).length) { try { raagsSchedulePush(); } catch (e0) {} }
      try { mergeUserRaags(); } catch (e) {}
      try { pruneGoneLessons(); } catch (e) {}
      try { renderList(); } catch (e) {}
      if (state.group === "Raag") { var l = lesson(state.lessonId); if (l) { try { renderStage(l); } catch (e2) {} } }
    }, cb);
  }

  /* ---------- THE ताल PAGES THE OWNER MADE, IN THE REPO (v8.151.61) ----------
     A ताल added from the + Add ताल dropdown was pushed into the page list in memory only: the
     app kept a store for a made raag (sk_raags / raags.json) and for a made alankar
     (sk_alankars), but none for a ताल. On the next reload the list is rebuilt from
     assets/data.js, which holds only the two shipped taals, so the page vanished - and the
     video link and any theka written on it vanished with it, because they are filed under
     that page's id. The whole page record is kept here: id, taal, title, sub, taalMeta,
     lines and media. */
  var TAALS_JSON = "https://api.github.com/repos/akshaybangalorekar/swar/contents/taals.json";
  function myTaals() {
    try {
      var r = JSON.parse(localStorage.getItem("sk_taals") || "[]");
      return Array.isArray(r) ? r : [];
    } catch (e) { return []; }
  }
  function myTaalsSave(list) {
    try { localStorage.setItem("sk_taals", JSON.stringify(list || [])); } catch (e) {}
  }
  function myTaalsAdd(l) {
    if (!l || !l.id) return;
    var mine = myTaals().filter(function (x) { return x && x.id !== l.id; });
    mine.push(l);
    myTaalsSave(mine);
    try { taalsSchedulePush(); } catch (e) {}
  }
  function myTaalsRemove(id) {
    var mine = myTaals(), n = mine.length;
    mine = mine.filter(function (x) { return x && x.id !== id; });
    if (mine.length === n) return;
    myTaalsSave(mine);
    try { taalsSchedulePush(); } catch (e) {}
  }
  function taalsPush(cb) { listPush(TAALS_JSON, "Update taals", myTaals, cb); }
  function taalsSchedulePush() { listSchedulePush("taals", taalsPush); }
  function mergeMyTaals() {
    myTaals().forEach(function (rec) {
      if (!rec || !rec.id || lesson(rec.id)) return;
      D.lessons.push(rec);
    });
  }
  function taalsPull(cb) {
    listPull(TAALS_JSON, "taals.json", function (j) {
      var mine = myTaals(), have = {};
      mine.forEach(function (r) { if (r && r.id) have[r.id] = 1; });
      (j.list || []).forEach(function (r) { if (r && r.id && !have[r.id]) { mine.push(r); have[r.id] = 1; } });
      myTaalsSave(mine);
      if (mine.length > (j.list || []).length) { try { taalsSchedulePush(); } catch (e0) {} }
      try { mergeMyTaals(); } catch (e) {}
      try { renderList(); } catch (e) {}
      if (state.group === "Taal") { var l = lesson(state.lessonId); if (l) { try { renderStage(l); } catch (e2) {} } }
    }, cb);
  }
  /* the recordings list itself - which files belong to which page, their order, their
     names. Kept in the repo so a file uploaded on one device reaches every device, and so
     the entry cannot be lost by clearing a browser. */
  var MEDIA_JSON = "https://api.github.com/repos/akshaybangalorekar/swar/contents/media.json";
  function kanthList() {
    /* Stored as { at, list } so the push carries a timestamp, the same shape मंच uses.
       Reading it as a bare array made kanthList() return an object, and adding a song threw. */
    try {
      var raw = JSON.parse(localStorage.getItem("sk_kanth") || "null");
      if (!raw) return [];
      if (Array.isArray(raw)) return raw;
      return Array.isArray(raw.list) ? raw.list : [];
    } catch (e) { return []; }
  }
  function kanthSet(list) {
    try { localStorage.setItem("sk_kanth", JSON.stringify({ at: Date.now(), list: list })); } catch (e) {}
    renderList();
    try { kanthSchedulePush(); } catch (e) {}
  }

  /* ==========================================================================
     ONE JSON LIST FILE, SYNCED ONE WAY

     मंच, कंठस्थ and साधना each keep a single list in a JSON file beside edits.json, and each had
     its own copy of the same push and pull - about 130 lines doing the same thing with a
     different URL. These two do the work; the six thin wrappers below keep the names the rest of
     the app already calls.
     ========================================================================== */
  /* THE KEEPALIVE LIMIT (v8.151.27). A fetch sent with keepalive:true may carry at most 64 KB
     - the browser refuses anything larger with a TypeError, and the push read that refusal as
     "no internet". edits.json is already past that in base64 (~90 KB), so EVERY edits push
     said "No internet right now. Your timings are safe on this device." while the internet
     was fine. keepalive is now set only when the body fits in the limit. */
  function putBody(h, body) {
    var o = { method: "PUT", cache: "no-store", headers: h, body: body };
    if (String(body).length < 60000) o.keepalive = true;
    return o;
  }
  function listPush(url, message, getList, cb) {
    var tok = getToken();
    if (!tok) { if (cb) cb("no-token"); return; }
    ghGet(tok, url).then(function (cur) {
      if (!cur.ok) { if (cb) cb("unreadable"); return; }
      var body = { message: message, branch: "main",
        content: b64(JSON.stringify({ at: Date.now(), list: getList() }, null, 1)) };
      if (cur.sha) body.sha = cur.sha;
      var h = ghHdr(tok); h["Content-Type"] = "application/json";
      return fetch(url, putBody(h, JSON.stringify(body)));
    }).then(function (r) { if (r && r.ok) noteSavedAt(Date.now()); if (cb) cb(r && r.ok ? "ok" : "fail"); })
      .catch(function () { if (cb) cb("net"); });
  }
  /* apply(j) returns true when it took the remote list; it owns the decision, because कंठस्थ and
     साधना must not let an empty file wipe a device's own lines while मंच has a timestamp rule. */
  function listPull(url, fileName, apply, cb) {
    var tok = getToken();
    var p = tok ? ghGet(tok, url).then(function (c) { return (c && c.data) ? c.data : null; })
                      .catch(function () { return null; })
                : Promise.resolve(null);
    p.then(function (d) { return d || pubJson(fileName); }).then(function (j) {
      if (!j || typeof j !== "object" || !Array.isArray(j.list)) { if (cb) cb("fail"); return; }
      try { apply(j); } catch (e) {}
      if (cb) cb("ok");
    }).catch(function () { if (cb) cb("fail"); });
  }

  function kanthSchedulePush() { listSchedulePush("kanth", kanthPush); }
  function mediaSnapshot() { return JSON.parse(JSON.stringify(onlyKnownLessons(state.mediaEdit || {}))); }
  function mediaPush(cb) {
    listPush(MEDIA_JSON, "Update the recordings list", mediaSnapshot, cb);
  }
  function mediaSchedulePush() { try { listSchedulePush("media", mediaPush); } catch (e) {} }
  function mediaPull(cb) {
    /* its own reader: listPull insists on an array, and this file is keyed by raag. That
       check rejected it every time, so the list never arrived and the मुक्त recording never
       showed up on any device. */
    var tok = getToken();
    var p = tok ? ghGet(tok, MEDIA_JSON).then(function (c) { return c.ok ? c.data : null; })
                      .catch(function () { return null; })
                : Promise.resolve(null);
    p.then(function (d) { return d || pubJson("media.json"); }).then(function (j) {
      if (!j || typeof j !== "object") { if (cb) cb("fail"); return; }
      var theirs = (j.list && typeof j.list === "object" && !Array.isArray(j.list)) ? j.list
                 : (Array.isArray(j.list) ? {} : j);
      var mine = state.mediaEdit || {};
      Object.keys(theirs).forEach(function (lid) {
        var a = mine[lid], b = theirs[lid];
        if (!b || typeof b !== "object") return;
        if (!a) { mine[lid] = b; return; }
        ["hidden", "added", "order"].forEach(function (f) {
          if (!Array.isArray(b[f])) return;
          var cur = Array.isArray(a[f]) ? a[f] : [];
          b[f].forEach(function (x) {
            if (f === "added") { if (!cur.some(function (y) { return y && y.id === x.id; })) cur.push(x); }
            else if (cur.indexOf(x) < 0) cur.push(x);
          });
          a[f] = cur;
        });
        if (b.renamed && typeof b.renamed === "object") {
          a.renamed = a.renamed || {};
          Object.keys(b.renamed).forEach(function (k2) { if (!a.renamed[k2]) a.renamed[k2] = b.renamed[k2]; });
        }
        /* which recording each alankar card was given (v9.0.3) */
        if (b.alrec && typeof b.alrec === "object") {
          a.alrec = a.alrec || {};
          Object.keys(b.alrec).forEach(function (k3) { if (!a.alrec[k3]) a.alrec[k3] = b.alrec[k3]; });
        }
        /* the number this page gives each alankar (v9.0.6) */
        if (b.alnum && typeof b.alnum === "object") {
          a.alnum = a.alnum || {};
          Object.keys(b.alnum).forEach(function (k4) { if (!a.alnum[k4]) a.alnum[k4] = b.alnum[k4]; });
        }
        /* the cards taken off this page (v9.0.10) */
        if (Array.isArray(b.gone)) {
          var gg = Array.isArray(a.gone) ? a.gone : [];
          b.gone.forEach(function (x) { if (gg.indexOf(x) < 0) gg.push(x); });
          a.gone = gg;
        }
      });
      state.mediaEdit = mine;
      mediaEditSave();
      var l = state.lessonId ? lesson(state.lessonId) : null;
      if (l) { applyMediaEdits(l); renderList(); renderStage(l); }
      if (cb) cb("ok");
    }).catch(function () { if (cb) cb("fail"); });
  }
  
  function kanthPush(cb) {
    listPush(KANTH, "Update \u0915\u0902\u0920\u0938\u094d\u0925", kanthList, cb);
  }
  function kanthPull(cb) {
    listPull(KANTH, "kanth.json", function (j) {
    /* An empty file on the server must not wipe what this device has - and neither must an
       OLDER one. This used to replace the local list with whatever the server held, so a
       pull arriving before this device’s push went out deleted what had just been added,
       leaving its edits behind with no page to show them. */
    var mine = kanthList();
    if (!j.list.length && mine.length) return;
    var byId = {};
    mine.forEach(function (s) { if (s && s.id) byId[s.id] = s; });              // this device wins
    j.list.forEach(function (s) { if (s && s.id && !byId[s.id]) byId[s.id] = s; });   // add what is missing
    try { localStorage.setItem("sk_kanth", JSON.stringify({ at: j.at || Date.now(),
      list: Object.keys(byId).map(function (k) { return byId[k]; }) })); } catch (e) {}
    mergeKanth(); renderList();
    if (state.group === "\u0915\u0902\u0920\u0938\u094d\u0925") renderStage(lesson(state.lessonId));
    }, cb);
  }

  function kanthLesson(song) {
    var m = song.matras || 16, v = (song.vibhag || [4, 4, 4, 4]).slice();
    var sw = [], ly = [];
    for (var i = 0; i < m; i++) { sw.push("-"); ly.push(""); }
    function grid(label) {
      return { label: label, text: "", bandish: {
        taal: song.taal || "\u0924\u0940\u0928 \u0924\u093e\u0932", matras: m, vibhag: v.slice(),
        rows: [{ swar: sw.slice(), lyric: ly.slice(), arc: [] }] } };
    }
    return { id: song.id, group: "\u0915\u0902\u0920\u0938\u094d\u0925", title: song.name || "Song",
             note: song.note || "",
             mine: true, media: [], lines: [grid("Sthayi"), grid("Antara")] };
  }
  function mergeKanth() {
    kanthList().forEach(function (song) {
      if (!song || !song.id) return;
      if (lesson(song.id)) return;
      D.lessons.push(kanthLesson(song));
    });
  }
  function kanthAdd() {
    var id = "kn_" + Date.now().toString(36);
    var song = { id: id, name: "New song", taal: "\u0924\u0940\u0928 \u0924\u093e\u0932", matras: 16, vibhag: [4, 4, 4, 4] };
    var list = kanthList();
    list.push(song);
    kanthSet(list);
    /* THROUGH createPage, LIKE EVERY OTHER PAGE THAT GETS MADE (v8.151.3): the one door keeps
       edit mode on for the page just made. A new song used to open in view mode while a new
       raag, \u0924\u093e\u0932 or \u0905\u0932\u0902\u0915\u093e\u0930 page opened ready to write. */
    createPage(kanthLesson(song), "Added a song \u2014 write its \u0938\u094d\u0925\u093e\u0908 and \u0905\u0902\u0924\u0930\u093e.");
  }
  /* A NOTE ON A \u0915\u0902\u0920\u0938\u094d\u0925 PAGE (v8.151.65): who sang it, where it was heard. It
     lives on the song in kanth.json, so it travels with the list. */
  function kanthNoteOf(id) {
    var list = kanthList();
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i].note || "";
    var l = lesson(id);
    return (l && l.note) || "";
  }
  function kanthNoteSet(id, text) {
    var list = kanthList(), hit = false;
    list.forEach(function (x) { if (x && x.id === id) { x.note = text; hit = true; } });
    var l = lesson(id);
    if (l) l.note = text;
    if (hit) kanthSet(list);
  }
  function kanthRename(id, name) {
    var list = kanthList();
    list.forEach(function (x) { if (x.id === id) x.name = name; });
    kanthSet(list);
    var l = lesson(id); if (l) l.title = name;
    renderList(); renderStage(lesson(state.lessonId));
  }
  /* The songs are a list you arrange yourself, so they move like the raags do. */
  function kanthMove(id, dir) {
    var list = kanthList().slice();
    var i = -1;
    list.forEach(function (x, k) { if (x.id === id) i = k; });
    if (i < 0) return;
    var j = i + dir;
    if (j < 0 || j >= list.length) return;
    var t = list[i]; list[i] = list[j]; list[j] = t;
    kanthSet(list);
    renderList();
  }

  function kanthRemove(id) {
    var list = kanthList().filter(function (x) { return x.id !== id; });
    kanthSet(list);
    D.lessons = D.lessons.filter(function (x) { return x.id !== id; });
    if (state.lessonId === id) {
      var first = kanthList()[0];
      if (first) open(first.id, null, null); else { state.lessonId = null; $("#stage").innerHTML = ""; }
    }
    renderList();
  }

  function mergeUserRaags() {
    userRaags().forEach(function (r) {
      if (!r || !r.id) return;
      var cur = lesson(r.id);
      if (cur) { cur.title = r.title || cur.title; cur.mine = true; return; }
      D.lessons.push(raagLesson(r.id, r.title));
    });
  }
  function renameRaag(id) {
    var l = lesson(id); if (!l) return;
    var name = window.prompt("Name this raag", l.title || "");
    if (name == null) return;
    name = name.trim(); if (!name) return;
    l.title = name;
    var list = userRaags(), hit = false;
    list.forEach(function (r) { if (r.id === id) { r.title = name; hit = true; } });
    if (!hit) list.push({ id: id, title: name });
    saveUserRaags(list);
    try { raagsSchedulePush(); } catch (e) {}
    renderList();
  }
  /* A raag the owner deleted stays deleted. A raag he created lives in sk_raags, but the
     ones that shipped in the app live in the data file, so removing them from memory alone
     brought them back on the next reload. */
  function deletedRaags() {
    try { return JSON.parse(localStorage.getItem("sk_raags_deleted") || "[]") || []; } catch (e) { return []; }
  }
  function saveDeletedRaags(list) {
    try { localStorage.setItem("sk_raags_deleted", JSON.stringify(list)); } catch (e) {}
  }
  function applyDeletedRaags() {
    var gone = deletedRaags();
    if (!gone.length) return;
    D.lessons = D.lessons.filter(function (x) { return gone.indexOf(x.id) < 0; });
  }
  function deleteRaagForGood(id) {
    var l = lesson(id);
    var nm = (l && l.title) || id;
    pushHistory("deleted the raag " + nm);
    saveUserRaags(userRaags().filter(function (r) { return r.id !== id; }));
    try { raagsSchedulePush(); } catch (e) {}
    var gone = deletedRaags();
    if (gone.indexOf(id) < 0) { gone.push(id); saveDeletedRaags(gone); }
    D.lessons = D.lessons.filter(function (x) { return x.id !== id; });
    if (state.lessonId === id) { state.lessonId = null; stopAll(); }
    renderList();
    try { renderStage(null); } catch (e) {}
    mkMsg("Deleted the raag \u201c" + nm + "\u201d.");
  }

  /* One picker for every delete: choose the thing, then confirm it. */
  function deletePicker(title, items) {
    if (!items.length) { mkMsg("There is nothing to delete here."); return; }
    wizardOpen('<div class="set-h">' + esc(title) + '</div>' +
      '<div class="set-lab">Choose what to delete. You will be asked to confirm first.</div>' +
      '<div class="set-actions" id="delList" style="flex-direction:column;align-items:stretch">' +
      items.map(function (it, i) {
        return '<button class="sk-btn del-pick" data-i="' + i + '" type="button">' + esc(it.label) + '</button>';
      }).join("") +
      '</div>' +
      '<div class="set-actions"><button class="sk-btn" id="wizCancel" type="button">Cancel</button></div>');
    $("#wizCancel").onclick = wizardClose;
    Array.prototype.forEach.call(document.querySelectorAll(".del-pick"), function (b) {
      b.onclick = function () { wizardClose(); items[+b.dataset.i].run(); };
    });
  }

  function removeRaag(id) {
    var l = lesson(id); if (!l) return;
    var _nm = l.title || "this raag";
    askConfirm("Remove the raag \u201c" + _nm + "\u201d from the rail?\n\nIts pages and notation go with it. You can put it back with Revert.",
      function () {
        pushHistory("removed the raag " + _nm);
        saveUserRaags(userRaags().filter(function (r) { return r.id !== id; }));
        D.lessons = D.lessons.filter(function (x) { return x.id !== id; });
        if (state.lessonId === id) state.lessonId = null;
        renderList();
        mkMsg("Removed " + _nm + " \u2014 press Revert to put it back.");
      });
  }

  function stopAll() {
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
    if (state.audio) { try { state.audio.pause(); } catch (e) {} state.audio = null; }
    if (state.video) { try { state.video.pause(); } catch (e) {} state.video = null; }
    /* A LINE'S OWN COPY IS A SEPARATE ELEMENT and it kept playing across a page change - and
       state.clipLine stayed at the old page's line index. So pressing play on a card with the
       same index on the new page re-played the OLD page's copy: "it played the offset I played
       before that". A page change now stops the copy and forgets both line keys. */
    stopClip();
    state.clipLine = -1;
    state.playingLine = null;
    state.segPlay = null; state.lineRows = [];
  }
  /* ONLY ONE THING PLAYS AT A TIME. The recording (state.audio / state.video) and a line's own
     copy (#auClip) are two separate elements; starting one must stop the other, or the previous
     line's copy keeps playing over the new line. */
  function stopClip() {
    var c = document.getElementById("auClip");
    if (c && !c.paused) { try { c.pause(); } catch (e) {} }
  }

  function setRail(hidden) {
    var m = document.querySelector(".sk-main");
    if (!m) return;
    m.classList.toggle("rail-hidden", !!hidden);
    var b = $("#btnRail");
    if (b) {
      b.innerHTML = hidden ? ico("chevR") : ico("chevL");
      b.classList.toggle("hidden", !!hidden);
      b.style.setProperty("background", hidden ? "#e8a63e" : "", "important");
      b.style.setProperty("color", hidden ? "#20160d" : "", "important");
      b.style.setProperty("border-color", hidden ? "#e8a63e" : "", "important");
      b.setAttribute("aria-expanded", hidden ? "false" : "true");
      b.title = hidden ? "Show the list" : "Hide the list";
    }
  }
  function toggleRail() {
    var m = document.querySelector(".sk-main");
    setRail(!(m && m.classList.contains("rail-hidden")));
  }

  function open(id, mIdx, sect) {
    /* open() is the one door every page change goes through - the rail, the tabs, the daily
       rows, a bandish sub page - so this belongs here rather than in each of them.

       LEAVING A PAGE IN EDIT MODE SAVES IT AND SWITCHES IT OFF. Two pages can never be left
       editable at once, so you cannot walk away from one still in edit mode without knowing.
       This also replaces the old "you will lose what you typed" prompt: nothing is lost now,
       it is saved and pushed. That prompt also told you to press a Save button that no
       longer exists. */
    try {
      var newKey = id + "|" + (sect || "");
      if (state.editPage && state.editPage !== newKey) {
        var oldLid = state.lessonId, oldSect = state.raagSect;
        try { savePageAndPush(oldLid, oldSect); } catch (e) {}
        setEditPage("");
      }
    } catch (e) {}
    var l = lesson(id);
    if (!l) return;
    var wasId = state.lessonId;
    stopAll();
    /* A VIDEO BOX IS NEVER OPEN BY ITSELF (v8.151.64). Every page opened with its video on
       screen - the तान page of a bandish opened straight into the video, so the grid was
       pushed down by a player nobody had asked for. The page now opens with the video put
       away; tapping its tab brings it out and tapping the tab again puts it back. */
    state.videoHidden = true;
    state.lessonId = id;
    /* remember which alankar category the owner is in, so the tab comes back to it */
    try { if (ALANKAR_CATS.filter(function (c) { return c.id === id; })[0]) localStorage.setItem("sk_alCat", id); } catch (e) {}
    state.raagSect = sect || null;
    /* Editing follows the page, not the app: this page is in edit mode only if it is the
       page that was being edited. A different page opens in view mode, whatever the last
       one was doing. */
    syncEditFlag();
    if (l.group === "Raag") {                          // one part per page, never the whole raag
      var rs = raagSections(l);
      /* a section remembered from last time is only honoured if this raag really has it */
      /* A बंदिश sub page is "bandish:N". At boot the bandishes added by an edit may not be
         assembled yet, so its name is not in the list - but the section is still valid,
         and rejecting it sent the page back to आरोह, losing your place on refresh. */
      if (state.raagSect && !rs.some(function (x) { return x.k === state.raagSect; }) &&
          !/^bandish:\d+$/.test(state.raagSect)) state.raagSect = null;
      if (!state.raagSect && rs.length) state.raagSect = rs[0].k;
    }
    state.mediaIdx = 0;
    var part = state.raagSect ? raagSectParts(l, state.raagSect) : null;
    /* a part's page may only ever play that part's own recordings */
    var allowed = part ? part.media : null;
    var ok = (mIdx != null && mIdx >= 0 && l.media[mIdx] && (!allowed || !allowed.length || allowed.indexOf(mIdx) >= 0));
    if (ok) state.mediaIdx = mIdx;
    else if (part && part.media.length) {
      var vids = part.media.filter(function (i) { var m2 = l.media[i] || {}; return m2.kind === "video" && !m2.edit; });
      /* Open on the recording this part's lines are actually timed against, if there is one.
         Opening on a video hides the offsets and the play buttons, because a video has no line
         times - which is why भैरवी's लयकारी showed neither. */
      /* an editing-only recording is not a candidate while viewing: it must not appear, and
         it must not be played either - the player would otherwise open on it */
      var usable = part.media.filter(function (i) { var m2 = l.media[i] || {}; return state.canEdit || !m2.edit; });
      var timed = usable.filter(function (i) { return markCountOn(l.id, i) > 0; });
      /* bestOf already prefers a recording that has been timed, and then an AUDIO one,
         because a video cannot be timed and a page that opens on a video shows no clock.
         There used to be a separate "open on the video" branch here that ran first and
         undid exactly that: a page holding both opened on the video, so it had no clock
         and its first offset could never be set. */
      if (usable.length) state.mediaIdx = bestOf(usable, id);
      else state.mediaIdx = -1;                        /* nothing of this part's is viewable now */
      /* THE FILE MADE VISIBLE IS THE ONE THE PAGE OPENS ON (v8.151.60). In view mode the
         audio player is shown only for a recording whose eye switch is on, so opening on any
         other one would hide it again the moment the page loaded. */
      if (!state.canEdit) {
        var visOne = usable.filter(function (i) { return mediaShowOn(l, l.media[i] || {}); })[0];
        if (visOne != null) state.mediaIdx = visOne;
      }
    }
    else if (part) {
      var fm = -1;
      l.media.forEach(function (m, i) { if (fm < 0 && m.file) fm = i; });
      if (fm < 0 && l.group !== "Raag") {
        /* An alankar, a taal page, a kanth song: these own their recordings directly and
           none of them is ever a "ticked file", so this used to land on -1 and the page
           opened with no player at all - nothing to time, nothing to play. Open on the
           first AUDIO recording it has, because a video cannot be timed. */
        var own = pageMediaAll(l);
        for (var oi = 0; oi < own.length; oi++) {
          var om = l.media[own[oi]];
          if (om && !om.hidden && !om.missing && om.kind === "audio") { fm = own[oi]; break; }
        }
        if (fm < 0) {
          /* nothing playable among the audio - take any recording that is not missing */
          for (var oj = 0; oj < own.length; oj++) {
            var omj = l.media[own[oj]];
            if (omj && !omj.hidden && !omj.missing) { fm = own[oj]; break; }
          }
        }
        if (fm < 0 && own.length) fm = own[0];
      }
      state.mediaIdx = fm;                             // a ticked file plays here
    }
    else {
      /* Prefer an AUDIO recording: a page that opens on a video shows no clock, so its
         first offset could never be set. The video is still one tab away. */
      var _pick = -1;
      for (var _mi = 0; _mi < l.media.length; _mi++) {
        var _m = l.media[_mi];
        if (!_m || _m.missing || _m.hidden) continue;
        if (_m.kind === "audio") { _pick = _mi; break; }
        if (_pick < 0) _pick = _mi;
      }
      state.mediaIdx = _pick;
    }
    localStorage.setItem("sk_lesson", id);
    localStorage.setItem("sk_sect", state.raagSect || "");   // so a refresh lands back here
    renderList();
    renderStage(l);
    /* A NEW PAGE STARTS AT ITS TOP (v9.0.14). The window kept the scroll it had on the page
       you left, so going from अलंकार 16 on Komal to Shuddha put you at the same height there
       - which read as the two pages being connected. They are not. */
    try { if (wasId !== id) window.scrollTo(0, 0); } catch (e) {}
  }

  /* Editing is per page now: a pen beside the heading opens that page's editor, and clicking
     it again closes it. The Settings switch only decides whether the pens are offered. */
  /* ---------- editing switches itself off ----------
     Editing is on only while it is being used. Left alone for 15 minutes it returns to view
     mode by itself, so a page cannot be left editable and changed by a later stray tap.
     Any tap, click, keypress or touch restarts the 15 minutes. It NEVER switches off while a
     field holds text that has not been saved - losing what you were writing to a timer
     would be worse than leaving the page editable. */
  var EDIT_IDLE_MS = 15 * 60 * 1000;
  var editUntil = 0;
  function editTouched() { if (state.canEdit) editUntil = Date.now() + EDIT_IDLE_MS; }
  function editTimedOut() {
    if (!state.canEdit) return;
    if (!editUntil) { editTouched(); return; }
    if (Date.now() < editUntil) return;
    /* The timer saves first, so nothing typed is ever lost to it. */
    try { savePageAndPush(); } catch (e) {}
    setEditPage("");
    state.editOpen = {};
    try { mkMsg("Editing switched off after 15 minutes idle \u2014 the page was saved and pushed."); } catch (e) {}
    try { renderTabs(); renderList(); } catch (e) {}
    var l = lesson(state.lessonId); if (l) { try { renderStage(l); } catch (e) {} }
  }
  function editWatchStart() {
    editUntil = Date.now() + EDIT_IDLE_MS;
    ["click", "keydown", "touchstart", "input", "pointerdown"].forEach(function (ev) {
      document.addEventListener(ev, editTouched, true);
    });
    setInterval(editTimedOut, 30000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) editTimedOut(); });
  }
  function editingNow() { return !!state.canEdit; }

  /* ---------- which page is being edited ---------- */
  function pageKeyNow() { return (state.lessonId || "") + "|" + (state.raagSect || ""); }
  /* canEdit is only ever set here, and only ever from the page you are looking at. */
  function syncEditFlag() {
    state.canEdit = !!state.editPage && state.editPage === pageKeyNow();
    if (!state.canEdit) state.editOpen = {};
    try { paintEditBtn(); } catch (e) {}     // the switch always shows the page in front
    return state.canEdit;
  }
  function setEditPage(key) {
    state.editPage = key || "";
    try { localStorage.setItem("sk_edit_page", state.editPage); } catch (e) {}
    syncEditFlag();
  }
  /* View mode is a page with no editor open, even when editing is allowed. Audio and the
     clock belong to editing, so they stay out of the way until a pen is pressed. */
  /* A line's editor is open when its own ✎ was pressed — or when the heading it sits under
     was, which is how स्थाई and अंतरा open for a whole bandish. */
  /* ONE GATE. Editing is switched on for this page or it is not. There used to be a second
     gate on every line - a pencil that had to be pressed before the field appeared - so
     "edit mode" could be on while the page was still read-only. */
  /* lineEditOpen(l, li) returned !!state.canEdit - the same answer as editingNow(); the three
     callers now ask that one. */


  /* --------------------------------------------------------------------------
     DOES THIS PAGE HAVE ITS AUDIO?

     A new raag or bandish starts with nothing attached, and there was no way to tell
     from the page whether that was deliberate or forgotten. Each page now says which
     it is, and offers the upload, so a recording never has to be sent anywhere to be
     put in the app.

     Three states:
       audio present            -> nothing said
       nothing, not acknowledged -> "Audio file needs to be uploaded"
       nothing, acknowledged     -> "No audio file for this page"
     -------------------------------------------------------------------------- */



  /* --------------------------------------------------------------------------
     WHEN NOTHING HAS SAVED FOR DAYS, SAY SO

     A new bandish sat on one laptop for four days and never appeared anywhere else.
     Nothing was broken that could be seen: the pages looked right, the footer said
     "Last saved 13 Nov" and read like a note rather than an alarm. Meanwhile every
     push was failing and retrying in silence.

     A save older than a day now says so at the top of the page, with the one thing
     that fixes it.
     -------------------------------------------------------------------------- */
  function daysSinceSave() {
    var t = savedAtValue();
    if (!t) return -1;                                  // never saved at all
    return Math.floor((Date.now() - t) / 86400000);
  }
  function syncStaleBanner() {
    var d = daysSinceSave();
    if (d < 1) return "";
    var when = d < 0 ? "never" : (d === 1 ? "yesterday" : d + " days ago");
    return '<div class="sk-audio warn sk-stale"><b>Nothing has saved to the cloud ' +
      (d < 0 ? "yet" : "since " + when) + '</b>' +
      '<span>Anything added on this device stays on this device until this is fixed. ' +
      'The GitHub token in Settings is the usual cause.</span>' +
      '<button class="sk-btn" id="staleOpenSettings" type="button">Open Settings</button></div>';
  }


  /* --------------------------------------------------------------------------
     ONE FLAT ICON SET

     Every symbol here was an emoji, which meant the operating system drew it: a different
     picture on the laptop, the iPad and the phone, different weights, and no way to colour
     it. These are drawn to one grid - 24x24, stroke 1.8, round joins - and they take their
     colour from the text around them, so they follow the theme.
     -------------------------------------------------------------------------- */
  var ICONS = {
    play:   '<path d="M8.6 5.4v13.2L18.8 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    rew:    '<path d="M12.2 6.6v10.8L3.8 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
            '<path d="M20.2 6.6v10.8L11.8 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    ffw:    '<path d="M11.8 6.6v10.8L20.2 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
            '<path d="M3.8 6.6v10.8L12.2 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    stop:   '<rect x="6.6" y="6.6" width="10.8" height="10.8" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    pause:  '<path d="M9.2 5.5v13M14.8 5.5v13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
    resume: '<path d="M19 12a7 7 0 1 1-2.1-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
            '<path d="M19.5 4.2v4.4h-4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    sun:    '<circle cx="12" cy="12" r="3.7" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
            '<path d="M12 3.2v1.9M12 18.9v1.9M3.2 12h1.9M18.9 12h1.9M5.9 5.9l1.3 1.3M16.8 16.8l1.3 1.3M18.1 5.9l-1.3 1.3M7.2 16.8l-1.3 1.3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    home:   '<path d="M4 11.2 12 4.4l8 6.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<path d="M6.2 10.2V19.4h11.6v-9.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    grid:   '<rect x="4.4" y="4.4" width="15.2" height="15.2" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
            '<path d="M4.4 9.6h15.2M9.6 4.4v15.2" stroke="currentColor" stroke-width="1.7"/>',
    clock:  '<circle cx="12" cy="12" r="7.8" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
            '<path d="M12 7.4V12l3.1 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    pen:    '<path d="M4.5 19.5h3.6L19.6 8a2.15 2.15 0 0 0-3-3L5 16.5v3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
            '<path d="M14.9 6.4l2.7 2.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    gear:   '<circle cx="12" cy="12" r="3.1" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
            '<circle cx="12" cy="12" r="8.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2.6 3.1"/>',
    eye:    '<path d="M2.4 12S5.6 6.2 12 6.2 21.6 12 21.6 12 18.4 17.8 12 17.8 2.4 12 2.4 12z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' +
            '<circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/>',
    audio:  '<path d="M4.2 13.6v-1.4a7.8 7.8 0 0 1 15.6 0v1.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
            '<rect x="2.6" y="13.4" width="4" height="6.4" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
            '<rect x="17.4" y="13.4" width="4" height="6.4" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    video:  '<rect x="3.2" y="5.6" width="17.6" height="12.8" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
            '<path d="M9.4 9.4v5.2L14 12z" fill="currentColor" stroke="none"/>',
    music:  '<path d="M9.4 17.4V6.2l9.2-1.8v11.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
            '<circle cx="6.6" cy="17.6" r="2.8" fill="none" stroke="currentColor" stroke-width="1.8"/>' +
            '<circle cx="15.8" cy="15.8" r="2.8" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    check:  '<path d="M5.2 12.6l4.6 4.6L18.8 7.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>',
    chevD:  '<path d="M6.5 9.5l5.5 5.5 5.5-5.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    chevR:  '<path d="M9.5 6.5l5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    chevL:  '<path d="M14.5 6.5L9 12l5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    up:     '<path d="M12 19.5V5.2M6.3 11l5.7-5.8 5.7 5.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    down:   '<path d="M12 4.5v14.3M6.3 13l5.7 5.8 5.7-5.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    close:  '<path d="M6.2 6.2l11.6 11.6M17.8 6.2L6.2 17.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    revert: '<path d="M4.6 11.4a7.6 7.6 0 1 1 1.6 5.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
            '<path d="M4.4 5.6v5.2h5.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    down2:  '<path d="M12 4.4v10.4M7.4 10.6L12 15.2l4.6-4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<path d="M5 19.4h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
  };
  /* an icon is a span, so it can sit inside text without becoming a block */
  function ico(name, cls) {
    var body = ICONS[name] || "";
    return '<svg class="ico' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" width="1em" height="1em" ' +
      'fill="none" aria-hidden="true" focusable="false">' + body + "</svg>";
  }





  /* ---------------------------------------------------------------------------
     IS THIS PAGE WRITTEN YET?

     दुर्गा and भीमपलसी were given लयकारी and तान pages before the guru taught them, so they are
     empty by design. Empty is a real state, not a fault - but a page of bare labels reads as
     broken, so it says which it is.
     --------------------------------------------------------------------------- */
  /* how the last upload went, put back after a redraw that would otherwise wipe it */
  function restoreUploadNote() {
    if (!state.uploadNote) return;
    var el = document.getElementById("mtabNote");
    if (!el) return;
    el.textContent = state.uploadNote.t;
    el.className = "mm-state" + (state.uploadNote.cls ? " " + state.uploadNote.cls : "");
  }

  /* ---------- THE RULES, ON THE PAGE THEY BELONG TO ----------
     From the two rulebooks: what taal is, how laykari changes speed inside it, and how a tana
     is built to land on sam. Simple English, in a card that stays shut until it is wanted, at
     the top of the page. IT ONLY SITS ABOVE THE NOTATION - not one character of a line is
     touched, and a test compares the notation with and without it. */
  var RULES = {
    taal: {
      t: "Taal \u2014 the rules",
      lead: "A taal is a circle of beats that keeps repeating. You do not follow it; you live inside it. Every time you reach the first beat again, one full turn is done.",
      rules: [
        "The number of beats never changes. Teen taal is always 16, Dadra always 6.",
        "The beats come in groups. Teen taal is 4 + 4 + 4 + 4; Dadra is 3 + 3.",
        "Sam is beat 1 and it is the most important beat. Everything you sing is trying to arrive there.",
        "Clap on tali, wave on khali. The wave matters as much as the clap \u2014 it is where the cycle is empty.",
        "Learn the theka by saying it out loud, not by reading it.",
        "The speed stays the same inside one section. If it changes, the tabla changes it, not you.",
        "Count the whole cycle, then start again \u2014 1 to 16, then 1.",
        "You come back to the bandish after every trip: first line, explore, come home to the first line."
      ],
      how: [
        "Say the theka out loud for two minutes, clapping on 1, 5, 13 and waving on 9.",
        "Count 1 to 16 out loud while clapping and waving, until the hand knows before the mouth.",
        "Sing one long note on Sa and just count. No tune, no words.",
        "Sing the mukhda and land it on sam, twenty times, until sam feels like gravity.",
        "Only now add the tabla or lehra. If you lose it, stop, find sam, start again."
      ],
      wrong: [
        "Counting only to 4 and hoping the rest looks after itself.",
        "Clapping on khali because it feels more natural.",
        "Speeding up when you get excited \u2014 the tabla will not follow you."
      ]
    },
    laikari: {
      t: "Laykari \u2014 the rules",
      lead: "Laykari is playing with speed inside the same taal. Same words, same tune, same 16 beats \u2014 you fit more or fewer of them into each beat. It is not singing faster; it is putting more into the same box.",
      rules: [
        "Same words. If the words change it is not laykari, it is something else.",
        "Start and finish together: you leave sam with the tabla and you come back to sam with it.",
        "Whole cycles only. No half turns, no stopping in the middle of the wheel.",
        "Change speed at the cycle boundary \u2014 on sam, not in the middle of a phrase.",
        "The tabla keeps the original speed. You sing in multiples over it; you do not replace it.",
        "Say every word clearly. Dugun is not permission to mumble.",
        "Go in order: barabar, then dugun, back to barabar. Only then tigun.",
        "Ten clean turns before you go faster. One clean turn is luck; ten is skill."
      ],
      how: [
        "Pick one short line of the bandish, not the whole thing.",
        "Sing it in barabar for four full turns, counting out loud.",
        "On the next sam switch to dugun \u2014 two syllables per beat, same words.",
        "After four turns of dugun, come back to barabar on sam.",
        "Record it and listen for one thing only: did the change happen on sam?",
        "If it wobbled, do it again at a slower tabla speed, never faster.",
        "A trick that helps: say the words twice as fast over the theka first, then sing them."
      ],
      wrong: [
        "Changing gear in the middle of a phrase instead of on sam.",
        "Making the words unclear to keep up.",
        "Asking the tabla to go faster so it feels easier."
      ],
      table: [["Barabar", "1", "16"], ["Dugun", "2", "32"], ["Tigun", "3", "48"], ["Chaugun", "4", "64"]],
      tableHead: ["Name", "Things per beat", "In a 16-beat cycle"]
    },
    tana: {
      t: "Tana \u2014 the rules",
      lead: "A tana is a fast run of notes \u2014 usually sargam or aakar \u2014 built to arrive exactly on sam. The notes are the easy part. The arrival is the tana.",
      rules: [
        "Design it backwards: decide where you land (sam), count your syllables, then work out which beat to start on.",
        "One unit, repeated. Four syllables per beat or two per beat \u2014 keep it for the whole tana.",
        "Stay inside the raag. A fast tana still obeys the same notes, the same movement, the same pakad.",
        "Start on a clean beat \u2014 1, 3, 5, 9 or 13. Not in the middle of a beat.",
        "Pass through khali; do not land on it. Beat 9 is a corridor, not a room.",
        "Land on sam, then stop. Hold the note, breathe, then go back to the bandish.",
        "One breath, one tana. If it does not fit in a breath it is too long.",
        "Know its shape: sapaat (straight), vakra (zig-zag), halak (spaced out). Say which one you are practising."
      ],
      how: [
        "Say it, do not sing it: speak the syllables in rhythm over the theka first.",
        "Start on 1 and land on 16 \u2014 one tana, then stop. Do not chain five together yet.",
        "Check the last note. It must arrive on 16, not 15, not 17.",
        "Now sing it with the same rhythm, aakar first (easier), then sargam.",
        "Then add the mukhda after it: tana, land on sam, and straight into the first line.",
        "Only then increase speed \u2014 and only after ten clean arrivals."
      ],
      wrong: [
        "Starting on 1 but drifting by beat 9, so the ending lands on 15.",
        "Getting faster in the middle instead of keeping one steady unit.",
        "Landing correctly but forgetting to return to the bandish.",
        "Using notes that are not in the raag because they were easier to sing fast."
      ],
      count: [
        "Four syllables per beat for four beats = 16. Start on 1, finish on 16, and sam arrives next.",
        "Four syllables per beat for two beats = 8. Start on 9, finish on 16, and sam arrives next.",
        "Three per beat is harder: 3 \u00d7 5 = 15, so one beat needs an extra \u2014 3 + 3 + 3 + 3 + 4.",
        "For a beginner: four syllables \u00d7 four beats, starting on beat 1. That always lands."
      ]
    }
  };

  function rulesHTML(kind) {
    var r = RULES[kind];
    if (!r) return "";
    var h = '<details class="rules" data-rules="' + kind + '">' +
      '<summary class="rules-sum">' + ico("grid") + '<span class="rules-t">' + esc(r.t) + '</span>' +
      '<span class="rules-hint">tap to open</span></summary>' +
      '<div class="rules-in">' +
      '<p class="rules-lead">' + esc(r.lead) + '</p>' +
      '<div class="rules-h3">The rules</div><ol class="rules-list">' +
      r.rules.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>";
    if (r.count) {
      h += '<div class="rules-h3">The counting trick</div><ul class="rules-list">' +
        r.count.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
    }
    if (r.table) {
      h += '<div class="rules-h3">' + esc(r.tableHead[0] === "Name" ? "The four you need first" : "") + '</div>' +
        '<table class="rules-tab"><tr>' + r.tableHead.map(function (x) { return "<th>" + esc(x) + "</th>"; }).join("") + "</tr>" +
        r.table.map(function (row) {
          return "<tr>" + row.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>";
        }).join("") + "</table>";
    }
    h += '<div class="rules-h3">How to practise it</div><ol class="rules-list">' +
      r.how.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>" +
      '<div class="rules-h3">Common mistakes</div><ul class="rules-list">' +
      r.wrong.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" +
      '</div></details>';
    return h;
  }
  /* which page gets which card */
  function rulesKindFor(l) {
    if (!l) return "";
    if (l.group === "Taal") return "taal";
    if (l.group === "Raag") {
      if (state.raagSect === "tana") return "tana";
      if (state.raagSect === "laikari") return "laikari";
    }
    return "";
  }

  function renderStage(l) {
    /* A re-render replaces the whole stage, which builds a new <audio> - and a new element
       starts at 0:00 and is paused. That is why a recording stopped and jumped back to the
       beginning in the middle of setting offsets: the background sync redraws the page, and
       the player came back empty. Remember the position and put it back. */
    try {
      var _live = state.video || state.audio;
      if (_live && state.mediaIdx >= 0 && _live.currentTime > 0.3) {
        var _mm = (l.media || [])[state.mediaIdx] || {};
              state.playKeep = { id: _mm.id || "", idx: state.mediaIdx, t: _live.currentTime, playing: !_live.paused };
      } else if (!_live) { state.playKeep = null; }
    } catch (e) {}
    state.editMode = editingNow();
    state._lastStage = l;
    var s = $("#stage");
    var mcur = l.media[state.mediaIdx] || {};
    var curVideo = mcur.kind === "video";
    var secHasLines = !(l.group === "Raag" && state.raagSect) || state.raagSect === "bandish" ||
      raagSectParts(l, state.raagSect).lines.length > 0;
    var fname = mcur.name || "";      // the real file name, extension and all
    if (l.title) {   // "Raag दुर्गा - Aaroh..." -> "Aaroh..." (the name is already in the heading)
      var names = [l.title], bare = l.title.replace(/^Raag\s+/i, "");
      if (bare !== l.title) names.push(bare);
      names.forEach(function (nm) {
        var pre = new RegExp("^" + nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*[-\u2013\u2014]\\s*");
        fname = fname.replace(pre, "");
      });
    }
    /* THE HEADING NO LONGER REPEATS THE PAGE'S OWN NAME.
       The tab already says which group you are in and the rail already says which page of it, so
       "\u0905\u0932\u0902\u0915\u093e\u0930 \u2014 Komal" said it a third time and pushed the notation down. What is left is only
       what neither of them says: the section, the matras, the file, the bandish. */
    var head = "", meta = [];
    if (l.group === "Taal" && l.taal) {
      if (l.sub) meta.push(l.sub);
      /* the file's name used to sit here in edit mode, next to a Drive link. The row of
         recordings already names it, so this was the same name twice. */
    } else if (l.group === "Alankar" || l.group === "Raag") {
      var bnm = (l.group === "Raag") ? bandishNameOfKey(l, state.raagSect) : "";
      if (bnm) head = bnm;                          // the bandish name is not in the rail
      if (l.group === "Raag" && state.raagSect) { var sl = raagSectLabel(l, state.raagSect); if (sl) meta.push(sl); }
      /* the file's name used to sit here in edit mode, next to a Drive link. The row of
         recordings already names it, so this was the same name twice. */
    }
    var html = (head || meta.length || (state.canEdit && mcur.id)) ?
      '<div class="sk-h1">' + esc(head) +
      (meta.length ? ' <span class="sk-file">' + esc(meta.join(" \u00b7 ")) + "</span>" : "") +
      /* THE DRIVE LINK IS ONLY FOR A DRIVE RECORDING. It was drawn for every recording with an
         id, so an mp3 the owner uploaded carried a Drive badge pointing at a file that is not
         in Drive at all. A Drive id is long and has no extension; our own files are named. */
      (state.canEdit && /^[A-Za-z0-9_-]{25,}$/.test(String(mcur.id || ""))
        ? ' <a class="sk-drive" href="https://drive.google.com/file/d/' + mcur.id +
          '/view" target="_blank" rel="noopener" title="Open this file in Google Drive">\u2197 Drive</a>' : "") +
      "</div>" : "";
    if (l.sub && l.group !== "Taal") html += '<div class="sk-hsub">' + esc(l.sub) + "</div>";
    /* A \u0915\u0902\u0920\u0938\u094d\u0925 NOTE (v8.151.65) - a line or two about the song, written in Edit and
       read as plain text in view mode. Nothing is drawn when it is empty. */
    if (l.group === "\u0915\u0902\u0920\u0938\u094d\u0925") {
      var _knNote = kanthNoteOf(l.id);
      if (state.canEdit) {
        html += '<div class="kn-note-edit"><textarea class="kn-note-in" id="knNoteIn" rows="2" ' +
          'placeholder="Note \u2014 who sang it, where you heard it">' + esc(_knNote) + "</textarea></div>";
      } else if (_knNote) {
        html += '<div class="kn-note">' + esc(_knNote) + "</div>";
      }
    }
    try { html += syncStaleBanner(); } catch (e) {}
    /* The red "Audio file needs to be uploaded / Upload audio" strip is gone. The recordings
       panel already says how many recordings a page has and already offers the one way to
       add them, so this was a second way to do the same thing, in a louder voice. */

    try { html += pageTaalBar(l); } catch (e) {}

    // media tabs — an alankar page shows no Komal/Shuddha tabs (the rail picks those)
    /* The tabs are taken from the same list the page itself uses to find a section's
       recordings, rather than worked out a second time. Two separate judgements about which
       recordings belong to a part is how they came to disagree and leave the row empty. */
    var tabMs = [];
    if (state.raagSect !== "bandish") {                       // page 5 is an index only
        /* The part's own recordings, plus your own files below. If that leaves nothing, every
         recording is shown instead - so a tab can never be missing and a recording can always
         be reached to be timed, whatever the names say.
         An audio recording's tab is an editing aid - it is how a line gets timed - so it shows
         only while editing. In view mode the page simply plays. A video keeps its tab. */
      /* A raag page picks its recordings by section; every other page - an alankar, a taal,
         a kanth song - owns the ones that belong to it, which pageMediaAll already works
         out. Asking the raag section model about an alankar page returned nothing, so an
         alankar could never show a recording or be timed. */
      var want = (l.group === "Raag") ? raagSectParts(l, state.raagSect).media : pageMediaAll(l);
      var mine = [];
      /* A RECORDING ADDED ON THIS PAGE BELONGS TO THIS PAGE. Picking the tabs by name alone
         meant a file whose name did not mention the section - which is every file the owner
         uploads himself - never appeared at all, so it could not be selected or timed. */
      l.media.forEach(function (m, i) {
        var onThisPage = (m && m.page && state.raagSect && String(m.page) === String(state.raagSect));
        /* A RECORDING WHOSE FILE IS NOT IN THE REPO IS NOT SHOWN (v8.15150) - it cannot play.
           In edit mode it stays, marked "no mp3", so it can be seen and taken off the page. */
        /* A RECORDING THE OWNER MADE VISIBLE KEEPS ITS TAB IN VIEW MODE (v8.151.60). The eye
           switch on a tab says "show this file on the page" - but the row of tabs was drawn in
           Edit only for audio, so the switch did nothing once editing was off: the file was
           not there and could not be played. With the switch on, the tab (and its player) stay
           in view mode too; with it off, view mode is as quiet as before. */
        if (!m.file && !m.hidden && (want.indexOf(i) >= 0 || onThisPage) &&
            !(m.missing && !state.canEdit) &&
            (state.canEdit || (m.kind === "video" && !m.edit) || mediaShowOn(l, m))) mine.push({ m: m, i: i });
      });
      /* no fallback to every recording: a part shows its own and nothing else - showing
         everything put the bandish video on the aaroh and mukt pages. */
      tabMs = mine;
    }
    /* your own files come first in the row, so they are easy to pick and time. The list order
       itself is left alone, because the saved offsets are keyed by a recording's position. */
    tabMs.sort(function (a, b) { return (b.m.file ? 1 : 0) - (a.m.file ? 1 : 0); });
    /* draw the strip whenever there is at least one recording, not only when there are
       several: with one file the row was skipped, so the page gave no sign of which
       recording it was playing. लयकारी has several and always showed them. */
    if (tabMs.length >= 1) {
      html += '<div class="sk-mediatabs">' + tabMs.map(function (t) {
        var m = t.m, i = t.i;
        /* the tab reads as the part, not the whole file name: "मुक्त आलाप 1-10" rather than
           "२०२६०८२३ - राग दुर्गा - आरोह औरोह - मुक्त आलाप 1-10" */
        var nm = String(m.name || "").replace(/\.[a-z0-9]+$/i, "").trim();
        nm = nm.replace(/^[\u0966-\u096f0-9]{6,8}\s*-\s*/, "");   /* drop a leading date */
        var seg = nm.split(" - ");
        if (seg.length > 2) nm = seg.slice(2).join(" - ");          /* past the raag and the singer */
        nm = esc(nm);
        /* THE TAB IS THE RECORDING'S CONTROL. Clicking it plays that recording; clicking its
           NAME renames it for the app; the x on it takes it off the page. There used to be a
           separate panel at the foot of the page listing the same recordings and offering the
           same three things, which is one list too many. */
        var body = (m.kind === "video" ? ico("video") + " " : ico("audio") + " ") +
                   /* the tooltip always shows the ORIGINAL file name, even after the tab has
                      been renamed for the app - that is how you tell two files apart */
                   '<span class="mtab-name" data-i="' + i + '" title="' +
                   esc(m.orig || m.name || m.id) + (state.canEdit ? " \u2014 click to rename it in the app" : "") + '">' + nm + "</span>" +
                   (m.missing ? ' <b class="sk-mtag">no mp3</b>' : "");
        return '<span class="sk-mtabwrap' + (i === state.mediaIdx ? " on" : "") + '" data-i="' + i + '"' +
                 (state.canEdit ? ' draggable="true" title="Drag to move this recording"' : '') + '>' +
                 '<button class="sk-mtab' + (m.missing ? " miss" : "") + (i === state.mediaIdx ? " on" : "") +
                 '" data-i="' + i + '" type="button"' +
                 (state.canEdit ? ' draggable="true"' : '') + '>' + body + "</button>" +
                 (state.canEdit ? '<button class="mtab-x" data-i="' + i + '" type="button" title="Take this recording off the page">\u2715</button>' : "") +
                 (state.canEdit ? '<button class="mtab-show' + (mediaShowOn(l, m) ? " on" : "") + '" data-i="' + i +
                   '" type="button" title="' + (mediaShowOn(l, m) ? "Hide this file\u2019s name" : "Show this file\u2019s name") + '">' +
                   ico("eye") + "</button>" : "") +
               "</span>";
      }).join("") +
      "</div>";
      /* THE FILE BEHIND A PART (v8.151.42): shown while its switch is on - the same chip a
         video carries under its player. */
      /* THE FILE NAME CHIP IS FOR A VIDEO ONLY (v9.1.1). An audio recording's name is already
         on its tab, and the chip printed the same name again under the tabs. */
      tabMs.forEach(function (t) {
        if (t.m.kind !== "video") return;
        if (!mediaShowOn(l, t.m)) return;
        html += '<div class="sk-dim mtab-filechip">' + ico("video") + " " + esc(t.m.name || t.m.id) + "</div>";
      });
    }
    /* adding a recording lives here, with the tabs, in edit mode only */
    if (state.canEdit && state.raagSect !== "bandish") html += MEDIA.row(l);

    /* The बंदिश page is an index: it gets no player at all, not even an empty one. */
    if (state.raagSect !== "bandish") {
      html += '<div class="sk-player' + (curVideo ? " vidstick" : "") + '" id="player"></div>';
    }

    // stop button — above the notation so it stays on screen even on long lessons
    if (l.lines && l.lines.length) {
      html += '<div class="sk-stoprow">' +
        
        (curVideo || !secHasLines || !state.canEdit || state.raagSect === "bandish" ? "" : '<span class="sk-hint">Tap <b>\u25b6</b> to play a line \u00b7 <b>' + ico("clock") + '</b> to set its start.</span>') +
        (state.editMode ? ('<button class="sk-editbtn ghost' + (HISTORY.length ? "" : " off") + '" id="btnUndo" type="button"' +
        (HISTORY.length ? "" : " disabled") + ' title="' +
        (HISTORY.length ? "Put back: " + esc(HISTORY[HISTORY.length - 1].label) : "Nothing to put back yet") +
        '">\u21b6 Revert</button>') : "") +
        "</div>";
    }

    // notation (shown right under the player, so it is visible while listening)
    /* AN EMPTY PAGE STILL GETS ITS NOTATION BOX while editing, because the + Add that fills it
       lives inside that box. Without it a page you had just made had no way to receive its
       first line - a dead end that looked like a missing button. */
    var wantsBox = (l.lines && l.lines.length && secHasLines) ||
                   (state.canEdit && alankarCatOf(l.id));
    if (wantsBox) {
      html += '<div class="sk-notation" id="notation"></div>';
    } else if (state.raagSect !== "bandish") {
      html += '<div class="sk-dim" style="margin-top:10px">No written notation for this part — listen to the recording.</div>';
    }

    // controls: audio lessons only, and never on Alankar (just the per-line buttons there)
    /* controls: audio lessons only, and never on Alankar (just the per-line buttons there) */
    var bareLesson = l.group === "Alankar";
    /* THE RULES ARE IN SETTINGS NOW (v9.1.1), not above every ताल, तान and लयकारी page. */
    s.innerHTML = html;
    /* the page was just rebuilt; put the last upload message back where it belongs */
    try { restoreUploadNote(); } catch (e) {}
    /* the \u0915\u0902\u0920\u0938\u094d\u0925 note is saved as it is typed, and again when it loses focus */
    var knIn = document.getElementById("knNoteIn");
    if (knIn) {
      knIn.oninput = function () { try { kanthNoteSet(l.id, knIn.value); } catch (e) {} };
      knIn.onchange = function () { try { kanthNoteSet(l.id, knIn.value); } catch (e) {} };
    }

  

    /* the taal of this whole page - a grid is meaningless without it */
    var pt = $("#pageTaal");
    if (pt) pt.onchange = function () { setPageTaal(l, pt.value); };

    // wire media tabs
    Array.prototype.forEach.call(s.querySelectorAll(".sk-mtab"), function (b) {
      b.onclick = function () {
        /* a tab carries a POSITION or an id, so +dataset.i was NaN for an added recording and
           the stage rendered nothing at all */
        var raw = String(b.dataset.i);
        var mi = /^\d+$/.test(raw) ? +raw : mediaIndexById(l, raw);
        if (mi == null || mi < 0 || !(l.media || [])[mi]) mi = /^\d+$/.test(raw) ? +raw : -1;
        if (mi < 0) return;
        var _mm = (l.media || [])[mi];
        /* CLICKING THE VIDEO TAB THAT IS ALREADY SHOWING PUTS THE VIDEO AWAY (v8.151.49). The
           \u2715 on the video's corner was the only way out of the box. */
        if (_mm && _mm.kind === "video" && state.mediaIdx === mi && !state.videoHidden) {
          state.videoHidden = true;
          state.segPlay = null; state.playingLine = null;
          try { if (state.video) state.video.pause(); } catch (e) {}
          renderList(); renderStage(l);
          return;
        }
        state.mediaIdx = mi;
        /* choosing a video tab is asking to see it */
        if (_mm && _mm.kind === "video") state.videoHidden = false;
        renderList(); renderStage(l);
      };
    });

    /* clicking a tab's NAME renames it, without also selecting it */
    Array.prototype.forEach.call(s.querySelectorAll(".mtab-name"), function (nmEl) {
      nmEl.onclick = function (ev) {
        ev.stopPropagation();
        if (!state.canEdit) return;
        var mi = +nmEl.dataset.i, mm = l.media[mi];
        if (!mm) return;
        var inp = document.createElement("input");
        inp.className = "mm-in mtab-rename"; inp.type = "text";
        inp.value = mm.name || mm.id;
        nmEl.parentNode.replaceChild(inp, nmEl);
        var key = (typeof aidOf === "function" && aidOf(mm)) ? aidOf(mm) : mm.id;
        inp.onkeydown = function (e2) {
          if (e2.key === "Enter") { e2.preventDefault(); renameMedia(l, key, inp.value); }
          if (e2.key === "Escape") renderStage(l);
        };
        inp.onblur = function () { if (inp.parentNode) renameMedia(l, key, inp.value); };
        setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 30);
      };
    });

    /* drag a tab to move that recording: no arrows, no extra buttons */
    var dragFrom = -1;
    Array.prototype.forEach.call(s.querySelectorAll(".sk-mtabwrap"), function (w) {
      w.ondragstart = function (ev) {
        dragFrom = +w.dataset.i;
        try { ev.dataTransfer.setData("text/plain", String(dragFrom)); ev.dataTransfer.effectAllowed = "move"; } catch (e) {}
        w.classList.add("dragging");
        /* the chip is a button, so the drag can begin on either - the wrapper is the target */
        var btn = w.querySelector(".sk-mtab"); if (btn) btn.classList.add("dragging");
      };
      w.ondragend = function () {
        w.classList.remove("dragging");
        var btn = w.querySelector(".sk-mtab"); if (btn) btn.classList.remove("dragging");
        dragFrom = -1;
      };
      w.ondragover = function (ev) { if (dragFrom >= 0) { ev.preventDefault(); w.classList.add("drophere"); } };
      w.ondragleave = function () { w.classList.remove("drophere"); };
      w.ondrop = function (ev) {
        ev.preventDefault(); w.classList.remove("drophere");
        var to = +w.dataset.i;
        if (dragFrom >= 0 && to >= 0 && dragFrom !== to) moveMediaTo(l, dragFrom, to);
        dragFrom = -1;
      };
    });


    /* the x on a tab takes that recording off the page - one method for every page */
    Array.prototype.forEach.call(s.querySelectorAll(".mtab-x"), function (xb) {
      xb.onclick = function (ev) { ev.stopPropagation(); MEDIA.remove(l, +xb.dataset.i); };
    });
    /* the eye on a tab shows that recording's file name on the page (v8.151.42) */
    Array.prototype.forEach.call(s.querySelectorAll(".mtab-show"), function (sb) {
      sb.onclick = function (ev) {
        ev.stopPropagation();
        var mm = (l.media || [])[+sb.dataset.i];
        if (!mm) return;
        mediaShowSet(l, mm, !mediaShowOn(l, mm));
        renderStage(l);
      };
    });

    /* the one place a recording is added - the same method on every page */
    MEDIA.wire(l);

    /* The बंदिश page is an index of bandishes: no lines to play and no recording of its own,
       so no player and no recordings panel - only the list, the add button and the photo. */
    var isIndex = (state.raagSect === "bandish");
    if (!isIndex) renderPlayer(l);
    try { appendPhotoSection(l); } catch (e) {}
    /* the recordings panel at the foot of the page is gone: the tabs above do its job */
    var boxWanted = (l.lines && l.lines.length && secHasLines) || (state.canEdit && alankarCatOf(l.id));
    if (boxWanted) { renderNotation(l); if (!curVideo && !bareLesson) wireControls(l); }

    /* NO CUT JUST BECAUSE A PAGE IS OPEN (v8.151.13). A copy is cut when its offset is set and
       at no other time - opening a page in view mode used to cut every line on it that had a
       time and no copy, so a page said "cutting 2 clips" with nothing done to it. The one
       trigger is cutSoon(), called from TIMING.start / TIMING.end. */
    /* each line carries its own ✎, so there is no page-level one */
    var ubtn = $("#btnUndo");
    if (ubtn) ubtn.onclick = function () { doUndo(); };
  }

  /* ONE audio element, kept outside the stage for the life of the page.
     The stage is rebuilt on every redraw, and a media element that is detached and put
     back loses what it had loaded - the duration reads 0:00 and the file has to be fetched
     again. That is why a recording showed its length and then went blank. Nothing here is
     ever moved: the player UI is drawn each time and simply talks to this element. */
  function audioHolder() {
    var h = document.getElementById("auHolder");
    if (!h) {
      h = document.createElement("div");
      h.id = "auHolder";
      h.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;left:-9999px";
      document.body.appendChild(h);
    }
    return h;
  }
  function audioFor(src, id) {
    var h = audioHolder(), au = h.querySelector("audio");
    if (!au) {
      au = document.createElement("audio");
      au.id = "au"; au.preload = "auto"; au.setAttribute("referrerpolicy", "no-referrer");
      h.appendChild(au);
    }
    if (au.getAttribute("src") !== src) {
      /* a different recording: remember where the old one was, then load the new one */
      try { state.playKeep = { id: au._mid || "", t: au.currentTime || 0, playing: !au.paused }; } catch (e) {}
      au._mid = id || "";
    au.setAttribute("src", src);
      try { au.load(); } catch (e) {}
    }
    return au;
  }
  /* the counter on the line or row that is playing, moved by the recording's own clock */
  /* WHERE A LINE'S OFFSET TEXT IS ON SCREEN. It is inside the one transport block, so it sits
     in the card's header, on the बंदिश bar above it, or in a कंठस्थ row's own strip.
     state.rowTimes remembers the rows (their key is "li.ri", not a line index). */
  function timeElFor(key) {
    try {
      if (state.rowTimes && state.rowTimes[key]) return state.rowTimes[key];
      var row = (state.lineRows || {})[key];
      if (!row || !row.querySelector) return null;
      var el = row.querySelector(".ln-time");
      if (el) return el;
      var card = row.closest ? row.closest(".lc-card, .al-card") : null;
      if (!card) return null;
      el = card.querySelector(".ln-time");
      if (el) return el;
      var bar = card.previousElementSibling;
      if (bar && bar.classList && bar.classList.contains("grp-bar")) return bar.querySelector(".ln-time");
    } catch (e) {}
    return null;
  }
  function tickPlayingLine(au) {
    var key = state.playingLine;
    if (key == null || key === "" || !au) return;
    var el = TRANSPORT.timeEl(key);
    if (!el) return;
    var right = "";
    var m = /\u2013\s*(\S+)\s*$/.exec(el.textContent || "");
    if (m) right = " \u2013 " + m[1];
    el.textContent = fmtTime(au.currentTime) + right;
  }

  function renderPlayer(l) {
    var m = l.media[state.mediaIdx];
    var p = $("#player");
    p.classList.remove("bare");
    if (!m) {
      /* A lesson with recordings is not "no audio or video": they are there, held back until
         editing, so saying otherwise would be untrue. */
      p.innerHTML = (l.media && l.media.length) ? "" : '<div class="sk-dim">No audio or video for this lesson.</div>';
      return;
    }
    if (m.missing) { p.innerHTML = '<div class="sk-missing">🎧 <b>' + esc(m.name.replace(/\.[a-z0-9]+$/i, "")) + '</b> &mdash; we don&rsquo;t have this mp3 file yet.</div>'; return; }
    if (m.kind === "video") {
      /* PUT AWAY IS A STATE, NOT ANOTHER BUTTON. Clicking a video tab brings the video out;
         the ✕ on its corner puts it away again, and the tabs are the way back. */
      if (state.videoHidden) {
        var _firstAudio = -1;
        (l.media || []).forEach(function (mm, mi) { if (_firstAudio < 0 && mm && mm.kind === "audio" && !mm.hidden) _firstAudio = mi; });
        if (_firstAudio >= 0 && _firstAudio !== state.mediaIdx) {
          state.videoHidden = false;
          state.mediaIdx = _firstAudio;
          return renderStage(l);
        }
        /* NOTHING IS PRINTED WHILE THE VIDEO IS PUT AWAY (v9.1.1): the line said the video was
           away on every page that opened on a video tab. The tab itself brings it back. */
        p.innerHTML = "";
        state.video = null; state.audio = null;
        return;
      }
      /* A YOUTUBE VIDEO PLAYS IN YOUTUBE'S OWN PLAYER - the same arrangement as a Drive file
         that falls back to Drive's player: no <video> element, so nothing on this page can seek
         it. The ✕ puts it away exactly as it does for a Drive video. */
      if (m.yt) {
        p.innerHTML =
          '<div class="vidwrap">' +
            '<iframe class="sk-iframe" src="' + mediaURL(m) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>' +
            '<button class="vid-x" id="vidX" type="button" title="Put the video away" aria-label="Put the video away">\u2715</button>' +
          "</div>" +
          '<div class="sk-dim' + (state.editMode ? "" : " pl-hidden") + '">' + ico("video") + " " + esc(m.name) + "</div>";
        state.video = null; state.audio = null;
        var vxY = $("#vidX");
        if (vxY) vxY.onclick = function () {
          state.videoHidden = true;
          state.segPlay = null; state.playingLine = null;
          renderStage(lesson(state.lessonId));
        };
        return;
      }
      p.innerHTML =
        '<div class="vidwrap">' +
          '<video id="vid" class="sk-video" playsinline preload="metadata" src="' + videoSrc(m) + '"></video>' +
          '<button class="vid-x" id="vidX" type="button" title="Put the video away" aria-label="Put the video away">\u2715</button>' +
          '<div class="vctl" id="vctl">' +
            '<button class="vbtn" id="vPlay" type="button" aria-label="play">\u25b6</button>' +
            '<div class="vtrack" id="vTrack"><div class="vfill" id="vFill"></div></div>' +
            '<span class="vtime" id="vTime">0:00 / 0:00</span>' +
          "</div>" +
        "</div>" +
        '<div class="sk-dim' + (state.editMode ? "" : " pl-hidden") + '">' + ico("video") + " " + esc(m.name) + "</div>";   // the file name is editing-only, like the audio one below
      var vd = $("#vid"), ctl = $("#vctl"), vfill = $("#vFill"), vtime = $("#vTime"), vtr = $("#vTrack");
      var vx = $("#vidX");
      if (vx) vx.onclick = function () {
        try { if (vd) vd.pause(); } catch (e) {}
        state.videoHidden = true;
        state.segPlay = null; state.playingLine = null;
        renderStage(lesson(state.lessonId));
      };
      /* A page showing a video must play that video and nothing else. Clearing the
         audio stops a line's play button from reaching for an mp3 left over from
         another part of the lesson. */
      state.video = vd; state.audio = null;
      function vupd() {
        var d = vd.duration;
        vfill.style.width = (d ? (vd.currentTime / d * 100) : 0) + "%";
        vtime.textContent = fmtTime(vd.currentTime) + " / " + fmtTime(d);
      }
      var hideT = 0;
      function showCtl() {
        if (!ctl) return;
        ctl.classList.add("on");
        clearTimeout(hideT);
        hideT = setTimeout(function () { ctl.classList.remove("on"); }, 2500);   /* fades quickly, so it does not sit over the picture */
      }
      $("#vPlay").onclick = function () { if (vd.paused) vd.play().catch(function () {}); else vd.pause(); showCtl(); };
      vd.addEventListener("play", function () { $("#vPlay").innerHTML = ico("pause"); vupd(); showCtl(); });
      vd.addEventListener("pause", function () { $("#vPlay").innerHTML = ico("play"); showCtl(); });
      vd.addEventListener("timeupdate", vupd);
      vd.addEventListener("loadedmetadata", vupd);
      vd.addEventListener("error", function () {      // can't play natively? fall back to Drive's player
        state.video = null;                            // nothing on this page can be seeked any more
        var w = p.querySelector(".vidwrap");
        if (w) w.innerHTML = '<iframe class="sk-iframe" src="' + mediaURL(m) + '" allow="autoplay; fullscreen" allowfullscreen></iframe>';
      });
      var dragv = false;
      function vseek(e) {
        var r = vtr.getBoundingClientRect();
        var f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        if (vd.duration) vd.currentTime = f * vd.duration;
        vupd();
      }
      vtr.addEventListener("pointerdown", function (e) { dragv = true; try { this.setPointerCapture(e.pointerId); } catch (x) {} vseek(e); showCtl(); });
      vtr.addEventListener("pointermove", function (e) { if (dragv) vseek(e); });
      vtr.addEventListener("pointerup", function () { dragv = false; });
      vtr.addEventListener("pointercancel", function () { dragv = false; });
      var wrap = p.querySelector(".vidwrap");
      if (wrap) {
        ["pointerenter", "pointermove", "pointerdown"].forEach(function (ev) {
          wrap.addEventListener(ev, showCtl);
        });
        /* a touch screen never sends pointerleave, so leaving is handled by the fade alone */
        wrap.addEventListener("pointerleave", function () {
          var c = $("#vctl"); if (c) c.classList.remove("on");
        });
      }
      vupd();
      showCtl();
    } else {
      /* THE PLAYER STAYS FOR A FILE MADE VISIBLE (v8.151.60). The audio transport used to be
         shown in Edit only, so a recording the owner switched on with the eye had nothing to
         play it with once editing was off. */
      var plShow = state.editMode || state.canEdit || mediaShowOn(l, m);
      p.innerHTML =
        '<div class="pl' + (plShow ? "" : " pl-hidden") + '">' +
          '<button class="pl-btn" id="plPlay" type="button" aria-label="play">' + ico("play") + '</button>' +
          '<button class="pl-btn sm" id="plBack" type="button" title="Back 5 seconds">' + ico("rew") + '</button>' +
          '<span class="pl-time" id="plTime">0:00 / 0:00</span>' +
          '<button class="pl-btn sm" id="plFwd" type="button" title="Forward 5 seconds">' + ico("ffw") + '</button>' +
        "</div>" +
        /* the element itself lives outside the stage - see audioFor() */
        '<div class="sk-dim' + (plShow ? "" : " pl-hidden") + '">🎧 ' + esc(m.name) + "</div>";
      var au = audioFor(mediaURL(m), m.id);
      state.audio = au;
      var srcs = audioSources(m), si = 0;
      au.addEventListener("error", function () {
        si++;
        if (si < srcs.length) { au.src = srcs[si]; au.load(); return; }
        /* EVERY SOURCE FAILED (v8.151.44): the file is not in the repo. Say so, and mark the
           recording so its tab reads "no mp3" - before, the player sat at 0:00 / 0:00 and
           nothing said why. The कंठस्थ recordings were in this state: the files had been
           deleted by the 21 December clear while their entries stayed on the page.
           BUT A FILE JUST UPLOADED IS IN THE REPO (v8.151.68): the site's own copy takes a
           minute to publish, so the player failed and the recording was marked "no mp3" for a
           file that was there all along. Ask the repo listing before calling it missing. */
        try {
          var _fn = audioFileOf(m);
          var _names = AUDIO_FILES && AUDIO_FILES.names;
          if (_names && _names[_fn]) {
            /* it IS in the repo: the site has not published it yet */
            m.missing = false;
            try { mkMsg("\u201c" + (m.name || m.id) + "\u201d is in the repo \u2014 the site is still publishing it. Try again in a minute."); } catch (e) {}
            return;
          }
          if (m._repoChecked) {
            if (!m.missing) {
              m.missing = true;
              try { mkMsg("\u201c" + (m.name || m.id) + "\u201d is not in the repo \u2014 nothing to play."); } catch (e) {}
              try { renderStage(lesson(state.lessonId) || l); } catch (e) {}
            }
            return;
          }
          m._repoChecked = true;   /* once, so a failing file cannot loop on the listing */
          audioListingRefresh().then(function (names) {
            /* A LISTING THAT COULD NOT BE READ SAYS NOTHING (v8.151.69). "No answer" was taken
               as "the file is gone", so a good recording was marked missing - and a missing
               recording is hidden in view mode. The file vanished from the page the moment it
               was played, and came back on the next reload when the listing was read again. */
            if (!names) { m._repoChecked = false; return; }
            if (names[_fn]) {
              m.missing = false;
              try { mkMsg("\u201c" + (m.name || m.id) + "\u201d is in the repo \u2014 the site is still publishing it. Try again in a minute."); } catch (e) {}
              return;
            }
            if (!m.missing) {
              m.missing = true;
              try { mkMsg("\u201c" + (m.name || m.id) + "\u201d is not in the repo \u2014 nothing to play."); } catch (e) {}
              try { renderStage(lesson(state.lessonId) || l); } catch (e) {}
            }
          });
        } catch (e) {}
      });
      au.addEventListener("play", function () { ensureLoop(); syncLineBtns(); });
      au.addEventListener("pause", function () { syncLineBtns(); });
      au.addEventListener("ended", function () { state.segPlay = null; clearLineHL(); state.playingLine = -1; syncLineBtns(); });
      /* compact player */
      var playBtn = $("#plPlay"), fill = $("#plFill"), timeEl = $("#plTime"), track = $("#plTrack"), bar = track && track.firstChild;
      /* The player markup is rebuilt on every redraw, and it starts at "0:00 / 0:00". The audio
         element is NOT rebuilt - its metadata is already loaded, so no loadedmetadata fires and
         nothing refreshed the new span. That is why the length showed and then went back to
         0:00. Look the elements up each time, and draw once straight away. */
      function upd() {
        var el = document.getElementById("plTime");
        var fl = document.getElementById("plFill");
        var d = au.duration;
        if (fl) fl.style.width = (d ? (au.currentTime / d * 100) : 0) + "%";
        if (el) el.textContent = fmtTime(au.currentTime) + " / " + fmtTime(d);
        /* AND THE LINE THAT IS PLAYING COUNTS TOO. Its own counter used to sit still while
           the recording played, because only a clip's timeupdate ever moved it. */
        try { tickPlayingLine(au); } catch (e) {}
      }
      /* THE PLAYER PLAYS THE RECORDING, NOT A LINE. A line segment left over from a line or
         a clip made loop() stop the recording the instant it started - press play and it did
         nothing. Pressing this button clears the segment first, so a paused recording carries
         on from where it is, which is how you find the next line's start. */
      playBtn.onclick = function () {
        if (au.paused) {
          state.segPlay = null;
          state.playingLine = null;
          state.clipLine = -1;
          playWhenReady(au);
        } else {
          au.pause();
        }
      };
      /* PLAY <-> PAUSE, the same two icons as every other play button in the app
         (v8.151.19). This one showed a circular "resume" arrow when paused and the bare
         glyph "▶" when the recording ended. */
      au.addEventListener("play", function () { playBtn.innerHTML = ico("pause"); });
      au.addEventListener("pause", function () { playBtn.innerHTML = ico("play"); });
      au.addEventListener("ended", function () { playBtn.innerHTML = ico("play"); });
      au.addEventListener("timeupdate", upd);
      au.addEventListener("loadedmetadata", function () {
        if (au._pendingSeek != null) { try { au.currentTime = au._pendingSeek; } catch (e) {} au._pendingSeek = null; }
        upd();
      });
      au.addEventListener("canplay", function () {
        if (au._pendingSeek != null) { try { au.currentTime = au._pendingSeek; } catch (e) {} au._pendingSeek = null; }
      });
      au.addEventListener("durationchange", upd);
      /* A BARE currentTime ASSIGNMENT IS IGNORED until the file has buffered that far, and
         the browser then carries on from the top - pressing +5 restarted the recording from
         0:00. seekTo/seekWhenReady retry until the position takes. */
      $("#plBack").onclick = function () {
        var t = Math.max(0, au.currentTime - 5);
        seekTo(au, t); seekWhenReady(au, t); upd();
      };
      upd();          // and draw at once, so a redraw never leaves 0:00 on screen
      $("#plFwd").onclick = function () {
        var t = au.currentTime + 5;
        if (isFinite(au.duration) && au.duration > 0) t = Math.min(au.duration, t);
        seekTo(au, t); seekWhenReady(au, t); upd();
      };
      var dragging = false;
      function seekAt(e) {
        if (!bar) return;
        var r = bar.getBoundingClientRect();
        var f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
        if (au.duration) au.currentTime = f * au.duration;
        upd();
      }
      if (track) {                     // the seek bar is gone, so there is nothing to drag
        track.addEventListener("pointerdown", function (e) { dragging = true; try { this.setPointerCapture(e.pointerId); } catch (x) {} seekAt(e); });
        track.addEventListener("pointermove", function (e) { if (dragging) seekAt(e); });
        track.addEventListener("pointerup", function () { dragging = false; });
        track.addEventListener("pointercancel", function () { dragging = false; });
      }
    }
  }

  /* Sthayi and Antara sit side by side on one page, each behind its own
     collapsible heading. */
  function subGroup(label) {
    /* Sthayi / Antara anywhere in the name, so the bandish's "Bandish (Sthayi)" and
       "Bandish (Antara)" fold just like the laikari headings do. Both start folded. */
    var t = label || "";
    if (t.indexOf("\u26a0") >= 0) return "";   // a check-note is not a part heading
    var nm = (/^\s*bandish\s*(.*?)\s*\(/i.exec(t) || [])[1];
    var tail = nm ? " " + nm.trim() : "";      // so two bandish keep separate headings
    if (/Sthayi|\u0938\u094d\u0925\u093e\u0908/i.test(t)) return "\u0938\u094d\u0925\u093e\u0908" + tail;
    if (/Antara|\u0905\u0902?\u0924\u0930/i.test(t)) return "\u0905\u0902\u0924\u0930\u093e" + tail;
    return "";
  }
  function grpKey(l, g) { return l.id + "|" + (state.raagSect || "") + "|" + g; }
  /* The स्थाई and अंतरा headings start folded — twenty lines at once is a lot to
     scroll past — and open when you tap them. */
  function grpOpen(l, g) {
    var f = state.grp[grpKey(l, g)];
    if (f !== undefined) return f !== false;
    /* ONLY A BANDISH PAGE STARTS FOLDED. The group name is just "\u0938\u094d\u0925\u093e\u0908" wherever it
       appears, so the name alone could not tell a bandish part from \u0932\u092f\u0915\u093e\u0930\u0940 - and folding
       \u0932\u092f\u0915\u093e\u0930\u0940 hid twenty lines and every transport with them. */
    var sect = String(state.raagSect || "");
    var bandishPage = (sect === "bandish") || /^bandish:/i.test(sect);
    /* A BANDISH PART IS NEVER FOLDED NOW. The bar above it is its card header and no longer
       toggles, so a part that started folded could never be opened - which is why the page went
       blank: two bars, and nothing under them. */
    if (bandishPage) return true;
    return true;
  }
  /* THE TAAL THE GRID IS IN, for a bar or a card that names a part. स्थाई alone does not say
     whether the bandish is in तीन ताल or झपताल, and the grid below it does not say either. */
  function barTaal(l, g) {
    var out = "";
    (l.lines || []).forEach(function (ln) {
      if (out) return;
      if (g && subGroup(ln.label) !== g) return;
      if (ln.bandish && ln.bandish.taal) out = String(ln.bandish.taal);
    });
    return out;
  }

  function groupHeader(l, g) {
    var open = grpOpen(l, g);
    var n = 0;
    (l.lines || []).forEach(function (ln) {
      if (lineSection(l, ln.label) === state.raagSect && subGroup(ln.label) === g) n++;
    });
    var b = document.createElement("button");
    b.type = "button"; b.className = "grp-h" + (open ? " open" : "");
    b.innerHTML = '<span class="grp-car">' + (open ? ico("chevD") : ico("chevR")) + "</span>" +
      "<span>" + esc(g) + " \u2013 " + esc(barTaal(l, g) || raagSectLabel(state.raagSect)) + "</span>" +
      /* the count is hidden on a kanth song only, where the heading is just the part name */
      (l.group === "\u0915\u0902\u0920\u0938\u094d\u0925" ? "" : '<span class="grp-n">' + n + "</span>");
    /* ON A BANDISH PAGE THIS BAR IS THE CARD'S HEADER - it says स्थाई or अंतरा and carries the
       transport - so it does not fold. Folding it would hide the only way to play the part. */
    if (!/^bandish:\d+$/.test(String(state.raagSect || ""))) {
      b.onclick = function () { state.grp[grpKey(l, g)] = !open; renderNotation(l); };
    } else {
      b.classList.add("grp-bar");
      var car = b.querySelector(".grp-car"); if (car) car.style.display = "none";
      /* and no count either: this bar is the card's header, and "1" in the middle of it was the
         line count sitting where the offset belongs */
      var cnt = b.querySelector(".grp-n"); if (cnt) cnt.style.display = "none";
    }
    /* No "Edit" button on the heading. Every line under it already has its own pencil, so a
       second one here was a third way to start editing - the Settings switch, this, and the
       line's own pen. The grid pages keep theirs (bandishView), because a grid has no per-line
       pencil and that button is the only way into its cells. */
    return b;
  }

  /* ---------- the taal lane ----------
     A taal is laid out as its matras. On top sit the taal marks — × for sam, ० for
     khali, and the taali numbers for the rest — then the matra numbers, then the bols.
     A | in the line divides one vibhag from the next. */
  var TAAL_MARKS = {
    "\u0926\u093e\u0926\u0930\u093e": ["\u00d7", "\u0966"],
    "\u0915\u0947\u0939\u0947\u0930\u0935\u093e": ["\u00d7", "\u0966"],
    "\u0915\u0939\u0930\u0935\u093e": ["\u00d7", "\u0966"],
    "\u0930\u0942\u092a\u0915": ["\u0966", "2", "3"],
    "\u090f\u0915 \u0924\u093e\u0932": ["\u00d7", "\u0966", "2"],
    "\u091a\u094c \u0924\u093e\u0932": ["\u00d7", "\u0966", "2", "3"],
    "\u0924\u0940\u0928 \u0924\u093e\u0932": ["\u00d7", "2", "\u0966", "3"],
    "\u0924\u094d\u0930\u093f\u0924\u093e\u0932": ["\u00d7", "2", "\u0966", "3"],
    "\u0924\u093f\u0932\u0935\u093e\u0921\u093c\u093e": ["\u00d7", "2", "\u0966", "3"],
    "\u091d\u092a \u0924\u093e\u0932": ["\u00d7", "2", "\u0966", "3"],
    "\u091d\u0942\u092e\u0930\u093e": ["\u00d7", "2", "\u0966", "3"],
    "\u0926\u0940\u092a\u091a\u0902\u0926\u0940": ["\u00d7", "2", "\u0966", "3"],
    "\u092a\u0902\u091c\u093e\u092c\u0940": ["\u00d7", "2", "\u0966", "3"]
  };
  /* the same table, matched without fussing over spaces — झपताल and झप ताल are the same taal */
  function taalMarksFor(name) {
    var n = String(name || "").replace(/\s+/g, "").trim();
    if (!n) return null;
    var keys = Object.keys(TAAL_MARKS);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].replace(/\s+/g, "") === n) return TAAL_MARKS[keys[i]];
    }
    return null;
  }
  function taalView(l, li, line) {
    var wrap = document.createElement("div"); wrap.className = "tl";
    var txt = lineText(l, li) || "";
    var vib = txt.split(/\s*\|\s*/).map(function (x) {
      return x.trim().split(/\s+/).filter(Boolean);
    }).filter(function (a) { return a.length; });
    if (!vib.length) return wrap;
    var marks = TAAL_MARKS[String(l.taal || "").trim()] || null;
    var total = vib.reduce(function (a, b) { return a + b.length; }, 0);
    var marksRow = document.createElement("div"); marksRow.className = "tl-row tl-marks";
    var numsRow  = document.createElement("div"); numsRow.className  = "tl-row tl-nums";
    var bolsRow  = document.createElement("div"); bolsRow.className  = "tl-row tl-bols";
    var n = 0;
    vib.forEach(function (grp, gi) {
      var mk = marks && marks[gi] != null ? marks[gi] : (gi === 0 && !marks ? "\u00d7" : "");
      grp.forEach(function (bol, bi) {
        n++;
        var c1 = document.createElement("div");
        c1.className = "tl-cell m" + (mk === "\u00d7" ? " sam" : "") + (mk === "\u0966" ? " khali" : "");
        c1.textContent = bi === 0 ? mk : "";
        if (mk) c1.setAttribute("data-mark", mk === "\u00d7" ? "\u0938\u092e" : (mk === "\u0966" ? "\u0916\u093e\u0932\u0940" : "\u0924\u093e\u0932\u0940"));
        var c2 = document.createElement("div"); c2.className = "tl-cell n"; c2.textContent = String(n);
        var c3 = document.createElement("div");
        c3.className = "tl-cell b" + (bi === grp.length - 1 ? " vend" : "");
        c3.textContent = bol; c3.setAttribute("data-mark", "\u092c\u094b\u0932");
        marksRow.appendChild(c1); numsRow.appendChild(c2); bolsRow.appendChild(c3);
      });
    });
    wrap.appendChild(marksRow); wrap.appendChild(numsRow); wrap.appendChild(bolsRow);
    var cap = document.createElement("div"); cap.className = "tl-cap";
    cap.textContent = (l.taal || "Taal") + " \u00b7 " + total + " matras \u00b7 " + vib.length + " vibhag";
    wrap.appendChild(cap);
    return wrap;
  }

  /* Keep the lines of one heading together. An added line sits at the end of the list, so
     without this it would start a second स्थाई heading instead of joining the first.
     Lines are ordered by where their heading first appears, and stay in order within it. */
  function orderedLines(l, secKey) {
    var list = [];
    (l.lines || []).forEach(function (line, li) {
      if (secKey && lineSection(l, line.label) !== secKey) return;
      list.push({ line: line, li: li });
    });
    var firstAt = {};
    list.forEach(function (x, i) {
      var g = subGroup(x.line.label);
      if (g && firstAt[g] === undefined) firstAt[g] = i;
    });
    return list.map(function (x, i) {
      var g = subGroup(x.line.label);
      return { x: x, key: (g && firstAt[g] !== undefined) ? firstAt[g] : i, i: i };
    }).sort(function (a, b) { return (a.key - b.key) || (a.i - b.i); })
      .map(function (o) { return o.x; });
  }
  /* ---------- files: a Drive link per page ----------
     Every page carries its own list of links. In edit mode you add them and tick whether each
     one shows in view mode; in view mode you see only the ticked ones. Kept on this device. */
  function saveFiles() { try { localStorage.setItem("sk_files", JSON.stringify(state.files || {})); } catch (e) {} }
  /* Pull the Drive file id out of a link, whichever shape it was pasted in. */
  function driveId(url) {
    var u = String(url || "");
    var m = /\/file\/d\/([A-Za-z0-9_-]{10,})/.exec(u) || /[?&]id=([A-Za-z0-9_-]{10,})/.exec(u) ||
            /\/d\/([A-Za-z0-9_-]{10,})/.exec(u);
    return m ? m[1] : "";
  }
  /* A file that is ticked to show plays at the top like any other recording, so it is added
     to this page's media. Drive serves it through its own player, which is the same route a
     Drive-hosted video already takes. */
  /* The Files box is gone. Files are added to the sheet itself, so there is no Add a file,
     no Save files and no per-page link list. A stale build had brought it back. */
  function filesBox(l) { return null; }

  /* ---------- page 5: the बंदिश index ---------- */
  /* A new bandish is named by the next free number, in Marathi, so each one added takes the
     next number: 1, 2, 3 ... Names given by hand are left alone, and a number already used -
     in either script, since older bandishes were stored with Latin digits - is skipped. */
  function nextBandishName(l) {
    var names = bandishNames(l), n = names.length + 1;
    function taken(k) {
      return names.indexOf(String(k)) >= 0 || names.indexOf(marathiNum(k)) >= 0;
    }
    while (taken(n)) n++;
    return marathiNum(n);
  }
  function renameBandish(l, from, to) {
    if (!to || to === from) return;
    var baseIdx = 0;   // the line's ORIGINAL index - its position shifts once added lines exist
    (l.lines || []).forEach(function (ln, i) {
      /* count EVERY line, before any guard - otherwise baseIdx only advances on the lines that
         match, and the key lands on the wrong line (it wrote to 0 instead of 10) */
      var key0 = (typeof ln.idx === "number") ? String(ln.idx) : String(baseIdx++);
      var m = /^\s*bandish\s*(.*?)\s*\((Sthayi|Antara|\u0938\u094d\u0925\u093e\u0908|\u0905\u0902\u0924\u0930\u093e)\)\s*$/i.exec(ln.label || "");
      if (!m) return;
      if ((cleanBandishName(m[1]) || "1") !== from) return;
      setLineEdit(l.id, key0, { label: "Bandish " + to + " (" + m[2] + ")" });
    });
    applyAdds(); renderList(); renderStage(l);
  }
  function removeBandish(l, nm) {
    var names = bandishNames(l);
    if (names.length <= 1) {
      mkMsg("This raag has only one bandish, so it cannot be removed. A raag needs at least one.");
      return;
    }
    askConfirm("Remove the bandish \u201c" + nm + "\u201d?\n\nIts \u0938\u094d\u0925\u093e\u0908 and \u0905\u0902\u0924\u0930\u093e are deleted. You can put it back with Revert.",
      function () {
        pushHistory("removed the bandish " + nm);
        histQuiet(function () {
        var baseIdx = 0;   // the line's ORIGINAL index - its position shifts once added lines exist
        (l.lines || []).forEach(function (ln, i) {
          var key0 = (typeof ln.idx === "number") ? String(ln.idx) : String(baseIdx++);
          var m = /^\s*bandish\s*(.*?)\s*\(/i.exec(ln.label || "");
          if (!m) return;
          if ((cleanBandishName(m[1]) || "1") !== nm) return;
          setLineEdit(l.id, key0, null);
        }); });
        applyAdds(); renderList(); renderStage(l);
        mkMsg("Removed the bandish \u201c" + nm + "\u201d \u2014 press Revert to put it back.");
      });
  }

  /* ---------- the taal of a bandish, set from the index ----------
     The index is the only place a bandish is described, so the taal is chosen there and the
     स्थाई and अंतरा grids of that bandish follow it. Changing the taal changes how many matras
     the grid has, so the existing swar and bol are kept up to the new length: truncated if the
     new taal is shorter, padded with blanks if it is longer. Nothing is silently thrown away
     beyond what no longer fits. */
  function bandishLinesFor(l, nm) {
    var out = [];
    (l.lines || []).forEach(function (ln, i) {
      var m = /^\s*bandish\s*(.*?)\s*\((Sthayi|Antara|\u0938\u094d\u0925\u093e\u0908|\u0905\u0902\u0924\u0930\u093e)\)\s*$/i.exec(ln.label || "");
      if (!m) return;
      if ((cleanBandishName(m[1]) || "1") !== nm) return;
      out.push({ li: i, key: (typeof ln.idx === "number") ? String(ln.idx) : String(i), line: ln });
    });
    return out;
  }
  function bandishTaalOf(l, nm) {
    var ls = bandishLinesFor(l, nm);
    for (var i = 0; i < ls.length; i++) {
      var b = ls[i].line.bandish;
      if (b && b.taal) return b.taal;
    }
    return "";
  }

  /* ---------- the taal of a whole page ----------
     A तान page and a बंदिश sub-page are grids, and a grid is meaningless without its taal. The
     taal is chosen on the page itself, and every grid on that page is reshaped to it, so the
     swar can then be written into the right number of matras. A new raag starts in तीन ताल and
     is corrected here in one go rather than line by line. */
  function gridLinesForPage(l) {
    var out = [];
    if (!l) return out;
    var sect = state.raagSect || "";
    (l.lines || []).forEach(function (ln, i) {
      if (!ln || !ln.bandish) return;
      if (sect && lineSection(l, ln.label) !== sect) return;
      out.push({ li: i, key: (typeof ln.idx === "number") ? String(ln.idx) : String(i), line: ln });
    });
    return out;
  }
  /* A PAGE WHOSE LINES ARE TEXT STILL HAS A TAAL - लयकारी has no grid to read it from, so the
     chosen taal is kept on the page's first line as "pt". */
  function pageLinesForTaal(l) {
    var out = [], sect = state.raagSect || "";
    (l.lines || []).forEach(function (ln, i) {
      if (!ln) return;
      if (sect && lineSection(l, ln.label) !== sect) return;
      out.push({ li: i, key: (typeof ln.idx === "number") ? String(ln.idx) : String(i), line: ln });
    });
    return out;
  }
  function pageTaalOf(l) {
    var ls = gridLinesForPage(l);
    if (!ls.length) {
      var pls = pageLinesForTaal(l);
      for (var q = 0; q < pls.length; q++) {
        var pv = (state.edits[l.id] || {})[pls[q].key];
        if (pv && !pv.del && pv.pt) return pv.pt;
      }
      return "";
    }
    /* The taal that was CHOSEN comes first, read from the stored edit. The line in memory is
       rebuilt from data.js on every applyAdds(), so reading only that meant the selector
       could show the raag’s original taal again the moment the page redrew — the choice
       looked as though it kept sliding back on its own. */
    var i, v;
    for (i = 0; i < ls.length; i++) {
      v = (state.edits[l.id] || {})[ls[i].key];
      if (v && !v.del && v.bd && v.bd.taal) return v.bd.taal;
    }
    for (i = 0; i < ls.length; i++) {
      var b = ls[i].line.bandish;
      if (b && b.taal) return b.taal;
    }
    return "";
  }
  function setPageTaal(l, taalName) {
    var t = taalByName(taalName);
    if (!t) return;
    var ls = gridLinesForPage(l);
    if (!ls.length) {
      /* a text page: the taal is remembered on its first line, and nothing else changes */
      var pls0 = pageLinesForTaal(l);
      if (!pls0.length) return;
      pushHistory("set the taal of this page to " + taalName);
      histQuiet(function () { setLineEdit(l.id, pls0[0].key, { pt: taalName }); });
      applyAdds(); renderList(); renderStage(l);
      mkMsg("This page is now in " + taalName + ".");
      return;
    }
    var m = t.m, v = t.v.slice();
    pushHistory("set the taal of this page to " + taalName);
    histQuiet(function () {
      ls.forEach(function (x) {
        var cur = (state.edits[l.id] || {})[x.key] || {};
        var row = (cur.b && cur.b["0"]) ? cur.b["0"]
                : (x.line.bandish && x.line.bandish.rows && x.line.bandish.rows[0]) || {};
        var sw = (row.swar || []).slice(0, m), ly = (row.lyric || []).slice(0, m);
        while (sw.length < m) sw.push("-");
        while (ly.length < m) ly.push("");
        setLineEdit(l.id, x.key, {
          bd: { taal: taalName, matras: m, vibhag: v.slice() },
          b: { "0": { swar: sw, lyric: ly } }
        });
      });
    });
    applyAdds(); renderList(); renderStage(l);
    mkMsg("This page is now in " + taalName + " \u2014 " + m + " matras.");
  }

  /* The control itself, shown above a page whose lines are grids. */
  function pageTaalBar(l) {
    if (!state.canEdit) return "";
    if (!l) return "";
    var ls = gridLinesForPage(l);
    var pls = ls.length ? ls : pageLinesForTaal(l);
    if (!pls.length) return "";
    var curRaw = pageTaalOf(l);
    var curT = curRaw ? taalByName(curRaw) : null;
    var cur = curT ? curT.n : curRaw;
    return '<div class="sk-taalbar">' +
      '<label class="sk-taalbar-l" for="pageTaal">\u0924\u093e\u0932</label>' +
      '<select id="pageTaal" class="sk-taalbar-s">' + taalOptions(cur) + '</select>' +
      '<span class="sk-taalbar-n">' + pls.length + (pls.length > 1 ? " lines" : " line") +
      (ls.length ? ' \u00b7 changes every grid on this page' : ' \u00b7 the taal this page is set in') + '</span></div>';
  }

  /* On the मुक्त आलाप page "Mukt Aalap" adds nothing line after line, so the label reads as a
     plain number and the notation gets the room. The stored label is untouched, so the page
     still knows which part it is. */
  function displayLabel(label) {
    var t = label || "";
    /* THE NUMBER IS ALL THE ROW NEEDS. "Sthayi Laikari 3" and "Antara Laikari 3" repeat what
       the page heading already says, and that column was eating the width the notation
       needs. Every numbered line is shown as its number alone. */
    var al = /^Alankar\s+\d+\s*\([^)]*\)\s*(.*)$/i.exec(t);
    if (al) return al[1];
    var m = /(\d+)\s*$/.exec(t);
    if (m && /^(Sthayi|Antara|Sthai|Antra|Mukt\s*Aalap|Tana|Taan|Laikari|Layakari|Alankar|Palta)\b/i.test(t)) {
      return m[1] + ".";
    }
    if (!/mukt\s*aalap|\u092e\u0941\u0915\u094d\u0924\s*\u0906\u0932\u093e\u092a/i.test(t)) return t;
    return m ? (m[1] + ".") : "";
  }

  var SAVED_T = {};
  /* Save says so, then returns to Save so it can be pressed again after more changes. The
     notation is redrawn when it flips back, so the page stays in step. */
  function flashSaved(l, btn, key, obj, replaceFields) {
    /* THE EDIT IS FILED WHERE THE LINE LIVES. On an alankar page the line is the alankar's
       own, so the correction is written to the alankar - which is where the page reads it
       back from. Filed under the page it would be read by nothing. */
    var tgt = editTargetForKey(l, key);
    setLineEdit(tgt.id, tgt.key, obj, replaceFields);
    /* Redraw at once. It used to redraw only when the "Saved" label timed out four seconds
       later, so deleting rows from a grid left them on screen - they looked as though the
       delete had not worked. The label is put back on the NEW button the redraw created. */
    try { applyAdds(); renderNotation(l); } catch (e) {}
    var nb = null;
    try { nb = document.querySelector('.ed-btn[data-ekey="' + key + '"]'); } catch (e) {}
    var target = nb || btn;
    if (!target) return;
    target.textContent = "Saved";
    target.classList.add("saved");
    clearTimeout(SAVED_T[key]);
    SAVED_T[key] = setTimeout(function () {
      target.textContent = "Save";
      target.classList.remove("saved");
    }, 4000);
  }

  /* ==========================================================================
     THE TAAL TRAINER
     A cycle wheel, the beat band with its bols, a metronome with tempo and laya, and a game
     for tapping on sam. It came from a page the owner built; here it wears the app's clothes.

     THE APP'S OWN THEKA IS THE SOURCE OF THE BOLS. Five of the taals already existed, and
     their notation is final - so the band reads the bols out of the theka line itself, and only
     the structure (matras, vibhag, tali, khali) comes from the trainer. The three taals the app
     did not have get their bols from the trainer.
     ========================================================================== */
  /* THE TAAL TAB KEEPS ONLY THE TWO THE OWNER HAS BEEN TAUGHT (v8.151.37): \u0924\u0940\u0928 \u0924\u093e\u0932 and
     \u091d\u092a\u0924\u093e\u0932. The rest are in TAAL_CATALOG below, ready to add. */
  var TAAL_META = {
    "\u0924\u0940\u0928 \u0924\u093e\u0932": { matras:16, vib:[4,4,4,4], tali:[1,5,13], khali:[9] },
    "\u091d\u092a\u0924\u093e\u0932":        { matras:10, vib:[2,3,2,3], tali:[1,3,8], khali:[6] }
  };
  /* EVERY TAAL THAT CAN BE ADDED, with its \u091a\u0915\u094d\u0930 (vibhag, tali, khali), its \u092e\u093e\u0924\u094d\u0930\u093e and its
     \u0920\u0947\u0915\u093e - so + Add \u0924\u093e\u0932 fills the page in one go. */
  var TAAL_CATALOG = [
    { n: "\u0924\u0940\u0928 \u0924\u093e\u0932", matras: 16, vib: [4,4,4,4], tali: [1,5,13], khali: [9],
      theka: "\u0927\u093e \u0927\u093f\u0902 \u0927\u093f\u0902 \u0927\u093e | \u0927\u093e \u0927\u093f\u0902 \u0927\u093f\u0902 \u0927\u093e | \u0927\u093e \u0924\u093f\u0902 \u0924\u093f\u0902 \u0924\u093e | \u0924\u093e \u0927\u093f\u0902 \u0927\u093f\u0902 \u0927\u093e" },
    { n: "\u091d\u092a\u0924\u093e\u0932", matras: 10, vib: [2,3,2,3], tali: [1,3,8], khali: [6],
      theka: "\u0927\u093f \u0928\u093e | \u0927\u093f \u0927\u093f \u0928\u093e | \u0924\u093f \u0928\u093e | \u0927\u093f \u0927\u093f \u0928\u093e" },
    { n: "\u0926\u093e\u0926\u0930\u093e", matras: 6, vib: [3,3], tali: [1], khali: [4],
      theka: "\u0927\u093e \u0927\u093f\u0902 \u0928\u093e | \u0927\u093e \u0924\u093f\u0902 \u0928\u093e" },
    { n: "\u0915\u0947\u0939\u0947\u0930\u0935\u093e", matras: 8, vib: [4,4], tali: [1], khali: [5],
      theka: "\u0927\u093e \u0917\u0947 \u0928\u093e \u0924\u093f | \u0928\u093e \u0915\u093e \u0927\u093f\u0902 \u0928\u093e" },
    { n: "\u0930\u0942\u092a\u0915", matras: 7, vib: [3,2,2], tali: [4,6], khali: [1],
      theka: "\u0927\u093f\u0902 \u0928\u093e | \u0927\u093f\u0902 \u0927\u093f\u0902 \u0928\u093e | \u0924\u093f \u0928\u093e" },
    { n: "\u090f\u0915 \u0924\u093e\u0932", matras: 12, vib: [2,2,2,2,2,2], tali: [1,5,9,11], khali: [3,7],
      theka: "\u0927\u093f\u0902 \u0927\u093f\u0902 \u0927\u093e \u0917\u0947 | \u0924\u0947 \u091f\u0947 \u0915 \u0924\u093e | \u0917 \u0926\u093f \u0917\u0947 \u0928\u093e" },
    { n: "\u091a\u094c \u0924\u093e\u0932", matras: 12, vib: [2,2,2,2,2,2], tali: [1,5,9,11], khali: [3,7],
      theka: "\u0927\u093e \u0927\u093e | \u0926\u093f\u0902 \u0924\u093e | \u0915\u093f\u091f \u0927\u093e | \u0926\u093f\u0902 \u0924\u093e | \u0924\u093f\u091f \u0915\u0924 | \u0917\u0926\u093f \u0917\u0947\u0928" },
    { n: "\u0926\u0940\u092a\u091a\u0902\u0926\u0940", matras: 14, vib: [3,4,3,4], tali: [1,4,11], khali: [8],
      theka: "\u0927\u093e \u0927\u093f\u0902 \u2014 \u0927\u093e | \u0927\u093e \u0924\u093f\u0902 \u2014 \u0924\u093e | \u0924\u093f\u0902 \u2014 \u0927\u093e \u0927\u093e | \u0927\u093f\u0902 \u2014" },
    { n: "\u0924\u093f\u0932\u0935\u093e\u0921\u093c\u093e", matras: 16, vib: [4,4,4,4], tali: [1,5,13], khali: [9],
      theka: "\u0927\u093e \u0924\u093f\u0930\u0915\u093f\u091f \u0927\u093f\u0902 \u0927\u093f\u0902 | \u0927\u093e \u0927\u093e \u0924\u093f\u0902 \u0924\u093f\u0902 | \u0924\u093e \u0924\u093f\u0930\u0915\u093f\u091f \u0927\u093f\u0902 \u0927\u093f\u0902 | \u0927\u093e \u0927\u093e \u0927\u093f\u0902 \u0927\u093f\u0902" },
    { n: "\u091d\u0942\u092e\u0930\u093e", matras: 14, vib: [3,4,3,4], tali: [1,4,11], khali: [8],
      theka: "\u0927\u093f\u0902 \u2014\u0927\u093e \u0924\u093f\u0930\u0915\u093f\u091f | \u0927\u093f\u0902 \u0927\u093f\u0902 \u0927\u093e\u0917\u0947 \u0924\u093f\u0930\u0915\u093f\u091f | \u0924\u093f\u0902 \u2014\u0924\u093e \u0924\u093f\u0930\u0915\u093f\u091f | \u0927\u093f\u0902 \u0927\u093f\u0902 \u0927\u093e\u0917\u0947 \u0924\u093f\u0930\u0915\u093f\u091f" }
  ];
  var TRAINER_TIMER = null, TRAINER_STATE = null;
  function trainerStop() {
    if (TRAINER_TIMER) { clearInterval(TRAINER_TIMER); TRAINER_TIMER = null; }
    TRAINER_STATE = null;
  }
  function taalBols(l) {
    var t = (l.lines && l.lines[0] && l.lines[0].text) || "";
    return t.split(/[|\s]+/).filter(function (x) { return !!x; });
  }
  function taalMarker(meta, i) {
    var b = i + 1;
    if (meta.khali.indexOf(b) >= 0) return "\u0966";           // ० - the wave
    if (b === 1) return "\u00d7";                              // × - sam
    if (meta.tali.indexOf(b) >= 0) {
      var base = (meta.khali.indexOf(1) >= 0) ? 2 : 1;
      return String(meta.tali.indexOf(b) + base);
    }
    return "";
  }
  function taalTrainer(l) {
    var meta = l.taalMeta || TAAL_META[l.taal];
    if (!meta) return null;                                     // चौ ताल has no structure yet
    var bols = taalBols(l);
    /* A TАAL YOU HAVE JUST MADE HAS AN EMPTY THEKA, and it must still get its trainer - the
       cycle, the band and the metronome are what you practise against while you write the bols.
       A line that is half-written is a different matter: that is refused, not padded. */
    if (bols.length && bols.length !== meta.matras) return null;
    while (bols.length < meta.matras) bols.push("");

    var wrap = document.createElement("div");
    wrap.className = "tt-wrap";
    wrap.innerHTML =
      '<div class="tt-left"><div class="tt-h">\u091a\u0915\u094d\u0930</div><div class="tt-wheel"></div></div>' +
      '<div class="tt-right">' +
        '<div class="tt-h">\u092e\u093e\u0924\u094d\u0930\u093e</div>' +
        '<div class="tt-band"></div>' +
        '<div class="tt-ctl">' +
          '<button class="tt-btn tt-play" type="button">\u25b6 \u091a\u0932\u093e\u090f\u0901</button>' +
          '<span class="tt-laya">' +
            '<button class="tt-btn tt-lay on" data-m="1" type="button">\u00d71</button>' +
            '<button class="tt-btn tt-lay" data-m="2" type="button">\u00d72</button>' +
            '<button class="tt-btn tt-lay" data-m="3" type="button">\u00d73</button>' +
            '<button class="tt-btn tt-lay" data-m="4" type="button">\u00d74</button>' +
          '</span>' +
          '<label class="tt-tempo">\u0917\u0924\u093f <input type="range" min="30" max="180" value="60"><span class="tt-bpm">60</span></label>' +
          '<button class="tt-btn tt-sound" type="button">\ud83d\udd0a \u0927\u094d\u0935\u0928\u093f</button>' +
          '<button class="tt-btn tt-hide" type="button">\u092c\u094b\u0932 \u091b\u093f\u092a\u093e\u090f\u0901</button>' +
        '</div>' +
        '<div class="tt-tap">' +
          '<button class="tt-btn tt-sam" type="button">\u0938\u092e \u092a\u0930 \u0924\u093e\u0932\u0940 \u0926\u0947\u0902</button>' +
          '<span class="tt-score">' +
            '<span><b class="tt-hits">0</b>\u0938\u0939\u0940</span>' +
            '<span><b class="tt-tries">0</b>\u092a\u094d\u0930\u092f\u093e\u0938</span>' +
            '<span><b class="tt-streak">0</b>\u0932\u0917\u093e\u0924\u093e\u0930</span>' +
          '</span>' +
        '</div>' +
      '</div>';

    var wheel = wrap.querySelector(".tt-wheel");
    var band = wrap.querySelector(".tt-band");

    /* the wheel */
    (function () {
      var S = 220, c = S / 2, R = 82, n = meta.matras, out = "";
      out += '<circle cx="' + c + '" cy="' + c + '" r="' + R + '" fill="none" stroke="var(--line2)" stroke-width="2"/>';
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / n;
        var x = c + R * Math.cos(a), y = c + R * Math.sin(a);
        var isSam = (i === 0 && meta.khali.indexOf(1) < 0);
        var isKhali = meta.khali.indexOf(i + 1) >= 0;
        var isTali = meta.tali.indexOf(i + 1) >= 0 && !isSam && !isKhali;
        var fill = isSam ? "var(--accent)" : isKhali ? "#fff" : isTali ? "#EE9A4D" : "var(--accent-soft)";
        var stroke = isKhali ? "#EE9A4D" : "var(--line2)";
        var dash = isKhali ? ' stroke-dasharray="4 3"' : "";
        out += '<circle class="tt-dot" data-i="' + i + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) +
               '" r="' + (isSam ? 11 : 9) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2"' + dash + '/>';
        out += '<text x="' + x.toFixed(1) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="middle" font-size="8.5" font-weight="700" fill="' +
               (isSam ? "#fff" : isKhali ? "#EE9A4D" : "var(--ink)") + '">' + (i + 1) + '</text>';
      }
      out += '<text x="' + c + '" y="' + (c - 4) + '" text-anchor="middle" font-size="10" fill="var(--faint)">\u091a\u0915\u094d\u0930</text>';
      out += '<text x="' + c + '" y="' + (c + 20) + '" text-anchor="middle" font-size="24" font-weight="700" fill="var(--accent)">' + n + '</text>';
      out += '<text x="' + c + '" y="' + (c + 34) + '" text-anchor="middle" font-size="9" fill="var(--faint)">\u092e\u093e\u0924\u094d\u0930\u093e</text>';
      wheel.innerHTML = '<svg viewBox="0 0 ' + S + ' ' + S + '" width="220" height="220">' + out + '</svg>';
    })();

    /* the band */
    (function () {
      band.style.gridTemplateColumns = "repeat(" + meta.matras + ", minmax(0,1fr))";
      var h = "";
      for (var i = 0; i < meta.matras; i++) {
        var cls = "tt-chip";
        if (i === 0 && meta.khali.indexOf(1) < 0) cls += " sam";
        if (meta.khali.indexOf(i + 1) >= 0) cls += " khali";
        h += '<div class="' + cls + '" data-i="' + i + '">' +
             '<div class="tt-m">' + taalMarker(meta, i) + '</div>' +
             '<div class="tt-n">' + (i + 1) + '</div>' +
             '<div class="tt-b">' + esc(bols[i]) + '</div></div>';
      }
      band.innerHTML = h;
    })();

    var bpm = 60, mult = 1, soundOn = true, beat = 0, lastSam = 0;
    var hits = 0, tries = 0, streak = 0;
    var ac = null;

    function click(accent) {
      if (!soundOn) return;
      try {
        if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
        var o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = accent ? 1100 : 760;
        o.type = "square";
        g.gain.setValueAtTime(accent ? 0.09 : 0.035, ac.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.055);
        o.connect(g); g.connect(ac.destination);
        o.start(); o.stop(ac.currentTime + 0.06);
      } catch (e) {}
    }
    function paintBeat() {
      [].forEach.call(band.children, function (c, i) { c.classList.toggle("now", i === beat); });
      [].forEach.call(wheel.querySelectorAll(".tt-dot"), function (d, i) { d.classList.toggle("now", i === beat); });
    }
    function step() {
      if (beat === 0) lastSam = Date.now();
      paintBeat();
      click(beat === 0);
      beat = (beat + 1) % meta.matras;
    }
    var play = wrap.querySelector(".tt-play");
    play.onclick = function () {
      if (TRAINER_TIMER) { trainerStop(); play.textContent = "\u25b6 \u091a\u0932\u093e\u090f\u0901"; return; }
      trainerStop();
      TRAINER_STATE = l.id;
      beat = 0;
      play.textContent = "\u275a\u275a \u0930\u094b\u0915\u0947\u0902";
      step();
      TRAINER_TIMER = setInterval(step, 60000 / (bpm * mult));
    };
    [].forEach.call(wrap.querySelectorAll(".tt-lay"), function (b) {
      b.onclick = function () {
        mult = +b.getAttribute("data-m");
        [].forEach.call(wrap.querySelectorAll(".tt-lay"), function (x) { x.classList.toggle("on", x === b); });
        if (TRAINER_TIMER) { clearInterval(TRAINER_TIMER); TRAINER_TIMER = setInterval(step, 60000 / (bpm * mult)); }
      };
    });
    var rng = wrap.querySelector("input[type=range]"), bpmv = wrap.querySelector(".tt-bpm");
    rng.oninput = function () {
      bpm = +rng.value; bpmv.textContent = bpm;
      if (TRAINER_TIMER) { clearInterval(TRAINER_TIMER); TRAINER_TIMER = setInterval(step, 60000 / (bpm * mult)); }
    };
    var snd = wrap.querySelector(".tt-sound");
    snd.onclick = function () {
      soundOn = !soundOn;
      snd.textContent = soundOn ? "\ud83d\udd0a \u0927\u094d\u0935\u0928\u093f" : "\ud83d\udd08 \u0927\u094d\u0935\u0928\u093f \u092c\u0902\u0926";
    };
    var hd = wrap.querySelector(".tt-hide");
    hd.onclick = function () {
      var off = band.classList.toggle("hidbols");
      hd.textContent = off ? "\u092c\u094b\u0932 \u0926\u093f\u0916\u093e\u090f\u0901" : "\u092c\u094b\u0932 \u091b\u093f\u092a\u093e\u090f\u0901";
    };
    wrap.querySelector(".tt-sam").onclick = function () {
      if (!TRAINER_TIMER) { mkMsg("\u092a\u0939\u0932\u0947 \u091a\u0932\u093e\u090f\u0901 \u0926\u092c\u093e\u090f\u0901, \u092b\u093f\u0930 \u0938\u092e \u092a\u0930 \u0924\u093e\u0932\u0940 \u0926\u0947\u0902."); return; }
      var iv = 60000 / (bpm * mult), since = Date.now() - lastSam;
      var toSam = iv - (since % iv), off = Math.min(since % iv, toSam);
      tries++;
      if (off <= Math.max(45, iv * 0.12)) { hits++; streak++; } else { streak = 0; }
      wrap.querySelector(".tt-hits").textContent = hits;
      wrap.querySelector(".tt-tries").textContent = tries;
      wrap.querySelector(".tt-streak").textContent = streak;
    };
    return wrap;
  }

  /* ==========================================================================
     ONE CARD PER LINE, ON EVERY PAGE
     The alankar pages proved the shape: a tinted header with the number, the name and the
     transport, and the line itself in the body. This does the same for every other page, driven
     by the lines the page already has - so a page added tomorrow comes out identical without
     anyone drawing it again.

     The rows are wrapped IN PLACE, so the स्थाई / अंतरा headings stay above their own cards.
     ========================================================================== */
  /* ---------- THE TRANSPORT: ONE WRAPPER, CALLED FROM EVERY PAGE (v8.150) ----------
     The rule, in one place:
       \u00b7 a unit that HAS an offset shows rewind \u00b7 play \u00b7 forward, and under them its time
         (0:00 \u2013 <length> in view mode; start \u2013 end while editing);
       \u00b7 a unit with NO offset shows nothing at all.
     A unit is whatever owns an offset: a line on a card, a \u092c\u0902\u0926\u093f\u0936 part, a \u0915\u0902\u0920\u0938\u094d\u0925 row.
     NO PAGE looks for an offset or builds play buttons itself. It calls TRANSPORT:
       TRANSPORT.block(l, li, ri)       the block for one unit (ri null = a line), or null
       TRANSPORT.blockFor(l, lis)       one block for a card holding several lines
       TRANSPORT.place(el, card, head)  put it in the card's header, or the \u092c\u0902\u0926\u093f\u0936 bar
       TRANSPORT.toggle(li, ri)         play / pause that unit
       TRANSPORT.timeEl(key)            the time text on screen (the counters write into it) */
  function transportBlock(off, li, ri) {
    if (!off || off.t == null) return null;
    var box = document.createElement("span");
    box.className = "tr-block";
    var btns = document.createElement("span");
    btns.className = "tr-btns";
    function b(icon, title, fn, extra) {
      var x = document.createElement("button");
      x.type = "button"; x.className = "tr-b" + (extra ? " " + extra : "");
      x.innerHTML = ico(icon); x.title = title; x.onclick = fn;
      btns.appendChild(x); return x;
    }
    b("rew", "Back 5 seconds", function () { skipLine(-5); });
    var pb = b("play", "Play or pause this line", function () { transportToggle(li, ri); }, "tr-play");
    b("ffw", "Forward 5 seconds", function () { skipLine(5); });
    box.appendChild(btns);
    var tm = document.createElement("span");
    tm.className = "ln-time tr-time";
    /* THE TIME UNDER THE BUTTONS: 0:00 \u2013 length while viewing; start \u2013 end while editing. */
    if (state.canEdit) tm.textContent = fmtTime(off.t) + (off.end != null ? " \u2013 " + fmtTime(off.end) : "");
    else {
      var len = (off.end != null && off.end > off.t) ? (off.end - off.t) : null;
      tm.textContent = "0:00" + (len != null ? " \u2013 " + fmtTime(len) : "");
    }
    tm.title = state.canEdit ? "This line in the recording: start and end"
                             : "This line's own copy: 0:00 to its end";
    box.appendChild(tm);
    /* EVERY TRANSPORT BUTTON IS REGISTERED, a कंठस्थ row and a बंदिश row as much as a line
       (v8.151.19). A row's button was never kept, so syncLineBtns could not find it and it
       stayed on the play icon while its row was playing. The key is the unit's own:
       "li.ri" for a row, the line index for a line - the same key state.playingLine holds. */
    var bkey = (ri != null) ? rowKey(li, ri) : (li != null ? String(li) : null);
    if (bkey != null) {
      state.lineBtns = state.lineBtns || {};
      state.lineBtns[bkey] = pb;
    }
    if (ri != null) {
      state.rowTimes = state.rowTimes || {};
      state.rowTimes[rowKey(li, ri)] = tm;
    }
    return box;
  }
  var TRANSPORT = {
    /* the block for one unit, or null when that unit has no offset */
    block: function (l, li, ri) {
      return transportBlock(TIMING.offset(l, li, ri), li, ri);
    },
    /* a card holding several lines (an \u0905\u0932\u0902\u0915\u093e\u0930: \u0906\u0930\u094b\u0939 + \u0905\u0935\u0930\u094b\u0939) shows one block, for the first
       of its lines that has an offset - null when none has one */
    blockFor: function (l, lis) {
      for (var i = 0; i < lis.length; i++) {
        var o = TIMING.offset(l, lis[i]);
        if (o && o.t != null) return { el: transportBlock(o, lis[i], null), li: lis[i] };
      }
      return null;
    },
    /* where a card's block goes: the \u092c\u0902\u0926\u093f\u0936 bar above the card when there is one, else its header.
       Returns the element it was put in. */
    place: function (el, card, head) {
      /* ONLY THE \u092c\u0902\u0926\u093f\u0936 BAR (grp-bar) is a header. A plain group heading (grp-h) above a
         card - the \u0932\u092f\u0915\u093e\u0930\u0940 heading, say - is not: the block goes in the card's own header. */
      var bar = card && card.previousElementSibling;
      if (bar && bar.classList && bar.classList.contains("grp-bar")) {
        bar.appendChild(el); return bar;
      }
      if (head) head.appendChild(el);
      return head;
    },
    toggle: transportToggle,
    timeEl: timeElFor
  };
  /* THE CARD HEADING IS THE PAGE'S WORD, IN DEVANAGARI (v8.151.2). The line labels in the data
     are English - Aaroh, Sthayi, "Common theka" - and the card heading used them as they were. */
  var CARD_LABEL = { "Aaroh": "\u0906\u0930\u094b\u0939", "Avroh": "\u0905\u0935\u0930\u094b\u0939", "Pakad": "\u092a\u0915\u0921",
                     "Sthayi": "\u0938\u094d\u0925\u093e\u0908", "Antara": "\u0905\u0902\u0924\u0930\u093e",
                     "Common theka": "\u0920\u0947\u0915\u093e" };
  /* WHICH PAGES HAVE A NUMBER THAT MEANS SOMETHING (v8.151.41): मुक्त आलाप, लयकारी and तान.
     A बंदिश part's number is its place in the part, not a list to reorder. */
  function numEditableSect() {
    var s = String(state.raagSect || "");
    return s === "mukt" || s === "laikari" || s === "tana" || /^bandish:\d+\|(laikari|tana)$/.test(s);
  }
  function askCardNumber(l, li) {
    var secKey = (l.group === "Raag" && state.raagSect) ? state.raagSect : null;
    var curIsVideo = (l.media[state.mediaIdx] || {}).kind === "video";
    var seq = [];
    orderedLines(l, secKey).forEach(function (x) {
      var line = x.line;
      if (line.onlyVideo && !curIsVideo) return;
      if (secKey && lineSection(l, line.label) !== secKey) return;
      seq.push(x.li);
    });
    var from = seq.indexOf(li);
    if (from < 0) return;
    var ans = window.prompt("Move this card to number", String(from + 1));
    if (ans == null) return;
    var want = parseInt(String(ans).replace(/[^0-9]/g, ""), 10);
    if (!want || want < 1) { mkMsg("That is not a number \u2014 the card is left where it is."); return; }
    want = Math.min(want, seq.length);
    if (want === from + 1) return;
    moveLineTo(l, li, want - 1);
  }
  /* MOVE A LINE TO ANOTHER PLACE (v8.151.41). The order is kept as an "ord" on each line's
     edit; the offsets are re-keyed with it, so a line's time follows the line. */
  function moveLineTo(l, li, to) {
    var n = (l.lines || []).length;
    if (!n) return;
    var pre = l._pre || null;             // display index -> the edits key it came from
    function keyOf(d) { return String(pre ? pre[d] : d); }
    var order = [];
    for (var i = 0; i < n; i++) order.push(i);
    var item = order.splice(li, 1)[0];
    order.splice(Math.max(0, Math.min(n - 1, to)), 0, item);
    pushHistory("moved a card");
    var e = state.edits[l.id] || (state.edits[l.id] = {});
    var at = Date.now();
    for (var p = 0; p < n; p++) {
      var k = keyOf(order[p]);
      if (!e[k] || typeof e[k] !== "object") e[k] = {};
      e[k].ord = p; e[k].at = at;
    }
    /* the offsets follow the line: old display index -> new */
    var back = {};
    order.forEach(function (oldD, newD) { back[oldD] = newD; });
    [state.segments, state.sharedMarks].forEach(function (bag) {
      var L = bag && bag[l.id] && bag[l.id][LINE_KEY];
      if (!L) return;
      var nL = {};
      Object.keys(L).forEach(function (k2) {
        var m = /^(\d+)(\.\d+)?$/.exec(k2);
        if (!m) { nL[k2] = L[k2]; return; }
        var nd = back[+m[1]];
        nL[(nd != null ? nd : m[1]) + (m[2] || "")] = L[k2];
      });
      bag[l.id][LINE_KEY] = nL;
    });
    try { saveEdits(); scheduleEditsPush(); } catch (err) {}
    try { saveAllLocal(); marksSchedulePush(); } catch (err) {}
    try { applyAdds(); } catch (err) {}
    try { renderList(); } catch (err) {}
    try { renderStage(l); } catch (err) {}
    try { mkMsg("Moved to " + (to + 1) + "."); } catch (err) {}
  }
  function lineCards(l, box) {
    if (alankarCatOf(l.id)) return;                 // the alankar pages have their own grouping
    var rows = [].slice.call(box.querySelectorAll(".sk-line"));
    if (!rows.length) return;
    var secKey = (l.group === "Raag" && state.raagSect) ? state.raagSect : null;
    var curIsVideo = (l.media[state.mediaIdx] || {}).kind === "video";
    var seq = [];
    orderedLines(l, secKey).forEach(function (x) {
      var line = x.line;
      if (line.onlyVideo && !curIsVideo) return;
      if (secKey && lineSection(l, line.label) !== secKey) return;
      seq.push({ li: x.li, line: line });
    });
    /* THE PAGE WAS LEFT ALONE WHENEVER THE COUNTS DISAGREED, and on the बंदिश page they always
       do: the stage draws a row per bandish part across two collapsible groups, while the section
       list holds only the lines of the section being shown. The guard was meant to stop cards
       landing on the wrong rows, but its effect was a बंदिश page with no cards at all - and so no
       transport anywhere on it. Wrap the rows there are, and stop when either list runs out. */
    if (!rows.length || !seq.length) return;

    rows.forEach(function (row, idx) {
      if (idx >= seq.length) return;
      var it = seq[idx], line = it.line, li = it.li;
      var card = document.createElement("div");
      card.className = "lc-card";

      /* A SPECIFIC BANDISH IS "bandish:1", NOT "bandish". Every check written as an exact
         match missed it, which is why the card kept its own header under the bar. */
      /* only the bandish's own page (स्थाई · अंतरा) uses the bar above as its header; its
         लयकारी and तान pages are ordinary card pages, like मुक्त आलाप */
      var bandishPage = /^bandish:\d+$/.test(String(state.raagSect || ""));
      var head = document.createElement("div");
      head.className = "lc-head";
      /* THE BAR ABOVE IS THE HEADER ON A BANDISH PAGE. A card with its own header under that bar
         is the box-inside-a-box he circled: the same part named twice, with the transport on the
         second one. The transport goes on the bar instead. */
      if (bandishPage) head.classList.add("lc-head-bare");
      /* THE POSITION IS THE CIRCLED NUMBER, and nowhere else: the title carries the name and the
         taal, not the count. */
      var n = document.createElement("span");
      n.className = "lc-num";
      n.textContent = String(idx + 1);
      /* TAP THE NUMBER TO MOVE THE CARD (v8.151.41). On मुक्त आलाप, लयकारी and तान the number
         IS the card's place in the list, so changing it moves the card there. */
      if (state.canEdit && numEditableSect()) {
        n.classList.add("lc-num-edit");
        n.title = "Tap to change this card\u2019s number";
        n.onclick = function (e) { if (e) e.stopPropagation(); askCardNumber(l, li); };
      }
      head.appendChild(n);
      var t = document.createElement("span");
      t.className = "lc-title";
      /* THE CARD NEEDS A NAME, NOT A NUMBER. displayLabel shortens "Mukt Aalap 3" to "3." for
         the row, which left every card titled "3." - the header must say what the line is. */
      var raw = String(line.label || "");
      var short = displayLabel(raw);
      var name = CARD_LABEL[short] || short;
      /* on a bandish page the card is the part: स्थाई or अंतरा, nothing more */
      if (/^bandish(:|$)/.test(String(state.raagSect || ""))) {
        var _raw = String(line.label || "");
        if (/sthayi|\u0938\u094d\u0925\u093e\u0908/i.test(_raw)) name = "\u0938\u094d\u0925\u093e\u0908";
        else if (/antara|\u0905\u0902\u0924\u0930\u093e/i.test(_raw)) name = "\u0905\u0902\u0924\u0930\u093e";
      }
      /* THE NUMBER IS THE CIRCLE, THE WORD IS THE PAGE, THE TAAL IS THE BANDISH'S.
         A तान card reads "② तान – तीन ताल"; the same taal is used on the बंदिश, its लयकारी
         and its तान, because it is the bandish that is set in that taal. */
      var _sec = String(state.raagSect || "");
      if (/^bandish:\d+\|tana$/.test(_sec)) name = "\u0924\u093e\u0928";
      else if (/^bandish:\d+\|laikari$/.test(_sec)) name = "\u0932\u092f\u0915\u093e\u0930\u0940";
      /* THE CIRCLE IS THE ONLY NUMBER ON THE CARD (v8.149.3). A title that carried a count -
         "Mukt Aalap 3" - loses it; one that was nothing but the count takes the page's own word
         (मुक्त आलाप). */
      name = String(name).replace(/[\s.\u0964]*[0-9\u0966-\u096f]+[\s.]*$/, "").trim();
      if (!name) name = raagSectLabel(_sec) || "\u0905\u0932\u0902\u0915\u093e\u0930";
      /* EACH PAGE HAS ITS OWN TAAL. बंदिश, its लयकारी and its तान are chosen separately, so the
         card shows the taal of the page it is on - not one taal shared by all three. */
      var _bt = pageTaalOf(l) || ((line.bandish && line.bandish.taal) ? String(line.bandish.taal) : "");
      if (_bt) name = name + " \u2013 " + _bt;
      t.textContent = name;
      head.appendChild(t);

      /* THE TRANSPORT IS ATTACHED AFTER THE CARD IS IN THE PAGE - see below. */
      card.appendChild(head);
      row.parentNode.insertBefore(card, row);
      card.appendChild(row);
      /* NOW THE CARD HAS A NEIGHBOUR. On a बंदिश page the bar above it is the header, so the
         transport goes there; anywhere else it goes in the card's own header. Doing this before
         the card was inserted left previousElementSibling null and the transport in a header that
         is hidden - a card with no buttons. */
      /* THE ONE TRANSPORT: only when the line has an offset - and then with its time under it.
         On a \u092c\u0902\u0926\u093f\u0936 page the bar above the card is the header, so the block goes there. */
      try {
        var tr = TRANSPORT.block(l, li, null);
        var host = tr ? TRANSPORT.place(tr, card, head) : null;
        /* a \u092c\u0902\u0926\u093f\u0936 card's own header is hidden only while the bar above carries its block;
           with no offset the header stays, so the card is not left without a name */
        if (bandishPage && host !== card.previousElementSibling) head.classList.remove("lc-head-bare");
      } catch (e) {}
    });
  }

  /* ---------- A THIN EMPTY THING INSIDE A CARD IS A STRAY RULE ----------
     Three stylesheet attempts failed to find what draws a line between a card's header and its
     notation, so it is removed by measurement instead: anything directly inside a card's line
     that is a few pixels tall, has no children and no text is not content - it is a rule that
     nobody asked for. */

  function renderNotation(l) {
    var box = $("#notation");
    if (!box) return;
    box.innerHTML = "";
    /* THE THEKA COMES FIRST AND THE CHAKRA UNDER IT (v9.1.1). The wheel used to open the
       page, above the theka the owner reads. It is added at the foot of this function, in a
       card of the same shape. */
    try { trainerStop(); } catch (e) {}
    state.lineBtns = {};
    var curIsVideo = (l.media[state.mediaIdx] || {}).kind === "video";
    var secKey = (l.group === "Raag" && state.raagSect) ? state.raagSect : null;
    // which sub-groups are on screen? (only worth headings when there are two)
    var grpCount = {};
    orderedLines(l, secKey).forEach(function (x) {
      var line = x.line;
      if (line.onlyVideo && !curIsVideo) return;
      if (secKey && lineSection(l, line.label) !== secKey) return;
      var g0 = subGroup(line.label);
      if (g0) grpCount[g0] = (grpCount[g0] || 0) + 1;
    });
    var useGroups = Object.keys(grpCount).length >= 2;
    var lastG = null;
    var _ends = lineEnds();   // a line runs until the next line's offset begins

    orderedLines(l, secKey).forEach(function (x) {
      var line = x.line, li = x.li;
      if (line.onlyVideo && !curIsVideo) return;
      if (secKey && lineSection(l, line.label) !== secKey) return;
      var grp = useGroups ? subGroup(line.label) : "";
      if (useGroups && grp && grp !== lastG) { box.appendChild(groupHeader(l, grp)); lastG = grp; }
      if (useGroups && grp && !grpOpen(l, grp)) return;   // this heading is folded away
      var row = document.createElement("div");
      row.className = "sk-line";
      if (isNoteLine(line.label)) {          // prose, not music: no swar run, no controls
        var prose = document.createElement("div");
        prose.className = "sk-note-prose";
        prose.textContent = line.text || "";
        row.appendChild(prose);
        box.appendChild(row);
        return;
      }
      state.lineRows[li] = row;
      var ctl = document.createElement("span");
      ctl.className = "ln-ctl";
      /* On a page whose recording is a video there is no per-line play button.
         Drive serves those videos through its own player, which cannot be seeked
         from here, so a play button would only promise something it cannot do. */
      /* Hidden only on an untimed page in view mode. In edit mode they stay: that is when
         you are setting the times up, and play is how you find where a line starts. */
      /* THE LINE'S OWN CONTROLS ARE THE CLOCK AND THE STOP, AND NOTHING ELSE.
         Rewind, play and forward are on the card's header; on the line they were a second
         transport doing the same job. In edit mode the two that matter are the ones that write
         the times, and they drive the recording themselves: the clock starts it, the stop ends
         it and leaves it paused exactly there, so the next line's clock carries on from that
         point rather than from the beginning. */
      /* The pen sits OUTSIDE the block above on purpose. That block is skipped when the page's
         recording is a video, because Drive cannot be seeked and a play button there would
         promise something it cannot do - but editing has nothing to do with seeking. Bundled
         inside, the pen vanished on every video page, which is why लयकारी had no pencil. */
      /* no per-line pencil: the field is already there */
      /* Editing on is enough. This used to wait for a line's own editor to be open, so the
         row carried a hint saying 'press the clock' while no clock was on it. */
      if (state.canEdit && !curIsVideo) {   // a clock on a video page has nothing it can time
        var mb = document.createElement("button");
        mb.className = "ln-btn mark"; mb.type = "button"; mb.innerHTML = ico("clock");
        mb.title = "Set this line's start at the current position";
        mb.onclick = function () { TIMING.start(li); };
        ctl.appendChild(mb);
        /* the stop sign: where this line ENDS. Clock at the start, stop at the end, both
           taken from wherever the recording is playing. */
        var sb = document.createElement("button");
        sb.className = "ln-btn mark stopmark"; sb.type = "button"; sb.innerHTML = ico("stop");
        sb.title = "Set where this line ends, at the current position";
        sb.onclick = function () { TIMING.end(li); };
        ctl.appendChild(sb);
      }
      /* A bandish part keeps its own row of four under the heading, so this lone sun is not
         needed there - it was the only one of the line's buttons that showed, and it sat on
         its own under the स्थाई heading. */
      var _bl = (l.lines || [])[li] || {};
      /* THE TIME IS NOT BUILT HERE. It belongs to the transport block (TRANSPORT.block),
         which shows it under the buttons - and shows neither when the line has no offset.
         The copy chip is the row's own, so it stays; copyChip() is null unless a copy is
         being made, so this does not need the offset looked up again. */
      if (!curIsVideo) { var _lc = copyChip(lineKeyFor(l, li)); if (_lc) ctl.appendChild(_lc); }
      // more than one take on this line?  show which one, and let it be changed
      var _e = !curIsVideo ? entryOf(l.id, li) : null;
      var _all = takesOf(_e);
      if (!curIsVideo && _all && _all.length > 1) {
        var tc = document.createElement("button");
        tc.type = "button"; tc.className = "ln-take";
        tc.textContent = (_all[+_e.cur || 0].name || "Take " + ((+_e.cur || 0) + 1)) + " \u25be";
        tc.title = "This line has more than one time \u2014 tap to change which one you are on";
        tc.onclick = function () {
          var st = localSegs(); st[li] = st[li] || { takes: _all, cur: 0 };
          st[li].cur = ((+st[li].cur || 0) + 1) % _all.length;
          saveAllLocal(); renderNotation(l); updateMarksMsg(); schedulePush();
        };
        ctl.appendChild(tc);
      }
      /* The small "+" chip that gave a line a second time is gone. A line holds ONE offset
         now: setting a new one overwrites the old, so a second time on the same line has
         nothing to mean. */
      /* A bandish draws its own row of four inside its grid box (see bandishView), so the
         line's control column must not be added as well - that is what put two sets of
         play / -5 / +5 / sun on the same part, one on the left and one above the taal. */
      /* Only if it holds something. In view mode on a page with no offsets the box is empty,
         and appending it anyway reserved its 150px on every line - which is why the notation
         started that far in from the left edge. */
      if (tanaRowOf(l, li) === null && !line.bandish && ctl.children.length) row.appendChild(ctl);   // a merged तान row keeps its own line clean
      if (line.label) {
        var lb = document.createElement("span");
        lb.className = "sk-lbl"; lb.textContent = displayLabel(line.label);
        /* on a bandish sub page the collapsible heading already names the part in Devanagari,
           so the line's own English label is not repeated inside */
        /* a bandish part and a merged तान row both say which they are in their own place,
           so the line's label is not repeated above the grid */
        /* A heading that already says Sthayi or Antara makes the line label redundant, and on a
           phone that column was eating a third of the card. This covered a bandish sub page and a
           merged tana row; a kanth song has the same headings but no "bandish:" section key, so
           its English label still showed. */
        /* A label that is only the part name - Sthayi, Antara - is redundant under a heading
           that says the same in Devanagari. One carrying a number is not: "Sthayi Laikari 3" is
           how one line is told from another, so it stays. */
        var pureName = !/[0-9\u0966-\u096f]/.test(line.label || "");
        if (/^bandish:/.test(secKey || "") || tanaRowOf(l, li) !== null || (useGroups && grp && pureName)) lb.style.display = "none";
        row.appendChild(lb);
      }
      if (l.group === "Taal") {           // a taal gets its own lane: marks, matra numbers, bols
        row.appendChild(taalView(l, li, line));
        /* A taal page returned here before the clock was ever added, so the theka could not
           be timed at all - there was no way to set where it starts or ends. */
        /* ONE CLOCK AND ONE STOP PER LINE. A theka drawn as a grid already carries a clock
           and a stop on each of its rows, so adding the line's own pair as well put two of
           each on the same line - the ताल page was the one page where the transport did not
           look like the rest of the app. */
        var taalHasOwn = row.querySelectorAll(".ln-btn.mark").length > 0;
        if (state.canEdit && !curIsVideo && !taalHasOwn) {
          var tctl = document.createElement("div"); tctl.className = "ln-ctl";
          var tclk = document.createElement("button");
          tclk.className = "ln-btn mark"; tclk.type = "button"; tclk.innerHTML = ico("clock");
          tclk.title = "Set this line's start at the current position";
          tclk.onclick = function () { TIMING.start(li); };
          var tstp = document.createElement("button");
          tstp.className = "ln-btn mark stopmark"; tstp.type = "button"; tstp.innerHTML = ico("stop");
          tstp.title = "Set where this line ends, at the current position";
          tstp.onclick = function () { TIMING.end(li); };
          tctl.appendChild(tclk); tctl.appendChild(tstp);
          row.appendChild(tctl);
        }
        box.appendChild(row);
        if (editingNow()) box.appendChild(notationEditor(l, li));
        return;
      }
      if (line.bandish) {                 // a bandish gets the swimlane view, not a swar run
        row.appendChild(bandishView(l, li, line));
        box.appendChild(row);
        if (editingNow()) box.appendChild(bandishEditor(l, li, line));
        return;
      }
      var unit = line.unit || 0, noteN = 0, mk = null;
      /* THE COLOUR GROUPS ARE THE | IN THE NOTATION (v8.151.22): black before the first bar,
         blue after it, black after the second, blue after the third, and so on. */
      var _txt = lineText(l, li), _grp = 0, _bars = /\|/.test(_txt);
      /* The swars get their own lane. A run of notation must never break across two
         visual rows: the kan sits above its swar and the murki below it by absolute
         position, so a wrap left them stranded - the kan of a wrapped swar landed at
         the left edge, under the buttons, looking like it belonged to the swar beside
         it. The lane scrolls sideways instead of wrapping, which keeps every swar,
         its kan and its murki together. */
      var run = document.createElement("span");
      run.className = "sk-run";
      row.appendChild(run);
      tokenize(_txt).forEach(function (tk) {
        if (tk.mkOpen || tk.mdOpen) { mk = document.createElement("span"); mk.className = (tk.mdOpen ? "md-grp" : "mk-grp"); mk.setAttribute("data-mark", tk.mdOpen ? "\u092e\u0940\u0902\u0921" : "\u092e\u0941\u0930\u094d\u0915\u0940"); run.appendChild(mk); }
        if (tk.sep) {
          if ((tk.mkClose || tk.mdClose) && mk) mk = null;   // a bar right after the brace sits outside the curve
          (mk || run).appendChild(sepEl(tk.t));
          if (tk.t === "|") _grp++;
        } else if (tk.t) {
          (mk || run).appendChild(swarEl(tk, unit, noteN, _bars ? _grp : null)); noteN++;
          if ((tk.mkClose || tk.mdClose) && mk) mk = null;   // the last swar of the group is inside it
        } else if ((tk.mkClose || tk.mdClose) && mk) { mk = null; }
      });
      /* A line with nothing written on it used to show its label and then blank space - which
         reads as "the content has gone missing". A page the guru has not taught yet is a normal
         state, so say so plainly instead. */
      box.appendChild(row);
      /* AN अलंकार LINE IS EDITED IN THE लयकारी BOX (v8.151.24): the same two lanes, स्वर and
         बोल. Every other text line keeps the one plain box. */
      if (editingNow()) box.appendChild(l.group === "Alankar" ? alankarEditor(l, li) : notationEditor(l, li));
    });
    // while editing, one more line can be added right after the last one shown
    if (editingNow() && l.group === "Raag" && state.raagSect) {
      if (!/^bandish(:|$)/.test(state.raagSect || "")) {
        /* a bandish needs no button: press Enter in the swar or bol field for another line */
        var addb = document.createElement("button");
        addb.type = "button"; addb.className = "ed-addbtn";
        addb.textContent = "+ Add another " + (raagSectLabel(state.raagSect) || "line");
        addb.onclick = function () { addLine(l, state.raagSect); };
        box.appendChild(addb);
      }
    }
    /* THE ALANKAR PAGES ARE CARDS. One card per alankar, numbered, with its आरोह and अवरोह
       inside it and ONE set of rewind / play / forward on the card. The rows are the ones just
       drawn, moved into cards - so playback, timing and editing keep working exactly as they
       did, and only the shape of the page changes. */
    try { if (alankarCatOf(l.id)) groupAlankarCards(l, box); else lineCards(l, box); } catch (e) {}
    /* + ADD, AT THE END OF THE PAGE - a card that joins THIS page, not a new group */
    try {
      if (alankarCatOf(l.id) && state.canEdit) {
        var alAdd = document.createElement("button");
        alAdd.type = "button"; alAdd.className = "ed-addbtn al-add";
        alAdd.textContent = "+ Add \u0905\u0932\u0902\u0915\u093e\u0930 to this page";
        alAdd.onclick = function () { alankarAddTo(l); };
        box.appendChild(alAdd);
      }
    } catch (e) {}
    /* THE CHAKRA, UNDER THE THEKA, IN A CARD OF THE SAME SHAPE (v9.1.1) */
    if (l.group === "Taal") {
      try {
        var _tt = taalTrainer(l);
        if (_tt) {
          var tcard = document.createElement("div");
          tcard.className = "lc-card tt-card";
          var th = document.createElement("div");
          th.className = "lc-head";
          var tt3 = document.createElement("span");
          tt3.className = "lc-title";
          tt3.textContent = "\u091a\u0915\u094d\u0930 \u00b7 \u092e\u093e\u0924\u094d\u0930\u093e";
          th.appendChild(tt3);
          tcard.appendChild(th);
          tcard.appendChild(_tt);
          box.appendChild(tcard);
        }
      } catch (e) {}
    }
    var fb = filesBox(l);
    if (fb) box.appendChild(fb);
  }

  /* ---------- one card per alankar ---------- */
  function alankarCatOf(id) {
    for (var i = 0; i < ALANKAR_CATS.length; i++) if (ALANKAR_CATS[i].id === id) return ALANKAR_CATS[i];
    return null;
  }
  /* THE LAST ALANKAR IS REMEMBERED PER PAGE (v9.0.14). It was one value for all three pages,
     so being on अलंकार 16 on Komal marked अलंकार 16 on Shuddha too - the three pages are not
     connected, and neither is where you left off in each. */
  function lastAlankarGet(pageId) {
    try {
      var raw = localStorage.getItem("sk_lastAl") || "";
      if (!raw) return "";
      var m = JSON.parse(raw);
      if (typeof m === "string") return "";              // the old one value for all pages
      return (m && m[pageId || state.lessonId]) || "";
    } catch (e) { return ""; }
  }
  function lastAlankarSet(src, pageId) {
    if (!src) return;
    try {
      var raw = localStorage.getItem("sk_lastAl") || "";
      var m = {};
      try { var j = JSON.parse(raw); if (j && typeof j === "object" && typeof j !== "string") m = j; } catch (e2) {}
      m[pageId || state.lessonId] = src;
      localStorage.setItem("sk_lastAl", JSON.stringify(m));
    } catch (e) {}
  }
  /* ---------- A CARD PLAYS ITS LINES IN ORDER ----------
     One transport on the card could only ever start the first line - आरोह played, and अवरोह
     could not. Now the card's play runs every line it holds, one after another, and each line
     also carries its own play for when you want just that one. */
  var CARD_SEQ = { lis: [], i: 0, on: false };
  function cardAudio() {
    try { return document.querySelector("#auHolder audio:not(#auClip)"); } catch (e) { return null; }
  }
  function cardSeqStop() {
    CARD_SEQ.on = false; CARD_SEQ.lis = []; CARD_SEQ.i = 0;
  }
  /* WHICH LINES CAN BE HEARD. The order is worked out when you press play, not when the page
     was drawn - so a recording added later joins the run without anything being rebuilt. A line
     with no recording is skipped rather than stopping the run. */
  function lineHasAudio(li) {
    try {
      var l = lesson(state.lessonId);
      var ln = l && l.lines && l.lines[li];
      if (!ln) return false;
      var o = ln.srcLesson ? lesson(ln.srcLesson) : l;
      if (!o) return false;
      if ((o.media || []).some(function (m) { return m && !m.hidden; })) return true;
      /* an alankar whose recording sits on the page, not on the alankar itself */
      return pageRecordingForAlankar(l, o) >= 0;
    } catch (e) { return false; }
  }
  function cardSeqPlay(lis) {
    cardSeqStop();
    if (!lis || !lis.length) return;
    CARD_SEQ.on = true; CARD_SEQ.lis = lis.slice(); CARD_SEQ.i = 0;
    cardSeqStep();
  }
  function cardSeqStep() {
    if (!CARD_SEQ.on) return;
    if (CARD_SEQ.i >= CARD_SEQ.lis.length) { cardSeqStop(); return; }
    var li = CARD_SEQ.lis[CARD_SEQ.i++];
    try { TRANSPORT.toggle(li); } catch (e) { cardSeqStop(); return; }
    var au = cardAudio();
    if (!au) { cardSeqStop(); return; }
    var once = function () {
      au.removeEventListener("ended", once);
      if (!CARD_SEQ.on) return;
      setTimeout(cardSeqStep, 140);
    };
    au.addEventListener("ended", once);
  }
  function groupAlankarCards(l, box) {
    var rows = [].slice.call(box.querySelectorAll(".sk-line"));
    if (!rows.length) return;
    /* the rows were drawn in this order, so read the same order to know which alankar each
       row belongs to */
    var secKey = (l.group === "Raag" && state.raagSect) ? state.raagSect : null;
    var curIsVideo = (l.media[state.mediaIdx] || {}).kind === "video";
    var seq = [];
    orderedLines(l, secKey).forEach(function (x) {
      var line = x.line;
      if (line.onlyVideo && !curIsVideo) return;
      if (secKey && lineSection(l, line.label) !== secKey) return;
      seq.push({ li: x.li, src: line.srcLesson || "", label: line.label || "" });
    });
    if (seq.length !== rows.length) return;         // shapes disagree: leave the page as it is

    var groups = [], cur = null;
    seq.forEach(function (it) {
      if (!cur || cur.src !== it.src) { cur = { src: it.src, items: [] }; groups.push(cur); }
      cur.items.push(it);
    });

    var frag = document.createDocumentFragment();
    groups.forEach(function (g) {
      var owner = g.src ? lesson(g.src) : null;
      var n = owner ? alNumOf(l, owner) : 0;
      var card = document.createElement("div");
      card.className = "al-card";
      if (g.src) card.setAttribute("data-src", g.src);

      var head = document.createElement("div");
      head.className = "al-head";
      var num = document.createElement("span");
      num.className = "al-num";
      num.textContent = n ? String(n) : "\u2022";
      /* TAP THE NUMBER TO CHANGE IT (v8.151.29). The number lives in the alankar's title
         ("Alankar 24") and nowhere else, so this edits that - only on an alankar the owner
         made, and only in edit mode. The page re-sorts by the number it is given. */
      /* EVERY ALANKAR'S NUMBER IS EDITABLE NOW (v8.151.41) - it used to be only the ones the
         owner made. The number lives in the title, and a data alankar's new number is kept in
         sk_alankars like a made one's. */
      if (state.canEdit && owner) {
        num.classList.add("al-num-edit");
        num.title = "Tap to change this \u0905\u0932\u0902\u0915\u093e\u0930\u2019s number";
        num.onclick = function (e) { if (e) e.stopPropagation(); askAlankarNumber(owner); };
      }
      head.appendChild(num);
      var tt = document.createElement("span");
      tt.className = "al-title";
      /* THE CIRCLE IS THE ONLY NUMBER ON THE CARD (v8.149.3). The alankar's own title carries
         its number ("Alankar 7") - the heading says the word alone. */
      tt.textContent = "\u0905\u0932\u0902\u0915\u093e\u0930";
      head.appendChild(tt);
      /* WHICH RECORDING THIS CARD PLAYS, in small print (v9.0.7). A card is known by its
         recording - "अलंकार १८ - शुद्ध" - and after a renumbering the circled number can
         point at another alankar's file. The file's name on the card says which it is. */
      try {
        var _pi = owner ? pageRecordingForAlankar(l, owner) : -1;
        var _rm = _pi >= 0 ? (l.media[_pi] || {}) : null;
        var _rn = _rm ? String(_rm.name || _rm.cls || _rm.id || "").replace(/\.(mp3|m4a|mp4|webm)$/i, "") : "";
        if (_rn) {
          var rc = document.createElement("span");
          rc.className = "al-rec";
          rc.textContent = _rn;
          head.appendChild(rc);
        }
      } catch (e5) {}
      /* A SMALL x ON A CARD THE OWNER ADDED. The 19, 22 and 21 are his notation and are never
         offered; a card he added can leave this page, and stays on the pages it is still on. */
      /* EVERY CARD CAN BE REMOVED FROM THE PAGE IN EDIT MODE (v9.0.10) - it used to be only
         the ones the owner had made. It leaves THIS page only. */
      if (state.canEdit && owner) {
        var x = document.createElement("button");
        x.type = "button"; x.className = "bndx-x al-x";
        x.title = "Remove this \u0905\u0932\u0902\u0915\u093e\u0930 from this page";
        x.innerHTML = ico("close");
        x.onclick = function (e) { if (e) e.stopPropagation(); alankarDropFrom(l, owner.id); };
        head.appendChild(x);
      }

      /* THE ONE TRANSPORT, as on every other page: the card shows it only when one of its lines
         has an offset, and then with that offset under the buttons. A card holding several lines
         plays them in order, skipping any with no recording. */
      var firstLi = g.items.length ? g.items[0].li : null;
      var tb = TRANSPORT.blockFor(l, g.items.map(function (x) { return x.li; }));
      if (tb) {
        var playBtn = tb.el.querySelector(".tr-play");
        if (playBtn && firstLi != null) {
          playBtn.onclick = function () {
            lastAlankarSet(g.src, l.id);
            if (CARD_SEQ.on) { cardSeqStop(); try { TRANSPORT.toggle(firstLi); } catch (e) {} return; }
            var lis = g.items.map(function (x) { return x.li; }).filter(lineHasAudio);
            if (lis.length <= 1) { try { TRANSPORT.toggle(firstLi); } catch (e) {} return; }
            cardSeqPlay(lis);
          };
        }
        head.appendChild(tb.el);
      }
      card.appendChild(head);

      var body = document.createElement("div");
      body.className = "al-body";
      card.appendChild(body);
      frag.appendChild(card);
      g.card = card;
      g.body = body;
    });

    /* ONE CARD HOLDS THE WHOLE ALANKAR - both views, then both editors (v8.151.26).
       The editors are appended to the page after each row, but only the rows moved into the
       cards: in edit mode every edit box sat at the foot of the page, away from the alankar it
       edits. Now the rows go into the card first and the editors follow them in the same order:
       आरोह view, अवरोह view, आरोह edit, अवरोह edit - all inside the one card. */
    var idx = 0;
    groups.forEach(function (g) {
      var eds = [];
      g.items.forEach(function (it) {
        var row = rows[idx++];
        if (!row) return;
        var ed = row.nextElementSibling;
        if (!(ed && ed.classList && ed.classList.contains("ed"))) ed = null;
        g.body.appendChild(row);
        if (ed) eds.push(ed);
      });
      eds.forEach(function (ed) { g.body.appendChild(ed); });
    });
    box.appendChild(frag);

    /* THE LAST ALANKAR IS REMEMBERED, BUT THE PAGE IS NOT SCROLLED TO IT. Scrolling on render
       meant the अलंकार tab always opened part-way down the page - the tab looked broken before
       you had touched it. The card is marked instead, so you can see where you left off. */
    var last = lastAlankarGet(l.id);
    if (last) {
      var want = groups.filter(function (g) { return g.src === last; })[0];
      if (want && want.card) want.card.classList.add("al-last");
    }
    /* THE TWO LINES ARE NAMED IN DEVANAGARI, as the rest of the notation is. The data keeps
       its own English labels; only what the card shows changes. */
    var DEV = { "Aaroh": "\u0906\u0930\u094b\u0939", "Avroh": "\u0905\u0935\u0930\u094b\u0939",
                "Pakad": "\u092a\u0915\u0921" };
    [].forEach.call(box.querySelectorAll(".al-card .sk-lbl"), function (el) {
      var t = (el.textContent || "").trim();
      if (DEV[t]) el.textContent = DEV[t];
    });

    /* any tap inside a card remembers it */
    [].forEach.call(box.querySelectorAll(".al-card"), function (c) {
      c.addEventListener("click", function () { lastAlankarSet(c.getAttribute("data-src"), l.id); }, true);
    });
  }

  /* ---------- written-notation edits ----------
     The sheet does not always read cleanly, and every device hears things
     differently, so any line can be corrected here. Edits live on the device
     and are merged (never replaced) with whatever another device wrote. */
  var EDITS = "https://api.github.com/repos/akshaybangalorekar/swar/contents/edits.json";

  function editsFor(id) { if (!state.edits[id]) state.edits[id] = {}; return state.edits[id]; }

  /* Added lines live in the same store as the edits, at index 1000 and up, so they
     ride the same save-and-merge path. Nothing below 1000 is ever an added line. */
  var ADD_BASE = 1000;

  /* A line that says nothing useful - no bandish name, no text - has no business on a
     bandish page. This removes any such line from the assembled list so the स्थाई and
     अंतरा are the only things a bandish sub page shows. */
  function dropStrayFromBandish(l) {
    if (!l || l.group !== "Raag") return;
    var lines = l.lines || [];
    l.lines = lines.filter(function (ln) {
      if (!ln) return false;
      var lab = (ln.label || "").trim();
      if (!lab) return false;                                   // an unnamed line
      if (/^added line/i.test(lab)) return false;               // the old placeholder
      if (ln.bandish) return true;                              // a real bandish part
      if (PART_RE.test(lab)) return true;                       // a named part
      /* anything else that claims the bandish section but is not a part */
      if (raagSect(lab) === "bandish") return true;             // a row label inside a grid
      return true;
    });
  }

  /* Once, on load: throw away the junk entries an older version left on this device, so
     they stop being shown and stop being pushed to the other devices. */
  function tidyJunkEdits() {
    var changed = false;
    Object.keys(state.edits || {}).forEach(function (lid) {
      var byKey = state.edits[lid] || {};
      Object.keys(byKey).forEach(function (k) {
        var v = byKey[k];
        if (!v || typeof v !== "object" || v.del) return;
        if (+k < 1000) return;                                  // base-line edits are fine
        if (v.label) return;                                    // it has a name
        if (v.t || v.b || v.bd) return;                          // it has real content
        /* It looks empty - but "looks empty here" is not proof it is empty everywhere.
           This used to write a tombstone, and a tombstone outranks the real entry on every
           later merge because it carries a newer timestamp. That is how a bandish, which
           arrived on one device without its label, was deleted in the cloud and could not
           come back. An empty added line renders as nothing anyway, so leaving it alone
           costs a few bytes and cannot destroy anything. */
        changed = false;
      });
    });
    if (changed) { try { saveEdits(); scheduleEditsPush(); } catch (e) {} }
    return changed;
  }
  function addedKeys(id) {
    var e = state.edits[id] || {};
    return Object.keys(e).filter(function (k) { return +k >= ADD_BASE; })
      .sort(function (a, b) { return (+a) - (+b); });
  }
  function nextAddIndex(id) {
    var ks = addedKeys(id);
    return ks.length ? (+ks[ks.length - 1] + 1) : ADD_BASE;
  }
  function nextLabel(l, sect) {
    var re, base;
    if (sect === "mukt") { re = /^Mukt Aalap\s*(\d+)/i; base = "Mukt Aalap"; }
    else if (sect === "tana") { re = /^Tana\s*(\d+)/i; base = "Tana"; }
    else if (sect === "laikari") { re = /Laikari\s*(\d+)/i; base = "Sthayi Laikari"; }
    else if (sect === "bandish") { re = /Bandish\s*\(?(\w*)\)?\s*(\d*)/i; base = "Bandish"; }
    else { re = /(\d+)\s*$/; base = "Line"; }
    var max = 0;
    (l.lines || []).forEach(function (ln) {
      var m = re.exec(ln.label || "");
      if (m) { var n = +(m[1] && /^\d+$/.test(m[1]) ? m[1] : (m[2] || 0)); if (n > max) max = n; }
    });
    return base + " " + (max + 1);
  }
  // rebuild every lesson's line list as its built-in lines plus the added ones
  /* Older builds added a bandish "line" as a section of its own, which then sat outside
     स्थाई and अंतरा. A line of the bandish is a row of the grid, so fold any such stray line
     into the heading's grid and retire it. Runs on every load and is idempotent, because the
     retired line leaves a tombstone behind. */
  function foldStrayBandish(l) {
    var adds = addedKeys(l.id);
    if (!adds.length || !state.edits[l.id]) return;
    adds.forEach(function (k) {
      var v = state.edits[l.id][k];
      if (!v || v.del) return;
      if (v.sect && v.sect !== "bandish") return;            // other sections keep their own lines
      if (v.label && raagSect(v.label) !== "bandish") return;
      /* A whole bandish part carries its own grid spec (v.bd). That is a NEW bandish, not a
         row to fold into an existing one - folding it tombstoned it and merged its rows into
         the first bandish, which is what left empty lines on the index that vanished on a
         refresh. A row added to an existing grid has no v.bd, so it still folds. */
      if (v.bd) return;
      if (/^\s*bandish\s+\S/i.test(v.label || "")) return;   // "Bandish <name> (Sthayi)" is a part
      var head = (v.label && subGroup(v.label)) || SUBHEADS[0];
      var at = headLineIndex(l, head);
      if (at < 0) return;
      var b = l.lines[at] && l.lines[at].bandish;
      if (!b) return;
      var m = b.matras || 16;
      var map = {};
      bandishRows(l, at).forEach(function (r, i) { map[String(i)] = { swar: r.swar, lyric: r.lyric }; });
      var next = Object.keys(map).length;
      var rows = [];
      if (v.b) {
        Object.keys(v.b).sort(function (a, c) { return (+a) - (+c); })
          .forEach(function (rk) { rows.push(v.b[rk] || {}); });
      }
      rows.forEach(function (r) {
        var sw = r.swar || [], ly = r.lyric || [];
        if (sw.length !== m || ly.length !== m) {
          var s2 = [], l2 = [];
          for (var i = 0; i < m; i++) { s2.push(sw[i] || "-"); l2.push(ly[i] || ""); }
          sw = s2; ly = l2;
        }
        map[String(next)] = { swar: sw, lyric: ly };
        next++;
      });
      setLineEdit(l.id, at, { b: map });
      setLineEdit(l.id, k, null);                            // retire the stray line
    });
  }

  /* A bandish that came with the raag had no name — "Bandish (Sthayi)". Give it the name "1",
     so it becomes sub page 5a. Its grids are not touched. */
  function nameOldBandish(l) {
    if (bandishNames(l).length) return;
    var has = false;
    (l.lines || []).forEach(function (ln) { if (/^\s*bandish\s*\(/i.test(ln.label || "")) has = true; });
    if (!has) return;
    (l.lines || []).forEach(function (ln, i) {
      var m = /^\s*bandish\s*\((Sthayi|Antara|\u0938\u094d\u0925\u093e\u0908|\u0905\u0902\u0924\u0930\u093e)\)\s*$/i.exec(ln.label || "");
      if (m) setLineEdit(l.id, String(i), { label: "Bandish 1 (" + m[1] + ")" });
    });
  }

  function applyAdds() {
    D.lessons.forEach(function (l) {
      /* AN ALANKAR PAGE HAS NO LINES OF ITS OWN TO REBUILD: it reads them from the alankars
         (ensureAlankarPages), so there is nothing here for an added line or an edit to do.
         ITS RECORDINGS ARE STILL APPLIED (v8.151.17): the recordings of an अलंकार page sit on
         the page, and skipping the whole loop left its media list empty until a pull happened
         to land after the page opened - so the page had no player and no tabs. */
      if (alankarCatOf(l.id)) { try { applyMediaEdits(l); } catch (e) {} return; }
      if (!l._base) l._base = (l.lines || []).slice();
      try { foldStrayBandish(l); } catch (e) {}
      try { nameOldBandish(l); } catch (e) {}
      var extra = addedKeys(l.id).filter(function (k) {
        return !(state.edits[l.id][k] || {}).del;          // tombstones are gone for good
      }).map(function (k) {
        var v = state.edits[l.id][k] || {};
        var lab = v.label;
        if (!lab) {
          /* An entry with no label is either junk from an older version or a real line
             whose label was lost. It must never render as the words "Added line (added)" -
             that placeholder reached a page and there is no way for a reader to know what
             it means. So: junk (no label, no text, no grid) is dropped below; anything with
             real content is given a proper name for its section. */
          if (!v.t && !v.b && !v.bd) return null;
          var secName = v.sect ? (raagSectLabel(v.sect) || "Line") : "Line";
          lab = secName;
        }
        var line = { label: lab, text: v.t || "", added: true, idx: +k };
        if (v.bnd != null) line.bnd = v.bnd;          // the bandish this line belongs to
        if (v.bd) {
          /* an added bandish line carries its own grid, so it draws the swar and bol lanes
             and gets the two-field editor, exactly like the bandish lines that came with the raag */
          var m = v.bd.matras || 16, sw = [], ly = [];
          for (var i = 0; i < m; i++) { sw.push("-"); ly.push(""); }
          line.bandish = { taal: v.bd.taal || "\u0924\u0940\u0928\u0924\u093e\u0932", matras: m,
                           vibhag: (v.bd.vibhag || [4, 4, 4, 4]).slice(),
                           rows: [{ swar: sw, lyric: ly, arc: [] }] };
        }
        return line;
      });
      extra = extra.filter(Boolean);   // junk entries were dropped
      /* A line that came with the raag keeps its original text unless an edit says otherwise.
         This is what makes a renamed bandish take effect — without it the rename is written
         but never shown. */
      l.lines = l._base.concat(extra).map(function (ln, i) {
        if (ln.added) return ln;
        var v = (state.edits[l.id] || {})[String(i)];
        if (!v || v.del) return ln;
        var out = {}, k;
        for (k in ln) out[k] = ln[k];
        if (typeof v.label === "string" && v.label) out.label = v.label;
        if (typeof v.t === "string") out.text = v.t;
        /* A bandish that came with the raag keeps its grid in data.js. An edit that changes its
           taal - chosen on the index - has to be applied here too, or the index would say दादरा
           while the स्थाई and अंतरा still drew sixteen matras. */
        if (v.bd && out.bandish) {
          var bm2 = v.bd.matras || (out.bandish.matras || 16);
          var bsw = [], bly = [];
          var saved = (v.b && v.b["0"]) || {};
          for (var bi = 0; bi < bm2; bi++) {
            bsw.push((saved.swar && saved.swar[bi]) || "-");
            bly.push((saved.lyric && saved.lyric[bi]) || "");
          }
          out.bandish = {
            taal: v.bd.taal || out.bandish.taal,
            matras: bm2,
            vibhag: (v.bd.vibhag || out.bandish.vibhag || [4, 4, 4, 4]).slice(),
            rows: [{ swar: bsw, lyric: bly, arc: [] }]
          };
        }
        return out;
      });
      /* THE OWNER'S ORDER (v8.151.41): an "ord" on a line's edit says where the line sits. */
      try {
        var _oe = state.edits[l.id] || {}, _oany = false, _oi;
        for (_oi = 0; _oi < l.lines.length; _oi++) {
          var _ov = _oe[String(_oi)];
          if (_ov && typeof _ov.ord === "number") { _oany = true; break; }
        }
        if (_oany) {
          var _ox = l.lines.map(function (ln, i) {
            var v = _oe[String(i)];
            return { i: i, ord: (v && typeof v.ord === "number") ? v.ord : i };
          });
          _ox.sort(function (a, b) { return (a.ord - b.ord) || (a.i - b.i); });
          l.lines = _ox.map(function (o) { return l.lines[o.i]; });
          l._pre = _ox.map(function (o) { return o.i; });
        } else l._pre = null;
      } catch (e2) {}
      try { pairBandishParts(l); } catch (e) {}
      /* A bandish page lists bandish parts and grid rows. Nothing else belongs there, and
         an unnamed line must not appear beside the स्थाई and अंतरा. */
      try { dropStrayFromBandish(l); } catch (e) {}
      try { applyMediaEdits(l); } catch (e) {}
    });
  }
  var SUBHEADS = ["\u0938\u094d\u0925\u093e\u0908", "\u0905\u0902\u0924\u0930\u093e"];
  /* Which heading a new bandish line belongs to: whichever of स्थाई / अंतरा is open,
     स्थाई first if both are. If neither is open it goes to स्थाई and that heading opens,
     so you can see where it landed. */
  function openSubHead(l) {
    for (var i = 0; i < SUBHEADS.length; i++) { if (grpOpen(l, SUBHEADS[i])) return SUBHEADS[i]; }
    return null;
  }
  function addLine(l, sect, label) {
    var idx = nextAddIndex(l.id);
    var s = sect || null, lab = label || nextLabel(l, s), extra = {};
    /* ON A BANDISH'S लयकारी OR तान PAGE, THE NEW LINE BELONGS TO THAT BANDISH */
    var bp = /^bandish:(\d+)\|(laikari|tana)$/.exec(s || "");
    if (bp) { extra.bnd = bp[1]; if (!label) lab = nextLabel(l, bp[2]); }
    if (s === "bandish") {
      var head = openSubHead(l);
      if (!head) { head = SUBHEADS[0]; state.grp[grpKey(l, SUBHEADS[0])] = true; }
      /* A bandish line is a row of the heading's grid, not a section of its own — the same
         way भैरवी's स्थाई is one grid with several rows. So add a row to that grid. */
      var at = headLineIndex(l, head);
      if (at >= 0) { addRowToGrid(l, at); applyAdds(); renderList(); renderStage(l); return; }
      lab = "Bandish (" + (head === SUBHEADS[0] ? "Sthayi" : "Antara") + ")";
      var sib = null;
      (l.lines || []).forEach(function (ln) { if (!sib && ln.bandish) sib = ln.bandish; });
      var m = sib ? (sib.matras || 16) : 16, sw = [], ly = [];
      for (var i = 0; i < m; i++) { sw.push("-"); ly.push(""); }
      extra.bd = { taal: sib ? sib.taal : "\u0924\u0940\u0928\u0924\u093e\u0932", matras: m,
                   vibhag: (sib && sib.vibhag ? sib.vibhag : [4, 4, 4, 4]).slice() };
      extra.b = { "0": { swar: sw, lyric: ly } };
    }
    var obj = { t: "", label: lab, sect: s };
    Object.keys(extra).forEach(function (f) { obj[f] = extra[f]; });
    setLineEdit(l.id, String(idx), obj);
    applyAdds();
    renderList(); renderStage(l);
  }
  function removeAddedLine(l, li) {
    var line = (l.lines || [])[li];
    if (!line || !line.added) return;
    setLineEdit(l.id, String(line.idx), null);      // a tombstone, so it stays gone
    applyAdds();
    renderList(); renderStage(l);
  }
  function editKeyFor(l, li) {       // added lines are stored under their own index
    var ln = (l.lines || [])[li];
    /* AN ALANKAR PAGE KEYS ITS EDIT BY THE ALANKAR, NOT BY ITS PLACE ON THE PAGE (v9.0.4).
       The page sorts its cards by number, so renumbering one moved it and every later card
       with it: an edit filed under a line index then sat on another alankar's card - 19 read
       as 20 and 20 as 19. The key is the alankar's own id and its line, which no renumbering
       can move - the same shape the offsets use (al18-0). */
    if (ln && ln.srcLesson && alankarCatOf(l.id))
      return ln.srcLesson + "-" + ((typeof ln.srcLine === "number") ? ln.srcLine : 0);
    return (ln && ln.added) ? String(ln.idx) : String(li);
  }
  /* WHERE A LINE'S EDIT IS FILED. On an alankar page the line is the alankar's own, so its
     edit is the alankar's: written to the alankar, where the page reads it back. */
  function editTargetFor(l, li) {
    var ln = (l && l.lines && l.lines[li]) || null;
    /* AN ALANKAR PAGE KEEPS ITS OWN COPY OF THE NOTATION (v9.0.1). The page used to write the
       correction to the alankar itself - the one home of the text - so a change made on the
       Komal page also changed the same alankar on the Shuddha page. Komal and Shuddha are two
       pages with their own copies: the correction is filed under the PAGE. */
    if (ln && ln.srcLesson && !alankarCatOf(l.id)) {
      var o = lesson(ln.srcLesson);
      if (o && o !== l && o.lines && typeof ln.srcLine === "number") {
        return { id: o.id, key: editKeyFor(o, ln.srcLine) };
      }
    }
    return { id: l.id, key: editKeyFor(l, li) };
  }
  function editTargetForKey(l, key) {
    var lines = (l && l.lines) || [];
    for (var i = 0; i < lines.length; i++) {
      if (editKeyFor(l, i) === String(key)) return editTargetFor(l, i);
    }
    return { id: l.id, key: String(key) };
  }
  function editOf(id, li) {          // lookup must not create an entry just by looking
    var e = state.edits[id], v = e && e[String(li)];
    return (v && !v.del) ? v : null;   // a tombstone reads as "no edit"
  }
  function lineText(l, li) {
    /* A PAGE'S OWN COPY FIRST (v9.0.1): a correction made on an alankar page is that page's,
       so the same alankar can read differently on Komal and on Shuddha. With no correction of
       its own the page shows the alankar's text, as it always did. */
    var ln = l.lines[li];
    var e = editOf(l.id, editKeyFor(l, li));
    if (e && typeof e.t === "string") return e.t;
    if (ln && ln.srcLesson) {
      var o = lesson(ln.srcLesson);
      if (o && o !== l && typeof ln.srcLine === "number" && o.lines && o.lines[ln.srcLine]) {
        return lineText(o, ln.srcLine);
      }
    }
    return (ln.text || "");
  }
  function bandishRows(l, li) {
    var b = l.lines[li].bandish;
    if (!b) return [];
    /* AN ADDED LINE'S EDIT IS FILED UNDER ITS OWN KEY (1000+), NOT UNDER ITS POSITION.
       editOf() takes a key - lineText() already passed editKeyFor(), this one passed the
       position, so every grid that was added read no edit at all and drew blank. */
    var e = editOf(l.id, editKeyFor(l, li)), ov = (e && e.b) || {};
    var n = b.rows.length, m = b.matras || 16;
    if (e && e.bd && e.bd.rows) n = e.bd.rows;   // the count can be changed by adding or removing
    /* a row added by hand exists only in the edit, so allow for rows past the sheet's */
    Object.keys(ov).forEach(function (k) { var i = +k; if (i + 1 > n) n = i + 1; });
    var out = [];
    for (var i = 0; i < n; i++) {
      var r = b.rows[i];
      if (!r) {
        var sw = [], ly = [];
        for (var j = 0; j < m; j++) { sw.push("-"); ly.push(""); }
        r = { swar: sw, lyric: ly, arc: [] };
      }
      var o = ov[String(i)] || {};
      out.push({ swar: o.swar || r.swar, lyric: o.lyric || r.lyric, arc: o.arc || r.arc });
    }
    return out;
  }

  /* Add a blank line (row) to a grid, keeping every row that is already there. */
  function addRowToGrid(l, li) {
    var b = l.lines[li].bandish;
    if (!b) return;
    var rows = bandishRows(l, li), m = b.matras || 16, sw = [], ly = [];
    for (var i = 0; i < m; i++) { sw.push("-"); ly.push(""); }
    var map = {};
    rows.forEach(function (r, i) { map[String(i)] = { swar: r.swar, lyric: r.lyric }; });
    map[String(rows.length)] = { swar: sw, lyric: ly };
    /* bd carries the taal through as well - writing only rows would wipe it, the same
       way saving the grid did before it was fixed. */
    var cbd = ((state.edits[l.id] || {})[editKeyFor(l, li)] || {}).bd || {};
    setLineEdit(l.id, editKeyFor(l, li), { b: map, bd: {
      taal: cbd.taal || b.taal,
      matras: cbd.matras || b.matras,
      vibhag: cbd.vibhag || b.vibhag,
      rows: rows.length + 1
    } }, ["b"]);
    /* remember it, so the new line can be pointed out — a blank row added to a blank grid
       is otherwise invisible */
    state.flashRow = { li: li, ri: rows.length };
  }

  /* Take one row out of a grid and keep the rest, in order. */
  function removeGridRow(l, li, ri) {
    var _ln = (l.lines || [])[li] || {};
    askConfirm("Delete this row from " + (_ln.label || "the grid") + "?\n\nYou can put it back with Revert.",
      function () { pushHistory("deleted a row from " + (_ln.label || "a grid")); removeGridRowDo(l, li, ri); });
  }
  function removeGridRowDo(l, li, ri) {
    var rows = bandishRows(l, li);
    if (rows.length <= 1) return;                 // never leave a grid with no rows
    var map = {}, at = 0;
    rows.forEach(function (r, i) {
      if (i === ri) return;
      map[String(at)] = { swar: r.swar, lyric: r.lyric };
      at++;
    });
    var curBd2 = ((state.edits[l.id] || {})[editKeyFor(l, li)] || {}).bd || {};
    var lineBd2 = (l.lines[li] && l.lines[li].bandish) || {};
    setLineEdit(l.id, editKeyFor(l, li), { b: map, bd: {
      taal: curBd2.taal || lineBd2.taal,
      matras: curBd2.matras || lineBd2.matras,
      vibhag: curBd2.vibhag || lineBd2.vibhag,
      rows: at
    } });
  }

  /* The line that carries a heading's grid, so a new line can be added to it. */
  function headLineIndex(l, head) {
    var at = -1;
    (l.lines || []).forEach(function (ln, i) {
      if (at < 0 && ln.bandish && raagSect(ln.label) === "bandish" && subGroup(ln.label) === head) at = i;
    });
    return at;
  }
  /* ---------- undo ----------
     Every change takes a copy of the edits first, so the last one can be put back. Kept in
     memory only and capped, so a long session cannot grow without bound. */

  /* ==========================================================================
     HISTORY - the last 100 things that changed something, each with a plain
     description so a revert can say what it is putting back.

     The old undo was a stack of bare snapshots: it covered line edits only, kept
     twenty-five, and could not tell you what it was about to restore. This keeps
     everything a delete can destroy - the edits, the performances
     record, the files list and the user's own raags - and names each step.
     ========================================================================== */
  var HISTORY = [], HISTORY_MAX = 100, HIST_BYTES = 4 * 1024 * 1024;

  function snapState() {
    var o = { edits: state.edits || {}, manch: state.manch || [],
              files: state.files || null, raags: null, photos: state.photos || {},
              /* THE OFFSETS, THE RECORDINGS LIST, THE SONGS AND THE DAILY LINES (v8.151.40).
                 Without them a revert put the notation back but not the offsets that belonged
                 to the line, and "removed the recording - press Revert" restored nothing. */
              segs: state.segments || {}, media: state.mediaEdit || {},
              kanth: null, sadhana: null };
    try { o.raags = JSON.parse(localStorage.getItem("sk_raags") || "[]"); } catch (e) {}
    try { o.kanth = kanthList(); } catch (e) {}
    try { o.sadhana = sadhanaList(); } catch (e) {}
    try { return JSON.stringify(o); } catch (e) { return null; }
  }

  /* Call this BEFORE anything destructive, with a description in plain words. */
  var HIST_SUPPRESS = 0;
  /* Run fn without letting it add its own steps - one user action should make ONE history
     entry, named after the action, not three entries saying "an edit". */
  function histQuiet(fn) {
    HIST_SUPPRESS++;
    try { fn(); } finally { HIST_SUPPRESS--; }
  }
  function pushHistory(label) {
    if (HIST_SUPPRESS) return;
    var snap = snapState();
    if (!snap) return;
    HISTORY.push({ label: label || "a change", at: Date.now(), snap: snap });
    if (HISTORY.length > HISTORY_MAX) HISTORY.shift();
    /* A PHOTO MAKES EVERY SNAPSHOT A MEGABYTE (v8.151.43) - a hundred of those is a phone's
       whole memory. The oldest steps go until the list fits a few megabytes. */
    var total = 0, hi;
    for (hi = 0; hi < HISTORY.length; hi++) total += HISTORY[hi].snap.length;
    while (HISTORY.length > 1 && total > HIST_BYTES) { total -= HISTORY[0].snap.length; HISTORY.shift(); }
    historySyncButton();
  }
  function historySyncButton() {
    var ub = document.getElementById("btnUndo");
    if (!ub) return;
    if (!HISTORY.length) { ub.disabled = true; if (!/\boff\b/.test(ub.className)) ub.className += " off"; return; }
    ub.disabled = false;
    ub.className = ub.className.replace(/\s*off/, "");
    ub.innerHTML = ico("revert") + " Revert";
    ub.title = "Put back: " + HISTORY[HISTORY.length - 1].label;
  }

  function restoreState(json) {
    var o; try { o = JSON.parse(json); } catch (e) { return false; }
    if (o.edits) state.edits = o.edits;
    if (o.manch) state.manch = o.manch;
    if (o.files) state.files = o.files;
    if (o.raags) { try { localStorage.setItem("sk_raags", JSON.stringify(o.raags)); } catch (e) {} }
    if (o.photos) { state.photos = o.photos; photoSaveLocal(); }
    /* the offsets and the recordings list come back too (v8.151.40) */
    if (o.segs) { state.segments = o.segs; try { saveAllLocal(); schedulePush(); } catch (e) {} }
    if (o.media) { state.mediaEdit = o.media; try { mediaEditSaveAndPush(); } catch (e) {} }
    if (o.kanth) { try { kanthSet(o.kanth); } catch (e) {} }
    if (o.sadhana) { try { sadhanaSet(o.sadhana); } catch (e) {} }
    try { saveEdits(); scheduleEditsPush(); } catch (e) {}
    try { manchWriteLocal(); manchSchedulePush(); } catch (e) {}
    try { saveFiles(); } catch (e) {}
    try { mergeUserRaags(); } catch (e) {}
    try { applyAdds(); } catch (e) {}
    try { renderList(); } catch (e) {}
    var l = state.lessonId && lesson(state.lessonId);
    if (l) { try { renderStage(l); } catch (e) {} }
    return true;
  }

  /* Revert the most recent step, and say what was put back. */
  function revertLast() {
    if (!HISTORY.length) { mkMsg("Nothing to revert yet."); return; }
    var step = HISTORY.pop();
    if (restoreState(step.snap)) {
      mkMsg("Put back: " + step.label + ".");
    } else {
      mkMsg("Could not put that back.");
      HISTORY.push(step);
    }
    historySyncButton();
    try { renderHistoryList(); } catch (e) {}
  }

  /* Revert everything down to (and including) step index i, newest first. */
  function revertTo(i) {
    if (i < 0 || i >= HISTORY.length) return;
    var step = HISTORY[i];
    HISTORY = HISTORY.slice(0, i);          // drop this step and everything after it
    if (restoreState(step.snap)) mkMsg("Put back: " + step.label + ".");
    historySyncButton();
    try { renderHistoryList(); } catch (e) {}
  }

  function histWhen(t) {
    try {
      var d = new Date(t), n = Date.now(), ago = Math.round((n - t) / 1000);
      if (ago < 60) return "just now";
      if (ago < 3600) return Math.round(ago / 60) + " min ago";
      if (ago < 86400) return Math.round(ago / 3600) + " h ago";
      return d.getDate() + "/" + (d.getMonth() + 1) + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    } catch (e) { return ""; }
  }

  /* The history, listed in Settings, newest first. */
  function renderHistoryList() {
    var box = document.getElementById("histList");
    if (!box) return;
    if (!HISTORY.length) {
      box.innerHTML = '<div class="sk-dim" style="font-size:12.5px">Nothing yet. Deletes and edits will appear here, newest first, up to the last 100.</div>';
      return;
    }
    var out = ['<div class="hist-row"><span class="hist-l">' + HISTORY.length + " step" + (HISTORY.length === 1 ? "" : "s") +
      ' to put back</span><span class="hist-t"></span><button class="sk-btn hist-clear" id="histClear">Clear the list</button></div>'];
    for (var i = HISTORY.length - 1; i >= 0 && out.length < 100; i--) {
      var h = HISTORY[i];
      out.push('<div class="hist-row"><span class="hist-l">' + esc(h.label) + '</span>' +
        '<span class="hist-t">' + esc(histWhen(h.at)) + "</span>" +
        '<button class="sk-btn hist-b" data-hi="' + i + '">Revert</button></div>');
    }
    box.innerHTML = out.join("");
    var hc = box.querySelector("#histClear");
    if (hc) hc.onclick = function () {
      HISTORY = [];
      historySyncButton();
      renderHistoryList();
      mkMsg("Cleared the revert list.");
    };
    Array.prototype.forEach.call(box.querySelectorAll(".hist-b"), function (b) {
      b.onclick = function () {
        var h = HISTORY[+b.dataset.hi];
        if (!h) return;
        askConfirm("Revert \u201c" + h.label + "\u201d?\n\nEverything after it will also be undone.",
          function () { revertTo(+b.dataset.hi); });
      };
    });
  }

  /* ------------------------------------------------------------------ 2. the confirm dialog
     One in-app dialog for every delete, so the wording and the look are the app's own. */
  function askConfirm(text, onYes, yesWord) {
    var m = document.getElementById("skConfirm");
    if (!m) {
      m = document.createElement("div");
      m.id = "skConfirm"; m.className = "sk-modal";
      m.innerHTML = '<div class="sk-modal-box cf-box">' +
        '<div class="cf-text" id="cfText"></div>' +
        '<div class="set-actions">' +
          '<button class="sk-btn cf-yes" id="cfYes">Yes, delete it</button>' +
          '<button class="sk-btn" id="cfNo">Keep it</button>' +
        "</div></div>";
      document.body.appendChild(m);
    }
    document.getElementById("cfText").textContent = text;
    var yes = document.getElementById("cfYes");
    yes.textContent = yesWord || "Yes, delete it";
    m.classList.add("on");
    m.onclick = function (ev) { if (ev.target === m) m.classList.remove("on"); };
    document.getElementById("cfNo").onclick = function () { m.classList.remove("on"); };
    yes.onclick = function () {
      m.classList.remove("on");
      try { onYes(); } catch (e) { mkMsg("That did not work: " + e.message); }
    };
  }

  var UNDO = [], UNDO_MAX = 25;   /* kept for compatibility */
  /* Every edit goes into the labelled history. The label is filled in by the caller where
     it knows what is being edited; otherwise it is a plain "an edit". */
  function snapshotEdits(label) {
    pushHistory(label || "an edit");
  }
  function doUndo() { revertLast(); }

  function setLineEdit(id, li, obj, replaceFields) {
    snapshotEdits();
    var e = editsFor(id), k = String(li);
    if (obj) {
      // merge, so saving the swar of an added line keeps its label and section
      var cur = (e[k] && !e[k].del) ? e[k] : {}, m = {};
      var RF = replaceFields || [];
      /* b and bd are merged FIELD BY FIELD, not swapped wholesale. Saving a bandish grid
         used to write bd:{rows:n} and take the taal, matras and vibhag with it, so
         the taal chosen on the page vanished the next time the grid was saved. */
      ["t", "label", "sect", "ord"].forEach(function (f) { if (cur[f] !== undefined) m[f] = cur[f]; });
      /* b and bd are merged FIELD BY FIELD when both sides have them, and taken whole
         otherwise. Written the first way round, a field the entry did not yet have was
         dropped entirely - so choosing a taal on a line that had no bd yet stored nothing. */
      ["b", "bd"].forEach(function (f) {
        /* the caller may write a whole grid, in which case its b replaces the old one */
        if (RF.indexOf(f) >= 0) { if (obj[f] !== undefined) m[f] = obj[f]; return; }
        var ov = obj[f], cv = cur[f];
        var mergeable = ov && cv && typeof ov === "object" && typeof cv === "object" &&
                        !Array.isArray(ov) && !Array.isArray(cv);
        if (!mergeable) {
          if (ov !== undefined) m[f] = ov;
          else if (cv !== undefined) m[f] = cv;
          return;
        }
        var mm = {};
        Object.keys(cv).forEach(function (x) { mm[x] = cv[x]; });
        Object.keys(ov).forEach(function (x) { mm[x] = ov[x]; });
        m[f] = mm;
      });
      Object.keys(obj).forEach(function (f) {
        if (f === "b" || f === "bd") return;      // already merged above, field by field
        m[f] = obj[f];
      });
      m.at = Date.now();
      e[k] = m;
    } else {
      // a reset or a removal must travel, or the other device would put it back
      e[k] = { del: true, at: Date.now() };
    }
    saveEdits(); scheduleEditsPush();
  }
  function saveEdits() { try { localStorage.setItem("sk_edits", JSON.stringify(state.edits || {})); } catch (e) {} }
  function loadEdits() { try { var r = localStorage.getItem("sk_edits"); if (r) state.edits = JSON.parse(r) || {}; } catch (e) {} }

  function mergeEdits() {
    var out = {};
    for (var a = 0; a < arguments.length; a++) {
      var src = arguments[a] || {};
      Object.keys(src).forEach(function (k) {
        out[k] = out[k] || {};
        var lines = src[k] || {};
        Object.keys(lines).forEach(function (li) {
          var v = lines[li]; if (!v || typeof v !== "object") return;
          var prev = out[k][li];
          if (!prev) { out[k][li] = v; return; }
          var pa = +prev.at || 0, va = +v.at || 0;
          if (va > pa) { out[k][li] = v; return; }        // the newer edit wins outright
          if (va < pa) return;
          if (v.del && !prev.del) { out[k][li] = v; return; }   // same age: a delete wins
          if (prev.del && !v.del) return;
          var m = {};
          if (typeof prev.t === "string" || typeof v.t === "string") m.t = (v.t !== undefined ? v.t : prev.t);
          var pb = prev.b || {}, vb = v.b || {};
          var ks = Object.keys(pb).concat(Object.keys(vb));
          if (ks.length) { m.b = {}; ks.forEach(function (ri) { m.b[ri] = vb[ri] || pb[ri]; }); }
          if (prev.label || v.label) m.label = v.label || prev.label;
          if (prev.sect || v.sect) m.sect = v.sect || prev.sect;
          /* the card's place in the list travels with the edit (v8.151.41) */
          if (typeof prev.ord === "number" || typeof v.ord === "number")
            m.ord = (typeof v.ord === "number") ? v.ord : prev.ord;
          /* The grid’s taal and shape travel in bd. This branch did not carry it, so when two
             copies of an edit had the same timestamp the taal was dropped in the merge — which is
             how a chosen taal could come back as the raag’s original after a pull. */
          var pbd = prev.bd, vbd = v.bd;
          if (pbd || vbd) {
            if (pbd && vbd) {
              m.bd = {};
              Object.keys(pbd).forEach(function (x) { m.bd[x] = pbd[x]; });
              Object.keys(vbd).forEach(function (x) { m.bd[x] = vbd[x]; });
            } else { m.bd = vbd || pbd; }
          }
          out[k][li] = m;
        });
      });
    }
    return out;
  }
  var editTimer = 0, editPushing = false, editDirty = false;
  function scheduleEditsPush(delay) {
    /* The flag is set BEFORE the token check. It used to be after, so a change made while no
       token was configured was saved to this browser and then forgotten: when a token appeared
       later the app had no record that anything was owed, and the change never left the device. */
    editDirty = true;
    if (!getToken()) return;
    if (editTimer) return;
    editTimer = setTimeout(function () { editTimer = 0; flushEdits(); }, delay || 1500);
  }
  function flushEdits() {
    if (!getToken() || !editDirty || editPushing) return;
    editPushing = true;
    pushEdits(function (r, st) {
      editPushing = false;
      if (r === "ok") { editDirty = false; setSyncProblem("push", null); }
      else { scheduleEditsPush(8000); setSyncProblem("push", r === "no-token" ? "notoken" : r === "net" ? "net" : "savefail", st); }
    });
  }
  function pushEdits(cb) {
    var tok = getToken();
    if (!tok) { if (cb) cb("no-token"); return; }
    ghGet(tok, EDITS).then(function (cur) {
      if (!cur.ok) { if (cb) cb("unreadable"); return; }     // never overwrite an unread file
      var merged = mergeEdits(cur.data || {}, onlyKnownLessons(state.edits || {}));
      var body = { message: "Update notation edits", branch: "main", content: b64(JSON.stringify(merged, null, 1)) };
      if (cur.sha) body.sha = cur.sha;
      var h = ghHdr(tok); h["Content-Type"] = "application/json";
      return fetch(EDITS, putBody(h, JSON.stringify(body)));
    }).then(function (r) {
      if (r && r.ok) { noteSavedAt(Date.now()); if (cb) cb("ok"); } else if (cb) cb("fail", r && r.status);
    }).catch(function (e) { if (cb) cb(e && e.status ? "fail" : "net", e && e.status); });
  }
  function pullEdits(cb) {
    var tok = getToken();
    var p = tok
      ? ghGet(tok, EDITS).then(function (cur) { return cur.ok ? cur.data : null; })
              .catch(function () { return null; })
      : Promise.resolve(null);
    p.then(function (d) { return d || pubJson("edits.json"); }).then(function (j) {
      if (j === null || typeof j !== "object") { if (cb) cb("fail"); return; }
      state.edits = mergeEdits(state.edits || {}, j);
      noteSavedAt(newestAt(j));
      saveEdits();
      applyAdds();                 // added lines that arrived from another device
      try { splitAlankarPages(); } catch (e0) {}
      try { alankarKeyEdits(); } catch (e1) {}
      renderList();
      if (state.lessonId && GROUPS.indexOf(state.group) >= 0 && lesson(state.lessonId)) renderStage(lesson(state.lessonId));
      if (cb) cb("ok");
    }).catch(function () { if (cb) cb("fail"); });
  }

  /* ---------- the 22 shrutis ----------
     Sa and Pa are achal (fixed). Each of Re, Ga, Ma, Dha, Ni takes four seats:
     two flavours (komal / shuddha) and, within each, a lower and a higher seat.
     2 + 5 x 4 = 22. Ratios and the traditional names differ between texts; the
     ones below are one widely cited listing, given so they can be compared. */
  var SHRUTIS = [
    { n: 1,  code: "S",  swar: "\u0938\u093e", name: "\u0924\u0940\u0935\u094d\u0930\u093e",        tone: "\u0938\u093e",              ratio: "1/1",     cents: "0.0" },
    { n: 2,  code: "r1", swar: "\u0930\u0947", name: "\u0915\u0941\u092e\u0941\u0926\u094d\u0935\u0924\u0940", tone: "\u0905\u0924\u093f \u0915\u094b\u092e\u0932 \u0930\u0947", ratio: "256/243", cents: "90.2" },
    { n: 3,  code: "r2", swar: "\u0930\u0947", name: "\u092e\u0928\u094d\u0926\u093e",          tone: "\u0915\u094b\u092e\u0932 \u0930\u0947",     ratio: "16/15",   cents: "111.7" },
    { n: 4,  code: "R1", swar: "\u0930\u0947", name: "\u091b\u0928\u094d\u0926\u094b\u0935\u0924\u0940", tone: "\u0936\u0941\u0926\u094d\u0927 \u0930\u0947", ratio: "10/9",    cents: "182.4" },
    { n: 5,  code: "R2", swar: "\u0930\u0947", name: "\u0926\u092f\u093e\u0935\u0924\u0940",      tone: "\u0924\u0940\u0935\u094d\u0930 \u0936\u0941\u0926\u094d\u0927 \u0930\u0947", ratio: "9/8", cents: "203.9" },
    { n: 6,  code: "g1", swar: "\u0917",  name: "\u0930\u091e\u094d\u091c\u0928\u0940",        tone: "\u0905\u0924\u093f \u0915\u094b\u092e\u0932 \u0917", ratio: "32/27",   cents: "294.1" },
    { n: 7,  code: "g2", swar: "\u0917",  name: "\u0930\u0915\u094d\u0924\u093f\u0915\u093e",        tone: "\u0915\u094b\u092e\u0932 \u0917",       ratio: "6/5",     cents: "315.6" },
    { n: 8,  code: "G1", swar: "\u0917",  name: "\u0930\u094c\u0926\u094d\u0930\u0940",        tone: "\u0936\u0941\u0926\u094d\u0927 \u0917",   ratio: "5/4",     cents: "386.3" },
    { n: 9,  code: "G2", swar: "\u0917",  name: "\u0915\u094d\u0930\u094b\u0927\u093e",        tone: "\u0924\u0940\u0935\u094d\u0930 \u0936\u0941\u0926\u094d\u0927 \u0917", ratio: "81/64", cents: "407.8" },
    { n: 10, code: "M1", swar: "\u092e",  name: "\u0935\u091c\u094d\u0930\u093f\u0915\u093e",        tone: "\u0936\u0941\u0926\u094d\u0927 \u092e",   ratio: "4/3",     cents: "498.0" },
    { n: 11, code: "M2", swar: "\u092e",  name: "\u092a\u094d\u0930\u0938\u093e\u0930\u093f\u0923\u0940",    tone: "\u090f\u0915 \u0936\u094d\u0930\u0941\u0924\u093f \u092e", ratio: "27/20", cents: "519.6" },
    { n: 12, code: "m1", swar: "\u092e\u093c", name: "\u092a\u094d\u0930\u0940\u0924\u093f",          tone: "\u0924\u0940\u0935\u094d\u0930 \u092e",   ratio: "45/32",   cents: "590.2" },
    { n: 13, code: "m2", swar: "\u092e\u093c", name: "\u092e\u093e\u0930\u094d\u091c\u0928\u0940",        tone: "\u0924\u0940\u0935\u094d\u0930\u0924\u092e \u092e", ratio: "729/512", cents: "611.7" },
    { n: 14, code: "P",  swar: "\u092a",  name: "\u0915\u094d\u0937\u093f\u0924\u093f",        tone: "\u092a",              ratio: "3/2",     cents: "702.0" },
    { n: 15, code: "d1", swar: "\u0927",  name: "\u0930\u0915\u094d\u0924\u093e",          tone: "\u0905\u0924\u093f \u0915\u094b\u092e\u0932 \u0927", ratio: "128/81", cents: "792.2" },
    { n: 16, code: "d2", swar: "\u0927",  name: "\u0938\u0928\u094d\u0926\u0940\u092a\u0928\u0940",      tone: "\u0915\u094b\u092e\u0932 \u0927",     ratio: "8/5",     cents: "813.7" },
    { n: 17, code: "D1", swar: "\u0927",  name: "\u0906\u0932\u093e\u092a\u093f\u0928\u0940",      tone: "\u0936\u0941\u0926\u094d\u0927 \u0927",   ratio: "5/3",     cents: "884.4" },
    { n: 18, code: "D2", swar: "\u0927",  name: "\u092e\u0926\u0928\u094d\u0924\u0940",        tone: "\u0924\u0940\u0935\u094d\u0930 \u0936\u0941\u0926\u094d\u0927 \u0927", ratio: "27/16", cents: "905.9" },
    { n: 19, code: "n1", swar: "\u0928\u093f", name: "\u0930\u094b\u0939\u093f\u0923\u0940",        tone: "\u0905\u0924\u093f \u0915\u094b\u092e\u0932 \u0928\u093f", ratio: "16/9", cents: "996.1" },
    { n: 20, code: "n2", swar: "\u0928\u093f", name: "\u0930\u092e\u094d\u092f\u093e",          tone: "\u0915\u094b\u092e\u0932 \u0928\u093f",     ratio: "9/5",     cents: "1017.6" },
    { n: 21, code: "N1", swar: "\u0928\u093f", name: "\u0909\u0917\u094d\u0930\u093e",          tone: "\u0936\u0941\u0926\u094d\u0927 \u0928\u093f", ratio: "15/8",    cents: "1088.3" },
    { n: 22, code: "N2", swar: "\u0928\u093f", name: "\u0915\u094d\u0937\u094b\u092d\u093f\u0928\u0940",      tone: "\u0924\u0940\u0935\u094d\u0930 \u0936\u0941\u0926\u094d\u0927 \u0928\u093f", ratio: "243/128", cents: "1109.8" }
  ];
  var SHR_SA = [ { hz: 146.83, t: "D3" }, { hz: 196.00, t: "G3" }, { hz: 220.00, t: "A3" }, { hz: 261.63, t: "C4" } ];
  var shrCtx = null, shrOsc = null, shrBtnEl = null;

  function shrStop() {
    if (shrOsc) { try { shrOsc.stop(); } catch (e) {} shrOsc = null; }
    if (shrBtnEl) { shrBtnEl.classList.remove("on"); shrBtnEl.innerHTML = ico("play"); shrBtnEl = null; }
  }
  function shrPlay(hz, btn) {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!shrCtx) shrCtx = new Ctx();
      if (shrCtx.state === "suspended") shrCtx.resume();
      shrStop();
      var o = shrCtx.createOscillator(), g = shrCtx.createGain();
      o.type = "triangle"; o.frequency.value = hz;
      var t = shrCtx.currentTime;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.17, t + 0.04);
      g.gain.setValueAtTime(0.17, t + 1.05);
      g.gain.linearRampToValueAtTime(0, t + 1.4);
      o.connect(g); g.connect(shrCtx.destination);
      o.start(t); o.stop(t + 1.45);
      shrOsc = o; shrBtnEl = btn;
      if (btn) { btn.classList.add("on"); btn.innerHTML = ico("pause"); }
      o.onended = function () { if (btn) { btn.classList.remove("on"); btn.innerHTML = ico("play"); } };
    } catch (e) {}
  }
  function shrutiFrac(ratio) {
    var p = ratio.split("/");
    return (+p[0]) / (+p[1] || 1);
  }

  function mountShruti(box) {
    var sel = "", rows = SHRUTIS.map(function (s2) {
      return '<div class="shr-row" data-hz="' + (shrutiFrac(s2.ratio)).toFixed(6) + '">' +
        '<span class="shr-n">' + s2.n + "</span>" +
        '<span class="shr-code">' + esc(s2.code) + "</span>" +
        '<span class="shr-swar">' + esc(s2.swar) + "</span>" +
        '<span class="shr-name">' + esc(s2.name) + "</span>" +
        '<span class="shr-tone">' + esc(s2.tone) + "</span>" +
        '<span class="shr-ratio">' + esc(s2.ratio) + "</span>" +
        '<span class="shr-cents">' + esc(s2.cents) + "</span>" +
        '<button class="shr-play" type="button" aria-label="hear it">\u25b6</button>' +
      "</div>";
    }).join("");
    sel = SHR_SA.map(function (x, i) {
      return '<option value="' + x.hz + '"' + (i === 2 ? " selected" : "") + ">Sa = " + x.t + " (" + x.hz + " Hz)</option>";
    }).join("");
    box.innerHTML =
      '<div class="shr-head">\u0936\u094d\u0930\u0941\u0924\u093f \u2014 22 microtones in one saptak</div>' +
      '<div class="shr-intro">A shruti is the smallest pitch step the ear can tell apart. Sa and Pa are <b>achal</b> (fixed) \u2014 one seat each. ' +
      'Re, Ga, Ma, Dha and Ni each take <b>four</b> seats: two flavours (komal and shuddha) and, within each, a lower and a higher one. ' +
      '2 + 5 \u00d7 4 = <b>22</b>. Every seat below can be heard against Sa.</div>' +
      '<div class="shr-bar"><label for="shrSa">Play against</label><select id="shrSa" class="v-sel">' + sel + "</select>" +
        '<button class="shr-stop" id="shrStop" type="button">Stop</button></div>' +
      '<div class="shr-list">' +
        '<div class="shr-row shr-hrow"><span class="shr-n">#</span><span class="shr-code">code</span><span class="shr-swar"></span>' +
        '<span class="shr-name">name</span><span class="shr-tone">swar</span><span class="shr-ratio">ratio</span>' +
        '<span class="shr-cents">cents</span><span class="shr-play"></span></div>' + rows +
      "</div>" +
      '<div class="shr-note">Ratios and cents are one widely cited listing; the traditional names and the exact fractions differ between texts, ' +
      'so treat this as a map to listen against rather than the last word. Sa = ' +
      '<span id="shrSaNow">A3</span>.</div>';

    function saHz() { var e = box.querySelector("#shrSa"); return e ? +e.value : 220; }
    function saName() { var e = box.querySelector("#shrSa"); return e && e.selectedOptions[0] ? e.selectedOptions[0].textContent : ""; }
    function updSa() { var e = box.querySelector("#shrSaNow"); if (e) e.textContent = saName().replace(/^Sa = /, ""); }
    var se = box.querySelector("#shrSa");
    if (se) se.onchange = function () { updSa(); shrStop(); };
    updSa();
    var st = box.querySelector("#shrStop");
    if (st) st.onclick = function () { shrStop(); };
    Array.prototype.forEach.call(box.querySelectorAll(".shr-row[data-hz]"), function (r) {
      var b = r.querySelector(".shr-play");
      b.onclick = function () {
        if (b.classList.contains("on")) { shrStop(); return; }
        shrPlay(saHz() * (+r.dataset.hz), b);
      };
    });
  }

  /* ---------- the bandish swimlane ---------- */
  function vibhagStart(vb, i) {
    var acc = 0;
    for (var k = 0; k < vb.length; k++) { if (acc === i && k > 0) return true; acc += vb[k]; }
    return false;
  }
  /* ---------- तान: one grid, a row for each tana ----------
     The tanas share a taal and a matra count, so they read as one grid: only the first
     carries the heading, the taal marks and the matra numbers, and the rest stack under it.
     Each row still belongs to its own line, so its play button and its ✎ work as usual. */
  function tanaParts(l) {
    if (state.raagSect !== "tana") return [];
    var parts = [];
    (l.lines || []).forEach(function (ln, i) {
      if (/^\s*tana\s*\d+/i.test(ln.label || "") && ln.bandish) parts.push(i);
    });
    return parts.length > 1 ? parts : [];
  }
  function tanaRowOf(l, li) {
    var parts = tanaParts(l);
    if (!parts.length) return null;
    var at = parts.indexOf(li);
    return at < 0 ? null : at;      // 0 is the first, which carries the furniture
  }

  function bandishView(l, li, line) {
    var b = line.bandish, N = b.matras || 16, vb = b.vibhag || [4, 4, 4, 4];
    var rows = bandishRows(l, li);
    var tRow = tanaRowOf(l, li), tN = tanaParts(l).length;
    var wrap = document.createElement("div");
    wrap.style.border = "0"; wrap.style.background = "transparent";
    wrap.style.borderRadius = "0"; wrap.style.padding = "0"; wrap.style.margin = "0";
    wrap.style.boxShadow = "none";
    wrap.className = "bnd bnd-flat" + (tRow !== null
      ? " merged" + (tRow === 0 ? " first" : "") + (tRow === tN - 1 ? " last" : "")
      : "");
    var trow = tRow;                              // null unless this is a tana in a merged grid
    var tFirst = (trow === null || trow === 0);   // the first carries the grid's furniture
    var head = document.createElement("div"); head.className = "bnd-head";
    head.innerHTML = '<b>' + esc(b.taal || "") + '</b><span>' + N + ' \u092e\u093e\u0924\u094d\u0930\u093e</span>';
    /* no grid pencil: the cells are editable whenever editing is on */
    /* EVERY row gets its own transport, the way a मुक्त आलाप line does. A merged तान
       grid used to share one set for all fifteen rows, so -5 and +5 moved a player that
       had nothing to do with the row you were looking at. */
    if (line && line.bandish && l.group !== "\u0915\u0902\u0920\u0938\u094d\u0925") {
      var bctl = document.createElement("div");
      bctl.className = "ln-ctl bnd-ctl";
      /* THE TIME IS NOT BUILT HERE. It belongs to the transport block in the card header
         (TRANSPORT.block) - the same place every other page shows it. The grid keeps only the
         clock and the stop, and only while editing. */
      var _bc = copyChip(lineKeyFor(l, li)); if (_bc) bctl.appendChild(_bc);
      /* THE CARD'S HEADER CARRIES THE TRANSPORT; THIS ROW CARRIES ONLY THE CLOCK AND THE STOP.
         Rewind, play and forward here were a second transport, styled differently from the one
         on मुक्त आलाप, and inside a line card they showed twice over. */
      /* ONLY THE CLOCK AND THE STOP LIVE ON THE GRID. Rewind, play and forward are in the card's
         header, the same control मुक्त आलाप and लयकारी use; a second set here made the तान page
         look like a different app. */
      /* The clock that sets an offset. It lives in the line's own control column, which a
         bandish no longer draws - so until now there was no way at all to set an offset on a
         bandish page, and none were ever saved. It belongs here, with the other four. */
      if (state.canEdit && !state.video) {   /* editing on, and a page that can be timed */
        var bm = document.createElement("button");
        bm.className = "ln-btn mark"; bm.type = "button"; bm.innerHTML = ico("clock");
        bm.title = (trow !== null ? "Set this row's start at the current position" : "Set this part's start at the current position");
        bm.onclick = function () { TIMING.start(li); };
        bctl.appendChild(bm);
        /* and where that row or part ENDS - a clock with no stop leaves the end to be
           guessed from whatever comes next */
        var bstp = document.createElement("button");
        bstp.className = "ln-btn mark stopmark"; bstp.type = "button"; bstp.innerHTML = ico("stop");
        bstp.title = (trow !== null ? "Set where this row ends, at the current position" : "Set where this part ends, at the current position");
        bstp.onclick = function () { TIMING.end(li); };
        bctl.appendChild(bstp);
      }
      /* THE ROW IS FOR EDITING ONLY. In view mode its only content was the line's saved time -
         so the FIRST card, the one with an offset, drew a rule across itself while the rest
         stayed clean. There is nothing to press here in view mode, so nothing is drawn. */
      if (state.canEdit && bctl.children.length) {
        bctl.style.border = "0"; bctl.style.background = "transparent";
        bctl.style.boxShadow = "none";
        wrap.appendChild(bctl);
      }
    }

    /* nothing at the top of the grid draws a rule: the first two children are the heading and
       the marks row, and any line above them belongs to no one */
    try {
      var _kids = wrap.children;
      for (var _ci = 0; _ci < 2 && _ci < _kids.length; _ci++) _kids[_ci].style.borderTop = "0";
    } catch (e0) {}

    /* EVERY ROW CARRIES ITS OWN HEADING. It used to be drawn only for the first row of a merged
       grid - right when fifteen rows shared one box, wrong now that each row is its own card:
       Tana 2, Tana 3 and the rest were left with bols and no grid under them. */
    /* THE GRID DOES NOT REPEAT ITS TAAL. It used to print "तीन ताल 16 मात्रा" at the top of the
       grid, and the card's header now says the same thing - so on every page that draws cards
       this line was the same information twice, one under the other. */

    function lane(cls) {
      var el = document.createElement("div"); el.className = "bnd-lane " + cls;
      for (var i = 0; i < N; i++) {
        var c = document.createElement("span");
        c.className = "bnd-cell" + (vibhagStart(vb, i) ? " bnd-vs" : "");
        el.appendChild(c);
      }
      return el;
    }
    /* how many matras does the group written in this cell take?  { ... }2 says two. */
    function spanOf(a, b) {
      /* two ways to say it: {re ma pa dha}2 after the brace, or {2.re.ma.pa.dha} up front */
      function one(t) {
        t = String(t == null ? "" : t);
        var lead = /^\s*\{\s*(\d+)\s*[.\s]/.exec(t);
        if (lead) return +lead[1];
        var tail = /\}\s*[x\u00d7]?\s*(\d+)/.exec(t);
        return tail ? +tail[1] : 1;
      }
      return Math.max(1, Math.min(8, Math.max(one(a), one(b))));
    }
    /* {रे म प ध म प ध}2 — the group's swar are shared out over the matras it claims,
       so the matra line falls inside the group instead of the whole thing sitting in one. */
    function splitInto(text, span) {
      if (span < 2) return null;
      var raw = String(text == null ? "" : text);
      var m = /^\s*\{([^}]*)\}\s*[x\u00d7]?\s*\d*\s*([\s\S]*)$/.exec(raw);
      var body = (m ? m[1] : raw).trim();
      var tail = m ? (m[2] || "").trim() : "";
      /* a leading count inside the braces: {2.re.ma.pa.dha} */
      var lead2 = /^(\d+)\s*[.\s]/.exec(body);
      if (lead2) body = body.replace(/^\d+\s*[.\s]/, "").trim();
      /* Written with spaces (re ma pa dha) the words are already separated. Written as one
         run (remapadhamapadha) they are not, so divide it by swar instead — after turning
         the English letters into Devanagari, which is what splits it into single notes. */
      var toks, glue;
      if (/[.\s]/.test(body)) {
        toks = body.split(/[.\s]+/).filter(Boolean); glue = " ";
      } else {
        var dev = devSwar(body);
        var found = dev.match(/[~^_+]*[\u0938\u0930\u0917\u092e\u092a\u0927\u0928][\u093e-\u094d\u0901\u0902\u093c]*/g);
        toks = (found && found.length > 1) ? found : [body];
        glue = "";
      }
      if (!toks.length) return null;
      var parts = [], base = Math.floor(toks.length / span), rem = toks.length % span, at = 0;
      for (var i = 0; i < span; i++) {
        var take = base + (i < rem ? 1 : 0);
        if (at >= toks.length) take = 0;
        parts.push(toks.slice(at, at + take).join(glue));
        at += take;
      }
      /* anything written after the group is not part of it — it gets its own matra */
      return { parts: parts, tail: tail };
    }
    if (line.review) {
      var rv = document.createElement("div"); rv.className = "bnd-review";
      rv.innerHTML = '<b>\u26a0 Check this one</b> \u2014 ' +
        esc(line.reviewText || 'I read it from a small photo and could not be sure of every swar. Tap Edit notation above and correct any note.') +
        ' <b>\u270e Edit notation</b>';
      wrap.appendChild(rv);
    }
    /* the taal marks sit above the numbers: × sam, ० khali, the taali numbers for the rest */
    var tmarks = taalMarksFor(b.taal);
    if (tmarks) {
      var mkLane = lane("bnd-marks");
      /* where each vibhag begins — the first is matra 1, then every vb[i] later */
      var starts = [], acc = 0;
      for (var z = 0; z < vb.length; z++) { starts.push(acc); acc += vb[z]; }
      for (var vi2 = 0; vi2 < starts.length; vi2++) {
        var at = starts[vi2];
        if (at < 0 || at >= N) continue;
        var m = tmarks[vi2] || "";
        mkLane.children[at].textContent = m;
        if (m) mkLane.children[at].setAttribute("data-mark",
          m === "\u00d7" ? "\u0938\u092e" : (m === "\u0966" ? "\u0916\u093e\u0932\u0940" : "\u0924\u093e\u0932\u0940"));
      }
      var mkRow = document.createElement("div"); mkRow.className = "bnd-row hd";
      mkRow.appendChild(laneGap()); mkRow.appendChild(mkLane); mkRow.appendChild(laneGap());
      wrap.appendChild(mkRow);
    }
    function laneLabel(txt) {
      var el = document.createElement("span");
      el.className = "bnd-lab"; el.textContent = txt;
      return el;
    }
    function laneGap() {
      var el = document.createElement("span");
      el.className = "bnd-lab bnd-lab-gap";
      return el;
    }
    /* the matra numbers belong to the grid, and every card now carries a grid of its own */
    {
      var nums = lane("bnd-nums");
      for (var i = 0; i < N; i++) nums.children[i].textContent = String(i + 1);
      var numsRow = document.createElement("div"); numsRow.className = "bnd-row hd";
      numsRow.appendChild(laneGap()); numsRow.appendChild(nums); numsRow.appendChild(laneGap());
      wrap.appendChild(numsRow);
    }

    /* Both lanes are written in the same notation, so both are drawn the same way:
       a murki in the lyric lane draws its curve just as it does in the swar lane. */
    function fillCell(cell, text) {
      var mk = null, _n = 0;    // where this swar sits, so the colours can alternate
      tokenize(text || "").forEach(function (tk) {
        if (tk.mkOpen || tk.mdOpen) { mk = document.createElement("span"); mk.className = (tk.mdOpen ? "md-grp" : "mk-grp"); mk.setAttribute("data-mark", tk.mdOpen ? "\u092e\u0940\u0902\u0921" : "\u092e\u0941\u0930\u094d\u0915\u0940"); cell.appendChild(mk); }
        if (tk.sep) {
          if ((tk.mkClose || tk.mdClose) && mk) mk = null;
          (mk || cell).appendChild(sepEl(tk.t));
        } else if (tk.t) {
          (mk || cell).appendChild(swarEl(tk, 0, _n++));
          if ((tk.mkClose || tk.mdClose) && mk) mk = null;
        } else if ((tk.mkClose || tk.mdClose) && mk) { mk = null; }
      });
    }
    rows.forEach(function (r, ri) {
      var rw = document.createElement("div");
      var fresh = state.flashRow && state.flashRow.li === li && state.flashRow.ri === ri;
      rw.className = "bnd-row" + (fresh ? " bnd-fresh" : "");
      if (fresh) {
        state.flashRow = null;
        setTimeout(function () { try { rw.classList.remove("bnd-fresh"); } catch (e) {} }, 2000);
      }
      var sl = lane("bnd-swar"), ll = lane("bnd-lyr");
      /* each lane keeps its own record, so a count on one line never skips the other's note */
      var usedSw = [], usedLy = [];
      for (var i = 0; i < N; i++) {
        if (usedSw[i] && usedLy[i]) continue;
        var swTxt = r.swar[i], lyTxt = (r.lyric || [])[i];
        /* The count drives both lanes: write {sa re ga ma pa}2 on the swar line and the
           words spread over the same two matras, and the other way round. */
        /* which line actually carries the group? only that line draws the murki curve —
           the other line still shares out its words over the same matras, but silently */
        var swDecl = spanOf(swTxt, null) > 1, lyDecl = spanOf(null, lyTxt) > 1;
        var span = Math.max(swDecl ? spanOf(swTxt, null) : 1, lyDecl ? spanOf(null, lyTxt) : 1);
        var swR = splitInto(swTxt, span);
        var lyR = splitInto(lyTxt, span);
        if (swR || lyR) {
          for (var k = 0; k < span && i + k < N; k++) {
            /* A lane only takes a covered matra if it has something to put there, or the
               matra is empty. So a count on one line never eats the other line's notes. */
            var swPart = swR ? (swR.parts[k] || "") : null;
            var lyPart = lyR ? (lyR.parts[k] || "") : null;
            var swTake = swR && (swPart || !String(r.swar[i + k] || "").trim());
            var lyTake = lyR && (lyPart || !String((r.lyric || [])[i + k] || "").trim());
            var cls = " mk-span" + (k === 0 ? " mk-s" : "") + (k === span - 1 ? " mk-e" : "");
            if (swTake) {
              fillCell(sl.children[i + k], swPart); usedSw[i + k] = 1;
              if (swDecl) sl.children[i + k].className += cls;
            }
            if (lyTake) {
              fillCell(ll.children[i + k], lyPart); usedLy[i + k] = 1;
              if (lyDecl) ll.children[i + k].className += cls;
            }
          }
          /* a swar written after the group is its own matra, and stays out of the curve */
          var after = i + span;
          if (after < N) {
            if (swR && swR.tail && !usedSw[after] && !String(r.swar[after] || "").trim()) {
              fillCell(sl.children[after], swR.tail); usedSw[after] = 1;
            } else if (lyR && lyR.tail && !usedLy[after] && !String((r.lyric || [])[after] || "").trim()) {
              fillCell(ll.children[after], lyR.tail); usedLy[after] = 1;
            }
          }
          continue;
        }
        if (!usedSw[i]) fillCell(sl.children[i], swTxt);
        if (!usedLy[i]) fillCell(ll.children[i], lyTxt);   // a tana grid has no lyric lane
      }
      /* every row has the same shape — a label column, the lane, and a matching gap —
         so the marks, the matra numbers and both lanes all start at the same place */
      var lab = laneLabel(trow !== null ? String(trow + 1) + "." : "\u0938\u094d\u0935\u0930");
      /* A kanth song is sung row by row, so every row carries its own -5 / +5 / play / clock.
         They sit on a strip of their own above the row, because the label column is too narrow
         to hold four buttons. A bandish part keeps one set for the whole part. */
      var rctl = null;
      if (l.group === "\u0915\u0902\u0920\u0938\u094d\u0925") {
        /* THE ONE TRANSPORT, per row: the row's own offset decides. No offset and not editing ->
           nothing is drawn at all. The clock and the stop stay, because that is how a row is timed. */
        var rtr = TRANSPORT.block(l, li, ri);
        if (rtr || (state.canEdit && !state.video)) {
          rctl = document.createElement("div");
          rctl.className = "row-ctl";
          /* THE SAME TWO SIDES AS EVERY OTHER PAGE (v8.151.46): the clock and the stop on the
             LEFT, where a line's sit, and the transport - rewind, play, forward and the time -
             on the RIGHT. They were all one right-aligned strip with the transport first, so
             the कंठस्थ page read as a different app from the rest. */
          if (state.canEdit && !state.video) {
            var rmk = document.createElement("button");
            rmk.className = "ln-btn mark"; rmk.type = "button"; rmk.innerHTML = ico("clock");
            rmk.title = "Set this row's start at the current position";
            rmk.onclick = function () { TIMING.start(li, ri); };
            rctl.appendChild(rmk);
            var rstp = document.createElement("button");
            rstp.className = "ln-btn mark stopmark"; rstp.type = "button"; rstp.innerHTML = ico("stop");
            rstp.title = "Set where this row ends, at the current position";
            rstp.onclick = function () { TIMING.end(li, ri); };
            rctl.appendChild(rstp);
          }
          if (rtr) {
            var _rc = copyChip(rowKey(li, ri)); if (_rc) rctl.appendChild(_rc);
            rctl.appendChild(rtr);
          }
        }
      }
      if (editingNow() && tFirst) {
        /* in edit mode every row can be removed — this takes out that one row only */
        var del = document.createElement("button");
        del.type = "button"; del.className = "bnd-del"; del.innerHTML = ico("close");
        del.title = "Remove this line";
        del.onclick = function () {
          removeGridRow(l, li, ri);
          applyAdds(); renderList(); renderStage(l);
        };
        lab.appendChild(del);
      }
      rw.appendChild(lab);
      rw.appendChild(sl);
      rw.appendChild(laneGap());
      var lw = document.createElement("div"); lw.className = "bnd-lyrwrap";
      lw.appendChild(laneLabel("\u092c\u094b\u0932"));
      lw.appendChild(ll);
      lw.appendChild(laneGap());
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "bnd-arcs");
      svg.setAttribute("viewBox", "0 0 " + (N * 10) + " 10");
      svg.setAttribute("preserveAspectRatio", "none");
      (r.arc || []).forEach(function (a) {
        var x1 = a[0] * 10 + 2.5, x2 = (a[1] + 1) * 10 - 2.5;
        var pa = document.createElementNS("http://www.w3.org/2000/svg", "path");
        pa.setAttribute("d", "M" + x1 + " 1.4 Q " + ((x1 + x2) / 2) + " 8.4 " + x2 + " 1.4");
        pa.setAttribute("fill", "none");
        svg.appendChild(pa);
      });
      lw.appendChild(svg);
      if (trow === null || (r.arc || []).length) rw.appendChild(lw);   // no बोल line on a tana
      if (rctl) wrap.appendChild(rctl);
      wrap.appendChild(rw);
    });
    return wrap;
  }

  /* ---------- the editors ---------- */
  // the swar pad. Typing Devanagari means switching keyboards, so the notes
  // are one tap each. Whatever box you last touched is where they land.
  var lastTa = null;
  /* ==========================================================================
     WHAT YOU HAVE TYPED BUT NOT SAVED
  
     The fields are rebuilt from the saved text on every re-render, so anything typed and
     not saved vanished the moment the page redrew. A draft is kept per field as you type,
     the field is rebuilt from the draft rather than from the saved text, and the draft is
     dropped only when Save or Reset is pressed. The Save button turns gold while its field
     differs from what is stored, so the page shows which lines have been changed.
     ========================================================================== */
  var DRAFTS = {};
  function draftKey(l, li, lane) { return l.id + "|" + editKeyFor(l, li) + (lane ? "|" + lane : ""); }
  function draftSet(k, v) { DRAFTS[k] = v; }
  function draftGet(k) { return Object.prototype.hasOwnProperty.call(DRAFTS, k) ? DRAFTS[k] : null; }
  function draftClear(k) { delete DRAFTS[k]; }
  function unsavedCount() { return Object.keys(DRAFTS).length; }
  /* The field itself carries the mark. There are no Save buttons any more - leaving edit
     mode saves the page - so "this has text that is not saved yet" has to live on the
     textarea, or closing edit would have nothing to find. */
  function markDirty(ta) { if (ta) ta.classList.add("dirty"); }
  function clearDirty(ta) { if (ta) ta.classList.remove("dirty"); }
  
  var lastTa = null;
  function trackTa(ta) {
    ta.addEventListener("focus", function () { lastTa = ta; });
    if (!lastTa) lastTa = ta;
    if (ta.getAttribute("data-dkey")) {
      ta.addEventListener("input", function () {
        draftSet(ta.getAttribute("data-dkey"), ta.value);
        markDirty(ta);
      });
    }
  }
  var SWAR_PAD = [
    ["\u0938\u093e", "\u0938\u093e"], ["\u0930\u0947", "\u0930\u0947"], ["\u0917", "\u0917"],
    ["\u092e", "\u092e"], ["\u092a", "\u092a"], ["\u0927", "\u0927"], ["\u0928\u0940", "\u0928\u0940"],   // nishad, written deergh
    ["^", "^"], ["_", "_"], ["|", "|"], ["\u2013", "-"]
  ];

  // how to write each mark, since there are no buttons for them any more
  /* The notation rules, shown rather than described: for every rule the box on the
     left is exactly what you type, and the box on the right is what comes out. */
  function swarRun(text) {                 // draw a fragment the same way the notation does
    var box = document.createElement("span");
    box.className = "ed-syn-out";
    var mk = null;
    tokenize(text).forEach(function (tk) {
      if (tk.mkOpen || tk.mdOpen) { mk = document.createElement("span"); mk.className = (tk.mdOpen ? "md-grp" : "mk-grp"); mk.setAttribute("data-mark", tk.mdOpen ? "\u092e\u0940\u0902\u0921" : "\u092e\u0941\u0930\u094d\u0915\u0940"); box.appendChild(mk); }
      if (tk.sep) { (mk || box).appendChild(sepEl(tk.t)); if ((tk.mkClose || tk.mdClose) && mk) mk = null; }
      else if (tk.t) { (mk || box).appendChild(swarEl(tk, 0, 0)); if ((tk.mkClose || tk.mdClose) && mk) mk = null; }
      else if ((tk.mkClose || tk.mdClose) && mk) { mk = null; }
    });
    return box;
  }
  var SYNTAX = [
    ["सा रे ग म प ध नी", "शुद्ध स्वर", "the seven plain notes", "Start here. English words work too, not just swar: mahaadev gives महादेव, alankar gives अलंकार."],
    ["~रे", "कोमल", "flat — a line under the swar", "For the soft form of a swar. रे, ग, ध and नी each have one."],
    ["+म", "तीव्र", "sharp — a line above the swar", "Only म has a tivra form. Use it wherever the raag asks."],
    ["^सा", "तार सप्तक", "higher octave — a dot above", "For a swar in the upper octave."],
    ["_सा", "मंद्र सप्तक", "lower octave — a dot below", "For a swar in the lower octave."],
    ["^^सा", "अति तार", "two octaves up — two dots above", "Two octaves up — uncommon, but written this way."],
    ["__सा", "अति मंद्र", "two octaves down — two dots below", "Two octaves down."],
    ["<सा रे>", "मींड", "a glide from one swar to the next", "When you slide between two swar instead of singing them separately."],
    ["सा(रे)", "कण ऊपर", "a small grace note above", "Write the brackets AFTER the swar and the small note is drawn above it. Swar(रे) — the grace comes from above."],
    ["(रे)सा", "कण नीचे", "a small grace note below", "Write the brackets BEFORE the swar and the small note is drawn under it. (रे)सा — the grace comes from below. Where the brackets sit is the whole notation."],
    ["{सा रे ग}", "मुर्की", "a quick turn — curve under the group", "For a quick turn through two or three swar inside one matra."],
    ["{सा रे}2", "समूह", "spread over several matras", "When a group will not fit in one matra. The number is how many; }3, }4 also work."],
    ["!सा", "खटका", "a sharp flick on one swar", "To accent a swar inside a fast phrase. Its name shows above the swar."],
    ["%सा", "ज़मज़मा", "a quick trembling cluster", "Busier than a murki — a quick shake on one swar. Name above the swar."],
    ["@सा", "आंदोलन", "a slow, wide swing on one swar", "For a calm, singing movement. Name above the swar."],
    ["&सा", "गमक", "a strong shake on a held swar", "Heavier and slower than आंदोलन. Name above the swar."],
    ["रे[2]", "श्रुति", "which of the 22 microtones", "Write it straight after a swar, so it shows on that swar. On its own there is nothing to sit on."],
    ["गरे", "एक मात्रा", "two swar on one matra — no space", "When two swar share one matra, write them with no space between."],
    ["|", "विभाग", "the bar that divides the beat", "The bar between vibhags."],
    ["-", "खाली मात्रा", "an empty matra — stays blank", "Leaves the matra empty; a lone - disappears."],
    ["--", "विश्राम", "a rest you want to see", "When you want a dash to show."],
    ["s", "अवग्रह", "a swallowed अ — ऽ", "For a swallowed अ. A lone s becomes ऽ."]
  ];
  /* the table of marks, drawn with live examples — used by the Help panel */
  function syntaxTable() {
    var tbl = document.createElement("div"); tbl.className = "ed-syn";
    var hr = document.createElement("div"); hr.className = "ed-syn-row ed-syn-head";
    hr.innerHTML = "<span>you type</span><span>you get</span><span>what it is called</span><span>when to use it</span>";
    tbl.appendChild(hr);
    SYNTAX.forEach(function (r) {
      var row = document.createElement("div"); row.className = "ed-syn-row";
      var a = document.createElement("code"); a.className = "ed-syn-in"; a.textContent = r[0];
      var b = swarRun(r[0]);
      var c = document.createElement("span"); c.className = "ed-syn-say";
      var nm = document.createElement("b"); nm.className = "ed-syn-name"; nm.textContent = r[1];
      c.appendChild(nm);
      if (r[2]) row.title = r[2];          // the short gloss shows on hover
      var d = document.createElement("span"); d.className = "ed-syn-when";
      d.textContent = r[3] || "";
      row.appendChild(a); row.appendChild(b); row.appendChild(c); row.appendChild(d);
      tbl.appendChild(row);
    });
    return tbl;
  }
  /* Each guide is a folded line: you see what it is about, and open it only if you want it.
     That way the whole of Help fits on one screen. */
  /* The rules of each page, so a new raag can be built the same way without asking. */
  function helpPageRules() {
    return [
      ["आरोह · अवरोह · पकड़", "Three lines - Aaroh, Avroh, Pakad - each with its own four buttons and offset. Video plays in both modes; audio only while editing."],
      ["मुक्त आलाप", "Numbered lines. 'Mukt Aalap' is not repeated on every line - just the number and the swars. Each line has its own four buttons and offset. A page may use more than one recording."],
      ["लयकारी", "Two groups, स्थाई and अंतरा, both closed at first. Plain text lines, each with its own four buttons and offset."],
      ["तान", "ONE grid for the page. Each तान is a row, with its number, play button and sun on that row. No lyric lane."],
      ["बंदिश index", "A list only - the bandish names, renaming, and Add a bandish, all while editing. No player."],
      ["बंदिश page", "Heading reads 'Raag <raag>: <name>'. Two collapsibles, स्थाई and अंतरा, both closed. Each holds one row of four buttons with its offset, then the taal heading, then the grid."],
      ["Which recording a line uses", "Decided by the range in the recording's own name - 'मुक्त आलाप 1-10' holds 1 to 10, '... 11-14' holds 11 to 14. Times on the wrong recording are moved to the right one whenever the app opens."],
      ["दुर्गा is final", "दुर्गा's pages, notation and offsets are finished and are not changed. Only तान and लयकारी will be added, when Atharva's guru teaches them."]
    ];
  }
  function helpSection(title, body) {
    var d = document.createElement("details"); d.className = "hp-sec";
    var t = document.createElement("summary"); t.className = "hp-t"; t.textContent = title;
    var p = document.createElement("div"); p.className = "hp-b"; p.innerHTML = body;
    d.appendChild(t); d.appendChild(p);
    return d;
  }
  function renderHelp() {
    var box = $("#skHelpBox");
    if (!box) return;
    box.innerHTML = "";
    var hint = document.createElement("div"); hint.className = "hp-hint";
    hint.textContent = "Tap any line to open it.";
    box.appendChild(hint);
    box.appendChild(helpSection("Write in English letters",
      "Type in English and it comes out in Devanagari \u2014 <code>sa re ga ma pa dha ni</code> gives \u0938\u093e \u0930\u0947 \u0917 \u092e \u092a \u0927 \u0928\u0940, " +
      "and whole words work too: <code>mahaadev</code> gives \u092e\u0939\u093e\u0926\u0947\u0935. " +
      "A lone <code>s</code> gives the avagraha \u093d. Anything already in Devanagari is left as it is."));
    var marks = document.createElement("details"); marks.className = "hp-marks";
    var ms = document.createElement("summary"); ms.className = "hp-t hp-t-big";
    ms.textContent = "How to write each mark";
    marks.appendChild(ms);
    var mw = document.createElement("div"); mw.className = "hp-b";
    mw.appendChild(syntaxTable());
    marks.appendChild(mw);
    box.appendChild(marks);
    box.appendChild(helpSection("Finding your way",
      "The rail on the left lists everything; the tabs across the top pick a group. " +
      "Inside a raag each part \u2014 \u0906\u0930\u094b\u0939 \u00b7 \u0905\u0935\u0930\u094b\u0939 \u00b7 \u092a\u0915\u0921, \u092e\u0941\u0915\u094d\u0924 \u0906\u0932\u093e\u092a, \u0932\u092f\u0915\u093e\u0930\u0940, \u0924\u093e\u0928, \u092c\u0902\u0926\u093f\u0936 \u2014 is its own page. " +
      "Where a part has a heading with a \u25b8 beside it, tap to open it."));
    box.appendChild(helpSection("Writing notation",
      "Switch <b>Edit</b> on, at the top right of the page, and every field opens at once \u2014 there is " +
      "no second button to press. A sung line has one box for the swar; a bandish grid has two per row \u2014 " +
      "the swar and the song\u2019s letters. The Save button turns gold while its line holds something not yet saved."));
    box.appendChild(helpSection("\u0915\u0902\u0920\u0938\u094d\u0925 \u2014 songs learnt by ear",
      "Songs Atharv picks up himself, outside what his guru teaches, live in the \u0915\u0902\u0920\u0938\u094d\u0925 tab. " +
      "Press <b>Add a song</b> while editing, name it, then choose its <b>\u0924\u093e\u0932</b> above the grids \u2014 " +
      "the \u0938\u094d\u0925\u093e\u0908 and \u0905\u0902\u0924\u0930\u093e are built to that taal\u2019s matras, and you fill the swar and the words. " +
      "Video links and audio files go in the same panel as every other page."));
    box.appendChild(helpSection("Adding your own raag",
      "Turn on edit mode, then press <b>+ Add Raag</b> at the foot of the rail. " +
      "It makes a raag with all five parts, each blank and ready to fill. " +
      "On a raag you made, the \u270e beside the name renames it and the \u2715 removes it."));
    box.appendChild(helpSection("Playing a line",
      "\u25b6 beside a line plays just that line. In edit mode \u23f1 sets where the line starts. " +
      "If a line is timed against a different recording, a small chip says which one."));
    box.appendChild(helpSection("Two small things",
      "A single <code>-</code> is an empty matra and stays blank; write <code>--</code> if you want a dash to show."));
    box.appendChild(helpSection("The pages of a raag",
      "Every raag carries the same pages: <b>\u0906\u0930\u094b\u0939</b>, <b>\u0905\u0935\u0930\u094b\u0939</b> and <b>\u092a\u0915\u0921</b>; <b>\u092e\u0941\u0915\u094d\u0924 \u0906\u0932\u093e\u092a</b>; <b>\u0932\u092f\u0915\u093e\u0930\u0940</b> " +
      "(Sthayi Laikari 1\u201310 and Antara Laikari 1\u201310); <b>\u0924\u093e\u0928</b> (Tana 1\u201315); and <b>\u092c\u0902\u0926\u093f\u0936</b> " +
      "(Bandish (Sthayi) and Bandish (Antara)). \u0926\u0941\u0930\u094d\u0917\u093e and \u092d\u0940\u092e\u092a\u0932\u0938\u0940 follow \u092d\u0948\u0930\u0935\u0940\u2019s pattern, and their " +
      "\u0932\u092f\u0915\u093e\u0930\u0940 and \u0924\u093e\u0928 pages stay empty until your guru teaches them."));
    helpPageRules().forEach(function (r) { box.appendChild(helpSection(r[0], r[1])); });
    box.appendChild(helpSection("Files on a page",
      "Every page can carry its own list of files. In <b>edit mode</b> press <b>+ Add a file</b> and paste a " +
      "Google Drive link, then tick <b>show</b> beside it if it should appear in view mode. <b>\u2715</b> removes that file. " +
      "Untick a link to keep it but hide it. The links are kept on this device."));
    box.appendChild(helpSection("Resuming this project in a new chat",
      "Open <b>Settings</b> (\u2699) and expand <b>Project prompt</b>, then press <b>Copy prompt</b>. " +
      "Paste that as the first message in a new chat and whoever picks it up has the whole picture \u2014 " +
      "the files, the notation, the preferences and the way it is deployed.<br><br>" +
      "Use it when something breaks and you want it fixed, or when you want to add to the app in a fresh chat. " +
      "Copy it fresh each time, since it is updated whenever the app changes."));
  }

function notationEditor(l, li) {
    var d = document.createElement("div"); d.className = "ed";
    var ta = document.createElement("textarea");
    ta.className = "ed-ta"; ta.rows = 2;
    var dk = draftKey(l, li);
    ta.setAttribute("data-dkey", dk);
    var dv = draftGet(dk);
    ta.value = (dv !== null) ? dv : lineText(l, li);
    trackTa(ta);
    d.appendChild(ta);
    var bar = document.createElement("div"); bar.className = "ed-bar";
    /* No Save button: leaving edit mode saves the page, so a second way to save would only
       be a way to forget. The commit is kept on the field so closing edit runs exactly the
       code the button used to run. */
    function commitLine() {
      draftClear(dk); clearDirty(ta);
      flashSaved(l, null, editKeyFor(l, li), { t: ta.value });
    }
    ta._commit = commitLine;
    if (dv !== null) ta.classList.add("dirty");
    /* No Reset button: select the text and delete it. No per-row help either - the marks
       are listed in Help, and repeating it under every line was noise. */
    if (l.lines[li] && l.lines[li].added) {
      var rm = document.createElement("button");
      rm.className = "ed-btn ghost"; rm.type = "button"; rm.textContent = "Remove this line";
      rm.onclick = function () { removeAddedLine(l, li); };
      bar.appendChild(rm);
    }
    if (bar.children.length) d.appendChild(bar);
    return d;
  }
  /* THE अलंकार EDIT VIEW IS THE लयकारी ONE, WITH THE स्वर LANE ONLY (v8.151.24, v8.151.26):
     an अलंकार has no words, so there is no बोल lane. The line itself stays a text line - the
     | colour groups live in that text - so only the box changed. */
  function alankarEditor(l, li) {
    var d = document.createElement("div"); d.className = "ed ed-bandish";
    var dk = draftKey(l, li);
    var dv = draftGet(dk);
    function lane(label, cls, value, title) {
      var wrap = document.createElement("div"); wrap.className = "ed-brow";
      var lb = document.createElement("span"); lb.className = "ed-bn"; lb.textContent = label;
      var ta = document.createElement("textarea");
      ta.className = "ed-ta" + (cls ? " " + cls : "");
      ta.rows = 2;
      ta.value = value; ta.title = title;
      wrap.appendChild(lb); wrap.appendChild(ta);
      return { wrap: wrap, ta: ta };
    }
    /* SWAR ONLY - an \u0905\u0932\u0902\u0915\u093e\u0930 has no words, so there is no \u092c\u094b\u0932 lane here
       (v8.151.26). The box is the \u0932\u092f\u0915\u093e\u0930\u0940 one, one lane. */
    var sw = lane("\u0938\u094d\u0935\u0930", "", (dv !== null) ? dv : lineText(l, li),
      "the swar line \u2014 one swar per matra, and a | where the colour changes");
    sw.ta.setAttribute("data-dkey", dk);
    trackTa(sw.ta);
    d.appendChild(sw.wrap);
    var bar = document.createElement("div"); bar.className = "ed-bar";
    /* No Save button: leaving edit mode saves the page, as on every other editor. */
    function commitLine() {
      draftClear(dk); clearDirty(sw.ta);
      flashSaved(l, null, editKeyFor(l, li), { t: sw.ta.value });
    }
    sw.ta._commit = commitLine;
    if (dv !== null) sw.ta.classList.add("dirty");
    if (l.lines[li] && l.lines[li].added) {
      var rm = document.createElement("button");
      rm.className = "ed-btn ghost"; rm.type = "button"; rm.textContent = "Remove this line";
      rm.onclick = function () { removeAddedLine(l, li); };
      bar.appendChild(rm);
    }
    if (bar.children.length) d.appendChild(bar);
    return d;
  }
  /* Split a row into one entry per matra. A group in braces stays whole however many
     spaces it holds inside, so {re ma pa dha ma pa dha}2 is a single matra carrying a
     count — not seven matras with the braces torn apart. */
  function splitMatras(text) {
    var out = [], cur = "", depth = 0, t = String(text == null ? "" : text);
    for (var i = 0; i < t.length; i++) {
      var ch = t.charAt(i);
      if (ch === "{" || ch === "(" || ch === "<") depth++;
      if (ch === "}" || ch === ")" || ch === ">") { if (depth > 0) depth--; }
      if (/\s/.test(ch) && depth === 0) {
        if (cur) { out.push(cur); cur = ""; }
        continue;
      }
      cur += ch;
    }
    if (cur) out.push(cur);
    /* a group that claims several matras fills that many slots — the extra ones stay blank */
    var res = [];
    out.forEach(function (tok) {
      res.push(tok);
      var lead3 = /^\s*\{\s*(\d+)\s*[.\s]/.exec(tok);
      var m = /\}\s*[x\u00d7]?\s*(\d+)/.exec(tok);
      var n = lead3 ? +lead3[1] : (m ? +m[1] : 1);
      n = Math.max(1, Math.min(8, n));
      for (var k = 1; k < n; k++) res.push("");
    });
    return res;
  }
  function bandishEditor(l, li, line) {
    var d = document.createElement("div"); d.className = "ed ed-bandish";
    var rows = bandishRows(l, li);
    var matras = (line.bandish && line.bandish.matras) || 16;

    /* One field for the swar line and one for the words line — the same two lanes the page
       shows. Each line of the bandish is one line inside the field, one swar per matra. */
    function laneField(label, cls, value, title, lane) {
      var wrap = document.createElement("div"); wrap.className = "ed-brow";
      var lb = document.createElement("span"); lb.className = "ed-bn"; lb.textContent = label;
      var ta = document.createElement("textarea");
      ta.className = "ed-ta" + (cls ? " " + cls : "");
      var dk = draftKey(l, li, lane);
      ta.setAttribute("data-dkey", dk);
      var dv = draftGet(dk);
      if (dv !== null) value = dv;
      /* Every row of the line is shown, one per line, so Save writes them all back and a
         new row is simply the last line. A one-line box silently edits row 1 instead. */
      ta.rows = Math.max(1, String(value).split("\n").length);
      ta.value = value; ta.title = title;
      trackTa(ta);
      setTimeout(function () { try { ta.scrollTop = ta.scrollHeight; } catch (e) {} }, 0);
      wrap.appendChild(lb); wrap.appendChild(ta);
      return { wrap: wrap, ta: ta };
    }
    var sw = laneField("\u0938\u094d\u0935\u0930", "",
      rows.map(function (r) { return r.swar.join(" "); }).join("\n"),
      "the swar line \u2014 one line of the bandish per row, one swar per matra", "swar");
    var ly = laneField("\u092c\u094b\u0932", "lyr",
      rows.map(function (r) { return (r.lyric || []).join(" "); }).join("\n"),
      "the words line \u2014 one line of the bandish per row", "bol");
    d.appendChild(sw.wrap); d.appendChild(ly.wrap);

    var bar = document.createElement("div"); bar.className = "ed-bar";
    function commitGrid() {
      draftClear(draftKey(l, li, "swar")); draftClear(draftKey(l, li, "bol"));
      clearDirty(sw.ta); clearDirty(ly.ta);
      var swL = sw.ta.value.split("\n"), lyL = ly.ta.value.split("\n");
      /* What is ACTUALLY in the boxes, not the larger of that and the old count.
         Taking the max meant deleting lines from the box never removed them:
         the grid kept the old row count and drew the deleted rows back as empty. */
      var n = Math.max(swL.length, lyL.length), b = {};
      if (n < 1) n = 1;
      for (var i = 0; i < n; i++) {
        b[String(i)] = { swar: splitMatras(swL[i] || ""), lyric: splitMatras(lyL[i] || "") };
      }
      var curBd = ((state.edits[l.id] || {})[editKeyFor(l, li)] || {}).bd || {};
      var lineBd = line.bandish || {};
      flashSaved(l, null, li, { b: b, bd: {
        taal: curBd.taal || lineBd.taal,
        matras: curBd.matras || lineBd.matras,
        vibhag: curBd.vibhag || lineBd.vibhag,
        rows: n
      } }, ["b"]);
    }
    /* both boxes commit together - one bandish row, one save */
    sw.ta._commit = commitGrid; ly.ta._commit = commitGrid;
    if (draftGet(draftKey(l, li, "swar")) !== null) sw.ta.classList.add("dirty");
    if (draftGet(draftKey(l, li, "bol")) !== null) ly.ta.classList.add("dirty");
    /* no Reset and no per-row help here either - see the note in notationEditor */
    if (bar.children.length) d.appendChild(bar);
    return d;
  }

  function wireControls(l) {
    /* The Repeat line button and the Rate scrub bar are gone; a line still repeats
       as it always did. This now only refreshes the marks message. */
    updateMarksMsg();
  }

  /* ---------- per-line segments (listen to one line at a time) ---------- */
  function fmtTime(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
  /* Marks are stored per audio file, because every recording has its own
     timeline:  marks[lesson][track][line] = { t, at }   (track 0 = Komal, 1 = Shuddha …)
     Older saves were marks[lesson][line] = { track, t } and are migrated here. */
  /* A line key is a whole number - and a row key is a line plus a row, "0.3", for a kanth
   song where each row is timed on its own. Both must pass, or normalizeLesson throws the
   row's time away the moment the marks are loaded or tidied. */
/* A LINE KEY is a whole number and a row key is "3.1"; an \u0905\u0932\u0902\u0915\u093e\u0930 page's key is the
   alankar and its line - "al18-0" (v8.151.31). Anything else is not a line and is dropped. */
function isLine(k) { return /^\d+(\.\d+)?$/.test(k) || /^al[0-9a-z_]+-\d+$/i.test(k); }
  /* A take's own end and its clip MUST survive every rebuild of the store. This function
     used to return {name, t, at} and nothing else, so a clip written to disk was stripped
     on the very next load - and on the way out to the repo, because the push is built with
     the same function. Nothing that is stored here may be dropped silently. */
  function withClip(o, src) {
    if (src && typeof src.end === "number") o.end = +src.end;
    if (src && src.clip) o.clip = String(src.clip);
    return o;
  }
  /* WHICH RECORDING THE OFFSET WAS SET FROM (v9.0.12). This field was written when the clock
     was pressed and then thrown away by the merge, so a card always fell back to its own
     file however it had been timed. It is carried through now. */
  function withOf(o, src) {
    if (src && src.of) o.of = String(src.of);
    return o;
  }
  function normalizeLesson(src) {
    var dst = {};
    function put(tr, ln, e) {
      if (tr == null || ln == null) return;
      dst[tr] = dst[tr] || {};
      var cur = dst[tr][ln];
      dst[tr][ln] = (cur && (entryAt(cur) > entryAt(e))) ? cur : e;
    }
    Object.keys(src || {}).forEach(function (key) {
      var v = src[key];
      if (!v || typeof v !== "object") return;
      // per-track shape: the value holds line entries (key = track)
      Object.keys(v).forEach(function (k2) {
        var e = v[k2];
        /* A deletion has to be recordable, or a time removed on one device simply comes
           back from another. A tombstone carries no time, so takesOf and segOfEntry both
           return nothing for it, and its `at` lets it win the merge. */
        if (isLine(k2) && e && typeof e === "object" && e.del)
          put(key, k2, { del: true, at: e.at || 0 });
        else if (isLine(k2) && e && typeof e === "object" && typeof e.t === "number")
          put(key, k2, withOf(withClip({ t: e.t, at: e.at || 0 }, e), e));
        else if (isLine(k2) && e && typeof e === "object" && e.takes && e.takes.length)
          put(key, k2, withOf({ takes: e.takes.map(function (x) {
                           return withClip({ name: x.name || "", t: +x.t || 0, at: +x.at || 0 }, x); }),
                         cur: +e.cur || 0 }, e));
      });
      // legacy shape: the value is itself one line's mark (key = line)
      if (typeof v.t === "number") put(String(v.track || 0), key, { t: v.t, at: v.at || 0 });
      else if (v.takes && v.takes.length) put(String(v.track || 0), key, { takes: v.takes, cur: +v.cur || 0 });
    });
    return dst;
  }
  function normalizeAll(m) {
    var out = {};
    Object.keys(m || {}).forEach(function (les) { out[les] = normalizeLesson(m[les]); });
    return out;
  }
  function saveSharedCache() {
    try {
      localStorage.setItem("sk_shared_marks", JSON.stringify(state.sharedMarks || {}));
      localStorage.setItem("sk_shared_at", String(Date.now()));
    } catch (e) {}
  }
  function loadSharedCache() {
    try {
      var raw = localStorage.getItem("sk_shared_marks");
      if (!raw) return;
      var j = JSON.parse(raw);
      if (j && typeof j === "object") state.sharedMarks = normalizeAll(j);
    } catch (e) {}
  }
  function sharedCachedAt() { try { return +localStorage.getItem("sk_shared_at") || 0; } catch (e) { return 0; } }
  /* One-time: move every offset from its old POSITION key onto the recording’s id. A key
     that names no recording at all is an orphan from a list that has changed, and is dropped.
     Idempotent - a store already keyed by id is left alone. */
  function migrateMarksToIds() {
    var moved = 0, dropped = 0;
    [state.segments, state.sharedMarks].forEach(function (all) {
      if (!all) return;
      Object.keys(all).forEach(function (lid) {
        var l = lesson(lid); if (!l || !l.media) return;
        var store = all[lid]; if (!store) return;
        Object.keys(store).forEach(function (k) {
          if (!/^\d+$/.test(k)) return;
          var m = l.media[+k];
          if (!m || !m.id) { delete store[k]; dropped++; return; }
          var id = String(m.id);
          if (id === k) return;
          var cur = store[id];
          if (!cur || (entryAt(store[k]) > entryAt(cur))) store[id] = store[k];
          delete store[k]; moved++;
        });
      });
    });
    if (moved || dropped) {
      try { saveAllLocal(); } catch (e) {}
      try { saveSharedCache(); } catch (e) {}
    }
    return { moved: moved, dropped: dropped };
  }
  
  /* ---------- one reset, and it reaches the device ----------
     The browser keeps its own copy of the offsets and the media list, and pushes it back to
     the repository on the next tick. So a reset done only in the repo undoes itself within a
     minute - the app would appear to reset and then quietly restore everything. This drops
     this device's copy once, when the schema it last ran is older than the code now running.
     Notation edits, the kanth/sadhana/manch lists and the settings are NOT touched. */
  /* BUMPED TO 3 FOR THE FRESH START. The repository's offsets, recordings and performances were
     cleared; without this, this browser would load its own copy of them and push them straight
     back. A new schema number clears the offsets and the recording edits kept in this browser,
     and leaves the notation, the song list and the practice notes alone. */
  var SCHEMA = 3;
  function applySchema() {
    var was = 0;
    try { was = +(localStorage.getItem("sk_schema") || 0); } catch (e) {}
    if (was >= SCHEMA) return false;
    try {
      var kill = ["sk_shared_marks", "sk_shared_at", "sk_media_edit", "sk_marks_pulled",
                  "sk_marks_pushed", "sk_last_push", "sk_files"];
      Object.keys(localStorage).forEach(function (k) {
        if (k.indexOf("sk_seg_") === 0) kill.push(k);      // this device's own offsets
      });
      kill.forEach(function (k) { localStorage.removeItem(k); });
      localStorage.setItem("sk_schema", String(SCHEMA));
    } catch (e) {}
    return true;
  }
  /* The one-time purge that removed browser-only recordings lived here. It has done its
     job - media.json is now written by the app, and the list is no longer empty on every
     device - so it is gone. Left in, it would have deleted real recordings from any new
     browser the first time it opened, because it could not tell a ghost from a recording
     that had simply not been pulled yet. */
  function loadAllLocal() {
    try {
      Object.keys(localStorage).forEach(function (kk) {
        if (kk.indexOf("sk_seg_") !== 0) return;
        try { state.segments[kk.slice(7)] = normalizeLesson(JSON.parse(localStorage.getItem(kk) || "{}") || {}); } catch (e) {}
      });
    } catch (e) {}
  }
  /* A line's offset may be saved against a different recording of the same part: मुक्त आलाप
     1-10 is one file and 11-14 is another. Read it from whichever recording of this part has
     it, so both sets of offsets show on the one page. */
  /* Every recording that actually holds a time for this lesson, in a sensible order: the
     part's own recordings first, then any other track the marks mention. A device's cached
     marks can be keyed differently from the sheet after files are added or removed, so the
     lookup must not depend on the sheet's list alone - that is why a line timed on the second
     मुक्त आलाप file could not be found and the app said no time was set. */
  function tracksWithData(l) {
    var trs = [];
    partTracks(l).forEach(function (t) { if (trs.indexOf(String(t)) < 0) trs.push(String(t)); });
    var sh = (state.sharedMarks && state.sharedMarks[l.id]) || {};
    var lo = (state.segments && state.segments[l.id]) || {};
    Object.keys(sh).forEach(function (t) { if (trs.indexOf(String(t)) < 0) trs.push(String(t)); });
    Object.keys(lo).forEach(function (t) { if (trs.indexOf(String(t)) < 0) trs.push(String(t)); });
    /* a key is an id now, or an old position number; either way it must name a recording */
    return trs.filter(function (t) {
      var ix = mediaIndexById(l, t);
      if (ix < 0 && /^\d+$/.test(t)) ix = +t;
      var m = l.media && l.media[ix];
      /* A deleted recording must not go on supplying offsets: its times would still be
         found and shown against a file that is no longer on the page. */
      return m && m.kind !== "video" && !m.hidden;
    });
  }
  /* THE SAME LOOKUP EVERYTHING ELSE USES. This pair decides which recording a page opens
     on, and it used to read the store by POSITION - state.sharedMarks[lid]["13"].
     migrateMarksToIds() rewrites every key to the recording's id at boot, so after it ran
     these read nothing and always answered "nothing is timed here". Every page holding a
     video then opened on the video, and a video page has no audio element and no offsets -
     भैरवी's लयकारी and बंदिश showed neither, and its timed recordings were never chosen.
     mediaIdOf() + trackOf() read an id first and fall back to the old position, so they are
     right both before and after the migration. */
  function markCountOn(lid, tr) {          // how many lines carry a time on this recording
    var l = lesson(lid);
    var sh = l ? trackOf(state.sharedMarks && state.sharedMarks[lid], l, mediaIdOf(l, tr)) : null;
    var lo = l ? trackOf(state.segments && state.segments[lid], l, mediaIdOf(l, tr)) : null;
    var n = {};
    Object.keys(sh || {}).forEach(function (k) { n[k] = 1; });
    Object.keys(lo || {}).forEach(function (k) { n[k] = 1; });
    return Object.keys(n).length;
  }
  function partTracks(l) {
    var part = state.raagSect ? raagSectParts(l, state.raagSect) : null;
    return (part && part.media.length) ? part.media.map(function (ix) { return mediaIdOf(l, ix); }) : [trackKey()];
  }
  function entryOn(l, li, tr) {
    var sh = trackOf(state.sharedMarks && state.sharedMarks[l.id], l, tr);
    var lo = trackOf(state.segments && state.segments[l.id], l, tr);
    var a = sh && sh[li], b = lo && lo[li];
    var pick;
    if (!a) pick = b || null;
    else if (!b) pick = a;
    else pick = (entryAt(b) >= entryAt(a)) ? b : a;
    if (pick) return pick;
    /* Nothing under the line key yet: a time saved the OLD way, filed under a recording,
       still counts. Reading it here means old data keeps working whatever order the app
       loads things in - a one-shot migration that ran before the marks were in memory
       silently found nothing and lost every clip. */
    if (tr === LINE_KEY) {
      var best = null, bestAt = -1;
      [state.sharedMarks && state.sharedMarks[l.id], state.segments && state.segments[l.id]].forEach(function (bag) {
        if (!bag || typeof bag !== "object") return;
        Object.keys(bag).forEach(function (k) {
          if (k === LINE_KEY) return;
          var e = (bag[k] || {})[li];
          if (!e || typeof e !== "object") return;
          var at = e.at || 0;
          if (at >= bestAt) { best = e; bestAt = at; }
        });
      });
      return best;
    }
    return null;
  }
  /* Which recording does a line belong to?
     A recording's name usually states the items it holds - "मुक्त आलाप 1-10" holds 1 to 10,
     "... 11-14" holds 11 to 14. When several recordings carry a time for the same line, the
     one whose stated range contains that line is the right one. */
  function mnRange(name) {
    var m = String(name || "").match(/(\d+)\s*[-\u2013]\s*(\d+)/);
    return m ? { lo: +m[1], hi: +m[2] } : null;
  }
  function mnLineNo(label) {
    var m = String(label || "").match(/(\d+)\s*$/);
    return m ? +m[1] : null;
  }
  function trackForLine(l, li) {
    var trs = tracksWithData(l), ln = (l.lines || [])[li] || {}, num = mnLineNo(ln.label);
    var cands = [];
    trs.forEach(function (t) {
      var e = entryOn(l, li, t), tk = takesOf(e);
      if (!(tk && tk.length)) return;
      var _ix = mediaIndexById(l, t); if (_ix < 0 && /^\d+$/.test(String(t))) _ix = +t;
      cands.push({ t: mediaIdOf(l, _ix), at: tk[+e.cur || 0].t,
                    rng: mnRange((l.media[_ix] || {}).name) });
    });
    if (!cands.length) return null;
    if (num != null) {
      for (var i = 0; i < cands.length; i++) {
        var r = cands[i].rng;
        if (r && num >= r.lo && num <= r.hi) return cands[i];
      }
    }
    return cands[0];
  }
  /* THE SAME OFFSET, SAID TWO WAYS.
     In EDIT mode it is the parent recording's clock: where this line starts and ends inside
     the file. That is what you set, and it stays true even after the parent is deleted,
     because the offset is the line's own.
     In VIEW mode the line plays its own cut copy, which starts at zero - so the times shown
     are the copy's: 0:00 to however long the copy is. */
  /* ---------- IS A NEW COPY BEING MADE? ----------
     Overwriting an offset throws away the copy cut for the old span, and a new one has to be
     cut and pushed before it can be heard. That takes a few seconds, and nothing said so - the
     line simply played the old audio until it changed. Each line now says what is happening to
     its own copy. */
  function copyChip(key) {
    /* ONE CHIP, AND ONLY WHILE A COPY IS BEING MADE (v8.151.23). "no copy yet — set its stop…"
       and "could not make a copy — playing the recording" said in a chip what the toast says
       once; both are gone. */
    var st = (state.clipState || {})[String(key)];
    if (st !== "cutting") return null;
    var el = document.createElement("span");
    el.className = "ln-copy wait";
    el.setAttribute("data-key", String(key));
    el.textContent = copyWaitText(key);
    return el;
  }
  /* a plain count, so waiting has a shape: "making a fresh copy \u2026 4s" */
  function copyWaitText(key) {
    var t0 = (state.clipState && state.clipState["_t0"] && state.clipState["_t0"][String(key)]) || 0;
    var secs = t0 ? Math.max(0, Math.round((Date.now() - t0) / 1000)) : 0;
    return "making a fresh copy\u2026 " + (secs ? secs + "s" : "");
  }
  /* keep the count moving while anything is being made */
  function startCopyTicker() {
    if (startCopyTicker._on) return;
    startCopyTicker._on = true;
    setInterval(function () {
      var any = false;
      Array.prototype.forEach.call(document.querySelectorAll(".ln-copy[data-key]"), function (el) {
        var k = el.getAttribute("data-key");
        var st = (state.clipState || {})[k];
        if (st !== "cutting") return;
        any = true;
        el.textContent = copyWaitText(k);
      });
    }, 1000);
  }

  /* THE KEY AN OFFSET IS FILED UNDER (v8.151.31). On an अलंकार page the card is an alankar and
     a line of it, so its key is "al18-0" - not the row's position on the page, which moves the
     moment a card is added or renumbered. Every other page keeps its line number. */
  function lineKeyFor(l, li) {
    var ln = (l && l.lines && l.lines[li]) || null;
    if (ln && ln.srcLesson && alankarCatOf(l.id))
      return ln.srcLesson + "-" + ((typeof ln.srcLine === "number") ? ln.srcLine : 0);
    return li;
  }
  function offsetForLine(l, li) {
    /* AN अलंकार PAGE KEEPS ITS OWN OFFSETS (v8.151.31). The same alankar has a different
       recording on each page - Komal, Shuddha - and so a different timing. Filing the offset
       on the alankar gave both pages one set, which is how yesterday's Komal timings turned
       up on the Shuddha page. Any other page whose line is borrowed still asks the alankar. */
    var _ln = (l && l.lines && l.lines[li]) || null;
    if (_ln && _ln.srcLesson && !alankarCatOf(l.id)) {
      var _o = lesson(_ln.srcLesson);
      if (_o && _o !== l) return offsetForLine(_o, (typeof _ln.srcLine === "number") ? _ln.srcLine : 0);
    }
    /* THE LINE OWNS ITS OFFSET. One per line, independent of any recording: setting a new
       one overwrites the old, and the line plays its own cut copy even after the parent
       recording - and its file in the repo - have been deleted. Nothing is re-attached when
       a file comes back; a new offset simply replaces what is there. */
    var ownL = entryOn(l, lineKeyFor(l, li), LINE_KEY), tkL = takesOf(ownL);
    if (tkL && tkL.length) {
      var takeL = tkL[Math.min(Math.max(+ownL.cur || 0, 0), tkL.length - 1)];
      if (takeL && takeL.t != null) {
        var endL = (typeof takeL.end === "number") ? takeL.end : null;
        if (endL == null) {
          var linesL = l.lines || [];
          for (var jL = li + 1; jL < linesL.length; jL++) {
            var eL = entryOn(l, lineKeyFor(l, jL), LINE_KEY), tkL2 = takesOf(eL);
            if (tkL2 && tkL2.length && tkL2[+eL.cur || 0].t > takeL.t + 0.05) { endL = tkL2[+eL.cur || 0].t; break; }
          }
        }
        /* THE COPY'S PATH IS PREDICTABLE, SO IT IS DERIVED WHEN IT IS MISSING. A cut writes
           audio/clips/<lesson>/<line>.mp3 and then records that path on the take; if the record
           of it was lost - which is what left a saved offset with no clip beside it - the line
           still knows where its copy must be, and plays it instead of falling back to the
           whole recording. */
        var clipL = takeL.clip || "";
        if (!clipL && typeof takeL.end === "number") {
          clipL = "audio/clips/" + encodeURIComponent(String(l.id)) + "/" +
                  String(lineKeyFor(l, li)).replace(/\./g, "_") + ".mp3";
        }
        return { t: takeL.t, end: endL, clip: clipL, track: LINE_KEY, of: ownL.of || "" };
      }
    }
    /* anything saved the old way - a time filed under a recording - is still read */
    var pick = trackForLine(l, li);
    if (!pick) return null;
    var tr = String(pick.t), t = pick.at, lines = l.lines || [], end = null, clip = "";
    var own = entryOn(l, li, tr), tk0 = takesOf(own);
    var take = (tk0 && tk0.length) ? tk0[Math.min(Math.max(+own.cur || 0, 0), tk0.length - 1)] : null;
    if (take) {
      if (typeof take.end === "number") end = take.end;     // its own end, if it has one
      clip = take.clip || "";
    }
    if (end == null) {
      /* No clip has been cut for this line yet, so its end is the next line's start. This is
         only a stand-in: once a clip exists, the take's own end is used and the line no
         longer moves when a neighbour does. */
      for (var j = li + 1; j < lines.length; j++) {
        var e2 = entryOn(l, j, tr), tk2 = takesOf(e2);
        if (tk2 && tk2.length && tk2[+e2.cur || 0].t > t + 0.05) { end = tk2[+e2.cur || 0].t; break; }
      }
    }
    return { t: t, end: end, clip: clip, track: pick.t };
  }
  /* ---------- a recording is identified by its id, never by where it sits ----------
     Offsets used to be keyed by the recording’s position in the list. Deleting, reordering
     or adding one shifted every later position, so times silently moved onto other files -
     which is exactly what happened to भैरवी. They are keyed by id now: a time belongs to a
     recording, and nothing can re-point it. Old position keys are still read, so nothing
     already saved is lost. */
  /* ---------- what a recording IS ----------
     An attachment id (aid) is minted once, when a file is attached to a page, and never
     changes and is never reused. Everything that must outlive an edit keys on it: the
     offsets, the hidden flag, the rename, the order. Keying on anything else has cost this
     app real work three times over - on the position (moved whenever a file was inserted),
     on the file name (moved whenever it was renamed), and on the Drive id (the same file
     attached twice became one recording, and a re-upload became a stranger). */
  var AID_N = 0;
  function newAid() {
    AID_N++;
    return "a" + Date.now().toString(36) + "_" + AID_N.toString(36) +
           Math.random().toString(36).slice(2, 6);
  }
  function aidOf(m) { return (m && m.aid) ? String(m.aid) : ""; }
  /* The key an offset, a rename or a hidden flag is stored under: the aid when there is
     one, otherwise the old id, so nothing already saved is lost. */
  function mediaIdOf(l, i) {
    var m = l && l.media && l.media[i];
    if (m && m.aid) return String(m.aid);
    return (m && m.id) ? String(m.id) : String(i);
  }
  function mediaIndexById(l, id) {
    var out = -1;
    if (!l || !l.media) return out;
    l.media.forEach(function (m, i) {
      if (out < 0 && m && (String(m.aid) === String(id) || String(m.id) === String(id))) out = i;
    });
    return out;
  }
  /* this recording’s saved times: by id first, then the old position key */
  function trackOf(store, l, key) {
    if (!store) return null;
    if (store[key]) return store[key];
    var ix = mediaIndexById(l, key);
    if (ix >= 0 && store[String(ix)]) return store[String(ix)];
    return null;
  }
  /* The one key every offset is stored under now. A recording's identity is no longer part
     of where a time lives, which is what made a deleted file take its timings with it. */
  var LINE_KEY = "L";
  function trackKey() { return LINE_KEY; }
  /* ---------- takes ----------
     One line can carry more than one time when the same thing is sung twice on the
     same recording — in Mukt Aalap the same alankar appears komal and then shuddha.
     A single time stays exactly the old shape {t, at}; two or more become
     {takes: [{name, t, at}], cur}. Nothing already saved has to move. */
  function entryAt(e) {
    if (!e) return 0;
    if (typeof e.at === "number") return e.at;
    var mx = 0; (e.takes || []).forEach(function (x) { if ((+x.at || 0) > mx) mx = +x.at || 0; });
    return mx;
  }
  function takesOf(e) {
    if (!e) return null;
    if (e.takes && e.takes.length) return e.takes;
    if (typeof e.t === "number") return [{ name: "", t: e.t, at: e.at || 0, end: e.end, clip: e.clip }];
    return null;
  }
  function isMukt(label) { return /mukt aalap|\u092e\u0941\u0915\u094d\u0924 \u0906\u0932\u093e\u092a/i.test(label || ""); }
  function defaultTakeName(li, n) {
    var l = lesson(state.lessonId);
    var lab = l && l.lines[li] ? l.lines[li].label : "";
    if (isMukt(lab)) return n === 0 ? "Komal" : (n === 1 ? "Shuddha" : "Take " + (n + 1));
    return "Take " + (n + 1);
  }
  function segOfEntry(e) {                    // {t, end, clip, at} for the take on screen
    var ts = takesOf(e); if (!ts) return null;
    var c = ts[Math.min(Math.max(+e.cur || 0, 0), ts.length - 1)];
    /* end and clip are the take's OWN, captured when its clip was cut. They are what makes a
       line independent: changing one line's start cannot move the line before it. */
    return { t: c.t, at: c.at || 0, of: e ? e.of : "",
             end: (typeof c.end === "number") ? c.end : null,
             clip: c.clip || "" };
  }
  function entryOf(lid, li) {                 // newest entry for a line, on THIS recording
    var l = lesson(lid), tr = trackKey();
    var sh = trackOf(state.sharedMarks && state.sharedMarks[lid], l, tr);
    var loc = trackOf(state.segments && state.segments[lid], l, tr);
    var a = sh && sh[li], b = loc && loc[li];
    if (!a) return b || null;
    if (!b) return a;
    return (entryAt(b) >= entryAt(a)) ? b : a;
  }
  function writeTake(store, li, t) {          // put a time into the take on screen
    var e = store[li], ts = takesOf(e);
    var at = Date.now();
    if (!ts) { store[li] = { takes: [{ name: defaultTakeName(li, 0), t: t, at: at }], cur: 0 }; return; }
    var i = Math.min(Math.max(+e.cur || 0, 0), ts.length - 1);
    if (e.takes && e.takes.length) { e.takes[i].t = t; e.takes[i].at = at; }
    else store[li] = { takes: [{ name: defaultTakeName(li, 0), t: t, at: at }], cur: 0 };
  }
  /* Anything saved the old way - a time filed under a recording - is folded into the one
     per-line store on load, newest winning. Nothing already set is lost, and nothing has to
     be re-attached afterwards. */
  function migrateOffsetsToLine() {
    function fold(bag) {
      if (!bag || typeof bag !== "object") return;
      var L = bag[LINE_KEY] || {};
      Object.keys(bag).forEach(function (k) {
        if (k === LINE_KEY) return;
        var st = bag[k] || {};
        Object.keys(st).forEach(function (li) {
          var e = st[li]; if (!e || typeof e !== "object") return;
          var at = e.at || 0, cur = L[li], curAt = cur ? (cur.at || 0) : -1;
          if (at >= curAt) L[li] = e;
        });
      });
      bag[LINE_KEY] = L;
    }
    try { Object.keys(state.segments || {}).forEach(function (lid) { fold(state.segments[lid]); }); } catch (e) {}
    try { Object.keys(state.sharedMarks || {}).forEach(function (lid) { fold(state.sharedMarks[lid]); }); } catch (e) {}
  }

  function localSegs() {                     // this device’s marks for the CURRENT recording
    var k = state.lessonId;
    if (!state.segments[k]) state.segments[k] = {};
    var l = lesson(k), tr = trackKey();
    var legacy = String(state.mediaIdx);
    /* if only the old position key exists, take it over so the id is what is written from now on */
    if (!state.segments[k][tr] && tr !== legacy && state.segments[k][legacy]) {
      state.segments[k][tr] = state.segments[k][legacy];
    }
    if (!state.segments[k][tr]) state.segments[k][tr] = {};
    return state.segments[k][tr];
  }
  function newer(a, b) { return (((b && b.at) || 0) >= ((a && a.at) || 0)) ? b : a; }
  function segsOf() {                        // merged marks for the CURRENT recording
    var k = state.lessonId, l = lesson(k), tr = trackKey(), base = {};
    if (state.cleared[k]) return base;
    var sh = trackOf(state.sharedMarks && state.sharedMarks[k], l, tr);
    if (sh) { try { base = JSON.parse(JSON.stringify(sh)); } catch (e) { base = {}; } }
    var loc = localSegs();
    Object.keys(loc).forEach(function (i) {
      var a = base[i], b = loc[i];
      base[i] = !a ? b : (!b ? a : ((entryAt(b) >= entryAt(a)) ? b : a));
    });
    var out = {};
    Object.keys(base).forEach(function (i) { var s2 = segOfEntry(base[i]); if (s2) out[i] = s2; });
    return out;
  }
  function markInOtherFile(l, li) {         // a line timed on a different recording
    /* A line owns its offset now, and plays its own cut copy - there is no "other file" to
       follow. Only data saved the old way, filed under a recording, still needs this. */
    if (entryOn(l, li, LINE_KEY)) return null;
    /* ONE answer, the same one the offset display uses: the recording whose name says it
       holds this line. The old rule - "if the recording you are on has any time for this
       line, use it" - let a recording carrying stale times from an earlier set of files win,
       so मुक्त आलाप 11 played from the 1-10 file while the offset beside it was correct. */
    var pick = trackForLine(l, li);
    if (!pick) return null;
    /* pick.t is the recording id now; trackKey() is the id of the one playing, so this
       compares like with like - it used to hold a position number and always said "different". */
    if (String(pick.t) === String(trackKey())) return null;      // already on the right one
    return { track: pick.t };
  }
  function switchMedia(l, i, then) {       // move the player to another recording
    if (typeof i === "string" && !/^\d+$/.test(i)) i = mediaIndexById(l, i);
    /* a caller may hand us an id (a saved time names its recording) or a position */
    if (i == null || i < 0 || !l.media || !l.media[i]) return;
    var keep = state.raagSect;             // changing recording must not move you to another part
    state.mediaIdx = i;
    renderList();
    state.raagSect = keep;
    renderStage(l);
    state.raagSect = keep;
    if (then) setTimeout(then, 260);       // let the audio element come up first
  }
  function lineEnds() {
    var segs = segsOf(), l = lesson(state.lessonId), n = l && l.lines ? l.lines.length : 0, ends = [];
    for (var i = 0; i < n; i++) {
      var s = segs[i]; ends[i] = null;
      if (!s) continue;
      for (var j = 0; j < n; j++) {
        var o = segs[j];
        if (o && o.t > s.t + 0.05 && (ends[i] === null || o.t < ends[i])) ends[i] = o.t;
      }
    }
    return ends;
  }
  /* ---------- one row, one time ----------
     A kanth song holds its lines in grids, several rows to a part, and every row is sung on
     its own - so every row needs its own start. The offset is stored under a key carrying
     both the line and the row, "0.3", which the marks store already accepts as a plain
     string. Nothing already saved moves, and the notation is untouched. */
  function rowKey(li, ri) { return li + "." + ri; }
  function rowSeg(li, ri) {
    var s = segsOf()[rowKey(li, ri)];
    if (!s || s.t == null) return null;
    /* A ROW'S END READS LIKE A LINE'S (v9.1.1): a line with no end of its own runs to the next
       timed line, and a row does the same to the next timed row - so the time under its
       buttons is 0:00 - length, the same shape as everywhere else. */
    if (typeof s.end !== "number") {
      var e = rowEnd(li, ri);
      if (e < 1e9) { var c = {}; for (var k in s) c[k] = s[k]; c.end = e; return c; }
    }
    return s;
  }
  function rowEnd(li, ri) {
    var s = segsOf(), l = lesson(state.lessonId);
    if (!l) return 1e9;
    var rows = bandishRows(l, li);
    for (var j = ri + 1; j < rows.length; j++) {
      var n2 = s[rowKey(li, j)];
      if (n2 && n2.t != null) return n2.t;
    }
    return 1e9;
  }
  /* ==========================================================================
     TIMING — ONE METHOD FOR A UNIT'S OFFSET (v8.151.1)
     The clock sets a unit's start at the playhead; the stop sets its end there.
     A unit is a line (ri == null) or a कंठस्थ row (ri). Every page calls these two -
     no page has its own clock or stop, and the offset is read the same way.
     ========================================================================== */
  /* WHY THERE IS NOTHING TO TIME (v8.151.34). "Pick a recording above first" was said on a
     page with no recording at all, on one whose file is not in the repo yet, and on a video
     in an iframe that no button can move. Each case now says which it is. */
  function noLiveText(l) {
    var ms = (l && l.media) || [];
    var cur = ms[state.mediaIdx] || null;
    if (cur && cur.missing) return "This recording\u2019s file is not in the repo yet \u2014 nothing to play or time.";
    if (cur && cur.kind === "video") return "A video in the player above cannot be timed \u2014 pick an audio recording.";
    if (!ms.some(function (m) { return m && !m.hidden && m.kind === "audio"; }))
      return "This page has no recording yet \u2014 add one first.";
    return "Pick a recording above first.";
  }
  var TIMING = {
    /* the offset a unit owns: a line, or a row of a कंठस्थ song */
    offset: function (l, li, ri) {
      return (ri != null) ? rowSeg(li, ri) : offsetForLine(l, li);
    },
    /* THE CLOCK: the start at the playhead. */
    start: function (li, ri) {
      /* WHICHEVER IS PLAYING. This asked only for an audio element, so on a page whose recording
         is a video the clock did nothing at all and said nothing. */
      var l = lesson(state.lessonId);
      if (!l) return;
      var live = state.video || state.audio;
      if (!live) { mkMsg(noLiveText(l)); return; }
      delete state.cleared[state.lessonId];
      /* A ROW is keyed "li.ri"; a line is the lesson's own - and on an alankar page its time is
         the alankar's (writeTargetFor). */
      var tgt = (ri != null) ? { store: localStoreFor(LINE_KEY, l.id), key: rowKey(li, ri) }
                             : writeTargetFor(l, li);
      var store = tgt.store, key = tgt.key;
      /* THE CLOCK ON A LINE THAT ALREADY HAS AN OFFSET ASKS FIRST (v9.0.13). It used to write
         the new start over the old one without a word. Now it says what is there and asks:
         the old offset is deleted, and a new one is made from where the recording is now. */
      var setStart = function () {
        pushHistory("set the start of this line");          // the revert can put the old span back
        writeTake(store, key, +live.currentTime.toFixed(2));
        store[key].of = mediaNameOf(l, state.mediaIdx);
        /* THE CLOCK STARTS THE RECORDING, on a कंठस्थ row as on a line (v8.151.47). Pressing it
           should carry on from where the last stop left off, not sit waiting for a separate
           play - the row was the one place it did not. */
        try { if (live.paused) { live.play().catch(function () {}); } } catch (e) {}
        /* the span just changed, so a clip cut for the old span is no longer this one */
        try {
          var _e = store[key], _ts = takesOf(_e);
          if (_ts && _ts.length) {
            var _i = Math.min(Math.max(+_e.cur || 0, 0), _ts.length - 1);
            if (_e.takes && _e.takes.length) delete _e.takes[_i].clip;
            state.clipState[String(key)] = "waiting";
          }
        } catch (e) {}
        saveAllLocal();
        renderNotation(l);
        if (ri == null) { var r = state.lineRows[li]; if (r) r.classList.add("marked"); }
        updateMarksMsg();
        schedulePush();
        cutSoon(l, li, ri);               // the span changed: its copy is cut again, in the background
      };
      var already = takesOf(store[key]);
      if (already && already.length) {
        var _cur = Math.min(Math.max(+(store[key] || {}).cur || 0, 0), already.length - 1);
        var _tk = already[_cur];
        var _span = fmtTime(_tk.t) + (typeof _tk.end === "number" ? " \u2013 " + fmtTime(_tk.end) : "");
        askConfirm("This line already has an offset (" + _span + "). Delete it and set a new one?",
          function () {
            pushHistory("deleted the offset of this line");
            delete store[key];
            try { delete state.clipState[String(key)]; } catch (e0) {}
            saveAllLocal();
            updateMarksMsg();
            schedulePush();
            setStart();
          }, "Yes, delete and set a new one");
        return;
      }
      setStart();
    },
    /* THE STOP: the end at the playhead. A line's span is something you decide, not something
       guessed from the next line. */
    end: function (li, ri) {
      /* THE START IS ASKED FOR FIRST. Pressing stop on a line that has no start yet said
         "Press play first, then stop where it ends" - the one thing it was not about. */
      var l = lesson(state.lessonId);
      if (!l) return;
      var tgt = (ri != null) ? { store: localStoreFor(LINE_KEY, l.id), key: rowKey(li, ri) }
                             : writeTargetFor(l, li);
      var store = tgt.store, key = tgt.key;
      var e = store[key], ts = takesOf(e);
      if (!ts || !ts.length) {
        mkMsg("Set its start first \u2014 press the clock \u2014 then set its end.");
        return;
      }
      /* whichever is playing - the stop sign was audio-only too */
      var live = state.video || state.audio;
      if (!live) { mkMsg(noLiveText(l)); return; }
      var t = +live.currentTime.toFixed(2);
      var start = ts[Math.min(Math.max(+e.cur || 0, 0), ts.length - 1)].t;
      if (t <= start + 0.05) {
        mkMsg("The end has to come after the start (" + fmtTime(start) + ").");
        return;
      }
      /* the old clip covered a different span, so it is no longer the clip for this line */
      pushHistory("set the end of this line");            // the revert can put the old span back
      setTakeEndClip(store, key, t, "");
      /* THE STOP LEAVES THE RECORDING PAUSED RIGHT THERE, where the next line begins - on a
         कंठस्थ row too (v8.151.47). */
      try { live.pause(); } catch (e) {}
      saveAllLocal();
      renderNotation(l);
      updateMarksMsg();
      schedulePush();
      mkMsg((ri != null ? "This row ends at " : "This line ends at ") + fmtTime(t) + ".");
      cutSoon(l, li, ri);               // the offset is set: its copy starts now, not later
    }
  };

  /* ---------- ONE TRANSPORT ----------
     Play/pause, rewind, forward, clock and stop do the same thing everywhere: on a line, on
     a bandish part and on a कंठस्थ row. The row used to have its own play that could not
     pause, which is why pressing it again did nothing. */
  /* A LINE ON A CATEGORY PAGE BELONGS TO AN ALANKAR, so its play button plays THAT alankar's
     own recording - loaded into the one player, from that alankar's own offset. This is what
     makes one page hold twenty alankars without pretending they share a recording. */
  /* AN ALANKAR CARD'S RECORDING (v8.151.17).
     The recordings of the अलंकार pages sit on the PAGE - "अलंकार १ - कोमल.mp3" and so on - not
     on the alankar lesson, so a card asked lesson(srcLesson).media, found nothing, and said
     "has no recording yet" however much was recorded. An alankar with its own recording still
     wins; otherwise the page's recording for that alankar is found by its number in the name. */
  /* WHICH RECORDING A CARD KEEPS WHEN THE ALANKAR IS RENUMBERED (v9.0.3).
     The page's files are named after the number - "अलंकार १८ - कोमल.mp3" - so a card was
     matched to its recording by that number. Change the number in the circle and the match
     broke: the card said "no recording on this page yet" and its offset had nothing to play.
     The match is now remembered by the alankar's own id (its id never changes) the first time
     it is made, and the number is only used to make that first match. */
  function alRecMap(page) {
    var e = (state.mediaEdit || {})[page.id] || {};
    return (e.alrec && typeof e.alrec === "object") ? e.alrec : {};
  }
  function alRecRemember(page, alId, key) {
    if (!page || !alId || !key) return;
    var e = mediaEditFor(page.id);
    e.alrec = e.alrec || {};
    var was = e.alrec[alId];
    if (was === key) return;
    e.alrec[alId] = key;
    try { mediaEditSaveAndPush(); } catch (e2) {}
    /* THE COPY ALREADY CUT CAME FROM THE OTHER FILE (v9.0.5): it is dropped, so the line
       plays from the recording it belongs to and a new copy is cut when the span is set. */
    if (was) {
      try {
        var lines = page.lines || [];
        for (var i = 0; i < lines.length; i++) {
          if (!lines[i] || lines[i].srcLesson !== alId) continue;
          var tgt = writeTargetFor(page, i);
          var ts = takesOf(tgt.store && tgt.store[tgt.key]);
          if (ts && ts.length) for (var j = 0; j < ts.length; j++) delete ts[j].clip;
        }
        try { saveAllLocal(); schedulePush(); } catch (e4) {}
      } catch (e3) {}
    }
  }
  function pageRecordingForAlankar(page, o) {
    if (!page || !o) return -1;
    var ms = page.media || [];
    var cat = (alankarCatOf(page.id) || {}).k || "";
    var word = { komal: "\u0915\u094b\u092e\u0932", shuddha: "\u0936\u0941\u0926\u094d\u0927" }[cat] || "";
    function byNum(num) {
      if (!num) return -1;
      var dn = String(num).replace(/[0-9]/g, function (d) {
        return "\u0966\u0967\u0968\u0969\u096a\u096b\u096c\u096d\u096e\u096f"[+d];
      });
      var re = new RegExp("\u0905\u0932\u0902\u0915\u093e\u0930\\s*" + dn + "(?![0-9\u0966-\u096f])");
      var h = -1;
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (!m || m.hidden) continue;
        var nm = String(m.name || m.cls || m.id || "");
        if (!re.test(nm)) continue;
        if (word && nm.indexOf(word) >= 0) return i;          // the page's own take
        if (h < 0) h = i;
      }
      return h;
    }
    /* THE NUMBER THE ALANKAR WAS BORN WITH COMES FIRST (v9.0.5). Its id carries it - al18 -
       and its file is named after it. The number in the circle is the LAST thing tried: once
       a card is renumbered, that number belongs to ANOTHER alankar, and its file was taken -
       alankar 18 numbered 20 played "अलंकार २० - शुद्ध.mp3", and the offset, set to 1:23,
       came back cut to that shorter file's 1:16. */
    var idm = /^al(\d+)$/.exec(o.id || "");
    var hit = idm ? byNum(+idm[1]) : -1;
    if (hit < 0) {
      /* what this alankar was given before - the id it was filed under */
      var remembered = alRecMap(page)[o.id];
      if (remembered) {
        for (var j = 0; j < ms.length; j++) {
          var mm = ms[j];
          if (!mm || mm.hidden) continue;
          if (String(mm.aid) === String(remembered) || String(mm.id) === String(remembered)) { hit = j; break; }
        }
      }
    }
    if (hit < 0) hit = byNum(alNumOf(page, o));
    if (hit >= 0) {
      var got = ms[hit];
      alRecRemember(page, o.id, got.aid || got.id);
    }
    return hit;
  }

  function playOwnedLine(li) {
    var l = lesson(state.lessonId);
    var ln = l && l.lines && l.lines[li];
    var o = ln && ln.srcLesson ? lesson(ln.srcLesson) : null;
    if (!o) return false;
    var mi = 0, m = (o.media || [])[mi];
    while (m && m.hidden) { mi++; m = (o.media || [])[mi]; }
    /* the offset is the PAGE's (v8.151.31) - the same alankar is timed differently on each */
    var off = TIMING.offset(l, li);
    if (!m) {
      /* the recording this card was timed with (v9.0.9) */
      var mOf = recByOffsetOf(l, off && off.of);
      if (mOf) m = mOf;
    }
    if (!m) {
      /* the recording is on the अलंकार page, under the alankar's number */
      var pi = pageRecordingForAlankar(l, o);
      if (pi >= 0) m = l.media[pi];
    }
    /* THE RECORDING LIVES ON THIS PAGE, not on the alankar - the old wording sent the owner
       off to open the alankar and add it there. */
    if (!m) { mkMsg("\u201c" + alankarNameOn(l, o) + "\u201d has no recording on this page yet \u2014 add its audio first."); return true; }
    var au = document.getElementById("auHolder") && document.querySelector("#auHolder audio:not(#auClip)");
    if (!au) { mkMsg(noLiveText(l)); return true; }
    var src = audioSources(m)[0];
    if (au.getAttribute("src") !== src) { au.setAttribute("src", src); try { au.load(); } catch (e) {} }
    var at = (off && off.t != null) ? off.t : 0;
    stopClip();
    seekWhenReady(au, at);
    state.playingLine = String(li);
    /* the transport's button follows state.audio - if the player was drawn before this
       recording was known, it has no element of its own yet */
    if (!state.audio) { try { state.audio = au; } catch (e) {} }
    state.segPlay = { line: String(li), start: at, end: (off && off.end != null) ? off.end : 1e9, loop: false };
    ensureLoop();
    au.play().catch(function () {});
    try { syncLineBtns(); } catch (e) {}
    mkMsg("Playing " + alankarNameOn(l, o) + (off && off.t != null ? " from " + fmtTime(off.t) : "") + ".");
    return true;
  }

  function transportToggle(li, ri) {
    var key = (ri == null) ? String(li) : rowKey(li, ri);
    var clip = document.getElementById("auClip");
    var live = state.video || state.audio;
    var clipGoing = !!(clip && clip.getAttribute("src") && !clip.paused);
    var liveGoing = !!(live && !live.paused);
    /* playingLine is a NUMBER for a line played the usual way and a STRING for one played
       through playOwnedLine / playFromRecording - compared as strings so both pause (v8.151.18) */
    if (String(state.playingLine) === key && (clipGoing || liveGoing)) {
      if (clip) { try { clip.pause(); } catch (e) {} }
      if (live) { try { live.pause(); } catch (e) {} }
      state.segPlay = null;
      state.playingLine = null;
      try { renderNotation(lesson(state.lessonId)); } catch (e) {}
      return;
    }
    if (ri == null) {
      if (playOwnedLine(li)) return;      // a line borrowed from an alankar
      return toggleLine(li);
    }
    return playRow(li, ri);
  }

  function playRow(li, ri) {
    /* a row with its own copy plays that, from zero - no seeking, so it works on a host
       that will not serve byte ranges */
    var rowE = (state.segments && state.segments[state.lessonId] && state.segments[state.lessonId][LINE_KEY] || {})[rowKey(li, ri)];
    var rowT = takesOf(rowE);
    var rowTake = (rowT && rowT.length) ? rowT[Math.min(Math.max(+rowE.cur || 0, 0), rowT.length - 1)] : null;
    if (rowTake && rowTake.clip) {
      state.playingLine = rowKey(li, ri);
      playClipForLine(rowKey(li, ri), rowTake.clip);
      return;
    }
    /* a kanth song is usually a video, so this must drive whichever is playing */
    var live = state.video || state.audio;
    if (!live) { mkMsg(noLiveText(lesson(state.lessonId))); return; }
    var s = rowSeg(li, ri);
    if (!s) return;                        // no offset, no transport (see TRANSPORT.block)
    stopClip();
    seekWhenReady(live, s.t);
    /* THE ROW'S OWN PLAY BUTTON FOLLOWS IT (v8.151.19): this never set state.playingLine, so
       syncLineBtns could not tell the row was playing and its button stayed on play. */
    state.playingLine = rowKey(li, ri);
    state.segPlay = { line: rowKey(li, ri), start: s.t, end: rowEnd(li, ri), loop: false };
    ensureLoop();
    live.play().catch(function () {});
    try { syncLineBtns(); } catch (e) {}
  }
  
  /* Which recording a saved time belongs to, so the app can say "this line was timed on
     the 1-10 file" when you are looking at another one. It was called in two places but
     had been deleted in the dead-code sweep, so every press of the clock threw before it
     could save - the time never landed, on any page. */
  function mediaNameOf(l, i) {
    var m = (l && l.media && l.media[i]) || null;
    return m ? String(m.name || m.cls || "") : "";
  }
  /* WHERE AN OFFSET IS WRITTEN. On a category page the line belongs to an alankar, so its
     time is the ALANKAR's - writing it to the category page would set a time nothing reads. */
  function writeTargetFor(l, li) {
    var ln = (l && l.lines && l.lines[li]) || null;
    /* AN अलंकार PAGE WRITES ITS OWN OFFSET (v8.151.31) - on the page, under "al18-0". `src` is
       the alankar the recording comes from, which is a different question from where the time
       is filed. */
    if (ln && ln.srcLesson && alankarCatOf(l.id)) {
      return { store: localStoreFor(LINE_KEY, l.id), key: lineKeyFor(l, li), owner: l,
               src: lesson(ln.srcLesson) || null };
    }
    if (ln && ln.srcLesson) {
      var o = lesson(ln.srcLesson);
      if (o && o !== l) {
        return { store: localStoreFor(LINE_KEY, o.id), key: (typeof ln.srcLine === "number") ? ln.srcLine : li, owner: o };
      }
    }
    return { store: localStoreFor(LINE_KEY, l.id), key: li, owner: l };
  }

  function clearLineHL() { state.lineRows.forEach(function (r) { if (r) r.classList.remove("playing"); }); }
  function highlightLine(li) {
    clearLineHL();
    var r = state.lineRows[li];
    if (r) { r.classList.add("playing"); if (r.scrollIntoView) r.scrollIntoView({ block: "center", behavior: "smooth" }); }
  }
  /* five seconds either way on whatever is playing */
  /* PLAY WHEN THE FILE CAN ACTUALLY PLAY. If the recording has not buffered yet, play() does
     nothing at all - which is what "I moved the playhead and now it will not play" was. It
     waits for the file and then starts. */
  function playWhenReady(au) {
    if (!au) return;
    var go = function () { au.play().catch(function () {}); };
    if (au.readyState >= 2) return go();
    var started = Date.now();
    var tick = setInterval(function () {
      if (au.readyState >= 2 || Date.now() - started > 8000) { clearInterval(tick); go(); }
    }, 200);
    try { au.addEventListener("canplay", function once() { au.removeEventListener("canplay", once); clearInterval(tick); go(); }); } catch (e) {}
  }

  function skipLine(n) {
    /* -5 and +5 move the segment too, or the loop below would pull the playhead back
       to the line start the moment it went behind it. */
    if (state.segPlay) { state.segPlay.start = Math.max(0, state.segPlay.start + n); state.segPlay.fixes = 99; }

    /* A LINE PLAYING ITS OWN COPY MUST MOVE THE COPY. These buttons moved the parent
       recording, which is paused while a copy plays - so nothing anyone could hear or see
       changed, and the row's counter stood still. */
    var clip = document.getElementById("auClip");
    /* which thing is loaded, not whether it happens to be playing: a copy that has been
       paused is still the copy the buttons belong to */
    if (state.clipLine != null && state.clipLine !== -1 && clip && clip.getAttribute("src")) {
      var cd = (isFinite(clip.duration) && clip.duration > 0) ? clip.duration : null;
      /* skip from where the copy was SENT, not from where it still is - two presses in a
         row while it loads would otherwise both start from the same place */
      var base = (clip._pendingSeek != null) ? clip._pendingSeek : clip.currentTime;
      var ct = Math.max(0, base + n);
      if (cd != null) ct = Math.min(cd, ct);
      seekTo(clip, ct); seekWhenReady(clip, ct);
      updateClipCounter(state.clipLine, clip, ct);   // show where it was sent at once
      return;
    }

    var live = state.video || state.audio;
    if (!live) { mkMsg(noLiveText(lesson(state.lessonId))); return; }
    var d = live.duration;
    var to = live.currentTime + n;
    /* a file that has not loaded has no position to move from, and -5 from nowhere is 0 -
       which looks like the rewind jumped to the beginning */
    if (!live.readyState) { mkMsg("This recording has not loaded yet \u2014 wait a moment, then try again."); return; }
    /* through the same seek as everything else: a bare currentTime is ignored until the file
       has buffered that far */
    seekTo(live, Math.max(0, Math.min(d || to, to)));
    seekWhenReady(live, Math.max(0, Math.min(d || to, to)));
    /* MOVING ABOUT WHILE NOTHING PLAYS MUST NOT ARM ANYTHING. A stop marker left from an
       earlier line paused the next play the instant it started, so moving to a position
       before playing made the recording refuse to play at all. */
    if (live.paused) { state.segPlay = null; state.playingLine = null; }
  }

  function syncLineBtns() {
    var au = state.audio, vd = state.video;
    /* A LINE IN VIEW MODE PLAYS ITS OWN COPY (#auClip), NOT THE RECORDING - so the recording
       is paused and the button stayed on play while the copy was playing (v8.151.19). The
       copy is a source of "playing" too, and only for the line it belongs to. */
    var clip = document.getElementById("auClip");
    var clipGoing = !!(clip && clip.getAttribute("src") && !clip.paused);
    Object.keys(state.lineBtns).forEach(function (k) {
      var b = state.lineBtns[k]; if (!b) return;
      var live = vd || au;
      /* THE BUTTON IS PLAY OR PAUSE, NOTHING ELSE: it showed a circular "resume" arrow when
         the line was paused part-way, which reads as a third state nobody asked for. */
      var mine = (String(state.playingLine) === String(k));
      var onClip = clipGoing && (String(state.clipLine) === String(k));
      var playing = (mine && (onClip || (live && !live.paused)));
      b.innerHTML = playing ? ico("pause") : ico("play");
      b.classList.toggle("on", !!playing);
    });
  }
  function toggleLine(li) {
    if (state.clipLine === li) {
      var ce = document.querySelector("#auClip");
      if (ce) {
        if (ce.paused) {
          if (state.audio) { try { state.audio.pause(); } catch (e) {} }
          if (state.video) { try { state.video.pause(); } catch (e) {} }
          ce.play().catch(function () {});
        } else ce.pause();
        syncLineBtns(); return;
      }
    }
    var vd = state.video, l0 = lesson(state.lessonId);
    if (vd && l0 && (l0.media[state.mediaIdx] || {}).kind === "video") {
      if (String(state.playingLine) === String(li)) { if (vd.paused) vd.play().catch(function () {}); else vd.pause(); }
      else videoLine(li);
      syncLineBtns();
      return;
    }
    var au = state.audio;
    if (String(state.playingLine) === String(li) && au) {          // same line: pause, or resume
      if (au.paused) {
        /* A re-render (the background sync does one) rebuilds the audio element, which
           drops it back to 0:00. Resuming naively would then play the top of the file
           while the timestamp on screen still reads correctly. Put the playhead back on
           the line first unless we are genuinely paused inside it. */
        var l1 = lesson(state.lessonId);
        var s2 = segsOf()[li] || (l1 && TIMING.offset(l1, li));
        var stop = l1 ? endForLine(l1, li) : 1e9;
        if (s2) { if (au.currentTime < s2.t - 0.25 || au.currentTime >= stop - 0.05) { seekTo(au, s2.t); } seekWhenReady(au, s2.t); }
        /* re-arm: a finished segment clears segPlay, so without this the resumed line
           ran on past its end instead of stopping */
        /* no stop marker while editing - see startSeg: a marker is what made rewind stick */
        state.segPlay = { line: li, start: s2.t, end: state.canEdit ? 1e9 : stop, loop: state.segLoop };
        ensureLoop();
        au.play().catch(function () {});
      } else au.pause();
      syncLineBtns();
      return;
    }
    playLine(li);
  }
  function videoLine(li) {                   // play this line on the video that is on screen
    var vd = state.video; if (!vd) return false;
    var s2 = segsOf()[li], e2 = lineEnds();
    var t = (s2 && typeof s2.t === "number") ? s2.t : 0;
    try { vd.currentTime = t; } catch (e) {}
    state.segPlay = { line: li, start: t, end: state.canEdit ? 1e9 : ((e2[li] != null) ? e2[li] : 1e9), loop: state.segLoop };
    stopClip();
    vd.play().catch(function () {});
    highlightLine(li);
    syncLineBtns();
    return true;
  }
  function playLine(li) {
    var l = lesson(state.lessonId); if (!l) return;
    /* A line timed on another recording is followed there first, whatever this page happens
       to be showing. The bandish page opens on its video, and a video cannot be timed line by
       line - but स्थाई and अंतरा are timed on the audio, so their buttons must reach it. */
    var elsewhere = markInOtherFile(l, li);
    if (elsewhere) {
      state.playingLine = li;
      switchMedia(l, elsewhere.track, function () { state.playingLine = li; startSeg(li); });
      return;
    }
    if ((l.media[state.mediaIdx] || {}).kind === "video") {
      if (state.video) { videoLine(li); return; }        // a video we can drive
      /* the video is in Drive's own player (an iframe) - it cannot be seeked from here */
      mkMsg("This recording plays in the player above \u2014 use its own play button.");
      return;
    }
    /* THE LINE'S OWN TIME COMES FIRST. This asked only the old per-recording store, so a
       line timed under the new model - or one whose recording has been deleted, with its
       clip still there - was reported as "no time set" and never played its copy. */
    /* A LINE WITH NO OFFSET HAS NO PLAY BUTTON (TRANSPORT.block shows the block only when
       there is an offset), so there is nothing to tell the user here - only a stale click
       could arrive, and it does nothing. */
    var s = TIMING.offset(l, li) || segsOf()[li];
    if (!s) return;
    state.playingLine = li;
    startSeg(li);                          // 0:00 is a real time, not a missing one
  }
  /* The end of a line, read from the recording that line is timed on - the SAME answer the
     row displays. Playback used lineEnds(), which reads only the recording currently loaded,
     so a line timed on another recording stopped early on screen but played on. */
  function endForLine(l, li) {
    var o = TIMING.offset(l, li);
    if (o && o.end != null) return o.end;
    var e = lineEnds()[li];
    return (e != null) ? e : 1e9;
  }
  /* ---------- playing a line that has no clip yet ----------
     Cut the clip on the spot, upload it, then play it. Falls back to seeking if the file
     cannot be read or the upload fails, so a line is never silent for want of a clip. */
  var SKIP_CUT = false;
  function seekInstead(li) {
    SKIP_CUT = true;
    try { startSeg(li); } catch (e) {}
    finally { SKIP_CUT = false; }
  }

  /* THE SEEK HAS TO BE REPEATED UNTIL THE FILE CAN TAKE IT. A recording streams from the
     server; until the browser holds enough of it, currentTime is silently ignored and the
     line plays from the top. Five seconds of retries was not enough for a 6 MB file on a
     slow link. It now keeps asking for up to a minute, and again whenever more of the file
     arrives, stopping the moment the position matches. It never pulls back a playhead that
     has moved on by itself, so -5 and +5 are untouched. */
  function seekWhenReady(au, t) {
    if (!au || t == null) return;
    var started = Date.now();
    var ask = function () {
      if (Math.abs((au.currentTime || 0) - t) < 0.5) return true;          // it took
      if (au.currentTime > 1.5 && Math.abs(au.currentTime - t) > 2) return true;  // moved on by itself
      try { au.currentTime = t; } catch (e) {}
      return Math.abs((au.currentTime || 0) - t) < 0.5;
    };
    if (ask()) return;
    var timer = setInterval(function () {
      if (ask() || Date.now() - started > 60000) clearInterval(timer);
    }, 250);
    try {
      au.addEventListener("progress", ask);
      au.addEventListener("canplaythrough", ask);
      au.addEventListener("canplay", ask);
    } catch (e) {}
  }

  function startSeg(li) {
    var l = lesson(state.lessonId);
    var au = state.audio, s = segsOf()[li];
    var off = l ? TIMING.offset(l, li) : null;
    /* a line that has its own clip plays that: it starts at zero, so no seek is needed */
    /* WHILE EDITING, PLAY THE RECORDING, NOT THE COPY. You are finding where lines start and
       end, which needs the parent file; and a copy that has not been published yet made the
       press wait through three retries before anything played at all. */
    if (off && off.clip && !state.canEdit) {
      playClipForLine(li, off.clip);
      highlightLine(li); syncLineBtns();
      return;
    }
    /* No clip yet: cut one now and play that. Seeking inside the full recording is only a
       fallback, because a host that will not serve byte ranges cannot be seeked - which is
       what made every line start at 0:00. */
    if (off && off.t != null && !SKIP_CUT) {
      /* PLAYING NEVER READS THE WHOLE RECORDING. It used to, to cut a copy on the spot: a
         20 MB file took minutes, and every press queued another read - each one finishing
         later and starting to play on its own, which is why sound kept appearing every few
         minutes. Play from the recording where it stands, and say the copy is not made yet.
         Copies are made in one go when you leave edit mode. */
      /* ONE MESSAGE, AND NONE WHILE EDITING (v8.151.23). While editing the recording is what
         you play, so there is nothing to say. In view mode a line with no copy says one
         sentence - the four different ones it used to say are gone. */
      seekInstead(li);
      if (!state.canEdit) mkMsg("Playing from the recording \u2014 no copy for this line yet.");
      return;
    }
    state.clipLine = -1;
    if (!s && off) s = { t: off.t };
    if (!au || !s) return;
    var stop = l ? endForLine(l, li) : 1e9;

    function go() {
      stopClip();
      seekTo(au, s.t); seekWhenReady(au, s.t);
      /* WHILE EDITING THERE IS NO STOP MARKER. You are moving about the recording with the
         clock, the stop sign and rewind; a marker that says "stop at this line's end" made
         rewind pause the moment the playhead landed past it - the recording simply stuck. */
      state.segPlay = { line: li, start: s.t, end: state.canEdit ? 1e9 : stop, loop: state.segLoop };
      ensureLoop();
      au.play().catch(function () {});
      highlightLine(li);
      syncLineBtns();
  
  /* A file that is still streaming ignores a seek to a point it has not reached, and then
     plays from the top. Seek again as soon as the element says it is ready, and once more
     shortly after, so the offset always wins. */
  /* Only ever used to correct a seek that did not take - a stream that had not reached the
     point yet stays at 0 and then runs from the top. It must NEVER pull the playhead back
     once playback has moved: doing that made -5 and +5 impossible, because every press was
     undone a moment later. */
  /* THE SEEK HAS TO BE REPEATED. A 6 MB file is fetched header-first, and setting
     currentTime to a point the browser has not reached is silently ignored - the recording
     then plays from the top and the offset looks broken. So ask again, a few times a second,
     for up to five seconds. It stops the moment the seek takes, and it never pulls back a
     playhead that has already moved on by itself - so -5 and +5 are untouched. */
    }

    /* A cold file cannot be seeked: until the browser has read the header, currentTime
       refuses the value and playback starts at zero. That is why the first press played the
       whole recording from the top and later presses behaved - the second time the file was
       already in the browser's cache.
       So wait until it can be seeked, then seek and start. A short fallback keeps the button
       from feeling dead on a slow connection; the loop below corrects the position if the
       file arrives late. */
    if (au.readyState >= 1) { go(); return; }
    var started = false;
    function once() {
      if (started) return;
      started = true;
      au.removeEventListener("loadedmetadata", once);
      au.removeEventListener("canplay", once);
      au.removeEventListener("loadeddata", once);
      go();
    }
    au.addEventListener("loadedmetadata", once);
    au.addEventListener("canplay", once);
    au.addEventListener("loadeddata", once);
    try { au.load(); } catch (e) {}
    setTimeout(function () { if (!started) once(); }, 2500);
  }

  /* EVERY MESSAGE HAD NOWHERE TO GO. #mkMsg lived in an older layout and never came back
     with it, so every refusal and every failure - "set this row's start first", "the end has
     to come after the start", "upload failed" - was written into nothing. The app looked
     like it was ignoring you when it was answering. The element is made here if it is not
     on the page, and it shows as a toast for a few seconds. */
  function mkMsg(t) {
    t = t || "";
    var e = document.getElementById("mkMsg");
    if (!e) {
      e = document.createElement("div");
      e.id = "mkMsg";
      e.className = "mk-toast";
      e.setAttribute("role", "status");
      e.setAttribute("aria-live", "polite");
      document.body.appendChild(e);
    }
    e.textContent = t;
    if (t) {
      e.classList.add("on");
      clearTimeout(mkMsg._t);
      mkMsg._t = setTimeout(function () { try { e.classList.remove("on"); } catch (x) {} }, 6000);
    } else {
      e.classList.remove("on");
    }
  }

  /* ---------- marks: local storage + GitHub sync ---------- */
  var GH = "https://api.github.com/repos/akshaybangalorekar/swar/contents/marks.json";
  /* One version, not two. APP_VER was a separate build stamp that stopped being updated
     months ago, so Settings said "Build 2026-10-11a" while the footer said v5.9.3. Derived
     from APP_VERSION now, so the two can never disagree again. */
  var APP_VER = APP_VERSION;

  function getToken() { try { return localStorage.getItem("sk_gh_token") || ""; } catch (e) { return ""; } }
  function storageOK() {
    try { localStorage.setItem("sk_t", "1"); localStorage.removeItem("sk_t"); return true; } catch (e) { return false; }
  }
  function b64(str) { return btoa(unescape(encodeURIComponent(str))); }
  function unb64(b) { try { return decodeURIComponent(escape(atob((b || "").replace(/\s/g, "")))); } catch (e) { return ""; } }
  function ghHdr(tok) {
    var h = { "Accept": "application/vnd.github+json" };
    if (tok) h["Authorization"] = "Bearer " + tok;
    return h;
  }
  function saveAllLocal() {
    Object.keys(state.segments).forEach(function (k) {
      try { localStorage.setItem("sk_seg_" + k, JSON.stringify(state.segments[k])); } catch (e) {}
    });
    try { localStorage.setItem("sk_marks_saved", String(Date.now())); } catch (e) {}
  }
  /* A LESSON THAT IS GONE TAKES ITS RECORDS WITH IT (v8.151.8).
     Deleting an old raag left its offsets, its notation and its recordings list in this
     device's store, and the next push brought them back into marks.json / edits.json /
     media.json - which is what happened twice after the old भैरवी was removed. The ids are
     checked against the lessons this device knows: the app's own list, the raags list and the
     songs list, both cached, so a page that is only slow to load is not mistaken for a
     deleted one. */
  function knownLessonId(id) {
    if (lesson(id)) return true;
    try { if (userRaags().some(function (r) { return r.id === id; })) return true; } catch (e) {}
    try { if (kanthList().some(function (s) { return s.id === id; })) return true; } catch (e) {}
    return false;
  }
  function onlyKnownLessons(obj) {
    var out = {};
    Object.keys(obj || {}).forEach(function (k) { if (knownLessonId(k)) out[k] = obj[k]; });
    return out;
  }
  /* THE STORE OF A LESSON THAT IS GONE IS CLEARED (v8.151.10). The push is filtered already, so
     a deleted lesson can no longer come back into the repo; this clears this browser's own copy
     of its offsets, notation and recordings list too. It runs once the raags list has been read
     (local + repo), so a page that is only slow to load is never taken for a deleted one. */
  function pruneGoneLessons() {
    var n = 0;
    Object.keys(state.mediaEdit || {}).forEach(function (k) {
      if (!knownLessonId(k)) { delete state.mediaEdit[k]; n++; }
    });
    if (n) { try { mediaEditSave(); } catch (e) {} }
    var m = 0;
    Object.keys(state.segments || {}).forEach(function (k) {
      if (!knownLessonId(k)) { delete state.segments[k]; m++; }
    });
    if (m) { try { saveAllLocal(); } catch (e) {} }
    var d = 0;
    Object.keys(state.edits || {}).forEach(function (k) {
      if (!knownLessonId(k)) { delete state.edits[k]; d++; }
    });
    if (d) { try { saveEdits(); } catch (e) {} }
  }
  function localMarks() {
    var out = {};
    Object.keys(state.segments).forEach(function (k) {
      if (state.cleared[k]) return;
      if (!knownLessonId(k)) return;
      out[k] = normalizeLesson(state.segments[k] || {});
    });
    return out;
  }
  function mergeMarks() {
    var out = {};
    for (var a = 0; a < arguments.length; a++) {
      var src = normalizeAll(arguments[a] || {});   // never let a legacy shape pollute
      Object.keys(src).forEach(function (k) {
        out[k] = out[k] || {};          // never skip a lesson: it would drop it from the file
        var tracks = src[k] || {};
        Object.keys(tracks).forEach(function (tr) {
          out[k][tr] = out[k][tr] || {};
          var lines = tracks[tr] || {};
          Object.keys(lines).forEach(function (ln) { out[k][tr][ln] = newer(out[k][tr][ln], lines[ln]); });
        });
      });
    }
    return out;
  }
  function allMarks() { return mergeMarks(state.sharedMarks || {}, localMarks()); }
  function marksCount() {
    var m = allMarks(), n = 0;
    Object.keys(m).forEach(function (k) {
      var tracks = m[k] || {};
      Object.keys(tracks).forEach(function (tr) { n += Object.keys(tracks[tr] || {}).length; });
    });
    return n;
  }
  // Every message here is written to be understood by a child: say what happened,
  // say whether anything was lost, say what happens next. No jargon, no codes alone.
  function syncWords(key, st) {
    if (key === "net") return "No internet right now. Your timings are safe on this device. I\u2019ll try again in a moment.";
    if (key === "noreach") return "I can\u2019t reach the internet to check for new timings, so I\u2019m showing the timings saved on this device" +
      (sharedCachedAt() ? " (from " + new Date(sharedCachedAt()).toLocaleString() + ")" : "") + ". I\u2019ll try again in a moment.";
    if (key === "noread") return "I found the timings on the internet but couldn\u2019t read them, so I\u2019m showing the copy saved on this device" +
      (sharedCachedAt() ? " (from " + new Date(sharedCachedAt()).toLocaleString() + ")" : "") + ". I\u2019ll try again in a moment.";
    if (key === "unreadable") return "I couldn\u2019t read the timings on the internet, so I didn\u2019t save anything just now. Nothing was lost. I\u2019ll try again in a moment.";
    if (key === "would-drop") return "I stopped saving because it would have erased some timings. Nothing was lost. I\u2019ll try again in a moment.";
    if (key === "savefail") return "Saving didn\u2019t work" + (st ? " (error " + st + ")" : "") + ". Your timings are safe on this device. I\u2019ll try again in a moment.";
    if (key === "notoken") return "This device can show the timings but can\u2019t save new ones.";
    return "";
  }
  function activeProblem() { return state.pushProblem || state.pullProblem || null; }

  // a slim note under the header, shown only when something is wrong
  /* Being offline is not a fault - the app is built to work offline. It used to raise a
     full-width amber bar across the top saying so, while the footer said "Not saved to
     GitHub yet" at the same time: two messages about one fact, one of them shouting. A
     benign offline state now says nothing in the header; the footer carries it quietly.
     A REAL problem - a save that failed, a pull that could not be read - still raises the bar. */
  function benignSync(key) { return key === "noreach" || key === "noread"; }
  function renderSyncNote() {
    var host = document.querySelector(".sk-head");
    if (!host) return;
    var el = document.getElementById("syncNote");
    var key = activeProblem();
    try { renderTabs(); } catch (e) {}
    try { showSavedAt(); } catch (e) {}
    if (!key || benignSync(key)) { if (el && el.parentNode) el.parentNode.removeChild(el); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "syncNote"; el.className = "sk-syncnote"; el.setAttribute("role", "status");
      host.parentNode.insertBefore(el, host.nextSibling);
    }
    var txt = syncWords(key, state.pushProblem === key ? state.pushProblemStatus : "");
    if (el.textContent !== txt) el.textContent = txt;
  }
  function setSyncProblem(which, key, st) {
    if (which === "push") { state.pushProblem = key || null; state.pushProblemStatus = key ? (st || "") : ""; }
    else { state.pullProblem = key || null; }
    renderSyncNote();
    updateMarksMsg();
  }

  function updateMarksMsg(res, st) {
    var p = 0, l = 0;
    try { p = +localStorage.getItem("sk_marks_pushed") || 0; l = +localStorage.getItem("sk_marks_pulled") || 0; } catch (e) {}
    function T(x) { return x ? new Date(x).toLocaleTimeString() : "not yet"; }
    var el = $("#setStatus");
    if (!el) return;
    var key = activeProblem();
    if (key) { el.textContent = "\u26a0 " + syncWords(key, state.pushProblemStatus); return; }
    if (!getToken()) { el.textContent = "This device can show the timings but can\u2019t save new ones. Last checked " + T(l) + "."; return; }
    el.textContent = "\u2713 All good \u2014 " + marksCount() + " timings saved, and every device has them. Last checked " + T(l) + " \u00b7 last saved " + T(p) + ".";
  }

  // GET marks.json from GitHub -> { sha, data }
  function ghGet(tok, url) {
    return fetch((url || GH) + "?t=" + Date.now(), { cache: "no-store", headers: ghHdr(tok) }).then(function (r) {
      if (r.status === 404) return { sha: null, data: {}, ok: true };
      if (!r.ok) { var e = new Error("http"); e.status = r.status; throw e; }
      return r.json().then(function (j) {
        var data = null;
        try { data = JSON.parse(unb64(j.content || "")); } catch (e) { data = null; }
        if (!data || typeof data !== "object") return { sha: j.sha || null, data: null, ok: false };
        return { sha: j.sha || null, data: data, ok: true };
      });
    });
  }

  function pushMarks(cb) {
    var tok = getToken();
    if (!tok) { if (cb) cb("no-token"); return; }
    ghGet(tok).then(function (cur) {
      // A push must always start from the server copy. If we could not read it,
      // STOP: writing now would overwrite every mark this device does not hold.
      if (!cur.ok) { if (cb) cb("unreadable"); return; }
      var merged = mergeMarks(cur.data || {}, localMarks());
      // belt and braces: a push may add to the file, never remove a lesson from it
      var lost = Object.keys(cur.data || {}).filter(function (k) { return !(k in merged); });
      if (lost.length) { if (cb) cb("would-drop", lost.join(", ")); return; }
      var body = { message: "Update line marks", branch: "main", content: b64(JSON.stringify(merged, null, 1)) };
      if (cur.sha) body.sha = cur.sha;
      var h = ghHdr(tok); h["Content-Type"] = "application/json";
      return fetch(GH, putBody(h, JSON.stringify(body)));
    }).then(function (r) {
      if (r && r.ok) { try { localStorage.setItem("sk_marks_pushed", String(Date.now())); } catch (e) {} noteSavedAt(Date.now()); if (cb) cb("ok"); }
      else if (cb) cb("fail", r && r.status);
    }).catch(function (e) { if (cb) cb(e && e.status ? "fail" : "net", e && e.status); });
  }

  var pushTimer = 0, pushing = false, dirty = false;
  function schedulePush(delay) {
    dirty = true;                    /* same reason as the edits flag above */
    if (!getToken()) return;
    if (pushTimer) return;
    pushTimer = setTimeout(function () { pushTimer = 0; flushPush(); }, delay || 2000);
  }
  function flushPush() {
    if (!getToken()) { updateMarksMsg(); return; }
    if (!dirty) { updateMarksMsg(); return; }
    if (pushing) { schedulePush(1500); return; }
    pushing = true;
    pushMarks(function (r, st) {
      pushing = false;
      if (r === "ok") dirty = false; else schedulePush(8000);
      setSyncProblem("push", r === "ok" ? null
        : r === "net" ? "net"
        : r === "unreadable" ? "unreadable"
        : r === "would-drop" ? "would-drop"
        : r === "fail" ? "savefail"
        : null, st);
    });
  }
  function autoSaveTick() {
    saveAllLocal(); updateMarksMsg(); flushPush();
    /* anything that did not reach the repo gets another go, quietly */
    try { retryQueued(); } catch (e) {}
  }

  function marksFreshness(m) {
    var best = 0;
    Object.keys(m || {}).forEach(function (k) {
      var tracks = m[k] || {};
      Object.keys(tracks).forEach(function (tr) {
        var lines = tracks[tr] || {};
        Object.keys(lines).forEach(function (ln) { var a = (lines[ln] || {}).at || 0; if (a > best) best = a; });
      });
    });
    return best;
  }
  function fetchPublic(url) {
    return fetch(url, { cache: "no-store" })
      .then(function (r) { if (!r.ok) { var e = new Error("http"); e.status = r.status; throw e; } return r.json(); })
      .catch(function () { return null; });
  }
  /* A READ THAT FAILS WITH THE TOKEN IS TRIED AGAIN WITHOUT IT (v8.151.56). An expired token,
     or one that cannot read this repo, blocked every pull: the app showed an empty library
     while the data sat in the repo, which is public. */
  function pubJson(fileName) {
    return Promise.all([
      fetchPublic(fileName + "?t=" + Date.now()),
      fetchPublic("https://raw.githubusercontent.com/akshaybangalorekar/swar/main/" + fileName + "?t=" + Date.now())
    ]).then(function (b) {
      var a = b[0], c = b[1];
      if (!a) return c;
      if (!c) return a;
      return (fileName === "marks.json") ? (marksFreshness(a) >= marksFreshness(c) ? a : c) : a;
    });
  }
  function pullMarks(cb) {
    var tok = getToken();
    var badRead = false;
    var p = tok
      ? ghGet(tok).then(function (cur) { if (!cur.ok) { badRead = true; return null; } return cur.data; })
              .catch(function () { badRead = true; return null; })
      : Promise.resolve(null);
    p = p.then(function (d) { return d || pubJson("marks.json"); });
    p.then(function (j) {
      if (j === null || typeof j !== "object") { state.pullFailed = true; setSyncProblem("pull", badRead ? "noread" : "noreach"); if (cb) cb("fail"); retryPull(); return; }
      /* MERGE, do not replace.
         This used to overwrite what the device already held with whatever came back. So if a
         push had failed - an expired token, a flat connection, a tab closed mid-save - the
         next pull quietly replaced the newer local times with the older server copy, and the
         offsets disappeared with no error anywhere. mergeMarks keeps whichever entry is newer
         per line, so a pull can add to what is here but can never take a newer time away. */
      state.sharedMarks = mergeMarks(normalizeAll(j), state.sharedMarks || {});
      noteSavedAt(newestAt(j));
      saveSharedCache();
      try { localStorage.setItem("sk_marks_pulled", String(Date.now())); } catch (e) {}
      // Redraw the open lesson with the marks we just loaded. This used to call an
      // undefined helper, which threw - so the marks arrived but the page was never
      // redrawn (no timings on screen) and the failure was reported as "no internet".
      try {
        if (state.lessonId && GROUPS.indexOf(state.group) >= 0 && lesson(state.lessonId)) renderStage(lesson(state.lessonId));
      } catch (e) {}
      state.pullFailed = false;
      pullTries = 0;
      setSyncProblem("pull", null);
      updateMarksMsg();
      if (cb) cb("ok");
    }).catch(function () { state.pullFailed = true; setSyncProblem("pull", "noreach"); if (cb) cb("fail"); retryPull(); });
  }
  var pullTries = 0;
  function retryPull() {
    if (pullTries >= 3) return;
    pullTries++;
    setTimeout(function () { pullMarks(); }, 3000 * pullTries);
  }
  function closeSettings() {
    var m = $("#skSettings"); if (m) m.classList.remove("on");
  }
  /* ---------- the settings PIN ----------
     Settings holds the switch that allows editing, so it is locked. The PIN is fixed, as asked,
     and the door stays open for the rest of the session once it has been entered. */
  /* No PIN. Settings is a panel of choices, not a vault; the thing it guarded was
     one checkbox, and asking for four digits to reach it made the common case - editing
     your own notation - feel like breaking in. */

  /* Settings opens freely. Only the switch that ALLOWS EDITING is behind the PIN - that is
     the one control that can let a page be changed by accident, and it is the only thing the
     PIN was ever protecting. The theme, the token, the history and the prompt are all
     harmless to look at and are now reachable without it. */
  function openSettings() {
    var box = $("#skSettingsBox"); if (!box) return;
    buildSettings();
  }


  /* the PIN, asked only when editing is being switched on */
  /* ---------- leaving edit mode: save what is on the page, then push ----------
     Everything typed is committed FIRST, through the same Save the button uses - there is
     one way text is saved, not two. Then every store is written and pushed: the offsets
     (marks), the notation (edits) and the media list that holds the audio and video links.
     Only then are the clips cut, because they are cut from the offsets just saved. */
  function commitOpenEditors() {
    var n = 0, done = [];
    var tas = [];
    try { tas = Array.prototype.slice.call(document.querySelectorAll("textarea.dirty")); } catch (e) {}
    tas.forEach(function (ta) {
      var f = ta && ta._commit;
      if (!f || done.indexOf(f) >= 0) return;        // a grid's two boxes share one commit
      done.push(f);
      try { f(); n++; } catch (e) {}
    });
    return n;
  }
  function savePageAndPush(lid, sect) {
    var committed = 0;
    try { committed = commitOpenEditors(); } catch (e) {}
    try { saveAllLocal(); } catch (e) {}            // this device's offsets
    try { saveEdits(); } catch (e) {}               // the notation
    try { mediaEditSave(); } catch (e) {}           // the audio and video links
    try { flushPush(); } catch (e) {}               // offsets -> marks.json
    try { flushEdits(); } catch (e) {}              // notation -> edits.json
    try { mediaSchedulePush(); } catch (e) {}       // links -> media.json
    /* no cut here: the copy was cut when its offset was set (cutSoon) */
    try { reportAfterPush(0); } catch (e) {}         // and say whether it reached the repo
    return committed;
  }

  /* Report the outcome of the push that leaving edit mode started. Silence was the
     problem: the work was safe on the device either way, but there was no way to know
     whether the repo had it. Polls until the pushes have settled. */
  function reportAfterPush(attempt) {
    attempt = attempt || 0;
    var busy = false;
    try { busy = !!(pushing || dirty || editPushing || editDirty); } catch (e) {}
    if (busy && attempt < 14) { setTimeout(function () { reportAfterPush(attempt + 1); }, 700); return; }
    if (!getToken()) {
      mkMsg("Saved on this device \u2014 there is no GitHub token, so nothing was pushed to the repo.");
      return;
    }
    if (state.pushProblem) {
      mkMsg("Saved on this device, but the push did not go through (" + state.pushProblem + "). It will be tried again.");
      return;
    }
    mkMsg("Saved and pushed to the repo.");
  }

  function applyEditToggle(on) {
    var was = state.canEdit;
    /* Save before the redraw takes the editors away, and only when we are LEAVING edit. */
    if (was && !on) { try { savePageAndPush(); } catch (e) {} }
    setEditPage(on ? pageKeyNow() : "");
    if (!state.canEdit) state.editOpen = {};          // pens away, every editor closed
    var l = state.lessonId && lesson(state.lessonId);
    if (l) renderStage(l);
    /* THE RAIL CARRIES EDIT-ONLY CONTROLS - "+ Add Raag", "+ Add a song", the rename and
       remove buttons on a bandish. Redrawing only the page left them missing until some
       other action happened to redraw the rail. */
    try { renderList(); } catch (e) {}
  }

  /* --------------------------------------------------------------------------
     HOW MANY TIMINGS ARE ACTUALLY HERE, AND WHEN THEY LAST ARRIVED

     When offsets do not appear it is impossible to tell from the page whether they
     were never saved, saved but not pulled, or pulled and then replaced. This says
     the number plainly and offers to fetch them again, so the question is answered
     by looking rather than guessing.
     -------------------------------------------------------------------------- */
  function timingCount() {
    var n = 0, m = state.sharedMarks || {};
    Object.keys(m).forEach(function (les) {
      var tr = m[les] || {};
      Object.keys(tr).forEach(function (t) {
        var lines = tr[t] || {};
        Object.keys(lines).forEach(function (ln) {
          var e = lines[ln];
          if (!e || e.del) return;
          if (typeof e.t === "number") { n++; return; }
          if (e.takes && e.takes.length) n++;
        });
      });
    });
    return n;
  }

  /* --------------------------------------------------------------------------
     A COPY OF THE TIMINGS YOU CAN HOLD

     The times live in two places - the file on GitHub and this device's storage - and when
     the two disagree the device can lose. A file on the computer is the one copy nothing in
     the app can overwrite. This saves one, and puts one back.
     -------------------------------------------------------------------------- */
  function timingBackup() {
    /* A FULL copy of this device, not just the timings.
       Each web address has its own storage, so moving from github.io to a new address leaves
       everything behind: the bandishes you added, the raags you created, the recordings you
       attached, the photos. The first version of this saved only timings, which is why a
       bandish could not be carried across. */
    var payload = {
      app: "swarasadhana", kind: "full", saved: new Date().toISOString(),
      version: APP_VERSION,
      marks: state.sharedMarks || {},
      local: state.segments || {},
      edits: state.edits || {},
      raags: (function () { try { return userRaags(); } catch (e) { return []; } })(),
      mediaEdit: state.mediaEdit || {},
      photos: state.photos || {},
      noAudio: (function () { try { return JSON.parse(localStorage.getItem("sk_noaudio") || "{}") || {}; } catch (e) { return {}; } })(),
      manch: state.manch || [],
    };
    var blob = new Blob([JSON.stringify(payload, null, 1)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "swarasadhana-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    mkMsg("Saved a copy of " + timingCount() + " timings to your downloads.");
  }
  function timingRestore(file, msgEl) {
    var fr = new FileReader();
    fr.onerror = function () { if (msgEl) msgEl.textContent = "Could not read that file."; };
    fr.onload = function () {
      var j = null;
      try { j = JSON.parse(String(fr.result || "")); } catch (e) {}
      if (!j || !j.marks) { if (msgEl) msgEl.textContent = "That does not look like a timings file."; return; }
      var before = timingCount();
      state.sharedMarks = mergeMarks(state.sharedMarks || {}, normalizeAll(j.marks));
      /* the rest of the device: bandishes, raags, attached recordings, photos, manch */
      try { if (j.edits) { state.edits = mergeEdits(state.edits || {}, j.edits); saveEdits(); } } catch (e) {}
      try {
        if (j.raags && j.raags.length) {
          var have = {}; userRaags().forEach(function (r) { have[r.id] = 1; });
          var list = userRaags();
          j.raags.forEach(function (r) { if (r && r.id && !have[r.id]) { list.push(r); have[r.id] = 1; } });
          saveUserRaags(list);
        }
      } catch (e) {}
      try {
        if (j.mediaEdit) {
          state.mediaEdit = state.mediaEdit || {};
          Object.keys(j.mediaEdit).forEach(function (k) {
            if (!state.mediaEdit[k]) { state.mediaEdit[k] = j.mediaEdit[k]; return; }
            var a = state.mediaEdit[k], b = j.mediaEdit[k];
            a.hidden = a.hidden || []; a.added = a.added || [];
            (b.hidden || []).forEach(function (id) { if (a.hidden.indexOf(id) < 0) a.hidden.push(id); });
            (b.added || []).forEach(function (m) {
              if (!a.added.some(function (x) { return x.id === m.id; })) a.added.push(m);
            });
            if (b.renamed) { a.renamed = a.renamed || {}; Object.keys(b.renamed).forEach(function (id) { a.renamed[id] = b.renamed[id]; }); }
          });
          mediaEditSaveAndPush();
        }
      } catch (e) {}
      try { if (j.photos) { state.photos = state.photos || {}; Object.keys(j.photos).forEach(function (k) { if (!state.photos[k]) state.photos[k] = j.photos[k]; }); photoSaveLocal(); } } catch (e) {}
      try {
        if (j.noAudio) {
          var na = JSON.parse(localStorage.getItem("sk_noaudio") || "{}") || {};
          Object.keys(j.noAudio).forEach(function (k) { na[k] = j.noAudio[k]; });
          localStorage.setItem("sk_noaudio", JSON.stringify(na));
        }
      } catch (e) {}
      try {
        if (j.manch && j.manch.length) {
          state.manch = state.manch || [];
          var mh = {}; state.manch.forEach(function (m) { mh[m.id || m.name] = 1; });
          j.manch.forEach(function (m) { if (m && !mh[m.id || m.name]) state.manch.push(m); });
        }
      } catch (e) {}
      if (j.local && typeof j.local === "object") {
        Object.keys(j.local).forEach(function (k) { state.segments[k] = j.local[k]; });
      }
      saveSharedCache(); saveAllLocal();
      schedulePush(600);
      var after = timingCount();
      if (msgEl) msgEl.textContent = "Restored \u2014 " + before + " became " + after + " timings.";
      buildSettings();
      try { var l = lesson(state.lessonId); if (l) renderStage(l); } catch (e) {}
    };
    fr.readAsText(file);
  }


  /* --------------------------------------------------------------------------
     WHY IS IT NOT SAVING

     "The token has no expiry" and "the token is on this device and can write" are
     different claims. A token can be perfect and still be absent, entered on another
     device, entered with a typo, or created without Contents: Read and write.

     One real call settles which. It reads the repo - it never writes - and reports
     what GitHub actually answered, including the token's scopes when it gives them.
     -------------------------------------------------------------------------- */
  function testConnection() {
    var out = $("#syncTestMsg");
    var say = function (t, bad) {
      if (!out) return;
      out.textContent = t;
      out.className = "set-msg" + (bad ? " bad" : "");
    };
    var tok = getToken();
    if (!tok) {
      say("No token is saved in this browser at all. That is why nothing can be saved. " +
          "Paste it below and press Save.", true);
      return;
    }
    var tail = tok.slice(-4), head = tok.slice(0, 4);
    say("Testing the token ending " + tail + " (" + tok.length + " characters)\u2026");
    fetch("https://api.github.com/repos/akshaybangalorekar/swar", {
      cache: "no-store", headers: ghHdr(tok)
    }).then(function (r) {
      var sc = r.headers.get("x-oauth-scopes");
      if (r.ok) {
        say("Connected. The token can see the repo" +
            (sc ? ". Scopes: " + sc : ". It is a fine-grained token, so its permissions are set on GitHub, not in a scope list.") +
            ". If saving still fails, the token can read but not write \u2014 it needs Contents: Read and write.");
        return;
      }
      /* THE THREE ANSWERS THAT MEAN SOMETHING DIFFERENT, in words - no bare numbers. */
      if (r.status === 401) { say("GitHub rejected the token. It has been revoked, deleted, or has a typo. Make a new one.", true); return; }
      if (r.status === 403) { say("GitHub refused. Either the token lacks Contents: Read and write, or the API is rate-limited for a few minutes.", true); return; }
      if (r.status === 404) { say("GitHub cannot see the repository with this token. The token was probably created without access to akshaybangalorekar/swar.", true); return; }
      say("GitHub refused the request \u2014 " + ghWhy(r.status) + ".", true);
    }).catch(function () {
      say("Could not reach GitHub at all. Check the internet connection on this device.", true);
    });
  }

  function timingPanel() {
    var n = timingCount();
    var pulled = "";
    try {
      var p = +localStorage.getItem("sk_marks_pulled") || 0;
      if (p) pulled = new Date(p).toLocaleString("en-IN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" });
    } catch (e) {}
    var bad = state.pullFailed ? " &mdash; the last fetch failed" : "";
    return '<div class="set-timings">' +
      '<b>' + n + '</b> timing' + (n === 1 ? "" : "s") + ' on this device' +
      (pulled ? '<span class="dim"> &middot; last loaded ' + esc(pulled) + '</span>' : '<span class="dim"> &middot; never loaded from GitHub</span>') +
      (bad ? '<span class="bad">' + bad + '</span>' : '') +
      '<div class="set-actions"><button class="sk-btn" id="setReloadMarks">Load timings from GitHub</button>' +
      '<button class="sk-btn" id="setSaveMarks">Save a copy</button>' +
      '<button class="sk-btn" id="setTestSync">Test the connection</button></div>' +
      '<div class="set-msg" id="syncTestMsg"></div>' +
      '<label class="sk-btn set-restore">Put a copy back<input type="file" id="setRestoreMarks" accept=".json,application/json" hidden></label>' +
      '<div class="set-msg" id="setReloadMsg"></div>' +
      '</div>';

  }

  /* ==========================================================================
     WHAT IS ACTUALLY IN THE REPO
     Removing a recording from a page leaves it in the repository: the mp3 stays in
     audio/ until it is deleted there. That is why a file the owner had "removed" still
     answered "that name is already in the repo" when he uploaded it again. This lists what the
     repo holds and says, for each file, whether any page still points at it.
     ========================================================================== */
  var REPO_TREE = null;
  function repoApiUrl(path) {
    return "https://api.github.com/repos/akshaybangalorekar/swar/" + path;
  }
  function repoHeaders() { return ghHdr(getToken()); }
  function idsUsedAnywhere() {
    var used = {};
    D.lessons.forEach(function (l) {
      (l.media || []).forEach(function (m) { if (m && m.id) used[m.id] = l.title || l.id; });
    });
    Object.keys(state.mediaEdit || {}).forEach(function (lid) {
      var e = state.mediaEdit[lid] || {};
      (e.added || []).forEach(function (m) { if (m && m.id) used[m.id] = (lesson(lid) || {}).title || lid; });
    });
    return used;
  }
  /* Listed through /contents, folder by folder: that is the call the app already makes
     everywhere else, so it works with the same token and the same permissions. */
  function repoListDir(path, cb) {
    /* NO CACHED LISTING. GitHub's CDN answers a directory from cache for about a minute, so a
       file deleted a second ago came back in the list. The stamp makes every read a new one. */
    var url = repoApiUrl("contents/" + encodeURI(path)) + "?ref=main&t=" + Date.now();
    fetch(url, { headers: repoHeaders(), cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { cb(Array.isArray(j) ? j : null); })
      .catch(function () { cb(null); });
  }
  function repoAudioList(cb) {
    repoListDir("audio", function (top) {
      if (!top) { cb(null); return; }
      var files = top.filter(function (x) { return x.type === "file" && /\.mp3$/i.test(x.name); });
      var dirs = top.filter(function (x) { return x.type === "dir"; });
      if (!dirs.length) { cb(files); return; }
      var left = dirs.length, all = files.slice();
      dirs.forEach(function (d) {
        repoListDir("audio/" + d.name, function (sub) {
          if (sub) {
            sub.filter(function (x) { return x.type === "file" && /\.mp3$/i.test(x.name); })
               .forEach(function (x) { all.push(x); });
          }
          if (--left === 0) cb(all);
        });
      });
    });
  }
  /* ---------- A FILE AND THE PAGES THAT POINT AT IT ----------
     Deleting an mp3 from the repository left every recording that pointed at it still sitting on
     its page - the file was gone, the chip stayed, and the page offered something that could not
     play. The two are one thing: when the file goes, the recordings that used it go with it. */
  function hideRecordingsForFile(fileId, cb) {
    var touched = 0;
    D.lessons.forEach(function (l) {
      if (!l || !l.media || !l.media.length) return;
      var hits = [];
      l.media.forEach(function (m) {
        if (!m) return;
        if (String(m.id) === String(fileId) || String(m.aid) === "f_" + fileId) hits.push(m);
      });
      if (!hits.length) return;
      var e = mediaEditFor(l.id);
      hits.forEach(function (m) {
        var key = aidOf(m) || m.id;
        if (e.hidden.indexOf(key) < 0) e.hidden.push(key);
        if (e.hidden.indexOf(m.id) < 0) e.hidden.push(m.id);
      });
      /* an uploaded one is ours to remove outright */
      e.added = (e.added || []).filter(function (x) {
        return String(x.id) !== String(fileId) && String(x.aid) !== "f_" + fileId;
      });
      touched++;
    });
    if (!touched) { if (cb) cb(0); return; }
    try { applyAdds(); } catch (e1) {}
    D.lessons.forEach(function (l) { try { applyMediaEdits(l); } catch (e2) {} });
    try { mediaEditSaveAndPush(); } catch (e3) {}
    try { renderList(); renderStage(lesson(state.lessonId)); } catch (e4) {}
    if (cb) cb(touched);
  }

  function renderRepoFiles() {
    var host = document.getElementById("repoFiles");
    if (!host) return;
    host.innerHTML = '<div class="set-msg">Reading the repository\u2026</div>';
    repoAudioList(function (list) {
      if (!list) {
        host.innerHTML = '<div class="set-msg bad">Could not read the repository. Add a GitHub token above.</div>';
        return;
      }
      var used = idsUsedAnywhere();
      var rows = list.map(function (f) {
        var id = f.path.replace(/^audio\//, "").replace(/\.mp3$/i, "");
        var owner = used[id] || null;
        var kb = Math.max(1, Math.round((f.size || 0) / 1024));
        /* EVERY FILE CAN BE DELETED. A file a page still uses is offered too - the owner asked
           for that - but it says which page will lose its recording before it goes. */
        return '<div class="repo-row' + (owner ? "" : " orphan") + '">' +
          '<span class="repo-name" title="' + esc(f.path) + '">' + esc(f.path.replace(/^audio\//, "")) + "</span>" +
          '<span class="repo-kb">' + kb + " KB</span>" +
          '<span class="repo-use">' + (owner ? "used by " + esc(String(owner)) : "not used by any page") + "</span>" +
          '<button class="sk-btn repo-del" data-path="' + esc(f.path) + '" data-use="' + esc(String(owner || "")) + '" type="button">Delete</button>' +
          "</div>";
      }).join("");
      var orphans = list.filter(function (f) {
        var id = f.path.replace(/^audio\//, "").replace(/\.mp3$/i, "");
        return !used[id];
      }).length;
      host.innerHTML = '<div class="repo-sum">' + list.length + " files in the repo \u00b7 " +
        orphans + " not used by any page" +
        '<button class="sk-btn repo-refresh" id="repoRefresh" type="button" title="Read the repository again">\u21bb Refresh</button>' +
        "</div>" + rows;
      var rf = host.querySelector("#repoRefresh");
      if (rf) rf.onclick = function () { renderRepoFiles(); };
      Array.prototype.forEach.call(host.querySelectorAll(".repo-del"), function (b) {
        b.onclick = function () {
          var path = b.dataset.path, used = b.dataset.use || "";
          askConfirm("Delete this file from the repository?\n\n" + path + "\n\n" +
            (used ? "A page still uses it: " + used + ". That page will lose its recording." :
                    "No page uses it.") +
            "\n\nThis cannot be undone from the app.",
            function () {
              /* the app already knows how to delete one of its own mp3s - same token, same
                 call, the same one the x on a recording uses. Doing it a second way here is
                 what made this refuse. */
              var id = path.replace(/^audio\//, "").replace(/\.mp3$/i, "");
              MEDIA.deleteFile(id, function (ok) {
                if (!ok) return;
                /* the row disappears at once, then the list is read again to be sure */
                try { var row = b.parentElement; if (row && row.parentElement) row.parentElement.removeChild(row); } catch (e) {}
                /* the pages that pointed at this file stop offering it, in the same breath */
                hideRecordingsForFile(id, function (n) {
                  try {
                    mkMsg("Deleted " + id + " from the repo" +
                      (n ? ", and took it off " + n + " page" + (n === 1 ? "" : "s") + "." : "."));
                  } catch (e) {}
                });
                setTimeout(function () { try { renderRepoFiles(); } catch (e) {} }, 400);
              });
            });
        };
      });
    });
  }

  function buildSettings() {
    var box = $("#skSettingsBox"); if (!box) return;
    var m = $("#skSettings"); if (m) m.classList.add("on");

    /* Two things in here can change the app or its connection: the switch that allows
       editing, and the GitHub token. Both sit behind the same PIN. Everything else -
       the theme, the history, the project prompt - is harmless to look at, so it is
    /* One switch, then everything else folded away. Settings had grown to a wall of buttons
       and notes, most of which are looked at once and never again. */
    box.innerHTML =
      '<div class="set-h">Settings</div>' +

      /* Getting started: always available, never in the way. This is the card that used to
         sit on top of the page until it was dismissed. */
      /* the guru\u2019s name lives here now, not on the banner */
      '<details class="set-sec" id="setRepo"><summary>Repo files \u2014 what is actually stored</summary>' +
        '<p class="set-note">Every mp3 in the repository, and which page each one belongs to. Deleting a file here also removes the recordings that used it.</p>' +
        '<div id="repoFiles" class="repo-files"></div>' +
      '</details>' +

      '<details class="set-sec" id="setRules"><summary>Rules \u2014 \u0924\u093e\u0932, \u0924\u093e\u0928, \u0932\u092f\u0915\u093e\u0930\u0940</summary>' +
        '<p class="set-note">The rules that used to sit above those pages.</p>' +
        rulesHTML("taal") + rulesHTML("laikari") + rulesHTML("tana") +
      '</details>' +

      '<details class="set-sec" open><summary>Guru</summary>' +
        '<p class="set-note"><b>Guru: Viraj Salvi</b> \u00b7 Gwalior Gharana</p>' +
        '<p class="set-note">स्वरसाधना is a personal practice book: the notation, the recordings and the timings are kept here, and sync to your own repository.</p>' +
      '</details>' +

      '<details class="set-sec"><summary>Getting started</summary>' +
        '<div class="set-gs">' +
          '<div class="gs-i"><b>1.</b> Pick a raag on the left, then a page \u2014 \u0906\u0930\u094b\u0939, \u092e\u0941\u0915\u094d\u0924 \u0906\u0932\u093e\u092a, \u0932\u092f\u0915\u093e\u0930\u0940, \u0924\u093e\u0928, \u092c\u0902\u0926\u093f\u0936.</div>' +
          '<div class="gs-i"><b>2.</b> Tap <b>\u25b6</b> beside a line to hear just that line. <b>\u22125</b> and <b>+5</b> nudge it. The <b>\u23f1</b> sets where that line starts.</div>' +
          '<div class="gs-i"><b>3.</b> To change anything, switch <b>Edit</b> on at the top right \u2014 it applies to the page you are on. It switches itself off after 15 minutes idle, and never while a field has unsaved text.</div>' +
          '<div class="gs-i"><b>4.</b> The <b>\u2913</b> beside a raag exports all of it as a PDF you can save or share.</div>' +
          '<div class="gs-i"><b>5.</b> \u0928\u093f\u0924\u094d\u092f \u0938\u093e\u0927\u0928\u093e is today\u2019s practice \u2014 write your own lines and tick them off.</div>' +
          '<div class="gs-i"><b>6.</b> On a tablet or phone, swipe in from the left edge to bring the list out.</div>' +
        '</div>' +
      '</details>' +
      
      '<details class="set-sec"><summary>Sync</summary>' +
        timingPanel() +
        '<p class="set-note">Status: <span id="setStatus"></span></p>' +
      '</details>' +

      '<details class="set-sec"><summary>GitHub token</summary>' +
        '<input id="setToken" class="set-input" type="password" autocomplete="off" placeholder="github_pat_\u2026">' +
        '<div class="set-actions">' +
          '<button class="sk-btn" id="setSave">Save</button>' +
          '<button class="sk-btn" id="setSync">Sync now</button>' +
          '<button class="sk-btn" id="setTake">Use server copy</button>' +
          '<button class="sk-btn" id="setClear">Remove</button>' +
        '</div>' +
        '<div class="set-msg" id="setMsg"></div>' +
        '<p class="set-note dim">Scope: the <b>swar</b> repo only, permission <b>Contents: Read and write</b>. ' +
          'Kept in this browser only \u2014 closing Settings keeps it.</p>' +
      '</details>' +

      '<details class="set-sec"><summary>Delete</summary>' +
        '<p class="set-note">These delete for good, and you are asked to confirm each one.</p>' +
        '<div class="set-actions">' +
          '<button class="sk-btn" id="delRaagBtn" type="button">Delete a raag</button>' +
          '<button class="sk-btn" id="delKanthBtn" type="button">Delete a \u0915\u0902\u0920\u0938\u094d\u0925 song</button>' +
          '<button class="sk-btn" id="delBandishBtn" type="button">Delete a bandish</button>' +
        '</div>' +
        '<div class="set-msg" id="delMsg"></div>' +
      '</details>' +

      '<details class="set-sec"><summary>Appearance</summary>' + themePicker() + '</details>' +

      '<details class="set-sec"><summary>Help \u2014 how to write the notation</summary>' +
        '<div id="setHelpSlot" class="set-help"></div>' +
      '</details>' +

      (storageOK() ? '' : '<p class="set-warn">\u26a0 This browser is blocking local storage, so the token and your marks cannot be kept. Leave Private Browsing (or allow cookies for this site), then enter the token again.</p>') +

      '<div class="set-actions"><button class="sk-btn" id="setClose">Close</button></div>' +
      '<p class="set-note dim">Build ' + APP_VER + '</p>';
    var m = $("#skSettings"); if (m) m.classList.add("on");
    var ti = $("#setToken");
    if (getToken()) ti.placeholder = "Token saved (enter a new one to replace)";
    $("#setSave").onclick = function () {
      setTimeout(function () { try { retryQueued(); } catch (e) {} }, 400);
      var v = (ti.value || "").trim();
      if (!v) { $("#setMsg").textContent = "Enter a token first"; return; }
      try { localStorage.setItem("sk_gh_token", v); } catch (e) {}
      if (!getToken()) { $("#setMsg").textContent = "This browser will not store the token \u2014 local storage is blocked."; return; }
      ti.value = ""; ti.placeholder = "Token saved";
      $("#setMsg").textContent = "Checking the token\u2026";
      pullMarks(function (pr) {
        if (pr !== "ok") { $("#setMsg").textContent = "Could not read marks with this token \u2014 check the token and its access to this repo."; updateMarksMsg("fail"); return; }
        dirty = true;
        /* everything edited before this token existed is still owed, so send it now rather
           than waiting for the next change to remind the app */
        editDirty = true;
        try { flushEdits(); } catch (e) {}
        pushMarks(function (r, st) {
          $("#setMsg").textContent = r === "ok"
            ? "Connected \u2014 marks now save automatically"
            : "Save failed \u2014 " + ghWhy(st) + ".";
          updateMarksMsg(r, st);
        });
      });
    };
    $("#setSync").onclick = function () {
      $("#setMsg").textContent = "Syncing\u2026";
      pullMarks(function () {
        dirty = true;
        pushMarks(function (r, st) {
          $("#setMsg").textContent = r === "ok" ? "Synced \u2014 marks are up to date." : "Sync failed \u2014 " + ghWhy(st) + ".";
          updateMarksMsg(r, st);
        });
      });
    };
      var sv = $("#setSaveMarks"); if (sv) sv.onclick = timingBackup;
      var rs = $("#setRestoreMarks");
      if (rs) rs.onchange = function () {
        var f = rs.files && rs.files[0];
        if (f) timingRestore(f, $("#setReloadMsg"));
        rs.value = "";
      };
    var ts2 = $("#setTestSync"); if (ts2) ts2.onclick = testConnection;
    var rm = $("#setReloadMarks");
    if (rm) rm.onclick = function () {
      var msg = $("#setReloadMsg");
      if (msg) { msg.textContent = "Asking GitHub\u2026"; msg.className = "set-msg"; }
      pullMarks(function (r) {
        if (msg) {
          msg.textContent = r === "ok"
            ? "Loaded " + timingCount() + " timings from GitHub."
            : "Could not reach GitHub. The token in Settings may be missing or expired.";
          msg.className = "set-msg " + (r === "ok" ? "" : "bad");
        }
        buildSettings();
        try { var l = lesson(state.lessonId); if (l) renderStage(l); } catch (e) {}
      });
    };
    $("#setTake").onclick = function () {
      if (!window.confirm("Replace this device's line marks with the copy from GitHub?")) return;
      $("#setMsg").textContent = "Taking the GitHub copy\u2026";
      pullMarks(function (pr) {
        if (pr !== "ok") { $("#setMsg").textContent = "Could not read the GitHub copy."; return; }
        state.segments = {}; state.cleared = {};
        try { Object.keys(localStorage).forEach(function (kk) { if (kk.indexOf("sk_seg_") === 0) localStorage.removeItem(kk); }); } catch (e) {}
        dirty = false;
        if (state.lessonId && lesson(state.lessonId)) renderStage(lesson(state.lessonId));
        updateMarksMsg();
        $("#setMsg").textContent = "Now showing the GitHub copy.";
      });
    };
    $("#setClear").onclick = function () { try { localStorage.removeItem("sk_gh_token"); } catch (e) {} $("#setMsg").textContent = "Token removed"; updateMarksMsg(); };
    /* ---- Delete: raag, song, bandish. Choose it, then confirm it. ---- */
    var dr = $("#delRaagBtn");
    if (dr) dr.onclick = function () {
      var gone = deletedRaags();
      var items = D.lessons.filter(function (x) { return x.group === "Raag" && gone.indexOf(x.id) < 0; })
        .map(function (x) {
          return { label: x.title || x.id, run: function () {
            askConfirm("Delete the raag \u201c" + (x.title || x.id) + "\u201d?\n\n" +
              "All its pages and notation go with it. This cannot be undone.",
              function () { deleteRaagForGood(x.id); }, "Delete it");
          } };
        });
      deletePicker("Delete a raag", items);
    };
    var dk = $("#delKanthBtn");
    if (dk) dk.onclick = function () {
      var items = kanthList().map(function (x) {
        return { label: x.name || x.id, run: function () {
          askConfirm("Delete the song \u201c" + (x.name || x.id) + "\u201d?\n\n" +
            "Its \u0938\u094d\u0925\u093e\u092f\u0940 and \u0905\u0902\u0924\u0930\u093e go with it. This cannot be undone.",
            function () { kanthRemove(x.id); mkMsg("Deleted the song \u201c" + (x.name || x.id) + "\u201d."); }, "Delete it");
        } };
      });
      deletePicker("Delete a \u0915\u0902\u0920\u0938\u094d\u0925 song", items);
    };
    var db = $("#delBandishBtn");
    if (db) db.onclick = function () {
      var items = [];
      D.lessons.filter(function (x) { return x.group === "Raag"; }).forEach(function (x) {
        var nm = x.title || x.id;
        bandishNames(x).forEach(function (b) {
          items.push({ label: nm + " \u2014 " + b, run: function () {
            askConfirm("Delete the bandish \u201c" + b + "\u201d from " + nm + "?\n\n" +
              "Its \u0938\u094d\u0925\u093e\u092f\u0940 and \u0905\u0902\u0924\u0930\u093e are deleted. This cannot be undone.",
              function () { removeBandish(x, b); }, "Delete it");
          } });
        });
      });
      deletePicker("Delete a bandish", items);
    };
    $("#setClose").onclick = closeSettings;
    appendHistoryPanel(box);
    appendProjectPrompt(box);
    /* Help lives here now, so the header carries one button instead of two */
    try {
      renderHelp();
      var hb0 = $("#skHelpBox"), hs0 = $("#setHelpSlot");
      if (hb0 && hs0) hs0.innerHTML = hb0.innerHTML;
    } catch (e) {}
    updateMarksMsg();
  
    /* the repo list is read when the section is opened, not on every visit to Settings */
    try {
      var _repoSec = box.querySelector("#setRepo");
      if (_repoSec) {
        _repoSec.addEventListener("toggle", function () {
          if (_repoSec.open) { try { renderRepoFiles(); } catch (e) {} }
        });
        /* it may already be open when Settings is rebuilt, in which case no toggle fires */
        if (_repoSec.open) { try { renderRepoFiles(); } catch (e) {} }
      }
    } catch (e) {}
  }

  /* ---------- the project prompt ----------
     A full description of the app, kept in assets/prompt.js, so that if anything breaks or
     work moves to a new chat it can simply be copied and pasted to pick up where we left off. */
  /* The revert history, in Settings. Newest first, each line naming what it was. */
  function appendHistoryPanel(box) {
    var d = document.createElement("details");
    d.className = "set-prompt";
    var sm = document.createElement("summary");
    sm.className = "set-prompt-s";
    sm.textContent = "History \u2014 put back anything, up to 100 steps";
    d.appendChild(sm);
    var b = document.createElement("div");
    b.className = "set-prompt-b";
    var note = document.createElement("div");
    note.className = "set-lab";
    note.textContent = "Every delete and edit is listed here, newest first. Press Revert to put one back \u2014 " +
      "anything after it is undone too, and the app tells you what it restored.";
    b.appendChild(note);
    var list = document.createElement("div");
    list.id = "histList"; list.className = "hist-list";
    b.appendChild(list);
    d.appendChild(b);
    box.appendChild(d);
    renderHistoryList();
  }
  function appendProjectPrompt(box) {
    var txt = window.RIYAZ_PROMPT || "";
    if (!txt) return;
    var d = document.createElement("details"); d.className = "set-prompt";
    var s = document.createElement("summary"); s.className = "set-prompt-s";
    s.textContent = "Project prompt \u2014 copy this to start a new chat";
    d.appendChild(s);
    var body = document.createElement("div"); body.className = "set-prompt-b";
    var p = document.createElement("div"); p.className = "set-lab";
    p.textContent = "If something breaks, or you want to carry on in a fresh chat, copy this and paste it " +
      "as your first message. It describes the whole app \u2014 the files, the data, the notation, and how it is deployed.";
    body.appendChild(p);
    var ta = document.createElement("textarea");
    ta.className = "set-prompt-ta"; ta.readOnly = true; ta.spellcheck = false;
    ta.value = txt;
    body.appendChild(ta);
    var cp = document.createElement("button");
    cp.className = "sk-btn"; cp.type = "button"; cp.textContent = "Copy prompt";
    cp.onclick = function () {
      var done = function () { cp.textContent = "Copied"; setTimeout(function () { cp.textContent = "Copy prompt"; }, 2500); };
      try {
        ta.select(); ta.setSelectionRange(0, txt.length);
        if (document.execCommand("copy")) { done(); return; }
      } catch (e) {}
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, function () { cp.textContent = "Select the text and copy"; });
      } else { cp.textContent = "Select the text and copy"; }
    };
    body.appendChild(cp);
    d.appendChild(body);
    box.appendChild(d);
  }

  /* Setting currentTime on an <audio> that has not loaded yet is silently dropped,
     and the file then plays from 0:00 — which looks exactly like "the wrong line
     played". Remember the seek and apply it the moment the media is ready. */
  function seekTo(au, t) {
    if (!au) return;
    t = +t || 0;
    if (au.readyState >= 1) { try { au.currentTime = t; } catch (e) {} au._pendingSeek = null; return; }
    au._pendingSeek = t;
  }
  function ensureLoop() { if (!state.raf) loop(); }
  function loop() {
    state.raf = requestAnimationFrame(loop);
    var au = state.video || state.audio; if (!au) return;
    var t = au.currentTime;
    // per-line segment: loop it, or stop at its end
    if (state.segPlay) {
      var sp = state.segPlay;
      /* If playback is still before where the line starts, put it back. This used to fire
         once only, so a file that finished loading after that single attempt stayed at the
         top for the rest of the play. */
      if (au.readyState >= 1 && sp.start > 0.5 && t < sp.start - 0.75) {
        sp.fixes = (sp.fixes || 0) + 1;
        if (sp.fixes <= 12) { try { au.currentTime = sp.start; } catch (e) {} return; }
      }
      if (t >= sp.end - 0.03) {
        if (sp.loop) { try { au.currentTime = sp.start; } catch (e) {} }
        else { au.pause(); state.segPlay = null; clearLineHL(); }
      }
    }
  }

  /* ==========================================================================
     CLIPS — one short recording per timed line

     A line's clip is cut from the mp3 itself: whole frames copied out, so there is no
     encoder, no re-encoding and no loss. It is stored in the repository under the
     attachment's own id, and the take remembers both the clip and the exact end it was
     cut to. That is what keeps a line still: its clip does not move when a file is added
     or deleted, and it does not move when the line before or after it is retimed.

     A clip also plays from zero, so a line never has to seek - which is the whole reason
     the offsets used to start at 0:00 on a host that does not serve byte ranges.
     ========================================================================== */
  var GH_ROOT = "https://api.github.com/repos/akshaybangalorekar/swar/contents/";

  function b64bytes(bytes) {
    var out = "", CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(out);
  }

  /* write one file into the repo, replacing it if it is already there */
  /* ONE PLACE THAT SAYS WHAT A GITHUB ANSWER MEANS (v8.151.21).
     Only the four answers that need a different reply are named: the token is wrong (401),
     it cannot write (403), the repo or the file is not there for this token (404), and a
     write that clashed with another (409/422). Every other status is the same answer, and
     the bare number is no longer printed anywhere in the app. */
  function ghWhy(st) {
    if (st === 401) return "the GitHub token was rejected \u2014 make a new one in Settings";
    if (st === 403) return "the token cannot write to this repo \u2014 it needs Contents: Read and write";
    if (st === 404) return "the repo or the file is not there for this token";
    if (st === 409 || st === 422) return "the write clashed with another one \u2014 try again";
    if (!st) return "no connection to the repo";
    return "GitHub did not accept it";
  }

  function ghPutFile(path, bytes, message) {
    return new Promise(function (resolve) {
      var tok = getToken();
      if (!tok) return resolve({ ok: false, why: "no token" });
      var h = ghHdr(tok); h["Content-Type"] = "application/json";
      var api = GH_ROOT + path.split("/").map(encodeURIComponent).join("/");
      fetch(api, { headers: h, cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          var body = { message: message, branch: "main", content: b64bytes(bytes) };
          if (j && j.sha) body.sha = j.sha;              // replacing an existing clip
          return fetch(api, { method: "PUT", headers: h, body: JSON.stringify(body) });
        })
        .then(function (r) { resolve({ ok: !!(r && r.ok), status: r && r.status }); })
        .catch(function () { resolve({ ok: false, why: "network" }); });
    });
  }

  /* the store for a named recording, not merely the one on screen */
  function localStoreFor(aid, lid) {
    var k = lid || state.lessonId;
    if (!state.segments[k]) state.segments[k] = {};
    if (!state.segments[k][aid]) state.segments[k][aid] = {};
    return state.segments[k][aid];
  }

  function setTakeEndClip(store, li, end, clip) {
    var e = store[li], ts = takesOf(e);
    if (!ts || !ts.length) return false;
    var i = Math.min(Math.max(+e.cur || 0, 0), ts.length - 1);
    var at = Date.now();
    if (e.takes && e.takes.length) {
      e.takes[i].end = end; e.takes[i].clip = clip; e.takes[i].at = at;
    } else {
      store[li] = { takes: [{ name: defaultTakeName(li, 0), t: ts[i].t, at: ts[i].at || at,
                              end: end, clip: clip }], cur: 0 };
    }
    return true;
  }

  /* WHY A CLIP COULD NOT BE CUT, in words. "1 failed" said nothing about what to do: a span
     shorter than a tenth of a second, a start past the end of the recording and a file that
     is not an mp3 are three different things. */
  function cutWhyText(buf, t, end) {
    var w = null;
    try { w = cutWhy(buf, t, end); } catch (e) {}
    if (!w) return "the cut could not be made";
    if (w.why === "not-mp3") return "the file is not an mp3 the app can cut";
    if (w.why === "past-end") return "its start is past the end of the recording (" + fmtTime(w.total) + " long)";
    if (w.why === "short") return "its stop is at or before its start (or under a tenth of a second after it)";
    return "the cut could not be made";
  }

  /* THE ONE TRIGGER FOR A CUT (v8.151.13): the moment an offset is set.
     Setting the start or the stop calls cutSoon(); nothing else cuts. Leaving edit mode and
     opening a page in view mode used to cut too, so a page nobody had touched said "cutting
     2 clips" - both are gone. One timer, so timing three lines in a row cuts once. */
  var cutTimer = null;
  function cutSoon(l, li, ri) {
    try {
      var cur = (l && l.media) ? l.media[state.mediaIdx] : null;
      /* nothing to cut from (a video tab, a page with no recording) or nowhere to put it */
      if (!cur || cur.kind !== "audio" || !getToken()) return;
      /* THE UNIT JUST TIMED is carried along, so only its own failure is reported
         (v8.151.35) - the other lines are still cut, quietly. */
      var focus = null;
      if (li != null) focus = String(ri != null ? rowKey(li, ri) : lineKeyFor(l, li));
      clearTimeout(cutTimer);
      cutTimer = setTimeout(function () {
        try { cutClipsForPage(l.id, state.raagSect, true, focus); } catch (e) {}
      }, 500);
    } catch (e) {}
  }

  var cutting = false;
  function cutClipsForPage(lid, sect, onlyEnded, focusKey) {
    /* A CUT ALREADY RUNNING MUST NOT SWALLOW THE REQUEST. Leaving edit mode while a copy was
       still being made returned here and did nothing - and nothing tried again, so the copies
       stayed missing until a play button asked for one days later. */
    if (cutting) { setTimeout(function () { try { cutClipsForPage(lid, sect, onlyEnded, focusKey); } catch (e) {} }, 4000); return; }
    /* Named explicitly, because leaving a page pushes the OLD page while the new one is
       already open. Reading state here would cut the wrong page's clips. */
    var useLid = lid || state.lessonId;
    var useSect = (sect !== undefined) ? sect : state.raagSect;
    var l = lesson(useLid); if (!l) return;
    var part = raagSectParts(l, useSect);
    var lines = (part && part.lines) || [];
    var store = localStoreFor(LINE_KEY, useLid);

    function takeOf(key) {
      /* through entryOn, so a time that arrived from marks.json counts as much as one set on
         this device - reading the local store alone meant a freshly pulled page never cut */
      var e = entryOn(l, key, LINE_KEY), ts = takesOf(e);
      if (!ts || !ts.length) return null;
      return ts[Math.min(Math.max(+e.cur || 0, 0), ts.length - 1)];
    }

    /* ONLY WHAT HAS NO COPY YET. A line that already has its clip is skipped; changing its
       start or its end clears the clip, so a line that did change is cut again.

       A ROW IS CUT TOO. A bandish's स्थाई and अंतरा, and a song's rows, keep their times under
       a row key ("3.1"), and this used to walk whole lines only - so a row could be timed
       and never get a copy, and playing it fell back to seeking, which a host without byte
       ranges cannot do. */
    var need = [];
    /* onlyEnded: the cut that starts the moment an offset is set takes the spans that are
       finished (start and end both). A line that is only started is still being timed. */
    lines.forEach(function (li) {
      /* WHERE THIS LINE'S OFFSET IS FILED. On an अलंकार page the line belongs to the alankar,
         so its time (and its clip) are the alankar's - reading the page's own store found
         nothing, so a timed alankar card never got its copy (v8.151.17). */
      var tgt = writeTargetFor(l, li);
      var owner = tgt.owner || l;
      var e = entryOn(owner, tgt.key, LINE_KEY), ts = takesOf(e);
      var take = (ts && ts.length) ? ts[Math.min(Math.max(+e.cur || 0, 0), ts.length - 1)] : null;
      if (!take || take.t == null || take.clip) return;
      if (onlyEnded && typeof take.end !== "number") return;
      need.push({ key: String(tgt.key), li: li, t: take.t, end: take.end,
                  store: tgt.store, owner: owner, src: tgt.src || null,
                  of: take.of || "" });
    });
    Object.keys(store).forEach(function (k) {
      if (k.indexOf(".") < 0) return;                 // a whole line, done above
      var take = takeOf(k);
      if (!take || take.t == null || take.clip) return;
      if (onlyEnded && typeof take.end !== "number") return;
      need.push({ key: k, t: take.t, end: take.end, of: take.of || "" });
    });
    if (!need.length) return;

    /* WHICH RECORDING A LINE IS CUT FROM. An अलंकार card belongs to its alankar, and the card
       plays that alankar's recording - not whichever tab happens to be selected on the page
       (v8.151.20). Cutting from the selected tab sliced the wrong file, and an offset that
       started past the end of it cut nothing at all. */
    function recFor(it) {
      /* the recording the line was timed with (v9.0.9) comes first */
      var _mOf = recByOffsetOf(l, it.of);
      if (_mOf) return _mOf;
      var _o = it.src || it.owner;
      if (_o && _o !== l) {
        var ms = _o.media || [];
        for (var i = 0; i < ms.length; i++) {
          if (ms[i] && !ms[i].hidden && ms[i].kind === "audio") return ms[i];
        }
        var pi = pageRecordingForAlankar(l, _o);
        if (pi >= 0) return l.media[pi];
      }
      return l.media[state.mediaIdx];
    }

    /* ONE FAILURE LINE FOR ALL OF IT (v8.151.23): "no clip could be cut — <why>". The three
       sentences that said the same thing in their own words are gone. */
    if (!need.some(function (it) { var r = recFor(it); return r && r.kind === "audio"; })) {
      var anyAudio = (l.media || []).some(function (m) { return m && m.kind === "audio" && !m.hidden; });
      mkMsg(anyAudio ? "No copy could be made \u2014 pick the audio tab first."
                     : "No copy could be made \u2014 this page has no recording.");
      return;
    }
    if (!getToken()) { mkMsg("No copy could be made \u2014 there is no GitHub token in Settings."); return; }

    cutting = true;
    (async function () {
      /* NO "cutting N clips…" TOAST: the line's own chip counts the seconds (v8.151.23). */
      var done = 0, failed = 0;
      var bufs = {}, bufSrc = "";
      /* ONE REASON PER LINE, not one for the whole run (v8.151.35): only the line the owner
         just timed is ever reported. */
      var failWhy = {};
      function noteFail(key, why) { if (!failWhy[key]) failWhy[key] = why; }
      for (var j = 0; j < need.length; j++) {
        var it = need[j];
        /* read the recording this line belongs to, once per recording */
        var rec = recFor(it);
        if (!rec || rec.kind !== "audio") { state.clipState[it.key] = "failed"; failed++;
          noteFail(it.key, "this line has no audio recording to cut from"); continue; }
        var rsrc = audioSources(rec)[0];
        if (bufSrc !== rsrc) {
          try {
            var r = await fetch(rsrc);
            if (!r || !r.ok) { var _st = r && r.status; var _er = new Error("read"); _er.status = _st; throw _er; }
            bufs[rsrc] = new Uint8Array(await r.arrayBuffer());
            bufSrc = rsrc;
          } catch (e) {
            /* ONE RECORDING THAT CANNOT BE READ NO LONGER STOPS THE REST: its line is marked
               failed and the loop goes on. */
            state.clipState[it.key] = "failed"; failed++;
            noteFail(it.key, e && e.status ? ghWhy(e.status) : "no connection");
            continue;
          }
        }
        var buf = bufs[rsrc];
        /* a row with no end of its own runs to the next timed row, or to the end of the file */
        var endAt = (typeof it.end === "number") ? it.end : null;
        if (endAt == null && it.key.indexOf(".") > 0) {
          var pr = it.key.split("."), li2 = +pr[0], ri2 = +pr[1];
          endAt = rowEnd(li2, ri2);
          if (endAt >= 1e9) endAt = null;
        }
        state.clipState[it.key] = "cutting";
        state.clipState["_t0"] = state.clipState["_t0"] || {};
        state.clipState["_t0"][it.key] = Date.now();
        try { startCopyTicker(); } catch (e) {}
        var cut = cutMp3(buf, it.t, endAt);
        if (!cut) {
          state.clipState[it.key] = "failed"; failed++;
          noteFail(it.key, cutWhyText(buf, it.t, endAt));
          continue;
        }
        /* NO DOTS IN THE FILE NAME. A row's key is "0.0", and a file called 0.0.mp3 is a
           path with two dots - the kind of thing a static host's routing gets wrong. The key
           stays "0.0" in the data; only the file name is flattened. */
        var fname = String(it.key).replace(/\./g, "_");
        var own = it.owner || l;
        var path = "audio/clips/" + encodeURIComponent(String(own.id)) + "/" + fname + ".mp3";
        var up = await ghPutFile(path, cut.bytes, "Clip for " + String(own.title || own.id) + " " + it.key);
        if (!up.ok) {
          state.clipState[it.key] = "failed"; failed++;
          noteFail(it.key, up.why === "no token" ? "there is no GitHub token in Settings"
                  : ghWhy(up.why === "network" ? 0 : up.status));
          continue;
        }
        /* THE OWNER'S END STAYS AS HE SET IT (v9.0.9). The copy is only as long as the
           recording it was cut from, and the cut's own length used to be written back into
           the offset - which is how a 1:23 span came back as 1:16. */
        setTakeEndClip(it.store || store, it.key,
                       (typeof it.end === "number") ? it.end : +cut.end.toFixed(3), path);
        delete state.clipState[it.key];
        done++;
      }
      cutting = false;
      saveAllLocal();
      try { schedulePush(); } catch (e) {}
      if (state.lessonId === useLid) {
        var l2 = lesson(useLid); if (l2) { try { renderStage(l2); } catch (e) {} }
      }
      /* ONLY THE LINE THE OWNER JUST TIMED IS REPORTED (v8.151.35). Setting one line's offset
         used to report every other line on the page that had no copy - "2 of 3 clips could not
         be cut" for lines nobody had touched. The others are still cut, quietly. */
      if (focusKey && failWhy[focusKey]) mkMsg("No copy for this line \u2014 " + failWhy[focusKey] + ".");
    })();
  }

  /* ---------- playing a clip ---------- */
  function clipAudioFor(src) {
    var h = audioHolder(), au = h.querySelector("#auClip");
    if (!au) {
      au = document.createElement("audio");
      au.id = "auClip"; au.preload = "auto";
      h.appendChild(au);
    }
    if (au.getAttribute("src") !== src) au.setAttribute("src", src);
    return au;
  }
  /* While a copy plays, its own clock runs 0:00 upwards on the row it belongs to. */
  function updateClipCounter(li, au, at) {
    try {
      var el = TRANSPORT.timeEl(li);
      if (!el) return;
      var len = (isFinite(au.duration) && au.duration > 0) ? au.duration : null;
      if (len == null) {
        /* the copy's length is not known until it has loaded; the offset it was cut from
           already says how long it is */
        var off = TIMING.offset(lesson(state.lessonId), li);
        if (off && off.end != null && off.end > off.t) len = off.end - off.t;
      }
      var now = (at != null) ? at : au.currentTime;
      el.textContent = fmtTime(now) + (len != null ? " \u2013 " + fmtTime(len) : "");
    } catch (e) {}
  }
  /* A RE-CUT COPY KEEPS ITS PATH, so the browser serves the copy it already has - the OLD
     audio, for ever. The take's own timestamp rides on the URL, so a new copy is a new URL. */
  function versionedClip(key, path) {
    try {
      var off = null;
      if (String(key).indexOf(".") > 0) {
        var pr = String(key).split(".");
        off = rowSeg(+pr[0], +pr[1]);
      } else {
        var l = lesson(state.lessonId);
        off = l ? TIMING.offset(l, +key) : null;
      }
      /* both ends ride on the URL: changing either makes a new copy, and a new copy must not
         be served from the browser's cache of the old one */
      var v = off ? (Math.round((+off.t || 0) * 100) + "-" + Math.round((+off.end || 0) * 100)) : "";
      if (!v) return path;
      return path + (path.indexOf("?") >= 0 ? "&" : "?") + "v=" + v;
    } catch (e) { return path; }
  }
  function playClipForLine(li, src, attempt) {
    attempt = attempt || 0;
    if (!attempt) src = versionedClip(li, src);
    var au = clipAudioFor(src);
    if (state.audio) { try { state.audio.pause(); } catch (e) {} }
    if (state.video) { try { state.video.pause(); } catch (e) {} }
    state.clipLine = li;
    /* A COPY THAT WAS JUST SAVED IS NOT SERVED IMMEDIATELY. The clip is pushed to the repo,
       and the site has to publish it before the URL answers - a minute or two. Pressing play
       in that window used to do nothing at all and say nothing: the failure was swallowed by
       an empty catch. Retry with a cache-busting URL and say what is happening. */
    au.onerror = function () { clipNotReady(li, src, attempt); };
    au.ontimeupdate = function () { updateClipCounter(li, au); };
    /* the transport's button follows the copy, like it follows the recording */
    au.onplay = function () { try { syncLineBtns(); } catch (e) {} };
    au.onpause = function () { try { syncLineBtns(); } catch (e) {} };
    au.onended = function () {
      state.playingLine = -1;
      try { clearLineHL(); } catch (e) {}
      try { syncLineBtns(); } catch (e) {}
    };
    try { au.currentTime = 0; } catch (e) {}
    au.play().then(function () { try { mkMsg(""); } catch (e) {} })
      .catch(function () { clipNotReady(li, src, attempt); });
  }
  function clipNotReady(li, src, attempt) {
    attempt = attempt || 0;
    if (attempt >= 3) {
      /* THE COPY IS NOT COMING. Saying "still being published" for ever hides the reason,
         so ask the server what it actually says, tell the truth, and play the recording
         instead - a line that does not play at all is worse than one that plays from the
         parent file. */
      var plain = String(src).split("?")[0];
      /* A COPY THAT CANNOT BE FETCHED IS A BROKEN COPY, so it is marked for re-cutting. An
         offset made before copies were filed without a dot still points at 0.0.mp3, which the
         host will not serve - and it would stay broken for ever otherwise. Clearing its clip
         makes the next switch out of Edit cut a fresh one under the safe name. */
      var dropBroken = function () {
        try {
          /* the take may live in the shared marks rather than this device's store, so read
             it the way the app reads it and write the cleared copy into the local store */
          var _l = lesson(state.lessonId);
          var key = String(li);
          var cur = _l ? entryOn(_l, key, LINE_KEY) : null;
          var ts = takesOf(cur);
          if (ts && ts.length) {
            var st = localSegs();
            var copy = JSON.parse(JSON.stringify(cur));
            var i2 = Math.min(Math.max(+copy.cur || 0, 0), copy.takes.length - 1);
            if (copy.takes[i2]) {
              copy.takes[i2].clip = "";
              st[key] = copy;
              saveAllLocal();
              try { schedulePush(); } catch (x) {}
              return;
            }
          }
        } catch (x) {}
      };
      fetch(plain, { method: "GET", cache: "no-store" })
        .then(function () { dropBroken(); })
        .catch(function () { dropBroken(); });
      playFromRecording(li);
      mkMsg("Playing from the recording \u2014 no copy for this line yet.");
      return;
    }
    /* NO "Getting this line's copy ready…" TOAST while it retries (v8.151.23). */
    setTimeout(function () {
      var bust = src + (src.indexOf("?") >= 0 ? "&" : "?") + "r=" + Date.now();
      playClipForLine(li, bust, attempt + 1);
    }, 3000 + attempt * 3000);
  }

  /* when a copy cannot be had, the line still plays - from the recording, at its own offset */
  function playFromRecording(key) {
    var l = lesson(state.lessonId);
    var live = state.video || state.audio;
    if (!l || !live) return;
    var off = null;
    if (String(key).indexOf(".") > 0) {
      var pr = String(key).split(".");
      off = rowSeg(+pr[0], +pr[1]);
    } else {
      off = TIMING.offset(l, +key);
    }
    if (!off || off.t == null) return;
    var end = (off.end != null) ? off.end : 1e9;
    stopClip();
    seekWhenReady(live, off.t);
    state.segPlay = { line: String(key), start: off.t, end: end, loop: false };
    state.playingLine = String(key);
    ensureLoop();
    live.play().catch(function () {});
  }

  /* ---------- boot ---------- */
  // deep link:  ?lesson=my_my2vyaz3   or   #my_my2vyaz3
  (function () {
    var m = /[?&]lesson=([^&#]+)/.exec(location.search);
    var id = m ? decodeURIComponent(m[1]) : (location.hash ? location.hash.slice(1) : "");
    if (id && lesson(id)) { state.lessonId = id; state.group = lesson(id).group; }
    /* ?tool=… opened the vadya panel; that panel is not in the page any more, so the flag it
       set was never read. */
  })();
  manchLoad();
  photoLoad();
  try { audioListingLoad(); } catch (e) {}
  try { markMissingAudio(); } catch (e) {}
  try { audioListingRefresh(); } catch (e) {}
  mediaEditLoad();
  try { tidyJunkEdits(); } catch (e) {}
  try { tidyMarks(); } catch (e) {}
  try { applySchema(); } catch (e) {}
  loadAllLocal();
  try { migrateOffsetsToLine(); } catch (e) {}
  loadSharedCache();
  try { migrateMarksToIds(); } catch (e) {}
  loadEdits();
  mergeUserRaags();
  try { mergeMyTaals(); } catch (e) {}
  try { applyDeletedRaags(); } catch (e) {}
  try { mergeMyAlankars(); } catch (e) {}
  try { alankarNumbersHome(); } catch (e) {}
  try { ensureAlankarPages(); } catch (e) {}
  try { splitAlankarPages(); } catch (e) {}
  try { alankarKeyEdits(); } catch (e) {}
  try { dropAlankarOwnMarks(); } catch (e) {}
  try { sweepStaleOffsets(); } catch (e) {}
  /* A STALE PAGE ON THE WRONG TAB. The tab and the page are stored separately, so the app
     could open with नित्य साधना selected and an old अलंकार page on the stage - which is
     exactly what the owner saw on a first open. If the stored page does not belong to the
     stored tab, forget the page and let the tab choose. */
  try {
    var _staleL = state.lessonId && lesson(state.lessonId);
    /* AND INSIDE अलंकार THE PAGE MUST BE ONE OF THE THREE CATEGORIES. A single alankar left
       over from before - Alankar 1 - belongs to the same tab, so the check below let it
       through and the stage kept showing one alankar beside a rail of three categories. */
    if (state.group === "Alankar" && _staleL) {
      var _isCat = ALANKAR_CATS.some(function (c) { return c.id === state.lessonId; });
      /* A LINK STILL WINS. ?lesson=al7 is someone asking for that alankar - that is how its
         audio is added - so only a remembered session is corrected. */
      var _asked = /[?&]lesson=/.test(location.search);
      if (!_isCat && !_asked) { state.lessonId = "alkomal"; state.mediaIdx = 0; _staleL = lesson("alkomal"); }
    }
    if (_staleL && _staleL.group !== state.group) {
      state.lessonId = null;
      state.mediaIdx = 0;
      try { localStorage.removeItem("sk_lesson"); } catch (e) {}
    }
  } catch (e) {}
  try { mergeKanth(); } catch (e) {}
  applyAdds();
  renderSyncNote();
  renderTabs();
  /* the page's own script watches for this - without it the shell sat there with no word */
  try { window.__APP_BOOTED = true; } catch (e) {}
  pullMarks();
  manchPull();
  try { kanthPull(); } catch (e) {}
  try { raagsPull(); } catch (e) {}
  try { taalsPull(); } catch (e) {}
  try { mediaPull(); } catch (e) {}
  try { sadhanaPull(); } catch (e) {}
  pullEdits();
  setInterval(autoSaveTick, 60000);    // background save + push every minute
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") { saveAllLocal(); saveEdits(); flushPush(); flushEdits(); }
    else { pullMarks(); pullEdits(); try { kanthPull(); } catch (e) {} try { raagsPull(); } catch (e2) {} try { taalsPull(); } catch (e3) {} }
  });
  window.addEventListener("pagehide", function () { saveAllLocal(); saveEdits(); flushPush(); flushEdits(); });
  window.addEventListener("online", function () { flushPush(); });
  var railBtn = $("#btnRail"); if (railBtn) railBtn.onclick = toggleRail;

  /* A refresh or a closed tab loses unsaved text too, and no click handler sees that coming. */
  window.addEventListener("beforeunload", function (e) {
    try { if (unsavedCount()) { e.preventDefault(); e.returnValue = ""; return ""; } } catch (x) {}
  });

  /* ==========================================================================
     SWIPE THE RAIL - for an iPad or a phone, where there is no mouse to move to the edge.

     Swiping right from the very left of the screen brings the list out. Swiping left from
     on top of the list pushes it back. Both are deliberately narrow: the notation scrolls
     sideways, and a swipe anywhere on the page would fight with that.
     ========================================================================== */
  (function () {
    var sx = 0, sy = 0, live = false;
    var EDGE = 32;          // how close to the left edge an opening swipe must start
    var RAILW = 360;        // a closing swipe must start over the list
    var MIN = 55;           // and must travel this far

    function mainEl() { return document.querySelector(".sk-main"); }
    function hidden() { var m = mainEl(); return !!(m && m.classList.contains("rail-hidden")); }

    document.addEventListener("touchstart", function (e) {
      if (!e.touches || e.touches.length !== 1) { live = false; return; }
      var t = e.touches[0];
      sx = t.clientX; sy = t.clientY;
      live = hidden() ? (sx <= EDGE) : (sx <= RAILW);
    }, { passive: true });

    document.addEventListener("touchend", function (e) {
      if (!live) return;
      live = false;
      var t = (e.changedTouches && e.changedTouches[0]); if (!t) return;
      var dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < MIN) return;                       // too short to be a swipe
      if (Math.abs(dy) > Math.abs(dx)) return;              // it was a vertical scroll
      if (dx > 0 && hidden()) setRail(false);               // out
      else if (dx < 0 && !hidden()) setRail(true);          // back in
    }, { passive: true });

    /* on a phone the list covers the page; tapping the dimmed area should close it */
    document.addEventListener("click", function (e) {
      if (!hidden()) return;
      var t = e.target;
      if (!t) return;
      var inRail = t.closest && t.closest("#rail, .sk-rail, #list");
      var onBtn = t.closest && t.closest("#btnRail");
      if (!inRail && !onBtn) setRail(true);
    }, true);
  })();

  try { editWatchStart(); } catch (e) {}
  /* On a phone the rail is a drawer over the page, so it starts CLOSED - otherwise it would
     cover the notation on the very first load. On a tablet or laptop it starts open, as before.
     Only a first impression: the pull tab opens it, and the choice is not overridden later. */
  try { if (window.matchMedia("(max-width: 640px)").matches) setRail(true); } catch (e) {}
  /* one-time arrival animation: added after the first paint, never again, so editing
     later does not replay it */
  try { setTimeout(function () { document.body.classList.add("boot"); }, 40); } catch (e) {}
  try { applyTheme(); } catch (e) {}
  try {
    window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", function () {
      if (themePref() === "auto") applyTheme();
    });
  } catch (e) {}
  /* The welcome card used to sit on the page itself. It lives in Settings now, collapsed - */
  /* see the "Getting started" section, which is always there rather than shown once. */
  /* The rail's sticky top is measured from the real header, which wraps to two or three
     rows on a narrow screen. A guessed number put it under the header on a phone. */
  function syncHeadHeight() {
    try {
      /* THE TABS ARE FROZEN NOW, so the rail must clear THEM, not the banner. The banner scrolls
         away; what stays at the top is the strip, so its height is what the rail sits under. */
      var t = document.querySelector(".sk-tabs");
      if (t) document.documentElement.style.setProperty("--head-h", t.offsetHeight + "px");
    } catch (e) {}
  }
  try {
    syncHeadHeight();
    window.addEventListener("resize", syncHeadHeight);
    window.addEventListener("orientationchange", function () { setTimeout(syncHeadHeight, 250); });
  } catch (e) {}
  try { setTimeout(function () { selfCheck(true); }, 1500); } catch (e) {}
  /* One tap to edit, and one tap to stop. Editing used to live behind Settings and a PIN,
     which made the commonest thing you do in the app feel like administration. */
  function paintEditBtn() {
    var b = $("#btnEdit"); if (!b) return;
    var on = !!state.canEdit;
    b.checked = on;                                   // the switch shows THIS page's state
    b.setAttribute("aria-checked", on ? "true" : "false");
    var lab = (b.closest ? b.closest(".sk-editsw") : null);
    if (lab) {
      lab.classList.toggle("on", on);
      /* THE SWITCH IS PAINTED HERE, not by the cascade. A class-based rule kept losing to
         another rule on the same element, so the switch looked dead while the page was in fact
         entering and leaving edit mode. Setting it here means the switch cannot disagree with
         the state it is showing. */
      try {
        var trk = lab.querySelector(".sk-editsw-t");
        if (trk) {
          /* THE KNOB SLIDES, the way an iPhone switch does: the code moves it, so no rule can
             leave it sitting still while the state has changed. */
          trk.style.setProperty("--knob", on ? "19px" : "2px");
          trk.style.background = on ? "#EE9A4D" : "";   /* light bhagwa */
          trk.style.boxShadow = on ? "none" : "";
        }
      } catch (e) {}
      lab.title = on ? "Editing this page \u2014 switch off to finish" : "Edit this page";
    }
  }
  /* the two marks in the header, drawn rather than typed */
  try {
    var lg = $("#skLogo"); if (lg) lg.innerHTML = ico("music");
    var gr = $("#skGear"); if (gr) gr.innerHTML = ico("gear");
  } catch (e) {}
  var editBtn = $("#btnEdit");
  if (editBtn) editBtn.onchange = function () { applyEditToggle(editBtn.checked); paintEditBtn(); };
  paintEditBtn();
  var _aet = applyEditToggle;
  applyEditToggle = function (on) { _aet(on); try { paintEditBtn(); } catch (e) {} };
  /* SETTINGS IS NOT A TOGGLE, SO ITS SWITCH MUST SHOW SOMETHING REAL. It opens a panel, and a
     switch that never moves looks broken - which is exactly how it read. The switch now shows
     whether the panel is open: on while it is, off when it closes. */
  function paintSettingsSwitch() {
    var g = $("#btnSettings"); if (!g) return;
    var trk = g.querySelector(".sk-gear-t"); if (!trk) return;
    var box = $("#skSettings");
    var open = !!(box && box.classList.contains("on"));
    trk.style.setProperty("--knob", open ? "19px" : "2px");
    trk.style.background = open ? "#EE9A4D" : "";
    trk.style.boxShadow = open ? "none" : "";
    g.classList.toggle("on", open);
  }
  try { window.__paintSettingsSwitch = paintSettingsSwitch; } catch (e) {}
  (function watchSettings() {
    var box = $("#skSettings");
    if (box && window.MutationObserver) {
      new MutationObserver(function () { try { paintSettingsSwitch(); } catch (e) {} })
        .observe(box, { attributes: true, attributeFilter: ["class"] });
    }
    paintSettingsSwitch();
  })();

  var gear = $("#btnSettings"); if (gear) gear.onclick = function () {
    var hp = $("#skHelp"); if (hp) hp.classList.remove("on"); var hpb = $("#btnHelp"); if (hpb) hpb.classList.remove("on");
    var b = $("#skSettings");
    if (b && b.classList.contains("on")) closeSettings(); else openSettings();
  };
  if (location.hash === "#settings") openSettings();
  /* Vadya panel — mounted once; hiding it never stops the instruments */
  var vbox = $("#skVadyaBox");
  if (vbox && window.RIYAZ && window.RIYAZ.vadya) window.RIYAZ.vadya.mount(vbox);
  var sbox = $("#skShrutiBox");
  if (sbox) mountShruti(sbox);
  var sb2 = $("#btnShruti");
  if (sb2) sb2.onclick = function () {
    var p = $("#skShruti"); if (!p) return;
    var on = p.classList.toggle("on");
    sb2.classList.toggle("on", on);
    if (on) { var o1 = $("#skVadya"); if (o1) o1.classList.remove("on"); var v1 = $("#btnVadya"); if (v1) v1.classList.remove("on"); }
    var swp0 = $("#skSwar"); if (on && swp0 && swp0.classList.contains("on")) { swp0.classList.remove("on"); var swb0 = $("#btnSwar"); if (swb0) swb0.classList.remove("on"); var sbox0 = $("#skSwarBox"); if (sbox0 && sbox0._swarStop) sbox0._swarStop(); }
  };
  /* Swar — listens on the microphone and names the note being sung */
  var swbox = $("#skSwarBox");
  if (swbox && window.RIYAZ && window.RIYAZ.swar) window.RIYAZ.swar.mount(swbox);
  var swb = $("#btnSwar");
  function stopSwar() {
    var p = $("#skSwar"); if (p) p.classList.remove("on");
    var b = $("#btnSwar"); if (b) b.classList.remove("on");
    var x = $("#skSwarBox"); if (x && x._swarStop) x._swarStop();
  }
  if (swb) swb.onclick = function () {
    var p = $("#skSwar"); if (!p) return;
    var on = p.classList.toggle("on");
    swb.classList.toggle("on", on);
    if (on) {
      var o3 = $("#skVadya"); if (o3) o3.classList.remove("on"); var v3 = $("#btnVadya"); if (v3) v3.classList.remove("on");
      var o4 = $("#skShruti"); if (o4) o4.classList.remove("on"); var s4 = $("#btnShruti"); if (s4) s4.classList.remove("on");
      var cl = $("#skSettings"); if (cl) cl.classList.remove("on");
    } else stopSwar();
  };
  /* ---------- the mark labels ----------
     Hover a mark and its name appears in a small box just above the pointer. */
  function markTip() {
    var tip = document.createElement("div");
    tip.className = "mk-tip";
    document.body.appendChild(tip);
    function hit(e) {
      var n = e.target;
      while (n && n !== document.body) {
        if (n.getAttribute && n.getAttribute("data-mark")) return n;
        n = n.parentNode;
      }
      return null;
    }
    function place(e) {
      var w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.min(Math.max(6, e.clientX - w / 2), window.innerWidth - w - 6) + "px";
      tip.style.top = Math.max(6, e.clientY - h - 13) + "px";
    }
    document.addEventListener("mouseover", function (e) {
      var el = hit(e); if (!el) return;
      tip.textContent = el.getAttribute("data-mark");
      tip.classList.add("on"); place(e);
    }, true);
    document.addEventListener("mousemove", function (e) {
      if (tip.classList.contains("on")) place(e);
    }, true);
    document.addEventListener("mouseout", function (e) {
      if (hit(e)) tip.classList.remove("on");
    }, true);
    window.addEventListener("scroll", function () { tip.classList.remove("on"); }, true);
  }
  markTip();

  /* Help — the marks table and how the app works */
  var hbox = $("#skHelpBox");
  if (hbox) renderHelp();
  var hb = $("#btnHelp");
  if (hb) hb.onclick = function () {
    var p = $("#skHelp"); if (!p) return;
    var on = p.classList.toggle("on");
    hb.classList.toggle("on", on);
    if (on) {
      [["skVadya","btnVadya"],["skShruti","btnShruti"],["skSwar","btnSwar"],["skSettings","btnSettings"]].forEach(function (x) {
        var b1 = $("#" + x[0]); if (b1) b1.classList.remove("on");
        var b2 = $("#" + x[1]); if (b2) b2.classList.remove("on");
      });
      var sx = $("#skSwarBox"); if (sx && sx._swarStop) sx._swarStop();
      renderHelp();
    }
  };
  var vb = $("#btnVadya");
  function toggleVadya() {
    var p = $("#skVadya"); if (!p) return;
    var on = p.classList.toggle("on");
    if (vb) vb.classList.toggle("on", on);
    if (on) { var close = $("#skSettings"); if (close) close.classList.remove("on"); }
    var o2 = $("#skShruti"); if (on && o2) o2.classList.remove("on");
    var s2b = $("#btnShruti"); if (on && s2b) s2b.classList.remove("on");
    if (on) { var swp = $("#skSwar"); if (swp && swp.classList.contains("on")) { swp.classList.remove("on"); var swb2 = $("#btnSwar"); if (swb2) swb2.classList.remove("on"); var sbox2 = $("#skSwarBox"); if (sbox2 && sbox2._swarStop) sbox2._swarStop(); } }
  }
  if (vb) vb.onclick = toggleVadya;
  if (/[?&]vadya=1/.test(location.search)) toggleVadya();
  if (GROUPS.indexOf(state.group) < 0 && state.group !== "\u092e\u0902\u091a" &&
      state.group !== "\u0915\u0902\u0920\u0938\u094d\u0925" && state.group !== DAILY) state.group = DAILY;
  /* Opening the app lands on today's practice. REFRESHING does not - it keeps the page you
     were on, which is what a refresh should do.
     sessionStorage is the exact signal: it survives a reload but is cleared when the tab or
     the app is closed. So its absence means "this is a fresh open", and its presence means
     "you are still in the session you were in". A deep link always wins over both. */
  try {
    var fresh = !sessionStorage.getItem("sk_session");
    sessionStorage.setItem("sk_session", "1");
    if (fresh && !/[?&]lesson=/.test(location.search) && !/[?&]group=/.test(location.search)) {
      state.group = DAILY;
    }
  } catch (e) {}
  showSavedAt();
  showVersion();
  renderList();
  if (state.group === DAILY) { renderList(); renderDailyStage(); }
  else if (state.group === "मंच") { renderList(); renderManchStage(); }
  else {
    /* The saved page is only restored if it belongs to the tab that is selected. Without
       this check the app could open a raag under the अलंकार tab - the tab said one thing and
       the page showed another, which reads as "the alankar content is missing". */
    var savedL = state.lessonId ? lesson(state.lessonId) : null;
    var start = (savedL && savedL.group === state.group) ? state.lessonId : (lessonsOf(state.group)[0] || {}).id;
    var lastSect = null;
    try { lastSect = localStorage.getItem("sk_sect") || null; } catch (e) {}
    /* The saved part is checked against raagSections(), and a बंदिश sub page only exists there
       once its bandish is known. A bandish added by an edit is not known until applyAdds() has
       run, so "bandish:2" was rejected at boot and the page fell back to आरोह - refreshing
       while on a second bandish lost your place. Assemble the added lines first. */
    try { applyAdds(); } catch (e) {}
    if (start) open(start, null, lastSect);   // open() drops it if this raag has no such part
  }
})();
