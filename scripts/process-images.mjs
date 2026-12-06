// Builds web-ready images into public/img from source/commons (public-domain originals)
// and the user's own image/ folder. Outputs: <key>-hd.webp (2560), <key>-md.webp (1600), <key>-sm.webp (720)
import sharp from 'sharp';
import fs from 'node:fs';

const OUT = 'public/img';
fs.mkdirSync(OUT, { recursive: true });

const jobs = {
  // painting key: [source path, transform]
  starry: ['image/8184746.jpg', s => s.flop()],            // wide crop, mirrored in source -> flip back
  'starry-full': ['image/anhthat.jpg'],                   // full composition (gallery)
  rhone: ['source/commons/rhone.jpg'],
  cafe: ['source/commons/cafe.jpg'],
  almond: ['source/commons/almond.jpg'],
  sunflowers: ['source/commons/sunflowers.jpg'],
  irises: ['source/commons/irises.jpg'],
  bedroom: ['source/commons/bedroom.jpg'],
  crows: ['source/commons/crows.jpg'],
  cypresses: ['source/commons/cypresses.jpg'],
  nightcafe: ['source/commons/nightcafe.jpg'],
  potato: ['source/commons/potato.jpg'],
  selfportrait: ['source/commons/selfportrait.jpg'],
  selfpainter: ['source/commons/selfpainter.jpg'],
  tanguy: ['source/commons/tanguy.jpg'],
  boch: ['source/commons/boch.jpg'],
  plum: ['source/commons/plum.jpg'],
  // atmosphere images supplied by the user (not by Van Gogh)
  dreamnight: ['image/8804225.jpg'],
  swirlsky: ['image/9450704.png'],
  // closing scene: Starry Night fan art (by slimshadywallpaper on DeviantArt; keep the credit) — 2-stage crisp upscale
  finale: ['image/hinh-nen-van-gogh-42.jpg', s => s
    .resize(1800, null, { kernel: 'lanczos3' })
    .sharpen({ sigma: 0.9, m1: 1.2, m2: 2.2 })
    .resize(2560, null, { kernel: 'lanczos3' })
    .sharpen({ sigma: 0.65, m1: 1.0, m2: 1.8 })
  ],
};

const sizes = { hd: 2560, md: 1600, sm: 720 };
// `node scripts/process-images.mjs finale` rebuilds only the keys given, keeping the rest of the manifest
const only = process.argv.slice(2);
const manifest = only.length && fs.existsSync('src/image-manifest.json') ? JSON.parse(fs.readFileSync('src/image-manifest.json', 'utf8')) : {};

for (const [key, [src, tf]] of Object.entries(jobs)) {
  if (only.length && !only.includes(key)) continue;
  let base = sharp(src).rotate();
  if (tf) base = tf(base);
  const buf = await base.toBuffer();
  const meta = await sharp(buf).metadata();
  manifest[key] = { w: meta.width, h: meta.height, aspect: +(meta.width / meta.height).toFixed(4) };
  for (const [tag, max] of Object.entries(sizes)) {
    const long = Math.max(meta.width, meta.height);
    const scale = Math.min(1, max / long);
    await sharp(buf)
      .resize(Math.round(meta.width * scale), Math.round(meta.height * scale), { kernel: 'lanczos3' })
      .sharpen({ sigma: scale < 0.5 ? 0.6 : 0.3 })
      .webp({ quality: tag === 'sm' ? 80 : key === 'finale' ? 94 : 88, smartSubsample: true, effort: 5 })
      .toFile(`${OUT}/${key}-${tag}.webp`);
  }
  console.log('ok', key, meta.width + 'x' + meta.height);
}
fs.writeFileSync('src/image-manifest.json', JSON.stringify(manifest, null, 2));
