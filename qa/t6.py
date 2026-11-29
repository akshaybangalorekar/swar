# -*- coding: utf-8 -*-
"""The mp3 cutter, checked on real frame arithmetic.

A line's clip is made by copying whole mp3 frames out of the middle of the file - no
encoder, no library, no loss. This proves the cut lands where it should and that what
comes out is a valid frame chain of the right length.

No audio file is needed: a frame of silence is a valid frame, so the test builds one.
"""
import json, subprocess, sys, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

JS = r'''
const path = '__ROOT__/assets/clipcut.js';
const fs = require('fs');
eval(fs.readFileSync(path, 'utf8'));

// 383 frames of MPEG1 Layer III, 128 kbps, 44100 Hz, 1152 samples per frame = 10.0 s
function silentMp3(frames) {
  const len = Math.floor(144 * 128000 / 44100);      // 417 bytes, no padding
  const buf = Buffer.alloc(len * frames);
  for (let i = 0; i < frames; i++) {
    const o = i * len;
    buf[o] = 0xFF; buf[o+1] = 0xFB; buf[o+2] = 0x90; buf[o+3] = 0x00;
  }
  return buf;
}

const out = [];
function chk(name, fn) {
  try { const v = fn(); out.push(v === true ? ('PASS  ' + name) : ('FAIL  ' + name + '  -> ' + v)); }
  catch (e) { out.push('FAIL  ' + name + '  -> threw: ' + e.message); }
}

const whole = silentMp3(383);
const table = frameTable(whole);
chk('the whole file reads as 383 frames', function () { return table.length === 383 ? true : table.length; });
chk('the whole file is 10.0 s', function () {
  const t = table[table.length-1];
  const d = t.t + t.spf / t.sr;
  return Math.abs(d - 10.0) < 0.05 ? true : d;
});

const c = cutMp3(whole, 2, 5);
chk('a 2 s to 5 s cut is made', function () { return c ? true : 'cut returned nothing'; });
chk('the cut is 3.0 s long', function () {
  return Math.abs((c.end - c.start) - 3.0) < 0.05 ? true : (c.end - c.start);
});
chk('the cut starts on the frame at or before 2 s', function () {
  return (c.start <= 2.0 && c.start > 2.0 - 0.03) ? true : c.start;
});
chk('the cut is a whole number of frames', function () {
  const t = frameTable(c.bytes);
  return t.length === c.frames ? true : t.length + ' vs ' + c.frames;
});
chk('the cut carries no leading junk', function () {
  return (c.bytes[0] === 0xFF && (c.bytes[1] & 0xE0) === 0xE0) ? true : 'starts ' + c.bytes.slice(0,4).toString('hex');
});
chk('the cut is much smaller than the whole file', function () {
  return c.bytes.length < whole.length * 0.4 ? true : c.bytes.length + '/' + whole.length;
});

const toEnd = cutMp3(whole, 8, null);
chk('an open end runs to the end of the file', function () {
  return Math.abs((toEnd.end - toEnd.start) - 2.0) < 0.05 ? true : (toEnd.end - toEnd.start);
});
chk('a cut past the end is refused', function () {
  return cutMp3(whole, 20, 25) === null ? true : 'not refused';
});
chk('a zero-length cut is refused', function () {
  return cutMp3(whole, 4, 4) === null ? true : 'not refused';
});

console.log(out.join('\n'));
process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
'''

P = 0
F = 0
print("=== 26. A LINE'S CLIP IS CUT AT FRAME BOUNDARIES ===")
JS = JS.replace('__ROOT__', ROOT)
r = subprocess.run(['node', '-e', JS], capture_output=True, text=True, timeout=120)
for line in r.stdout.strip().splitlines():
    print("  " + line)
    if line.startswith("PASS"):
        P += 1
    elif line.startswith("FAIL"):
        F += 1
if r.returncode not in (0, 1):
    print("  FAIL  the cutter did not run  -> " + (r.stderr.strip()[:300] or 'no output'))
    F += 1
print("SUBTOTAL pass=%d fail=%d" % (P, F))
