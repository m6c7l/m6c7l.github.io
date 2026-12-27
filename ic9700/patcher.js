/* IC-9700 patcher by Manfred DF4MC. Runs in the browser (or in Node); the firmware never leaves the computer.
   A recipe holds own code, own drawings, colour tables and copy instructions. Everything from Icom comes from the user's file. */
(function (root) {
'use strict';
const KEY = 0x2B, START = 0x38, IV = 156, DOMAIN = 0x800000, BOOT = 0x10000, BASE = 0x20005000;
const FONT = 0x400000, SMALL = 0x7f0000, LOGO = 0x7fc000, FRONT = 0x3f0000, RAM_GFX = 0x0c000000;
const NAMES = ['AMBER', 'BLUE', 'ICOM', 'DARK'];
const le = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
const putle = (b, o, v) => { b[o] = v; b[o + 1] = v >>> 8; b[o + 2] = v >>> 16; b[o + 3] = v >>> 24; };
const be = (b, o) => (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0;
const be16 = (b, o) => b[o] << 8 | b[o + 1];
const cat = list => { let n = 0; for (const x of list) n += x.length; const o = new Uint8Array(n); n = 0; for (const x of list) { o.set(x, n); n += x.length; } return o; };
const words = (...v) => { const o = new Uint8Array(4 * v.length); v.forEach((x, i) => putle(o, 4 * i, x)); return o; };
const pad4 = (x, fill) => { const n = -x.length & 3; return n ? cat([x, new Uint8Array(n).fill(fill)]) : x; };
const hexbytes = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
const need = (ok, why) => { if (!ok) throw new Error(why); };

function md5(d) {
  const K = new Int32Array(64), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
  const n = d.length, tail = new Uint8Array(((n & 63) < 56 ? 64 : 128)), full = n - (n & 63), t = tail.length;
  tail.set(d.subarray(full)); tail[n & 63] = 128; putle(tail, t - 8, n * 8 >>> 0); putle(tail, t - 4, Math.floor(n / 536870912));
  let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476; const w = new Int32Array(16);
  const run = (b, from, to) => {
    for (let p = from; p < to; p += 64) {
      for (let i = 0; i < 16; i++) w[i] = b[p + 4 * i] | b[p + 4 * i + 1] << 8 | b[p + 4 * i + 2] << 16 | b[p + 4 * i + 3] << 24;
      let a = a0, b_ = b0, c = c0, e = d0;
      for (let i = 0; i < 64; i++) {
        let f, g;
        if (i < 16) { f = b_ & c | ~b_ & e; g = i; } else if (i < 32) { f = e & b_ | ~e & c; g = 5 * i + 1 & 15; }
        else if (i < 48) { f = b_ ^ c ^ e; g = 3 * i + 5 & 15; } else { f = c ^ (b_ | ~e); g = 7 * i & 15; }
        f = f + a + K[i] + w[g] | 0; a = e; e = c; c = b_; const s = S[(i >> 4) * 4 + (i & 3)]; b_ = b_ + (f << s | f >>> 32 - s) | 0;
      }
      a0 = a0 + a | 0; b0 = b0 + b_ | 0; c0 = c0 + c | 0; d0 = d0 + e | 0;
    }
  };
  run(d, 0, full); run(tail, 0, t);
  const o = new Uint8Array(16); [a0, b0, c0, d0].forEach((v, i) => putle(o, 4 * i, v)); return o;
}
const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');

function decode(d) { const o = new Uint8Array(d.length); let p = IV; for (let i = 0; i < d.length; i++) { p = d[i] ^ (p + START + i - KEY & 255); o[i] = p; } return o; }
function encode(d) { const o = new Uint8Array(d.length); let p = IV; for (let i = 0; i < d.length; i++) { o[i] = d[i] ^ (p + START + i - KEY & 255); p = d[i]; } return o; }

function unlzss(d, size) {
  const ring = new Uint8Array(4096), out = new Uint8Array(size); let r = 0xFEE, pos = 0, flags = 0, n = 0;
  while (n < size) {
    flags >>>= 1; if (!(flags & 0x100)) flags = d[pos++] | 0xFF00;
    if (flags & 1) { const c = d[pos++]; out[n++] = c; ring[r] = c; r = r + 1 & 4095; }
    else { const lo = d[pos++], hi = d[pos++], at = lo | (hi & 0xF0) << 4, l = (hi & 15) + 3; for (let k = 0; k < l && n < size; k++) { const c = ring[at + k & 4095]; out[n++] = c; ring[r] = c; r = r + 1 & 4095; } }
  }
  return out;
}
/* same output as lzss_compress in SQ6EMM's ic_rza1_repack.py: up to 256 candidates, one step lazy matching */
function lzss(d) {
  const n = d.length, head = new Int32Array(1 << 24).fill(-1), prev = new Int32Array(n).fill(-1), out = new Uint8Array(n + (n >> 3) + 16);
  let best = 0, dist = 0, o = 0, flagAt = 0, bit = 8, r = 0xFEE, i = 0;
  const key = p => d[p] | d[p + 1] << 8 | d[p + 2] << 16;
  const insert = p => { if (p + 3 <= n) { const k = key(p); prev[p] = head[k]; head[k] = p; } };
  const match = at => {
    best = dist = 0; if (at + 3 > n) return; let p = head[key(at)], tries = 0; const limit = Math.min(18, n - at);
    while (p >= 0 && at - p <= 4095 && tries < 256) {
      let l = 0; while (l < limit && d[p + l] === d[at + l]) l++;
      if (l > best) { best = l; dist = at - p; if (l === limit) break; }
      p = prev[p]; tries++;
    }
  };
  const slot = () => { if (bit === 8) { flagAt = o++; out[flagAt] = 0; bit = 0; } };
  while (i < n) {
    match(i); let l = best; const dd = dist;
    if (l >= 3 && i + 1 < n) { match(i + 1); if (best > l) l = 0; }
    slot();
    if (l >= 3) { const at = r - dd & 4095; out[o++] = at; out[o++] = at >> 4 & 0xF0 | l - 3; bit++; r = r + l & 4095; for (let k = 0; k < l; k++) insert(i + k); i += l; }
    else { out[flagAt] |= 1 << bit++; out[o++] = d[i]; r = r + 1 & 4095; insert(i); i++; }
  }
  return out.slice(0, o);
}

async function inflate(z) {
  const s = new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate-raw')); return new Uint8Array(await new Response(s).arrayBuffer());
}
async function openRecipe(z) {
  const d = await inflate(z), n = le(d, 0), meta = JSON.parse(new TextDecoder().decode(d.subarray(4, 4 + n))); let p = 4 + n; meta.sec = {};
  for (const [k, l] of meta.sections) { meta.sec[k] = d.subarray(p, p + l); p += l; } return meta;
}
class Reader { constructor(b) { this.b = b; this.p = 0; } get more() { return this.p < this.b.length; }
  v() { let n = 0, m = 1, c; do { c = this.b[this.p++]; n += (c & 127) * m; m *= 128; } while (c & 128); return n; }
  take(n) { const x = this.b.subarray(this.p, this.p + n); this.p += n; return x; } }

/* runs: 0 = as in the user's file, 1 = as in the first theme, 2 = own bytes */
function sparse(base, ref, ops, lit) {
  const o = base.slice(), r = new Reader(ops), l = new Reader(lit); let p = 0;
  while (r.more) { const v = r.v(), n = Math.floor(v / 4), k = v & 3; if (k === 1) o.set(ref.subarray(p, p + n), p); else if (k === 2) o.set(l.take(n), p); p += n; }
  need(p === o.length, 'recipe and firmware do not match'); return o;
}
/* list of the pictures in the graphics pack: offset, kind, width, height */
function records(g) {
  const a = []; for (let p = 0; p < g.length - 32; p += 4) {
    const t = le(g, p); if (t < 32 && le(g, p + 4) === 32 && le(g, p + 8) === 0) { const w = g[p + 12] | g[p + 13] << 8, h = g[p + 14] | g[p + 15] << 8; if (w > 0 && w <= 480 && h > 0 && h <= 272 && le(g, p + 16) < 256) a.push([p, t, w, h]); }
  } return a;
}
function pictures(g, first, ops, tab, pix, own) {
  const o = g.slice(), R = records(g), r = new Reader(ops), t = new Reader(tab), n4 = pix.length / 4; let q = 0;
  while (r.more) {
    const i = r.v(), kind = r.b[r.p++], [a, , w, h] = R[i], s = (w + 3 >> 2) * 16;
    if (kind === 2) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const at = a + 32 + y * s + 4 * x; for (let c = 0; c < 4; c++) o[at + c] = pix[q + c * n4]; q++; } continue; }
    const src = kind ? first : g, seen = new Map(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) seen.set(le(src, a + 32 + y * s + 4 * x), 0);   // the colours of the picture, in rising order
    for (const c of Array.from(seen.keys()).sort((x, y) => x - y)) { seen.set(c, le(t.b, t.p)); t.p += 4; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const at = a + 32 + y * s + 4 * x; putle(o, at, seen.get(le(src, at))); }
  }
  need(q === n4 && !t.more, 'picture data does not match');
  for (const x = new Reader(own); x.more;) { const at = x.v(), l = x.v(); o.set(x.take(l), at); }   // own additions, written over the rest
  return o;
}

/* TrueType: our letters and Icom's characters in one block, both with the shared outlines */
function sfnt(b) { const t = {}, n = be16(b, 4); for (let i = 0; i < n; i++) { const p = 12 + 16 * i; t[String.fromCharCode(...b.subarray(p, p + 4))] = b.subarray(be(b, p + 8), be(b, p + 8) + be(b, p + 12)); } return t; }
function fonts(f0, s0, m) {
  const t0 = sfnt(f0), n = be16(t0.maxp, 4), longLoca = be16(t0.head, 50), l0 = i => longLoca ? be(t0.loca, 4 * i) : 2 * be16(t0.loca, 2 * i);
  need(be16(t0.vhea, 34) === n, 'unexpected font'); const vm = new Uint8Array(2 * n + 2); vm.set(t0.vmtx.subarray(0, 4)); for (let i = 1; i < n; i++) vm.set(t0.vmtx.subarray(4 * i + 2, 4 * i + 4), 2 * i + 2);   // vertical metrics in short form
  const src = cat([f0, s0, vm]), ops = new Reader(m.sec.f_ops), lit = new Reader(m.sec.f_lit);
  const build = (size, opLen) => { const o = new Uint8Array(size), r = new Reader(ops.take(opLen)); let p = 0; while (r.more) { const v_ = r.v(), l = Math.floor(v_ / 2); if (v_ & 1) { const at = r.v(); o.set(src.subarray(at, at + l), p); } else o.set(lit.take(l), p); p += l; } need(p === size, 'font data does not match'); return o; };
  const t1 = {}; for (const [k, size, a] of m.tables) t1[k] = build(size, a);
  const own = new Map(); for (const [i, size, a] of m.glyphs) own.set(i, build(size, a));
  const small = build(m.small_font[0], m.small_font[1]);
  const G = [], a1 = new Uint8Array(4 * n + 4), a0 = new Uint8Array(4 * n + 4); let at = 0; const pbe = (b, o, x) => { b[o] = x >>> 24; b[o + 1] = x >>> 16; b[o + 2] = x >>> 8; b[o + 3] = x; };
  const add = x => { G.push(x); at += x.length; };
  for (let i = 0; i < n; i++) {
    let y = t0.glyf.subarray(l0(i), l0(i + 1)); if (!y.length) y = new Uint8Array(12); pbe(a1, 4 * i, at);
    if (own.has(i)) add(pad4(own.get(i), 0)); pbe(a0, 4 * i, at); add(y); if (at & 3) add(new Uint8Array(-at & 3));
  }
  pbe(a1, 4 * n, at); pbe(a0, 4 * n, at); const glyf = cat(G), long = h => { h = h.slice(); h[50] = 0; h[51] = 1; return h; };
  const A = { ...t1, loca: a1, glyf, head: long(t1.head) }, Z = { ...t0, loca: a0, glyf, head: long(t0.head) }, ka = Object.keys(A).sort(), kz = Object.keys(Z).sort();
  const D = 12 + 16 * ka.length, first = D + 12 + 16 * kz.length, parts = [new Uint8Array(first)]; let pos = first; const seen = [];
  const place = x => { for (const [y, o] of seen) if (y.length === x.length && y.every((c, i) => c === x[i])) return o; if (pos & 3) { parts.push(new Uint8Array(-pos & 3)); pos += -pos & 3; } const o = pos; seen.push([x, o]); parts.push(x); pos += x.length; return o; };
  const oa = ka.map(k => place(A[k])), oz = kz.map(k => place(Z[k])); let blob = cat(parts);
  const dir = (h, keys, T, off, b) => { blob.set(h, b); keys.forEach((k, j) => { const p = b + 12 + 16 * j; for (let c = 0; c < 4; c++) blob[p + c] = k.charCodeAt(c); pbe(blob, p + 4, 0); pbe(blob, p + 8, off[j] - b); pbe(blob, p + 12, T[k].length); }); };
  dir(hexbytes(m.head1), ka, A, oa, 0); dir(f0.subarray(0, 12), kz, Z, oz, D); blob = pad4(blob, 0); need(D === m.D && blob.length === m.small, 'font layout does not match'); return { font: cat([blob, s0]), small };
}

async function patch(raw, m, say = () => {}) {
  const step = async t => { say(t); await new Promise(f => setTimeout(f, 0)); };
  await step('Unpacking the firmware');
  need(hex(md5(raw.subarray(START, START + DOMAIN))) === hex(raw.subarray(START + DOMAIN, START + DOMAIN + 16)), 'The checksum inside the file is wrong. Please download it again.');
  const body = decode(raw.subarray(START, START + DOMAIN)); let c = le(body, BOOT); const img = unlzss(body.subarray(BOOT + 8, BOOT + 8 + c), le(body, BOOT + 4)), q = BOOT + 8 + c; c = le(body, q); const g = unlzss(body.subarray(q + 8, q + 8 + c), le(body, q + 4));
  await step('Adding the new functions and pictures');
  const base = new Uint8Array(m.main_len); base.set(img); const M = {}, G = { ICOM: g };
  for (const n of NAMES) M[n] = sparse(base, M.AMBER, m.sec['m_ops_' + n], m.sec['m_lit_' + n]);
  for (const n of ['AMBER', 'BLUE', 'DARK']) G[n] = pictures(g, G.AMBER, m.sec['g_ops_' + n], m.sec['g_tab_' + n], m.sec['g_pix_' + n], m.sec['g_own_' + n]);
  const f0 = body.slice(FONT + 4, FONT + 4 + le(body, FONT)), s0 = body.slice(SMALL + 4, SMALL + 4 + le(body, SMALL)), F = fonts(f0, s0, m);
  const seg = m.sec.seg, total = 48 + seg.length + 8, packs = [], offs = []; let o = total;
  for (const n of NAMES) {
    await step('Packing the theme ' + n); const x = [];
    for (let p = 0; p < seg.length; p += 8) { const a = le(seg, p), l = le(seg, p + 4); x.push(a < 0x20000000 ? G[n].subarray(a - RAM_GFX, a - RAM_GFX + l) : M[n].subarray(a - BASE, a - BASE + l)); }
    const z = pad4(lzss(cat(x)), 0); offs.push(o); o += z.length; packs.push(z);
  }
  const head = new Uint8Array(48); head.set(hexbytes(m.ident)); head.set(words(seg.length / 8, ...offs, m.D, m.small, s0.length), 4); const pack = cat([head, seg, new Uint8Array(8), ...packs]);
  await step('Packing the main program'); const ms = pad4(lzss(M.AMBER), 255);
  await step('Packing the graphics'); const gz = lzss(G.AMBER);
  const part = cat([pad4(cat([words(ms.length, M.AMBER.length), ms, words(gz.length, G.AMBER.length), gz]), 255), pack]); need(part.length <= FRONT - BOOT, 'The result is too large.');
  const nb = body.slice(), fill = body[0x7efff0]; nb.set(sparse(body.slice(0, BOOT), null, m.sec.boot_ops, m.sec.boot_lit)); nb.fill(255, BOOT, FRONT); nb.set(part, BOOT);
  nb.fill(fill, FONT, SMALL); nb.set(words(F.font.length), FONT); nb.set(F.font, FONT + 4); nb.fill(255, SMALL, LOGO); nb.set(words(F.small.length), SMALL); nb.set(F.small, SMALL + 4);
  await step('Checking the result'); const dom = encode(nb), out = raw.slice(); out.set(dom, START); out.set(md5(dom), START + DOMAIN); const sum = hex(md5(out));
  need(sum === m.out_md5, 'The result is not identical to the tested build (' + sum + '), so nothing is offered.'); return { data: out, md5: sum, name: m.name };
}
root.IC9700 = { md5: d => hex(md5(d)), openRecipe, patch };
})(typeof self !== 'undefined' ? self : globalThis);
