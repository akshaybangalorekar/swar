/* Offline practice.
 *
 * The app itself is four small files - about 350 KB in all - and the swars live inside
 * data.js, so nothing about the notation needs the internet. This stores those files on the
 * device the first time the app is opened, and serves them from there afterwards. Open the
 * app on a train with no signal and the swars are all still there.
 *
 * What this deliberately does NOT store: the recordings and videos, which come from Google
 * Drive and are far too large to keep, and the Google font, which is only a typeface - if it
 * is missing the page simply uses the device's own font.
 *
 * Anything belonging to another site is left completely alone, so the recordings and videos
 * still stream normally whenever there is a connection.
 */

var CACHE = "riyaz-shell-9.1.13";

var FILES = [
  "./",
  "index.html",
  "manifest.json",
  "icon.png",
  "apple-touch-icon.png",
  "assets/app.js",
  "assets/data.js",
  "assets/style.css",
  "assets/prompt.js",
  "assets/tools.js"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* addAll fails as a whole if any one file is missing, so add them one by one */
      return Promise.all(FILES.map(function (f) {
        return c.add(new Request(f, { cache: "reload" })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        /* clear every cache this app ever made, whatever it was called - an older worker
           left one behind and it kept serving the old version of the app */
        if (k !== CACHE && /^riyaz/.test(k)) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  /* another site: Google Drive for the recordings, Google Fonts for the typeface.
     Leave them to the network - never serve a stale copy of a recording. */
  if (url.origin !== self.location.origin) return;

  /* THE APP'S OWN FILES COME FROM THE NETWORK FIRST (v8.151.48). This was cache-first, and
     with the page's ?v= unchanged the browser kept the copy stored weeks ago - so a new
     version of the app never arrived. Offline it still falls back to the stored copy. */
  /* A PAGE REQUEST CANNOT BE HANDED TO fetch() AS IT STANDS (v8.151.52): its mode is
     "navigate", and fetch() refuses a Request made that way - it throws, the catch below ran,
     and the page was served from the stored copy instead of the network. The URL is fetched
     instead, and the stored page kept up to date. */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req.url, { cache: "no-store" }).then(function (res) {
        if (res && res.ok) {
          var c = res.clone();
          caches.open(CACHE).then(function (x) { x.put("index.html", c); });
        }
        return res;
      }).catch(function () { return caches.match("index.html"); })
    );
    return;
  }

  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && res.type === "basic") {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      /* OFFLINE. The stored copy is looked up IGNORING the ?v= query - the cache holds
         "assets/app.js" while the page asks for "assets/app.js?v=8.151.52", and without this
         nothing ever matched. Never answer a .css or .js request with index.html. */
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || new Response("", { status: 504, statusText: "offline" });
      });
    })
  );
});

/* The page asks the new worker to take over straight away, so an update does not wait for a
   second visit. This is what stops the app sitting on an old version. */
self.addEventListener("message", function (e) {
  if (e.data && e.data.type === "skip") self.skipWaiting();
});
