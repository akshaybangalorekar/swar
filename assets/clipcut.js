/* Loaded by index.html before app.js. Used when a page leaves edit mode to cut one short
   clip per timed line, so a line plays its own audio and never needs to seek. */
/* Cut a piece out of an mp3 without re-encoding it.
 *
 * An mp3 is a chain of independent frames. Taking a run of whole frames from the middle
 * gives a valid mp3 that plays by itself - so a line's clip can be made by copying bytes,
 * with no encoder, no library and no loss of quality. The cut lands on the nearest frame,
 * which is 26 ms at 44.1 kHz: finer than anyone can hear as a start.
 */

var BR_V1_L3 = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0];
var BR_V2_L3 = [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0];
var SR_V1 = [44100,48000,32000,0];
var SR_V2 = [22050,24000,16000,0];
var SR_V25 = [11025,12000,8000,0];

function frameInfo(d, i) {
  if (i + 4 > d.length) return null;
  if (d[i] !== 0xFF || (d[i+1] & 0xE0) !== 0xE0) return null;
  var ver = (d[i+1] >> 3) & 3;          // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
  var lay = (d[i+1] >> 1) & 3;          // 1 = Layer III
  if (ver === 1 || lay === 0) return null;
  var brI = (d[i+2] >> 4) & 15;
  var srI = (d[i+2] >> 2) & 3;
  if (brI === 0 || brI === 15 || srI === 3) return null;
  var pad = (d[i+2] >> 1) & 1;
  var mpeg1 = (ver === 3);
  var br = (mpeg1 ? BR_V1_L3 : BR_V2_L3)[brI] * 1000;
  var sr = (ver === 3 ? SR_V1 : ver === 2 ? SR_V2 : SR_V25)[srI];
  if (!br || !sr) return null;
  var len = Math.floor((mpeg1 ? 144 : 72) * br / sr) + pad;
  var spf = mpeg1 ? 1152 : 576;
  return { len: len, spf: spf, sr: sr };
}

/* where the audio actually starts: past any ID3v2 tag */
function audioStart(d) {
  if (d.length > 10 && d[0] === 0x49 && d[1] === 0x44 && d[2] === 0x33) {
    var sz = ((d[6] & 0x7f) << 21) | ((d[7] & 0x7f) << 14) | ((d[8] & 0x7f) << 7) | (d[9] & 0x7f);
    return 10 + sz + ((d[5] & 0x10) ? 10 : 0);      // + footer, if the tag has one
  }
  return 0;
}

/* the frame table: [{at, len, t}] for every frame, with t its start time in seconds */
function frameTable(d) {
  var out = [], i = audioStart(d), t = 0, guard = 0;
  var end = d.length;
  if (end > 128 && d[end-128] === 0x54 && d[end-127] === 0x41 && d[end-126] === 0x47) end -= 128;  // ID3v1
  while (i + 4 <= end && guard++ < 2000000) {
    var f = frameInfo(d, i);
    if (!f || f.len < 4 || i + f.len > end) { i++; continue; }   // resync on junk
    out.push({ at: i, len: f.len, t: t, spf: f.spf, sr: f.sr });
    t += f.spf / f.sr;
    i += f.len;
  }
  return out;
}

/* IS THIS AN MP3 AT ALL? (v8.151.33) A handful of "frames" found by resync inside some other
   file is not one. अलंकार १५ शुद्ध is an .m4a: a few byte runs looked like a frame header, so a
   two-second "copy" was cut from it - and the cut then wrote its own 7.2 s end back over the
   128.8 s offset. A real mp3's frames cover nearly every byte of the file; under half is not
   an mp3 and nothing may be cut from it. */
function frameCoverage(d, frames) {
  var start = audioStart(d), end = d.length;
  if (end > 128 && d[end-128] === 0x54 && d[end-127] === 0x41 && d[end-126] === 0x47) end -= 128;
  var covered = 0;
  for (var i = 0; i < frames.length; i++) covered += frames[i].len;
  return (end - start) > 0 ? covered / (end - start) : 0;
}
function looksLikeMp3(d, frames) { return !!frames.length && frameCoverage(d, frames) >= 0.5; }

function cutMp3(d, startSec, endSec) {
  var frames = frameTable(d);
  if (!looksLikeMp3(d, frames)) return null;
  var total = frames[frames.length-1].t + frames[frames.length-1].spf / frames[frames.length-1].sr;
  var s = Math.max(0, Math.min(startSec || 0, total));
  var e = (endSec == null) ? total : Math.max(s, Math.min(endSec, total));
  if (e - s < 0.05) return null;

  var first = 0;
  for (var i = 0; i < frames.length; i++) { if (frames[i].t <= s + 1e-6) first = i; else break; }
  var last = frames.length - 1;
  for (var j = frames.length - 1; j >= 0; j--) { if (frames[j].t < e) { last = j; break; } }
  if (last < first) last = first;

  var a = frames[first].at;
  var b = frames[last].at + frames[last].len;
  return { bytes: d.slice(a, b), start: frames[first].t, end: frames[last].t + frames[last].spf / frames[last].sr, frames: last - first + 1 };
}

/* WHY A CUT CANNOT BE MADE. cutMp3 answers null for three different things, and the app
   could only say "failed" - which tells nobody what to do next. This says which. */
function cutWhy(d, startSec, endSec) {
  var frames = frameTable(d);
  if (!looksLikeMp3(d, frames)) return { why: "not-mp3" };
  var last = frames[frames.length - 1];
  var total = last.t + last.spf / last.sr;
  var s = startSec || 0;
  if (s >= total) return { why: "past-end", total: total, start: s };
  var e = (endSec == null) ? total : Math.min(endSec, total);
  if (e - Math.min(s, total) < 0.05) return { why: "short", total: total, start: s, end: endSec };
  return { why: "ok", total: total };
}
