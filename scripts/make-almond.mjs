// Lifts real painted almond blossoms/petals out of "Almond Blossom" so they can detach from
// Van Gogh's branches and drift across the wind in the exit transition:
//   public/img/almond-fly-hd.webp — RGB: the painting with lifted blossoms filled by surrounding sky/branch
//                                   A:   soft mask where the blossoms were (used to cut real sprites from almond-hd)
//   src/almond.json               — { hero: [cx, cy, hw, hh], petals: [[cx, cy, hw, hh], ...] } in GL y-up UV
import sharp from 'sharp';
import fs from 'node:fs';

// Work at 1600px wide for crisp masks + fast inpainting (RGB pixels of sprites come from full 2560px almond-hd!)
const { data, info } = await sharp('public/img/almond-hd.webp')
  .resize(1600, null, { kernel: 'lanczos3' })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const W = info.width, H = info.height, N = W * H;

// 1. Detect bright warm-white / pale-blush blossom petals (the sky is cool turquoise with B - R > 30; branches are dark/olive)
const m = new Uint8Array(N);
for (let y = 8; y < H - 8; y++) {
  for (let x = 8; x < W - 8; x++) {
    const i = (y * W + x) * 3;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    // Pure bright ivory-white & blush-pink blossoms (excludes greenish twig bark so every sprite is a clean flower)
    const brightCream = l > 192 && r > 186 && (b - r) < 14 && (g - r) < 14;
    const paleBlush = l > 180 && r > 188 && r >= b - 4 && (g - r) < 10;
    if (brightCream || paleBlush) m[y * W + x] = 1;
  }
}

// Slight 1-pass morphological close to connect petal brushwork gaps without merging distant blossoms
const closed = Uint8Array.from(m);
for (let y = 1; y < H - 1; y++) {
  for (let x = 1; x < W - 1; x++) {
    const k = y * W + x;
    if (!m[k]) {
      const nb = m[k - 1] + m[k + 1] + m[k - W] + m[k + W];
      if (nb >= 3) closed[k] = 1;
    }
  }
}

// 2. Connected components -> individual blossoms/petals
const lab = new Int32Array(N);
const mask = new Uint8Array(N);
let id = 0;
const candidates = [];

for (let s = 0; s < N; s++) {
  if (!closed[s] || lab[s]) continue;
  const st = [s], px = [];
  lab[s] = ++id;
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  while (st.length) {
    const k = st.pop();
    px.push(k);
    const x = k % W, y = (k / W) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
    for (const d of [-1, 1, -W, W]) {
      const q = k + d;
      if (q >= 0 && q < N && closed[q] && !lab[q]) { lab[q] = id; st.push(q); }
    }
  }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  // Keep crisp petal & blossom sizes (ignore tiny noise and huge tangled multi-branch clusters)
  if (px.length < 95 || px.length > 9500 || bw > 135 || bh > 135) continue;
  // Avoid very flat border artifacts
  if (x0 < 12 || x1 > W - 12 || y0 < 12 || y1 > H - 12) continue;
  candidates.push({ px, x0, y0, x1, y1, bw, bh, area: px.length });
}

// Pick up to 64 well-distributed blossoms (prioritizing distinct crisp blossoms across the painting)
candidates.sort((a, b) => b.area - a.area);
const chosen = [];
const minDistSq = 36 * 36;
for (const c of candidates) {
  if (chosen.length >= 64) break;
  const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
  // Keep good spacing so sprites don't cut into each other's bounding boxes
  let overlap = false;
  for (const k of chosen) {
    const kcx = (k.x0 + k.x1) / 2, kcy = (k.y0 + k.y1) / 2;
    const dx = cx - kcx, dy = cy - kcy;
    if (dx * dx + dy * dy < minDistSq) { overlap = true; break; }
  }
  if (!overlap) chosen.push(c);
}

for (const c of chosen) {
  for (const k of c.px) mask[k] = 1;
}

// 3. Dilate mask by 2px so white blossom edges are cleanly removed from the background
let grow = mask;
for (let it = 0; it < 2; it++) {
  const g = Uint8Array.from(grow);
  for (let k = W; k < N - W; k++) {
    if (!grow[k] && (grow[k - 1] || grow[k + 1] || grow[k - W] || grow[k + W])) g[k] = 1;
  }
  grow = g;
}

// 4. Inpaint vacated blossom regions smoothly from surrounding turquoise sky & branch edges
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

// Soft alpha mask for natural painterly petal edges (use tight mask dilated 1px + slight feather)
const tightGrow = Uint8Array.from(mask);
for (let k = W; k < N - W; k++) {
  if (!mask[k] && (mask[k - 1] || mask[k + 1] || mask[k - W] || mask[k + W])) tightGrow[k] = 1;
}
const alpha = await sharp(Buffer.from(tightGrow.map(v => v * 255)), { raw: { width: W, height: H, channels: 1 } })
  .blur(0.9).extractChannel(0).raw().toBuffer();

await sharp(out, { raw: { width: W, height: H, channels: 3 } })
  .joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } })
  .webp({ quality: 90, alphaQuality: 100, exact: true })
  .toFile('public/img/almond-fly-hd.webp');

// 5. Select 1 gorgeous HERO blossom on the left-middle (crisp, well-proportioned, iconic white almond flower)
//    so the camera can lock onto it as it detaches and drifts left -> right on the wind!
const pad = 4;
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
  const cy = 1 - (c.y0 + c.y1) / 2 / H; // GL y-up
  // Prefer left-center (cx ~ 0.14..0.38, cy ~ 0.35..0.68), nice round/blossom aspect, prominent size
  if (cx < 0.10 || cx > 0.42 || cy < 0.30 || cy > 0.72) return;
  const aspect = Math.min(c.bw, c.bh) / Math.max(c.bw, c.bh);
  const sizeScore = Math.min(1, c.area / 2800);
  const posScore = 1 - Math.abs(cx - 0.25) * 2.2 - Math.abs(cy - 0.52) * 1.4;
  const score = sizeScore * 0.5 + aspect * 0.25 + posScore * 0.5;
  if (score > bestScore) { bestScore = score; heroIdx = idx; }
});

const hero = toSprite(chosen[heroIdx]);
const petals = chosen.filter((_, i) => i !== heroIdx).map(toSprite);
fs.writeFileSync('src/almond.json', JSON.stringify({ hero, petals }));
console.log(`almond lifted: ${chosen.length} blossoms (${W}x${H}), hero:`, hero);
