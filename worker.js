/* Byte ranges for the recordings.
 *
 * Cloudflare Workers static assets ignore the `Range` header: a request carrying
 * `Range: bytes=0-99` comes back as `200 OK` with the whole file, and with no
 * Content-Range or Accept-Ranges. A browser cannot seek into a response like that, so
 * every line played from the top of the recording however correct the offset was.
 *
 * wrangler.toml sends /audio/* through this Worker first (run_worker_first), which is
 * the workaround Cloudflare documents: read the whole asset from the ASSETS binding and
 * answer with the bytes that were asked for.
 *
 * NOTHING HERE MAY EVER COST THE RECORDING. Every path that is not a range we can serve
 * falls back to handing the original request to the assets layer, exactly as it was
 * served before this Worker existed. A bug in this file can lose the seek; it must never
 * lose the sound.
 */

var AUDIO = /^\/audio\//;

/* "bytes=0-99" | "bytes=100-" | "bytes=-500"  ->  {start, end} | "unsatisfiable" | null */
function parseRange(header, size) {
  var m = /^bytes=(\d*)-(\d*)$/.exec((header || "").trim());
  if (!m) return null;                       // several ranges, or none we understand: send it whole
  var a = m[1], b = m[2];
  if (a === "" && b === "") return null;
  var start, end;
  if (a === "") {                            // suffix form: the last N bytes
    var n = Number(b);
    if (!n) return "unsatisfiable";
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(a);
    end = b === "" ? size - 1 : Math.min(Number(b), size - 1);
  }
  if (start >= size || start > end) return "unsatisfiable";
  return { start: start, end: end };
}

/* The file, as the assets layer holds it. A Devanagari file name arrives percent-encoded,
   and that is the only form a Request can carry - so this is one plain lookup. (Retrying
   with a decoded path was tried and cannot work: the Request constructor encodes it again,
   which is why the assets layer is known to resolve the encoded path.) */
async function loadAsset(env, request, url) {
  var r = await env.ASSETS.fetch(new Request(url.toString(), { method: "GET" }));
  if (r.ok) return r;
  /* The assets layer may want the request exactly as it arrived rather than one rebuilt
     from the URL. Tried before answering with a miss, because a miss here is silence. */
  try {
    var again = await env.ASSETS.fetch(request);
    if (again.ok) return again;
  } catch (e) {}
  return r;
}

export default {
  async fetch(request, env) {
    var url;
    try {
      url = new URL(request.url);
    } catch (e) {
      return env.ASSETS.fetch(request);
    }
    var method = request.method;
    if (!AUDIO.test(url.pathname) || (method !== "GET" && method !== "HEAD")) {
      return env.ASSETS.fetch(request);
    }

    try {
      var asset = await loadAsset(env, request, url);
      if (!asset.ok) return asset;           // a genuine 404 is the honest answer

      var body = await asset.arrayBuffer();
      var size = body.byteLength;
      if (!size) return asset;

      /* Copy only what describes the bytes, never how the asset layer framed them. */
      var headers = new Headers();
      ["content-type", "cache-control", "etag", "last-modified", "expires"].forEach(function (k) {
        var v = asset.headers.get(k);
        if (v) headers.set(k, v);
      });
      headers.set("Accept-Ranges", "bytes");

      var head = (method === "HEAD");
      var range = request.headers.get("Range");
      var span = range ? parseRange(range, size) : null;

      if (span === "unsatisfiable") {
        headers.set("Content-Range", "bytes */" + size);
        return new Response(null, { status: 416, headers: headers });
      }
      if (!span) {
        return new Response(head ? null : body, { status: 200, headers: headers });
      }
      headers.set("Content-Range", "bytes " + span.start + "-" + span.end + "/" + size);
      return new Response(head ? null : body.slice(span.start, span.end + 1), { status: 206, headers: headers });
    } catch (e) {
      /* Anything at all went wrong: serve the file the way the site served it before,
         whole, so the recording still plays. */
      return env.ASSETS.fetch(request);
    }
  }
};
