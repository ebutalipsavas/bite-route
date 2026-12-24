// Builds each country's long level map: the 10 generated segments are joined into one tall picture
// (roads aligned, scenery cut where it differs least), cut into 10 runtime tiles, and the 50 level nodes are placed on the road.
// Output: public/assets/backgrounds/v2/maps/<country>/tNN.webp + src/data/mapNodes.json
//
// Where two segments meet, the cut alone looks hard (a field ending on the sea, half a house). So every join is repainted as one landscape:
//   node tools/build-maps.mjs --crops <folder> [country...]   writes each join as a 1080 x 810 picture (<country>_<nn>.png, 01 = the topmost join)
//   art/prompts/wave15/joins.txt                              what the painter (Codex) is asked to do with it
//   art/generated/backgrounds/joins/<country>/<nn>.png        the repainted join, blended back in by this tool (a missing one keeps the plain cut)
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const W = 1080, SEGS = 10, LEVELS = 50;
/** rows two neighbouring segments share, per join from the top of the map down. Chosen by eye among 56-260: short enough that the roads still run
 *  straight there and nothing is cut off a house, long enough that the cut can wander between the plants */
const OVERLAP = {
  italy: [130, 110, 110, 110, 156, 156, 156, 110, 130], usa: [180, 110, 110, 110, 130, 110, 110, 110, 90], japan: [90, 90, 110, 72, 90, 90, 110, 110, 90],
  turkey: [130, 110, 72, 90, 90, 72, 90, 156, 110], mexico: [110, 90, 130, 110, 130, 180, 110, 180, 180], france: [180, 110, 110, 130, 130, 180, 90, 110, 180],
  china: [90, 90, 90, 90, 110, 90, 110, 130, 110], india: [110, 130, 130, 130, 130, 156, 130, 130, 110], brazil: [90, 90, 130, 156, 90, 156, 130, 110, 90],
  korea: [110, 110, 110, 110, 110, 90, 130, 110, 110],
};
const SRC = { italy: 'art/generated/backgrounds/map', usa: 'art/generated/backgrounds/map_usa', japan: 'art/generated/backgrounds/map_japan', turkey: 'art/generated/backgrounds/map_turkey', mexico: 'art/generated/backgrounds/map_mexico', france: 'art/generated/backgrounds/map_france', china: 'art/generated/backgrounds/map_china', india: 'art/generated/backgrounds/map_india', brazil: 'art/generated/backgrounds/map_brazil', korea: 'art/generated/backgrounds/map_korea' };
const isRoad = (r, g, b) => r > 190 && g > 165 && b > 115 && r - b > 25 && r - b < 110 && r >= g && g - b > 10;

/** left/right edge of the road on every row (the run of road colour that continues the previous row), smoothed.
 *  Where a run swallows sand, a mosaic or a terrace of the same colour, one of its ends jumps: that edge then follows the other one until it is found again */
function roadEdges(px, h, fromBottom) {
  const L = new Float32Array(h), R = new Float32Array(h);
  let c = 0.5 * W, last = null, lostA = 0, lostB = 0;
  for (let k = 0; k < h; k++) {
    const y = fromBottom ? h - 1 - k : k;
    let best = null, start = -1, end = -1;
    const close = () => { if (start >= 0 && end - start > W * 0.12) { const d = Math.abs((start + end) / 2 - c); if (!best || d < best.d) best = { a: start, b: end, d }; } start = -1; };
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      if (isRoad(px[i], px[i + 1], px[i + 2])) { if (start < 0) start = x; end = x; } else if (start >= 0 && x - end > 14) close();
    }
    close();
    if (!last && best && best.d < W * 0.12 && best.b - best.a < W * 0.22) {
      last = { a: best.a, b: best.b };
      if (k < 40) for (let q = 0; q < k; q++) { const v = fromBottom ? h - 1 - q : q; L[v] = best.a; R[v] = best.b; } // rows before the first clear one; if there are many, the road still leaves the picture in its middle
    } else if (last && best) {
      const wide = last.b - last.a, okA = Math.abs(best.a - last.a) < 16 + 1.5 * lostA, okB = Math.abs(best.b - last.b) < 16 + 1.5 * lostB;
      lostA = okA ? 0 : lostA + 1; lostB = okB ? 0 : lostB + 1;
      if (okA || okB) last = { a: okA ? best.a : best.b - wide, b: okB ? best.b : best.a + wide };
    }
    if (last) c = (last.a + last.b) / 2;
    L[y] = last ? last.a : W * 0.4; R[y] = last ? last.b : W * 0.6;
  }
  const med = (v) => v.map((_, i) => { const w = Array.from(v.slice(Math.max(0, i - 9), i + 10)).sort((p, q) => p - q); return w[w.length >> 1]; });
  return { L: outerKerb(px, med(L), -1), R: outerKerb(px, med(R), 1) };
}

/** the colour test stops now inside, now outside the kerb: follow the kerb's outer rim instead (light stone against its dark shadow), as one unbroken line */
function outerKerb(px, E, dir) {
  const R = 45, K = 2 * R + 1, n = E.length, lum = (y, x) => { const i = (y * W + Math.max(0, Math.min(W - 1, x))) * 3; return px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11; };
  let prev = new Float32Array(K);
  const from = [];
  for (let y = 0; y < n; y++) {
    const c = Math.round(E[y]), shift = y ? c - Math.round(E[y - 1]) : 0, cost = new Float32Array(K), fr = new Int16Array(K);
    for (let j = 0; j < K; j++) {
      const x = c + j - R;
      let drop = 0;
      for (let k = 1; k <= 7; k++) drop += (lum(y, x - dir * k) - lum(y, x + dir * k)) / 7;
      let b = y ? Infinity : 0, bj = j;
      if (y) for (let d = -4; d <= 4; d++) { const q = j + shift + d; if (q >= 0 && q < K && prev[q] + Math.abs(d) * 3 < b) { b = prev[q] + Math.abs(d) * 3; bj = q; } }
      cost[j] = (b === Infinity ? 1e6 : b) - Math.max(0, Math.min(110, drop)) + Math.abs(j - R) * 0.15; fr[j] = bj;
    }
    from.push(fr); prev = cost;
  }
  let j = prev.indexOf(Math.min(...prev));
  const out = new Float32Array(n);
  for (let y = n - 1; y >= 0; y--) { out[y] = Math.round(E[y]) + j - R; j = from[y][j]; }
  return out.map((_, y) => { let v = 0, m = 0; for (let k = Math.max(0, y - 6); k <= Math.min(n - 1, y + 6); k++) { v += out[k]; m++; } return v / m; });
}

/** n rows of an edge from row a on, as one calm curve: a shadow or a petal on the kerb no longer dents it (local parabolas, outliers weighted down) */
function calm(E, a, n) {
  const H = 60, lo = Math.max(0, a - H), hi = Math.min(E.length - 1, a + n - 1 + H), y = E.slice(lo, hi + 1), m = y.length;
  let trust = new Float64Array(m).fill(1), fit = new Float64Array(m);
  for (let pass = 0; pass < 6; pass++) {
    for (let k = 0; k < m; k++) {
      let s0 = 1e-9, s1 = 0, s2 = 1e-6, s3 = 0, s4 = 1e-3, t0 = 0, t1 = 0, t2 = 0;
      for (let q = Math.max(0, k - H); q <= Math.min(m - 1, k + H); q++) {
        const d = (q - k) / (H + 1), w = trust[q] * (1 - Math.abs(d) ** 3) ** 3, d2 = d * d;
        s0 += w; s1 += w * d; s2 += w * d2; s3 += w * d2 * d; s4 += w * d2 * d2; t0 += w * y[q]; t1 += w * y[q] * d; t2 += w * y[q] * d2;
      }
      const A = s2 * s4 - s3 * s3, B = s1 * s4 - s2 * s3, C = s1 * s3 - s2 * s2;
      fit[k] = (t0 * A - t1 * B + t2 * C) / (s0 * A - s1 * B + s2 * C);
    }
    const off = Array.from(y, (v, k) => Math.abs(v - fit[k])), scale = 5 * Math.max(0.8, off.slice().sort((p, q) => p - q)[m >> 1]);
    trust = Float64Array.from(off, (v) => (v < scale ? (1 - (v / scale) ** 2) ** 2 : 1e-4));
  }
  return fit.slice(a - lo, a - lo + n);
}

/** rows of plain grass painted as a border at the top/bottom of a segment (Italy and USA): a calm green strip at the right edge */
function borderRows(px, fromBottom) {
  let last = 0;
  for (let k = 0; k < 330; k += 5) {
    const y = fromBottom ? 1619 - k : k, m = [0, 0, 0], x0 = 800, n = W - x0;
    for (let x = x0; x < W; x++) for (let c = 0; c < 3; c++) m[c] += px[(y * W + x) * 3 + c] / n;
    let dev = 0;
    for (let x = x0; x < W; x++) for (let c = 0; c < 3; c++) dev += Math.abs(px[(y * W + x) * 3 + c] - m[c]) / n;
    if (m[1] > m[0] + 15 && m[1] > m[2] + 60 && dev < 70) last = k; else if (k - last > 25) break;
  }
  return last > 60 ? last + 14 : 0;
}

/** one row of src stretched so its road edges (l, r) land on (tl, tr); the picture's own edges stay put */
function warpRow(src, y, l, r, tl, tr, out) {
  for (let x = 0; x < W; x++) {
    const sx = x < tl ? (x * l) / tl : x <= tr ? l + ((x - tl) * (r - l)) / (tr - tl) : r + ((x - tr) * (W - 1 - r)) / (W - 1 - tr);
    const x0 = Math.max(0, Math.min(W - 2, Math.floor(sx))), f = Math.max(0, Math.min(1, sx - x0)), i = (y * W + x0) * 3;
    for (let k = 0; k < 3; k++) out[x * 3 + k] = src[i + k] * (1 - f) + src[i + 3 + k] * f;
  }
}

/** Joins an upper and a lower segment over N shared rows without a cross-fade (that showed both pictures at once and a kinked road):
 *  the two roads are bent onto each other, and the scenery is cut along the line where the pictures differ least. */
function join(up, lo, N) {
  const U = new Float32Array(N * W * 3), D = new Float32Array(N * W * 3), eu = roadEdges(up.px, up.h, true), ed = roadEdges(lo.px, lo.h, false);
  const uL = calm(eu.L, up.h - N, N), uR = calm(eu.R, up.h - N, N), dL = calm(ed.L, 0, N), dR = calm(ed.R, 0, N);
  const row = new Float32Array(W * 3), TL = [], TR = [];
  for (let y = 0; y < N; y++) {
    const q = y / (N - 1), s = q * q * (3 - 2 * q), yu = up.h - N + y;
    const tl = uL[y] * (1 - s) + dL[y] * s, tr = uR[y] * (1 - s) + dR[y] * s;
    TL.push(tl); TR.push(tr);
    warpRow(up.px, yu, uL[y], uR[y], tl, tr, row); U.set(row, y * W * 3);
    warpRow(lo.px, y, dL[y], dR[y], tl, tr, row); D.set(row, y * W * 3);
  }
  // cheapest left-to-right path through the difference picture
  const cost = new Float32Array(N * W), from = new Int8Array(N * W), M = 24;
  const diff = (y, x) => { const i = (y * W + x) * 3; return Math.abs(U[i] - D[i]) + Math.abs(U[i + 1] - D[i + 1]) + Math.abs(U[i + 2] - D[i + 2]) + 4; };
  for (let x = 0; x < W; x++) for (let y = M; y < N - M; y++) {
    if (!x) { cost[y * W] = diff(y, 0); continue; }
    let b = Infinity, bd = 0;
    for (let d = -2; d <= 2; d++) { const yy = y + d; if (yy < M || yy >= N - M) continue; const v = cost[yy * W + x - 1] + Math.abs(d) * 3; if (v < b) { b = v; bd = d; } }
    cost[y * W + x] = b + diff(y, x); from[y * W + x] = bd;
  }
  let y = M; for (let k = M; k < N - M; k++) if (cost[k * W + W - 1] < cost[y * W + W - 1]) y = k;
  const cut = new Int16Array(W);
  for (let x = W - 1; x >= 0; x--) { cut[x] = y; y += from[y * W + x]; }
  const out = Buffer.alloc(N * W * 3);
  for (let yy = 0; yy < N; yy++) for (let x = 0; x < W; x++) {
    const inRoad = x > TL[yy] + 12 && x < TR[yy] - 12, f = inRoad ? 40 : 5; // paving may melt softly, scenery is cut crisp
    const a = Math.max(0, Math.min(1, (yy - cut[x]) / (2 * f) + 0.5)), i = (yy * W + x) * 3;
    for (let k = 0; k < 3; k++) out[i + k] = U[i + k] * (1 - a) + D[i + k] * a;
  }
  return out;
}

const JOIN_H = 810;
const lum = (px, i) => px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11;
/** half-size brightness picture of a W x h crop, for matching */
const half = (px, h) => { const n = W / 2, o = new Float32Array((n * h) / 2); for (let y = 0; y < h / 2; y++) for (let x = 0; x < n; x++) { const i = (y * 2 * W + x * 2) * 3; o[y * n + x] = (lum(px, i) + lum(px, i + 3) + lum(px, i + W * 3) + lum(px, i + W * 3 + 3)) / 4; } return o; };

/** Swaps a repainted join into the map. The painter keeps the top and bottom of the crop but shifts them by a few pixels, so the picture is first
 *  pulled into register there (block matching), its colours are matched, and it is then cut in along the line where both pictures agree best.
 *  Returns how well they agree along the two cuts (mean colour difference, 0-255). */
async function patchJoin(raw, mid, file) {
  const m = await sharp(file).metadata(), H = 2 * Math.round((W * m.height) / m.width / 2), top = mid - H / 2; // the crop's height follows the picture
  const O = raw.subarray(top * W * 3, (top + H) * W * 3), G = await sharp(file).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const n = W / 2, nh = H / 2, a = half(O, H), b = half(G, H), COLS = 9, ROWS = [0.052, 0.107, 0.163, 0.2185].map((q) => Math.round(q * nh)), B = 20, R = 18, colX = (c) => 24 + (c * (n - 48)) / (COLS - 1);
  /** displacement grid (full-size pixels) of one band; rows counted from the band's outer edge */
  const field = (rows) => {
    const raws = rows.map((cy) => Array.from({ length: COLS }, (_, c) => {
      const cx = Math.round(colX(c)), x0 = Math.max(0, cx - B), x1 = Math.min(n, cx + B), y0 = Math.max(0, cy - B), y1 = Math.min(nh, cy + B), N = (x1 - x0) * (y1 - y0);
      let ma = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) ma += a[y * n + x] / N;
      let dev = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) dev += Math.abs(a[y * n + x] - ma);
      let best = { v: Infinity, dx: 0, dy: 0 };
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        if (x0 + dx < 0 || x1 + dx > n || y0 + dy < 0 || y1 + dy > nh) continue;
        let v = (Math.abs(dx) + Math.abs(dy)) * N * 0.02;
        for (let y = y0; y < y1 && v < best.v; y++) for (let x = x0; x < x1; x++) v += Math.abs(a[y * n + x] - b[(y + dy) * n + x + dx]);
        if (v < best.v) best = { v, dx, dy };
      }
      return { dx: best.dx * 2, dy: best.dy * 2, ok: best.v < dev * 0.75 };
    }));
    const good = raws.flat().filter((q) => q.ok), med = (v) => v.length ? v.sort((p, q) => p - q)[v.length >> 1] : 0;
    const all = { dx: med(good.map((q) => q.dx)), dy: med(good.map((q) => q.dy)) };
    return raws.map((r, i) => r.map((_, c) => { // each value: the median of its trusted neighbours
      const near = raws.slice(Math.max(0, i - 1), i + 2).flatMap((q) => q.slice(Math.max(0, c - 1), c + 2)).filter((q) => q.ok);
      return near.length > 2 ? { dx: med(near.map((q) => q.dx)), dy: med(near.map((q) => q.dy)) } : all;
    }));
  };
  const ft = field(ROWS), fb = field(ROWS.map((y) => nh - y).reverse());
  const at = (f, u, v) => { const c = Math.max(0, Math.min(COLS - 1.001, u)), r = Math.max(0, Math.min(ROWS.length - 1.001, v)), ci = c | 0, ri = r | 0, p = c - ci, q = r - ri, m = (k) => (f[ri][ci][k] * (1 - p) + f[ri][ci + 1][k] * p) * (1 - q) + (f[ri + 1][ci][k] * (1 - p) + f[ri + 1][ci + 1][k] * p) * q; return [m('dx'), m('dy')]; };
  const V = new Float32Array(W * H * 3), y0 = ROWS[0] * 2, y1 = ROWS[3] * 2, step = (y1 - y0) / (ROWS.length - 1);
  for (let y = 0; y < H; y++) {
    const w = Math.max(0, Math.min(1, (y - y1) / (H - 2 * y1))), s = w * w * (3 - 2 * w);
    for (let x = 0; x < W; x++) {
      const u = ((x / 2 - 24) * (COLS - 1)) / (n - 48), [tx, ty] = at(ft, u, (y - y0) / step), [bx, by] = at(fb, u, (y - (H - y1)) / step);
      const gx = Math.max(0, Math.min(W - 1.001, x + tx * (1 - s) + bx * s)), gy = Math.max(0, Math.min(H - 1.001, y + ty * (1 - s) + by * s)), xi = gx | 0, yi = gy | 0, p = gx - xi, q = gy - yi, i = (yi * W + xi) * 3;
      for (let k = 0; k < 3; k++) V[(y * W + x) * 3 + k] = (G[i + k] * (1 - p) + G[i + 3 + k] * p) * (1 - q) + (G[i + W * 3 + k] * (1 - p) + G[i + W * 3 + 3 + k] * p) * q;
    }
  }
  // colour: the average difference where both show the same thing, faded from the top band to the bottom band
  const cut0 = Math.round(0.052 * H), cut1 = Math.round(0.27 * H), shade = [[0, cut1], [H - cut1, H]].map(([r0, r1]) => { const m = [0, 0, 0]; let c = 1; for (let y = r0; y < r1; y += 2) for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 3, d = [0, 1, 2].map((k) => O[i + k] - V[i + k]); if (Math.max(...d.map(Math.abs)) < 45) { c++; for (let k = 0; k < 3; k++) m[k] += d[k]; } } return m.map((v) => v / c); });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) V[(y * W + x) * 3 + k] += shade[0][k] * (1 - y / H) + shade[1][k] * (y / H);
  /** the best left-to-right cut between rows r0 and r1 */
  const cutLine = (r0, r1) => {
    const h = r1 - r0, D = new Float32Array(h * W), cost = new Float32Array(h * W), from = new Int8Array(h * W);
    for (let y = 0; y < h; y++) for (let x = 0; x < W; x++) { let v = 0, m = 0; for (let j = -3; j <= 3; j += 3) for (let i = -3; i <= 3; i += 3) { const yy = y + r0 + j, xx = x + i; if (xx < 0 || xx >= W) continue; const q = (yy * W + xx) * 3; v += Math.abs(O[q] - V[q]) + Math.abs(O[q + 1] - V[q + 1]) + Math.abs(O[q + 2] - V[q + 2]); m++; } D[y * W + x] = v / m / 3; }
    for (let x = 0; x < W; x++) for (let y = 0; y < h; y++) {
      let bst = x ? Infinity : 0, d0 = 0;
      if (x) for (let d = -3; d <= 3; d++) { const yy = y + d; if (yy < 0 || yy >= h) continue; const v = cost[yy * W + x - 1] + Math.abs(d) * 0.7; if (v < bst) { bst = v; d0 = d; } }
      cost[y * W + x] = bst + D[y * W + x] + (D[y * W + x] ** 2) / 40; from[y * W + x] = d0;
    }
    let y = 0; for (let k = 1; k < h; k++) if (cost[k * W + W - 1] < cost[y * W + W - 1]) y = k;
    const line = new Int16Array(W); let miss = 0;
    for (let x = W - 1; x >= 0; x--) { line[x] = y + r0; miss += D[y * W + x] / W; y += from[y * W + x]; }
    return { line, miss };
  };
  const up = cutLine(cut0, cut1), lo = cutLine(H - cut1, H - cut0), F = 7;
  const out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k0 = Math.max(0, Math.min(1, (y - up.line[x]) / (2 * F) + 0.5)), k1 = Math.max(0, Math.min(1, (lo.line[x] - y) / (2 * F) + 0.5)), m = Math.min(k0, k1), i = (y * W + x) * 3;
    for (let k = 0; k < 3; k++) out[i + k] = Math.max(0, Math.min(255, O[i + k] * (1 - m) + V[i + k] * m));
  }
  out.copy(raw, top * W * 3);
  return [up.miss, lo.miss];
}

async function build(country, dir) {
  const files = Array.from({ length: SEGS }, (_, i) => path.join(ROOT, dir, `seg${String(i + 1).padStart(2, '0')}.png`));
  if (!files.every((f) => fs.existsSync(f))) return null;
  const segs = [];
  for (const f of files) {
    const px = await sharp(f).resize(W, 1620, { fit: 'cover' }).removeAlpha().raw().toBuffer();
    const top = borderRows(px, false), bottom = borderRows(px, true);
    segs.push({ px: px.subarray(top * W * 3, (1620 - bottom) * W * 3), h: 1620 - top - bottom });
  }
  segs.reverse(); // top of the map first (segment 1 is the bottom one)
  const parts = [], shared = OVERLAP[country];
  segs.forEach((g, i) => {
    const a = i ? shared[i - 1] : 0, b = i < SEGS - 1 ? g.h - shared[i] : g.h;
    parts.push(g.px.subarray(a * W * 3, b * W * 3));
    if (i < SEGS - 1) parts.push(join(g, segs[i + 1], shared[i]));
  });
  const raw = Buffer.concat(parts), TOTAL = raw.length / (W * 3), mids = [];
  segs.slice(0, -1).reduce((a, g, i) => { mids.push(a + g.h - shared[i] / 2); return a + g.h - shared[i]; }, 0); // middle row of every join
  const nn = (i) => String(i + 1).padStart(2, '0');
  if (CROPS) { await Promise.all(mids.map((m, i) => sharp(raw.subarray((m - JOIN_H / 2) * W * 3, (m + JOIN_H / 2) * W * 3), { raw: { width: W, height: JOIN_H, channels: 3 } }).png().toFile(path.join(CROPS, `${country}_${nn(i)}.png`)))); return null; }
  const report = [];
  for (const [i, m] of mids.entries()) { const f = path.join(ROOT, 'art/generated/backgrounds/joins', country, `${nn(i)}.png`); report.push(fs.existsSync(f) ? (await patchJoin(raw, m, f)).map((v) => v.toFixed(0)).join('/') : 'cut'); }
  console.log(country, 'joins (difference along the upper/lower cut):', report.join('  '));
  const out = path.join(ROOT, 'public/assets/backgrounds/v2/maps', country);
  fs.mkdirSync(out, { recursive: true });
  const tileH = Math.ceil(TOTAL / SEGS);
  await Promise.all(Array.from({ length: SEGS }, async (_, t) => { // t = 0 is the TOP tile
    const top = t * tileH, h = Math.min(tileH, TOTAL - top);
    const webp = await sharp(raw.subarray(top * W * 3, (top + h) * W * 3), { raw: { width: W, height: h, channels: 3 } }).webp({ quality: 74, effort: 4 }).toBuffer();
    for (let k = 0; ; k++) { // the running dev server can hold a file for a moment
      try { fs.writeFileSync(path.join(out, `t${String(t + 1).padStart(2, '0')}.webp`), webp); break; } catch (e) { if (k > 30) throw e; await new Promise((r) => setTimeout(r, 200)); }
    }
  }));
  // nodes: one per level, evenly spaced bottom -> top, centred on the detected road
  const { data, info } = await sharp(raw, { raw: { width: W, height: TOTAL, channels: 3 } }).resize({ width: 256 }).raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height, ch = info.channels;
  let prev = 0.5;
  const nodes = [];
  for (let k = 0; k < LEVELS; k++) {
    const fy = 1 - (k + 0.5) / LEVELS;
    const runs = [];
    for (let dy = -2; dy <= 2; dy++) {
      const y = Math.min(h - 1, Math.max(0, Math.round(fy * h) + dy));
      let start = -1, gap = 0;
      for (let x = 0; x <= w; x++) {
        const i = (y * w + x) * ch;
        if (x < w && isRoad(data[i], data[i + 1], data[i + 2])) { if (start < 0) start = x; gap = 0; continue; }
        if (start >= 0 && x < w && ++gap <= 8) continue;
        if (start >= 0) { const end = x - gap; if (end - start >= w * 0.08) runs.push({ c: (start + end) / 2 / w, len: (end - start) / w }); start = -1; gap = 0; }
      }
    }
    const best = runs.sort((a, b) => (b.len - Math.abs(b.c - prev) * 0.6) - (a.len - Math.abs(a.c - prev) * 0.6))[0]?.c;
    prev = best ?? prev;
    nodes.push({ x: +prev.toFixed(3), y: +fy.toFixed(4) });
  }
  return { tiles: SEGS, tileH, total: TOTAL, nodes };
}

const result = {};
const ARGS = process.argv.slice(2), CROPS = ARGS[0] === '--crops' ? ARGS.splice(0, 2)[1] : null, ONLY = ARGS; // optional: node tools/build-maps.mjs brazil korea
if (CROPS) fs.mkdirSync(CROPS, { recursive: true });
const queue = Object.entries(SRC).filter(([c]) => !ONLY.length || ONLY.includes(c));
await Promise.all([0, 1].map(async () => { // two at a time: each finished map is ~45 MB of pixels
  for (let job; (job = queue.shift());) {
    const [c, dir] = job, r = await build(c, dir);
    if (r) { result[c] = r; console.log(c, 'ok', r.total); } else console.log(c, CROPS ? 'crops written' : 'segments missing');
  }
}));
if (CROPS) process.exit(0);
const file = path.join(ROOT, 'src/data/mapNodes.json');
const prevData = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const merged = { ...(prevData.italy ? prevData : {}), ...result };
for (const k of Object.keys(merged)) if (k.startsWith('map_seg')) delete merged[k];
fs.writeFileSync(file, JSON.stringify(merged));
