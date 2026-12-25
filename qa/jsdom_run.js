// jsdom runner for the QA harness: reads __qa.html, runs it, prints the data-qa JSON.
// The fallback when chromium cannot start. Needs jsdom on NODE_PATH:
//   NODE_PATH=/path/to/node_modules python3 qa/t1.py
const fs = require('fs'); const path = require('path');
const { JSDOM } = require('jsdom');
// the app's own promises may reject (a play that finds no clip, a PUT that fails) and node
// would exit on the unhandled rejection, taking the result with it
process.on('unhandledRejection', function () {});
process.on('uncaughtException', function () {});
const ROOT = path.resolve(__dirname, '..');
const file = process.argv[2] || path.join(ROOT, '__qa.html');
let html = fs.readFileSync(file, 'utf8');
html = html.replace(/<script src="assets\/([^"?]+)(\?[^"]*)?"><\/script>/g, (m, f) => {
  try { return '<script>' + fs.readFileSync(path.join(ROOT, 'assets', f), 'utf8') + '</script>'; }
  catch (e) { return ''; }
});
const dom = new JSDOM(html, {
  url: 'http://localhost/__qa.html', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    const realFetch = async (u) => {
      const url = String(u && u.url ? u.url : u);
      const p = path.join(ROOT, url.split('?')[0]);
      try {
        const t = fs.readFileSync(p);
        return { ok: true, status: 200, arrayBuffer: async () => t.buffer.slice(t.byteOffset, t.byteOffset + t.byteLength),
                 text: async () => t.toString('utf8'), json: async () => JSON.parse(t.toString('utf8')) };
      } catch (e) { return { ok: false, status: 404, text: async () => '', json: async () => null }; }
    };
    w.fetch = realFetch;
    try {
      // jsdom has no innerText; the tests read it, so it is textContent
      if (!('innerText' in w.HTMLElement.prototype)) {
        Object.defineProperty(w.HTMLElement.prototype, 'innerText', {
          get() { return this.textContent; }, configurable: true });
      }
    } catch (e) {}
    try {
      const M = w.HTMLMediaElement.prototype;
      M.play = function () { return Promise.resolve(); };
      M.pause = function () {};
      M.load = function () {};
    } catch (e) {}
    try { w.requestAnimationFrame = (cb) => setTimeout(cb, 16); } catch (e) {}
  }
});
// the page sets data-qa when its checks are done - poll for it rather than wait a fixed time
// (some scenarios wait on a clip cut and take a few seconds longer)
const deadline = Date.now() + Number(process.argv[3] || 20000);
(function poll() {
  const d = dom.window.document.body.getAttribute('data-qa');
  if (d || Date.now() > deadline) {
    process.stdout.write(d ? '<body data-qa="' + String(d).replace(/&/g,'&amp;').replace(/"/g,'&quot;') + '">' : '<body>');
    process.exit(0);
  }
  setTimeout(poll, 200);
})();
