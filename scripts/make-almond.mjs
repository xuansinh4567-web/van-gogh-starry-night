// Lifts SMALL painted almond petals / fragments out of "Almond Blossom" so a whole flock of delicate
// petals can detach from Van Gogh's branches and fly together past the right edge of the painting:
//   public/img/almond-fly-hd.webp — RGB: painting with lifted petals inpainted by surrounding sky/branch
//                                   A:   soft mask where the lifted petals were
//   src/almond.json               — { hero: [cx, cy, hw, hh], petals: [[cx, cy, hw, hh], ...] } in GL y-up UV
import sharp from 'sharp';
import fs from 'node:fs';

const { data, info } = await sharp('public/img/almond-hd.webp')
  .resize(1600, null, { kernel: 'lanczos3' })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const W = info.width, H = info.height, N = W * H;

// 1. Detect bright ivory-white & blush-pink petal strokes (strictly excluding cyan sky & green branches)
const m = new Uint8Array(N);
for (let y = 8; y < H - 8; y++) {
  for (let x = 8; x < W - 8; x++) {
    const i = (y * W + x) * 3;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const brightPetal = l > 194 && r > 188 && (b - r) < 13 && (g - r) < 13;
    const blushPetal = l > 182 && r > 190 && r >= b - 4 && (g - r) < 10;
    if (brightPetal || blushPetal) m[y * W + x] = 1;
  }
}

// 2. Find connected components; if a cluster is a whole big flower (> 44px), carve out individual petals
//    via 1-2 erosion passes so we lift SMALL delicate petals/fragments instead of bulky whole flowers!
const lab = new Int32Array(N);
let id = 0;
const rawCandidates = [];

const collectComponents = (bin, minArea, maxArea, maxSide) => {
  const seen = new Int32Array(N);
  let cid = 0;
  const out = [];
  for (let s = 0; s < N; s++) {
    if (!bin[s] || seen[s]) continue;
    const st = [s], px = [];
    seen[s] = ++cid;
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    while (st.length) {
      const k = st.pop();
      px.push(k);
      const x = k % W, y = (k / W) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const d of [-1, 1, -W, W]) {
        const q = k + d;
        if (q >= 0 && q < N && bin[q] && !seen[q]) { seen[q] = cid; st.push(q); }
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (px.length < minArea || px.length > maxArea || bw > maxSide || bh > maxSide) continue;
    if (x0 < 12 || x1 > W - 12 || y0 < 12 || y1 > H - 12) continue;
    out.push({ px, x0, y0, x1, y1, bw, bh, area: px.length });
  }
  return out;
};

// First pass: naturally small petals (14..46px)
for (const c of collectComponents(m, 65, 1300, 46)) rawCandidates.push(c);

// Second pass: lightly erode once to break multi-petal flowers into individual small petals
const eroded = new Uint8Array(N);
for (let y = 2; y < H - 2; y++) {
  for (let x = 2; x < W - 2; x++) {
    const k = y * W + x;
    if (m[k] && m[k - 1] && m[k + 1] && m[k - W] && m[k + W] && m[k - W - 1] && m[k + W + 1]) eroded[k] = 1;
  }
}
for (const c of collectComponents(eroded, 85, 1100, 42)) rawCandidates.push(c);

// Pick up to 74 well-spaced small delicate petals distributed nicely across the entire painting
// Prefer clean oval/teardrop petal shapes (~140..700px area)
rawCandidates.sort((a, b) => {
  const score = c => {
    const targetArea = 340;
    const sizeFit = 1 - Math.min(1, Math.abs(c.area - targetArea) / 600);
    const ratio = Math.min(c.bw, c.bh) / Math.max(c.bw, c.bh); // ~0.45..0.85 is classic single petal
    const shapeFit = 1 - Math.abs(ratio - 0.62);
    return sizeFit * 0.65 + shapeFit * 0.35;
  };
  return score(b) - score(a);
});

const chosen = [];
const minDistSq = 30 * 30;
for (const c of rawCandidates) {
  if (chosen.length >= 74) break;
  const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
  let close = false;
  for (const k of chosen) {
    const dx = cx - (k.x0 + k.x1) / 2, dy = cy - (k.y0 + k.y1) / 2;
    if (dx * dx + dy * dy < minDistSq) { close = true; break; }
  }
  if (!close) chosen.push(c);
}

const mask = new Uint8Array(N);
for (const c of chosen) for (const k of c.px) mask[k] = 1;

// 3. Dilate mask 2px for clean hole-inpainting on the background painting
let grow = mask;
for (let it = 0; it < 2; it++) {
  const g = Uint8Array.from(grow);
  for (let k = W; k < N - W; k++) {
    if (!grow[k] && (grow[k - 1] || grow[k + 1] || grow[k - W] || grow[k + W])) g[k] = 1;
  }
  grow = g;
}

// 4. Inpaint vacated spots cleanly from surrounding sky/branches
const out = Buffer.from(data);
const known = Uint8Array.from(grow, v => 1 - v);
let left = 0;
for (let k = 0; k < N; k++) if (!known[k]) left++;

while (left > 0) {
  const fill = [];
  for (let k = W; k < N - W; k++) {
    if (known[k]) continue;
    let r = 0, g = 0, b = 0, n = 0;
    for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) {
      const q = k + d;
      if (!known[q]) continue;
      r += out[q * 3]; g += out[q * 3 + 1]; b += out[q * 3 + 2]; n++;
    }
    if (n >= 2) fill.push([k, r / n, g / n, b / n]);
  }
  if (!fill.length) break;
  for (const [k, r, g, b] of fill) {
    out[k * 3] = r; out[k * 3 + 1] = g; out[k * 3 + 2] = b;
    known[k] = 1; left--;
  }
}

// Soft alpha mask for delicate petal edges
const tightGrow = Uint8Array.from(mask);
for (let k = W; k < N - W; k++) {
  if (!mask[k] && (mask[k - 1] || mask[k + 1] || mask[k - W] || mask[k + W])) tightGrow[k] = 1;
}
const alpha = await sharp(Buffer.from(tightGrow.map(v => v * 255)), { raw: { width: W, height: H, channels: 1 } })
  .blur(0.85).extractChannel(0).raw().toBuffer();

await sharp(out, { raw: { width: W, height: H, channels: 3 } })
  .joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } })
  .webp({ quality: 90, alphaQuality: 100, exact: true })
  .toFile('public/img/almond-fly-hd.webp');

// 5. Pick 1 delicate, clean, oval/teardrop SMALL HERO PETAL in the left-to-middle visible band
//    (cx ~ 0.22..0.52, cy ~ 0.36..0.68 in GL y-up, ~20..38px crisp single petal!)
const pad = 3;
const toSprite = c => {
  const x0 = Math.max(0, c.x0 - pad), y0 = Math.max(0, c.y0 - pad);
  const x1 = Math.min(W - 1, c.x1 + pad), y1 = Math.min(H - 1, c.y1 + pad);
  return [
    +((x0 + x1) / 2 / W).toFixed(5),
    +(1 - (y0 + y1) / 2 / H).toFixed(5),
    +((x1 - x0) / 2 / W).toFixed(5),
    +((y1 - y0) / 2 / H).toFixed(5),
  ];
};

let heroIdx = 0, bestScore = -1;
chosen.forEach((c, idx) => {
  const cx = (c.x0 + c.x1) / 2 / W;
  const cy = 1 - (c.y0 + c.y1) / 2 / H;
  if (cx < 0.20 || cx > 0.56 || cy < 0.34 || cy > 0.70) return;
  const ratio = Math.min(c.bw, c.bh) / Math.max(c.bw, c.bh);
  const fillDensity = c.area / (c.bw * c.bh); // solid clean petal (not thin spindly line)
  if (fillDensity < 0.48 || c.area < 260 || c.area > 850) return;
  const shapeScore = 1 - Math.abs(ratio - 0.65);
  const posScore = 1 - Math.abs(cx - 0.36) * 2.0 - Math.abs(cy - 0.52) * 1.5;
  const score = shapeScore * 0.4 + fillDensity * 0.35 + posScore * 0.25;
  if (score > bestScore) { bestScore = score; heroIdx = idx; }
});

const hero = toSprite(chosen[heroIdx]);
const petals = chosen.filter((_, i) => i !== heroIdx).map(toSprite);
fs.writeFileSync('src/almond.json', JSON.stringify({ hero, petals }));
console.log(`small almond petals lifted: ${chosen.length} (${W}x${H}), hero:`, hero, 'px:', chosen[heroIdx].bw + 'x' + chosen[heroIdx].bh);
