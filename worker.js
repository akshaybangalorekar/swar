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
 * Everything else on the site is still served straight from the assets store and never
 * reaches this code.
 */

const AUDIO = /^\/audio\//;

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

export default {
  async fetch(request, env) {
    var url = new URL(request.url);
    var method = request.method;
    if (!AUDIO.test(url.pathname) || (method !== "GET" && method !== "HEAD")) {
      return env.ASSETS.fetch(request);
    }

    /* Ask the assets store for the whole file. Its own Range handling is what is broken,
       and forwarding the client's If-None-Match would come back as a 304 with nothing to
       slice, so this is a fresh plain GET. */
    var asset = await env.ASSETS.fetch(new Request(url.toString(), { method: "GET" }));
    if (!asset.ok) return asset;

    var body = await asset.arrayBuffer();
    var size = body.byteLength;
    var headers = new Headers(asset.headers);
    headers.set("Accept-Ranges", "bytes");

    var head = (method === "HEAD");
    var range = request.headers.get("Range");
    var span = range ? parseRange(range, size) : null;

    if (span === "unsatisfiable") {
      headers.set("Content-Range", "bytes */" + size);
      headers.delete("Content-Length");
      return new Response(null, { status: 416, headers: headers });
    }
    if (!span) {
      headers.set("Content-Length", String(size));
      return new Response(head ? null : body, { status: 200, headers: headers });
    }
    headers.set("Content-Range", "bytes " + span.start + "-" + span.end + "/" + size);
    headers.set("Content-Length", String(span.end - span.start + 1));
    return new Response(head ? null : body.slice(span.start, span.end + 1), { status: 206, headers: headers });
  }
};
