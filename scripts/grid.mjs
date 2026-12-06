import sharp from 'sharp';
const [src, out, W = 900] = process.argv.slice(2);
const img = sharp(src).resize(+W);
const { width, height } = await img.toBuffer({ resolveWithObject: true }).then(r => r.info);
let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`;
for (let i = 0; i <= 20; i++) {
  const x = width * i / 20, y = height * i / 20, major = i % 2 === 0;
  s += `<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="${major ? '#ff0' : '#0ff'}" stroke-width="${major ? 1.2 : 0.6}" opacity="0.8"/>`;
  s += `<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="${major ? '#ff0' : '#0ff'}" stroke-width="${major ? 1.2 : 0.6}" opacity="0.8"/>`;
  if (major) { s += `<text x="${x + 2}" y="12" font-size="12" fill="#f0f" font-family="Arial">${i * 5}</text><text x="2" y="${y - 2}" font-size="12" fill="#f0f" font-family="Arial">${i * 5}</text>`; }
}
s += '</svg>';
await sharp(await img.toBuffer()).composite([{ input: Buffer.from(s) }]).jpeg().toFile(out);
