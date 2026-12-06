// Builds Vincent's cut-out layers from the reference portrait (J. P. Russell, 1886, composite):
//   vincent-body.webp    — body with the head removed and the coat filled in behind the beard
//   vincent-head.webp    — head + beard, feathered at the neck so it can tilt
// Input: source/figure/vincent-cut.png (background removed, 750×938)
import sharp from 'sharp';
import fs from 'node:fs';

const SRC = 'source/figure/vincent-cut.png';
const OUT = 'public/img';
const CROP = { left: 188, top: 192, width: 540, height: 746 };

const { data: px, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const at = (x, y) => (y * W + x) * 4;

// ---------------------------------------------------------------- masks
const svgMask = async (points, blur) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/><polygon points="${points.map(p => p.join(',')).join(' ')}" fill="#fff"/></svg>`;
  let s = sharp(Buffer.from(svg)).greyscale();
  if (blur) s = s.blur(blur);
  return s.raw().toBuffer();
};
const headPoly = [[262, 182], [568, 182], [568, 428], [544, 444], [504, 460], [474, 476], [450, 500], [430, 536], [404, 562], [328, 562], [286, 532], [264, 482]];
const head = await svgMask(headPoly, 5);           // soft edge for the head layer
const headCore = await svgMask(headPoly, 2.5);     // removed from the body

// ---------------------------------------------------------------- body
const body = Buffer.from(px);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = at(x, y), m = headCore[y * W + x] / 255;
  if (m <= 0) continue;
  // coat continues behind the beard: clone the coat from a little lower down
  if (y > 462 && x > 356) {
    const sy = Math.min(H - 1, y + 96), j = at(x, sy);
    const a = px[j + 3];
    body[i] = px[j]; body[i + 1] = px[j + 1]; body[i + 2] = px[j + 2];
    body[i + 3] = Math.max(Math.round(px[i + 3] * (1 - m)), a);
  } else {
    body[i + 3] = Math.round(px[i + 3] * (1 - m));
  }
}

// ---------------------------------------------------------------- head
const headPx = Buffer.from(px);
for (let k = 0; k < W * H; k++) headPx[k * 4 + 3] = Math.round(px[k * 4 + 3] * head[k] / 255);

// ---------------------------------------------------------------- write
const write = (buf, name) => sharp(buf, { raw: { width: W, height: H, channels: 4 } })
  .extract(CROP).webp({ quality: 94, alphaQuality: 100, smartSubsample: true }).toFile(`${OUT}/${name}.webp`);
await Promise.all([write(body, 'vincent-body'), write(headPx, 'vincent-head')]);

// pivot of the neck and framing hints, in cropped pixel coordinates
const meta = { w: CROP.width, h: CROP.height, pivot: [478 - CROP.left, 432 - CROP.top], top: 198 - CROP.top, chest: 790 - CROP.top };
fs.writeFileSync('src/vincent.json', JSON.stringify(meta, null, 2));
console.log('figure layers written', meta);
