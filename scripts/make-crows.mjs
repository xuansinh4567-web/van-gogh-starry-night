// Lifts the painted crows out of "Wheatfield with Crows" so they can fly off in the transition:
//   public/img/crows-fly-hd.webp — RGB: the painting with the crows filled in by the sky around them
//                                  A:   where the crows were (soft mask)
import sharp from 'sharp';
import fs from 'node:fs';

const { data, info } = await sharp('public/img/crows-hd.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height, N = W * H;

// 1. dark, neutral strokes in the sky band (the sky's own dark strokes are blue, so they stay)
const m = new Uint8Array(N);
for (let y = Math.floor(H * 0.1); y < H * 0.56; y++) for (let x = Math.floor(W * 0.15); x < W * 0.985; x++) {
  const i = (y * W + x) * 3, r = data[i], g = data[i + 1], b = data[i + 2];
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  const strict = l < 55 && b - r < 28 && Math.max(r, g, b) < 85;
  // the distant flock on the right is fainter: looser test, only high in the sky there
  const faint = y < H * 0.32 && x > W * 0.55 && l < 84 && b - r < 50 && Math.max(r, g, b) < 120;
  if (strict || faint) m[y * W + x] = 1;
}

// 2. keep blobs of crow size, drop stray wheat strokes
const lab = new Int32Array(N), mask = new Uint8Array(N);
let id = 0, crows = 0;
const boxes = [];
for (let s = 0; s < N; s++) {
  if (!m[s] || lab[s]) continue;
  const st = [s], px = []; lab[s] = ++id;
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  while (st.length) {
    const k = st.pop(); px.push(k);
    const x = k % W, y = (k / W) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    for (const d of [-1, 1, -W, W]) { const q = k + d; if (q >= 0 && q < N && m[q] && !lab[q]) { lab[q] = id; st.push(q); } }
  }
  const cy = (y0 + y1) / 2 / H, cx = (x0 + x1) / 2 / W;
  if (px.length < 12 || px.length > 6000 || x1 - x0 > 200 || y1 - y0 > 120) continue;
  if (cy > 0.5 && cx > 0.48 && cx < 0.6) continue;          // wheat strokes at the horizon
  for (const k of px) mask[k] = 1;
  boxes.push([x0, y0, x1, y1]);
  crows++;
}

// 3. grow the mask a little so no dark fringe is left behind
let grow = mask;
for (let it = 0; it < 3; it++) {
  const g = Uint8Array.from(grow);
  for (let k = W; k < N - W; k++) if (!grow[k] && (grow[k - 1] || grow[k + 1] || grow[k - W] || grow[k + W])) g[k] = 1;
  grow = g;
}

// 4. fill the holes from their edges inwards with the surrounding sky
const out = Buffer.from(data), known = Uint8Array.from(grow, v => 1 - v);
let left = grow.reduce((a, v) => a + v, 0);
while (left > 0) {
  const fill = [];
  for (let k = W; k < N - W; k++) {
    if (known[k]) continue;
    let r = 0, g = 0, b = 0, n = 0;
    for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) {
      const q = k + d; if (!known[q]) continue;
      r += out[q * 3]; g += out[q * 3 + 1]; b += out[q * 3 + 2]; n++;
    }
    if (n >= 2) fill.push([k, r / n, g / n, b / n]);
  }
  if (!fill.length) break;
  for (const [k, r, g, b] of fill) { out[k * 3] = r; out[k * 3 + 1] = g; out[k * 3 + 2] = b; known[k] = 1; left--; }
}

const alpha = await sharp(Buffer.from(grow.map(v => v * 255)), { raw: { width: W, height: H, channels: 1 } })
  .blur(0.8).extractChannel(0).raw().toBuffer();
await sharp(out, { raw: { width: W, height: H, channels: 3 } })
  .joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } })
  .webp({ quality: 92, alphaQuality: 100, exact: true }).toFile('public/img/crows-fly-hd.webp');
// 5. one sprite per crow (blobs close together are one bird), for the shader to pop out and fly
const pad = 2;
let list = boxes.map(b => [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]);
for (let merged = true; merged;) {
  merged = false;
  for (let i = 0; i < list.length && !merged; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]) {
      list[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
      list.splice(j, 1); merged = true; break;
    }
  }
}
list.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]));
// centre + half size in picture uv, GL y-up
const sprites = list.slice(0, 160).map(([x0, y0, x1, y1]) =>
  [(x0 + x1) / 2 / W, 1 - (y0 + y1) / 2 / H, (x1 - x0) / 2 / W, (y1 - y0) / 2 / H].map(v => +v.toFixed(5)));
fs.writeFileSync('src/crows.json', JSON.stringify(sprites));
console.log(`crows lifted: ${crows} blobs, ${list.length} birds`);
