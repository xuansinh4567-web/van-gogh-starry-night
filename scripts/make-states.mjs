// Builds the "turning away" states of Vincent for the end of the museum walk:
//   image/vangogh-stateN.*  (AI-painted from the reference portrait, grey background)
//   source/figure/stateN-mask.png (background-removal mask)
// → public/img/vincent-stateN.webp (cut out, watermark painted over) + framing data in src/vincent.json
import sharp from 'sharp';
import fs from 'node:fs';

const meta = JSON.parse(fs.readFileSync('src/vincent.json', 'utf8'));

/** top of the head and the head's horizontal centre, from an alpha channel */
function headMetrics(alpha, W, H) {
  let top = 0;
  outer: for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[y * W + x] > 128) { top = y; break outer; }
  const row = Math.min(H - 1, top + Math.round(H * 0.085));
  let l = W, r = 0;
  for (let x = 0; x < W; x++) if (alpha[row * W + x] > 128) { l = Math.min(l, x); r = Math.max(r, x); }
  return { top, headX: (l + r) / 2 };
}

// the main figure (crop of the reference), for alignment
{
  const { data, info } = await sharp('source/figure/vincent-cut.png').extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  const m = headMetrics(data, info.width, info.height);
  meta.headX = m.headX - 188;           // same crop offset as make-figure.mjs
}

const states = [];
for (let n = 1; n <= 9; n++) {
  const src = ['webp', 'png', 'jpg', 'jpeg'].map(e => `image/vangogh-state${n}.${e}`).find(f => fs.existsSync(f));
  const maskFile = `source/figure/state${n}-mask.png`;
  if (!src || !fs.existsSync(maskFile)) break;
  const { data: rgb, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const { data: a } = await sharp(maskFile).greyscale().resize(W, H).raw().toBuffer({ resolveWithObject: true });
  // tighten the mask edge a touch so no grey halo remains
  for (let i = 0; i < a.length; i++) a[i] = Math.max(0, Math.min(255, (a[i] - 50) * 255 / 170));
  const e = Buffer.from(a);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; e[i] = Math.min(a[i], a[i - 1], a[i + 1], a[i - W], a[i + W]); }
  // paint over the generator's watermark (bottom right, on the coat) with coat from just above
  const box = { x0: Math.round(W * 0.8), x1: Math.round(W * 0.965), y0: Math.round(H * 0.922), y1: Math.round(H * 0.972) };
  const lift = Math.round(H * 0.055), fe = 6;
  for (let y = box.y0 - fe; y <= box.y1 + fe; y++) for (let x = box.x0 - fe; x <= box.x1 + fe; x++) {
    const k = Math.min(1, Math.min(x - box.x0 + fe, box.x1 + fe - x, y - box.y0 + fe, box.y1 + fe - y) / fe);
    if (k <= 0) continue;
    const i = (y * W + x) * 3, j = ((y - lift) * W + x) * 3;
    for (let c = 0; c < 3; c++) rgb[i + c] = Math.round(rgb[i + c] * (1 - k) + rgb[j + c] * k);
    e[y * W + x] = Math.round(e[y * W + x] * (1 - k) + e[(y - lift) * W + x] * k);
  }
  const alpha = await sharp(e, { raw: { width: W, height: H, channels: 1 } }).blur(0.5).extractChannel(0).raw().toBuffer();
  const m = headMetrics(alpha, W, H);
  await sharp(rgb, { raw: { width: W, height: H, channels: 3 } })
    .joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } })
    .webp({ quality: 94, alphaQuality: 100, smartSubsample: true }).toFile(`public/img/vincent-state${n}.webp`);
  states.push({ w: W, h: H, top: m.top, headX: Math.round(m.headX) });
}
meta.states = states;
meta.headX = Math.round(meta.headX);
fs.writeFileSync('src/vincent.json', JSON.stringify(meta, null, 2));
console.log(meta);
