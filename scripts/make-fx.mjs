// Generates brush-stroke mask textures used by CSS reveal effects.
import sharp from 'sharp';
import fs from 'node:fs';
fs.mkdirSync('public/fx', { recursive: true });
const PAD = 500;
// Horizontal wipe mask: opaque left third, bristly edge in the middle, transparent right third.
const wipe = (w, h, seed, freqY) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${w + PAD * 2}" height="${h + PAD * 2}">
  <defs>
    <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${PAD + w * 0.40}" x2="${PAD + w * 0.60}" y1="0" y2="0">
      <stop offset="0" stop-color="#fff" stop-opacity="1"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <filter id="f" filterUnits="userSpaceOnUse" x="0" y="0" width="${w + PAD * 2}" height="${h + PAD * 2}">
      <feTurbulence type="fractalNoise" baseFrequency="0.0015 ${freqY}" numOctaves="3" seed="${seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="${w * 0.14}" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>
  <rect x="0" y="0" width="${w + PAD * 2}" height="${h + PAD * 2}" fill="url(#g)" filter="url(#f)"/>
</svg>`;
const mk = (svg, w, h, file) => sharp(Buffer.from(svg)).extract({ left: PAD, top: PAD, width: w, height: h }).png().toFile(file);
await mk(wipe(2400, 600, 7, 0.09), 2400, 600, 'public/fx/brush-wipe.png');
await mk(wipe(2400, 600, 21, 0.05), 2400, 600, 'public/fx/brush-wipe-2.png');
console.log('fx done');
