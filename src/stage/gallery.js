// The museum, drawn in crisp 2D on a canvas: a long gallery wall, the real paintings under
// spotlights, and Vincent (from J. P. Russell's 1886 portrait) filmed head-to-chest as the
// camera tracks him past them. At the last painting he stops and looks up, then we dive in.
//
// World units: 1u = 1% of the screen height. The wall runs along x; Vincent walks towards −x.
import { img, aspectOf, collection, endPainting, chain } from '../data.js';
import { coverOf } from './Engine.js';
import fig from '../vincent.json';

const CEIL = 7, FLOOR = 74;                          // ceiling line and wall base
const PCY = 37;                                       // centre line of the paintings
const SPACING = 66, X_LAST = 80;                      // painting 12 hangs at X_LAST, painting 1 furthest right
const X_DOOR = 930, X_START = 900, X_WALK_END = 58;
const FACE_X = 160;                                   // x of his face in the cut-out (px)
const DEPTH = 0.5;                                    // Vincent's distance from the camera, relative to the wall
const END = { x: 0, y: 36, h: 46 };
const STRIDE = 44;                                    // one full walk cycle (two steps), in u
// framing of the turning-away poses, in each pose image's own pixels (ear centre measured by eye);
// zoom is relative to the profile pose, earAlign 0 = skulls line up, 1 = ears line up
const TURN = [
  { ear: [505, 400] },
  { ear: [375, 415], zoom: 1.35, earAlign: 0.5 },
];
const VPY = 47;                                       // eye level for the floor's perspective

const clamp01 = x => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeIO = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = x => 1 - Math.pow(1 - x, 3);
const lerp = (a, b, t) => a + (b - a) * t;

const dims = a => { const h = Math.max(22, Math.min(34, 34 / Math.sqrt(a))); return { h, w: h * a }; };

/** High-quality downscale by successive halving (works everywhere, no shimmer when drawn). */
function prescale(src, targetH) {
  let w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
  if (!w || targetH >= h * 0.9) return src;
  let cur = src;
  while (h / 2 > targetH) {
    const c = document.createElement('canvas');
    c.width = Math.round(w / 2); c.height = Math.round(h / 2);
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(cur, 0, 0, c.width, c.height);
    cur = c; w = c.width; h = c.height;
  }
  const c = document.createElement('canvas');
  c.height = Math.max(1, Math.round(targetH)); c.width = Math.max(1, Math.round((w * targetH) / h));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  x.drawImage(cur, 0, 0, c.width, c.height);
  return c;
}

const loadImg = src => new Promise(res => {
  const i = new Image();
  i.decoding = 'async';
  i.onload = () => (i.decode ? i.decode().then(() => res(i), () => res(i)) : res(i));
  i.onerror = () => res(null);
  i.src = src;
});

function makePoolSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, 'rgba(255,196,120,1)');
  g.addColorStop(0.5, 'rgba(214,140,70,0.38)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 96, 96);
  return c;
}

// ---------------------------------------------------------------- the gallery
export class Gallery {
  constructor(canvas, { mobile = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mobile = mobile;
    this.items = collection.map((p, i) => ({ ...p, i, x: X_LAST + (11 - i) * SPACING, ...dims(aspectOf(p.key)) }));
    const ea = aspectOf(endPainting.key);
    this.end = { ...endPainting, x: END.x, y: END.y, h: END.h, w: END.h * ea, frame: 2.3 };
    this.amt = 0; this.prevX = null; this.prevT = 0;
    this._lastT = -1; this._lastPhase = ''; this._lastDraw = -1;
    this.motes = Array.from({ length: 14 }, () => [Math.random(), Math.random(), 0.3 + Math.random() * 0.7]);
    this.wall = this.makeWall();
    this.brush = this.makeBrush();
    this.poolSprite = makePoolSprite();
    this.fig = {};
    this.masks = this.makeMasks();
    this.resize();
  }

  load() {
    const size = (this.mobile || this.H * this.dpr * 0.55 <= 720) ? 'sm' : 'md';
    const loadItem = async it => { it.img = await loadImg(img(it.key, size)); this.prep(it); this._lastDraw = -1; };
    // block initial loader only on the entrance paintings, Vincent & doorway sky
    const jobs = this.items.slice(0, 3).map(loadItem);
    jobs.push(loadImg(img('starry', 'sm')).then(i => { this.sky = i; this._lastDraw = -1; }));
    for (const k of ['body', 'head', ...fig.states.map((_, i) => 'state' + (i + 1))]) {
      jobs.push(loadImg(`/img/vincent-${k}.webp`).then(i => { this.fig[k] = i; this._lastDraw = -1; }));
    }
    // stream the remaining wall paintings + finale painting lazily in small pairs
    const rest = this.items.slice(3);
    const streamRest = async () => {
      this.end.img = await loadImg(img(this.end.key, 'md'));
      this.prep(this.end); this._lastDraw = -1;
      for (let i = 0; i < rest.length; i += 2) {
        await Promise.all(rest.slice(i, i + 2).map(loadItem));
        await new Promise(r => setTimeout(r, 40));
      }
      if (!this.mobile) {
        this.end.hdP = loadImg(img(this.end.key, 'hd')).then(i => { this.end.hd = i; this._lastDraw = -1; });
      }
    };
    const ready = Promise.all(jobs);
    ready.then(() => setTimeout(streamRest, 120));
    return ready;
  }

  prep(it) { if (it.img) it.bmp = prescale(it.img, it.h * this.k * (this.SW || 1.6) * 1.05); }

  makeWall() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    const d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) {
      const n = Math.random();
      const v = n > 0.5 ? 255 : 0;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = Math.abs(n - 0.5) * 22;
    }
    x.putImageData(d, 0, 0);
    // faint vertical brushing of the plaster
    for (let i = 0; i < 70; i++) {
      x.strokeStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,0,0'},${0.012 + Math.random() * 0.02})`;
      x.lineWidth = 1 + Math.random() * 4; const px = Math.random() * 256;
      x.beginPath(); x.moveTo(px, 0); x.lineTo(px + (Math.random() - 0.5) * 10, 256); x.stroke();
    }
    return c;
  }

  /** Oil-paint brush marks, tiled over the wall and floor (blended in overlay mode). */
  makeBrush() {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, N, N);
    x.lineCap = 'round';
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1600; i++) {
      const px = rnd() * N, py = rnd() * N;
      const ang = Math.sin(px * 0.011) * 1.2 + Math.cos(py * 0.009) * 1.1 + (rnd() - 0.5) * 0.5;
      const len = 10 + rnd() * 26, w = 2 + rnd() * 5, bend = (rnd() - 0.5) * 8;
      const v = rnd() > 0.5 ? 150 + rnd() * 50 : 60 + rnd() * 50;
      x.strokeStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.4})`; x.lineWidth = w;
      for (const dx of [0, N, -N]) for (const dy of [0, N, -N]) {
        const ax = px + dx, ay = py + dy, ca = Math.cos(ang), sa = Math.sin(ang);
        x.beginPath(); x.moveTo(ax - ca * len / 2, ay - sa * len / 2);
        x.quadraticCurveTo(ax - sa * bend, ay + ca * bend, ax + ca * len / 2, ay + sa * len / 2); x.stroke();
      }
    }
    return c;
  }

  resize() {
    this.W = innerWidth; this.H = innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr);
    this.k = (this.H / 100) * this.dpr;                 // device px per world unit
    this.viewW = (this.W / this.H) * 100;               // screen width in units
    const portrait = this.W / this.H < 0.9;
    this.fx = portrait ? 0.36 : 0.5;                     // where his face sits across the screen
    this.px = portrait ? 0.42 : 0.25;                    // where the last painting sits when he looks up at it
    this.SW = portrait ? 1.3 : 1.6;                      // walking: close, head-to-chest
    this.SL = portrait ? 1.0 : 1.15;                     // looking up: a step back to show the painting
    const ctx = this.ctx;
    this.pattern = ctx.createPattern(this.wall, 'repeat');
    this.pattern.setTransform(new DOMMatrix().scale(18 / 256));
    this.brushPat = ctx.createPattern(this.brush, 'repeat');
    this.brushPat.setTransform(new DOMMatrix().scale(42 / 512));
    // cache static world-space & screen-space gradients
    const wg = ctx.createLinearGradient(0, CEIL, 0, FLOOR);
    wg.addColorStop(0, 'rgba(4,8,18,0.55)'); wg.addColorStop(0.45, 'rgba(4,8,18,0)'); wg.addColorStop(1, 'rgba(4,8,18,0.35)');
    this._wg = wg;
    const cg = ctx.createLinearGradient(0, CEIL, 0, CEIL + 5);
    cg.addColorStop(0, 'rgba(0,0,0,0.6)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
    this._cg = cg;
    const fg0 = ctx.createLinearGradient(0, FLOOR, 0, 100);
    fg0.addColorStop(0, '#1a100a'); fg0.addColorStop(0.35, '#3b2414'); fg0.addColorStop(1, '#22140b');
    this._fg0 = fg0;
    const ao = ctx.createLinearGradient(0, FLOOR, 0, FLOOR + 4);
    ao.addColorStop(0, 'rgba(0,0,0,0.55)'); ao.addColorStop(1, 'rgba(0,0,0,0)');
    this._ao = ao;
    const Wd = this.canvas.width, Hd = this.canvas.height;
    const vg = ctx.createRadialGradient(Wd / 2, Hd * 0.45, Math.min(Wd, Hd) * 0.35, Wd / 2, Hd / 2, Math.hypot(Wd, Hd) * 0.6);
    vg.addColorStop(0, 'rgba(2,4,10,0)'); vg.addColorStop(1, 'rgba(2,4,10,0.5)');
    this._vg = vg;
    this._lastDraw = -1;
    this.items.forEach(it => this.prep(it)); this.prep(this.end);
  }

  /** index of the wall painting Vincent is passing during the walk */
  nearest(t) {
    const x = lerp(X_START, X_WALK_END, t);   // his position along the wall
    let best = -1, bd = SPACING * 0.55;
    this.items.forEach((it, i) => { const d = Math.abs(it.x - x); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  /** The camera framing that shows the end painting exactly like the 2D cover in the WebGL stage. */
  endView() {
    const E = this.end, c0 = chain[0];
    const cov = coverOf(aspectOf(E.key), this.W / this.H, c0.focal);
    const left = E.x - E.w / 2 + cov.x * E.w, top = E.y - E.h / 2 + (1 - cov.y - cov.w) * E.h;
    return { cx: left + (cov.z * E.w) / 2, cy: top + (cov.w * E.h) / 2, s: this.viewW / (cov.z * E.w) };
  }

  // ------------------------------------------------------------ frame
  draw(phase, t, time) {
    const now = performance.now() / 1000;
    // when completely stationary (not scrolling, walk settled), pace gentle ambient breathing/dust at ~28fps
    if (phase === this._lastPhase && Math.abs(t - this._lastT) < 1e-5 && this.amt < 0.005 && this._lastDraw > 0 && now - this._lastDraw < 0.036) {
      return;
    }
    this._lastPhase = phase; this._lastT = t; this._lastDraw = now;
    const vw = this.viewW, SW = this.SW, SL = this.SL;
    const walkCam = vx => ({ cx: vx - (this.fx - 0.5) * vw / SW, cy: PCY + 20 / SW, s: SW });
    const lookCam = { cx: END.x + (0.5 - this.px) * vw / SL, cy: END.y + 9 / SL, s: SL };
    const xStop = lookCam.cx + (this.fx - 0.5) * vw / SL;
    let vx, look = 0, zoomE = 0, cam;
    if (phase === 'walk') { vx = lerp(X_START, X_WALK_END, t); cam = walkCam(vx); }
    else {
      vx = lerp(X_WALK_END, xStop, easeOut(clamp01(t / 0.36)));
      const w = walkCam(vx), b = smooth(0.12, 0.5, t);
      cam = { cx: lerp(w.cx, lookCam.cx, b), cy: lerp(w.cy, lookCam.cy, b), s: Math.exp(lerp(Math.log(SW), Math.log(SL), b)) };
      look = clamp01((t - 0.24) / 0.4);                   // 0..1 across the turn towards the painting
      zoomE = easeIO(clamp01((t - 0.66) / 0.3));
    }
    // walking amount follows real movement, so he settles when the scroll stops
    const dt = Math.max(1 / 240, Math.min(0.1, now - this.prevT));
    if (this.prevX !== null) {
      const moving = Math.abs(vx - this.prevX) / dt > 1.2 ? 1 : 0;
      this.amt += (moving - this.amt) * Math.min(1, dt * (moving ? 6 : 3));
    }
    this.prevX = vx; this.prevT = now;
    const p = ((X_START - vx) / STRIDE) * Math.PI * 2;

    // dive into the painting: logarithmic zoom about the point that stays put on screen
    let { cx, cy, s } = cam, figZ = 0, F = null;
    if (zoomE > 0) {
      const v1 = this.endView(), s0 = lookCam.s;
      const Fx = (lookCam.cx * s0 - v1.cx * v1.s) / (s0 - v1.s), Fy = (lookCam.cy * s0 - v1.cy * v1.s) / (s0 - v1.s);
      s = s0 * Math.pow(v1.s / s0, zoomE);
      cx = Fx - (Fx - lookCam.cx) * s0 / s; cy = Fy - (Fy - lookCam.cy) * s0 / s;
      figZ = 1 - s0 / s;                                  // how far the camera has moved forward
      F = [this.canvas.width / 2 + (Fx - lookCam.cx) * s0 * this.k, this.canvas.height / 2 + (Fy - lookCam.cy) * s0 * this.k];
    }
    this.cam = { cx, cy, s };
    // the painting he is passing (he lifts his gaze a little towards it)
    let gaze = 0;
    for (const it of this.items) gaze = Math.max(gaze, 1 - Math.min(1, Math.abs(it.x - vx) / 26));
    this.pose = { p, gaze: gaze * (1 - look), turn: look * fig.states.length, figZ, F, time };

    const ctx = this.ctx, k = this.k, S = s * k, Wd = this.canvas.width, Hd = this.canvas.height;
    const world = (par = 1) => ctx.setTransform(S, 0, 0, S, Wd / 2 - cx * par * S, Hd / 2 - cy * S);
    const halfW = this.viewW / 2 / s;
    const x0 = cx - halfW - 2, x1 = cx + halfW + 2;
    const y0 = cy - 50 / s - 2, y1 = cy + 50 / s + 2;
    const inView = (x, w) => x + w / 2 > x0 && x - w / 2 < x1;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingQuality = 'high';
    world();

    // ---- wall
    ctx.fillStyle = '#17263f'; ctx.fillRect(x0, y0, x1 - x0, FLOOR - y0);
    ctx.fillStyle = this._wg; ctx.fillRect(x0, CEIL, x1 - x0, FLOOR - CEIL);
    ctx.fillStyle = this.pattern; ctx.fillRect(x0, y0, x1 - x0, FLOOR - y0);
    this.paint(ctx, x0, y0, x1, 61, 0.55);

    // ---- warm light pools on the wall (additive)
    ctx.globalCompositeOperation = 'lighter';
    const pool = (x, y, rw, rh, a) => {
      ctx.globalAlpha = a;
      ctx.drawImage(this.poolSprite, x - rw, y - rh, rw * 2, rh * 2);
      ctx.globalAlpha = 1;
    };
    const beam = (x, w, yTop, a) => {
      const g = ctx.createLinearGradient(0, yTop, 0, FLOOR);
      g.addColorStop(0, `rgba(255,214,150,${a})`); g.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(x - 1.4, CEIL + 2.6); ctx.lineTo(x + 1.4, CEIL + 2.6); ctx.lineTo(x + w * 0.85, FLOOR); ctx.lineTo(x - w * 0.85, FLOOR); ctx.fill();
    };
    for (const it of this.items) if (inView(it.x, it.w * 2.4)) { pool(it.x, PCY - 1, it.w * 1.05 + 10, it.h * 0.95 + 9, 0.3); beam(it.x, it.w, CEIL, 0.07); }
    const E = this.end;
    if (inView(E.x, E.w * 3)) { pool(E.x, E.y - 2, E.w + 16, E.h + 8, 0.36); beam(E.x, E.w * 1.2, CEIL, 0.06); }
    ctx.globalCompositeOperation = 'source-over';

    // ---- ceiling, cornice and light track
    ctx.fillStyle = '#080d19'; ctx.fillRect(x0, y0, x1 - x0, CEIL - y0);
    ctx.fillStyle = this._cg; ctx.fillRect(x0, CEIL, x1 - x0, 5);
    ctx.fillStyle = '#8a6a34'; ctx.fillRect(x0, CEIL - 0.5, x1 - x0, 0.5);
    ctx.fillStyle = '#3a2c17'; ctx.fillRect(x0, CEIL, x1 - x0, 0.35);
    ctx.fillStyle = '#05080f'; ctx.fillRect(x0, CEIL + 0.9, x1 - x0, 0.45);
    const fixture = x => {
      ctx.fillStyle = '#0b0f18'; ctx.fillRect(x - 0.25, CEIL + 1.2, 0.5, 1);
      ctx.save(); ctx.translate(x, CEIL + 2.2); ctx.rotate(0.35);
      ctx.fillStyle = '#121826'; ctx.fillRect(-0.9, -0.5, 1.8, 2.6);
      ctx.fillStyle = '#ffe2a8'; ctx.globalAlpha = 0.9; ctx.fillRect(-0.8, 1.9, 1.6, 0.35); ctx.globalAlpha = 1;
      ctx.restore();
    };
    for (const it of this.items) if (inView(it.x, 6)) fixture(it.x);

    // ---- wainscot
    ctx.fillStyle = '#0e1728'; ctx.fillRect(x0, 61, x1 - x0, FLOOR - 61);
    this.paint(ctx, x0, 61, x1, FLOOR, 0.5);
    ctx.fillStyle = '#6d5530'; ctx.fillRect(x0, 60.4, x1 - x0, 0.9);
    ctx.fillStyle = 'rgba(255,220,160,0.25)'; ctx.fillRect(x0, 60.4, x1 - x0, 0.2);
    ctx.strokeStyle = 'rgba(244,228,193,0.07)'; ctx.lineWidth = 0.22;
    for (let px = Math.floor(x0 / 22) * 22; px < x1; px += 22) ctx.strokeRect(px + 1.2, 63, 19.6, 8);
    ctx.fillStyle = '#070b14'; ctx.fillRect(x0, 72.6, x1 - x0, FLOOR - 72.6);

    // ---- the doorway we came in by: a slice of a starry night outside
    if (inView(X_DOOR, 50)) this.door(ctx);
    if (inView(X_DOOR - 66, 70)) this.wallTitle(ctx, S, cx, cy, Wd, Hd);

    // ---- paintings
    for (const it of this.items) if (inView(it.x, it.w + 12)) this.painting(ctx, it, 1.5, S, 1);
    if (inView(E.x, E.w + 10)) {
      this.painting(ctx, E, E.frame, S, 1 - zoomE);
      // brass picture light
      ctx.fillStyle = '#2a2114'; ctx.fillRect(E.x - 0.3, E.y - E.h / 2 - E.frame - 3.4, 0.6, 2.4);
      const lg = ctx.createLinearGradient(0, E.y - E.h / 2 - E.frame - 1.8, 0, E.y - E.h / 2 - E.frame - 0.4);
      lg.addColorStop(0, '#c9a35a'); lg.addColorStop(1, '#5d4320');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.roundRect(E.x - 9, E.y - E.h / 2 - E.frame - 1.9, 18, 1.5, 0.7); ctx.fill();
    }

    // ---- floor: polished boards in perspective
    const fy1 = Math.max(y1, 101);
    ctx.fillStyle = this._fg0; ctx.fillRect(x0, FLOOR, x1 - x0, fy1 - FLOOR);
    ctx.globalCompositeOperation = 'lighter';
    for (const it of this.items) if (inView(it.x, it.w * 2)) pool(it.x, FLOOR + 7, it.w * 0.9 + 6, 3.2, 0.16);
    if (inView(E.x, E.w * 2)) pool(E.x, FLOOR + 7, E.w + 8, 3.4, 0.18);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = 0.16;
    const span = (fy1 - VPY) / (FLOOR - VPY);
    const sx0 = cx - (cx - x0) / span * 1.0 - 8, sx1 = cx + (x1 - cx) / span + 8;
    ctx.beginPath();
    for (let bx = Math.floor(sx0 / 6) * 6; bx < sx1; bx += 6) {
      ctx.moveTo(bx, FLOOR); ctx.lineTo(cx + (bx - cx) * span, fy1);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,150,0.05)';
    ctx.beginPath();
    for (let j = 1; j < 9; j++) { const yy = VPY + (FLOOR - VPY) * Math.pow(1.11, j * 1.6); if (yy > fy1) break; ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); }
    ctx.stroke();
    this.paint(ctx, x0, FLOOR, x1, fy1, 0.4);
    ctx.fillStyle = this._ao; ctx.fillRect(x0, FLOOR, x1 - x0, 4);

    // ---- velvet rope before the last painting
    if (inView(E.x * 1.1, 70)) {
      world(1.1); ctx.globalAlpha = 1 - zoomE;
      const post = x => {
        const g = ctx.createLinearGradient(x - 0.6, 0, x + 0.6, 0);
        g.addColorStop(0, '#5d4320'); g.addColorStop(0.45, '#e2c27a'); g.addColorStop(1, '#4a3418');
        ctx.fillStyle = g; ctx.fillRect(x - 0.45, 70, 0.9, 11);
        ctx.beginPath(); ctx.arc(x, 69.6, 1, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, 81.2, 2.4, 0.7, 0, 0, 7); ctx.fill();
      };
      const ra = -24, rb = 24;
      ctx.strokeStyle = '#7d1420'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ra, 71); ctx.quadraticCurveTo(0, 79, rb, 71); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,140,140,0.25)'; ctx.lineWidth = 0.25;
      ctx.beginPath(); ctx.moveTo(ra, 70.8); ctx.quadraticCurveTo(0, 78.6, rb, 70.8); ctx.stroke();
      post(ra); post(rb);
      ctx.globalAlpha = 1; world();
    }

    // ---- dust motes drifting in the beams
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,226,170,0.5)';
    const near = this.items.filter(it => inView(it.x, it.w * 2));
    for (const it of near) this.motes.forEach(([a, b, z], j) => {
      const yy = CEIL + 4 + ((b + time * 0.012 * z) % 1) * (FLOOR - CEIL - 6);
      const xx = it.x + (a - 0.5) * it.w * 1.4 + Math.sin(time * 0.5 * z + j) * 1.2;
      ctx.globalAlpha = 0.25 + 0.5 * Math.sin(time * z + j * 2.1) ** 2;
      ctx.beginPath(); ctx.arc(xx, yy, 0.12 + z * 0.1, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    // ---- soft vignette (fades away as we dive into the painting)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.figure(ctx, Wd, Hd);
    const va = 1 - zoomE;
    if (va > 0.02) {
      ctx.globalAlpha = va;
      ctx.fillStyle = this._vg; ctx.fillRect(0, 0, Wd, Hd);
      ctx.globalAlpha = 1;
    }
  }

  /** overlay the oil-paint brush texture on a world rectangle */
  paint(ctx, x0, y0, x1, y1, a) {
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = a;
    ctx.fillStyle = this.brushPat; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  }

  /** Paint-stroke masks that cover the frame a little more each step (for the turn dissolves). */
  makeMasks() {
    const N = 12, w = 240, h = 300;
    let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const strokes = Array.from({ length: 420 }, () => {
      const x = rnd() * w, y = rnd() * h;
      // strokes sweep in from the face side (left) towards his back, with plenty of scatter
      return { x, y, o: Math.min(0.999, Math.max(0, (x / w) * 0.55 + rnd() * 0.45)), a: rnd() * Math.PI, l: 18 + rnd() * 34, wd: 9 + rnd() * 14 };
    });
    return Array.from({ length: N }, (_, j) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.lineCap = 'round'; x.strokeStyle = '#fff';
      if (j === N - 1) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); return c; }
      for (const st of strokes) if (st.o < j / (N - 1)) {
        x.lineWidth = st.wd; x.beginPath();
        x.moveTo(st.x - Math.cos(st.a) * st.l / 2, st.y - Math.sin(st.a) * st.l / 2);
        x.quadraticCurveTo(st.x + 6, st.y - 6, st.x + Math.cos(st.a) * st.l / 2, st.y + Math.sin(st.a) * st.l / 2); x.stroke();
      }
      return c;
    });
  }

  /** Vincent, head to chest, in screen space in front of the wall; at the end he turns to the painting. */
  figure(ctx, Wd, Hd) {
    const { body, head } = this.fig;
    if (!body || !head) return;
    const { p, gaze, turn, figZ, F, time } = this.pose, amt = this.amt;
    const fade = 1 - smooth(0.28, 0.44, figZ);
    if (fade <= 0) return;
    // head to chest fills the height on wide screens; on tall phones he is sized to the width instead
    const fs = Math.min((Hd * 0.91) / (fig.chest - fig.top), (Wd * 1.1) / fig.w);   // device px per portrait px
    const bob = Hd * 0.006 * amt * -Math.cos(2 * p);
    const breathe = 1 + 0.004 * Math.sin(time * 1.7);
    const fx = Wd * this.fx, top = Hd - fig.chest * fs;
    const headTop = top + fig.top * fs, headX = fx + (fig.headX - FACE_X) * fs;
    ctx.save();
    if (F) {                                                            // he slides past as the camera moves in
      const m = DEPTH / Math.max(0.02, DEPTH - figZ);
      ctx.translate(F[0], F[1]); ctx.scale(m, m); ctx.translate(-F[0], -F[1]);
    }
    // soft shadow behind him to lift him off the wall
    ctx.globalAlpha = fade;
    const g = ctx.createRadialGradient(fx + 60 * fs, Hd * 0.62, 0, fx + 60 * fs, Hd * 0.62, 330 * fs);
    g.addColorStop(0, 'rgba(2,4,10,0.45)'); g.addColorStop(1, 'rgba(2,4,10,0)');
    ctx.fillStyle = g; ctx.fillRect(fx - 300 * fs, Hd * 0.1, 760 * fs, Hd);
    ctx.imageSmoothingQuality = 'high';

    // one pose: 0 = the walking portrait, 1.. = turning away towards the painting
    const drawPose = (c, i, dx) => {
      c.save();
      if (i === 0) {
        c.translate(fx + dx, top + bob + fig.chest * fs);
        c.rotate(amt * 0.007 * Math.sin(p));
        c.scale(fs * breathe, fs * breathe);
        c.translate(-FACE_X, -fig.chest);
        c.drawImage(body, 0, 0);
        const [px, py] = fig.pivot;
        c.translate(px, py); c.rotate(gaze * 0.025 + amt * 0.012 * Math.sin(2 * p + 0.6)); c.translate(-px, -py);
        c.drawImage(head, 0, 0);
      } else {
        const st = fig.states[i - 1], im = this.fig['state' + i];
        if (im) {
          // profile (state 1): same head line and head position as the portrait, bottom at the screen edge
          const s1 = fig.states[0], t1 = TURN[0];
          const k1 = ((Hd - headTop) / (s1.h - s1.top)) * breathe;
          let k = k1, ox = headX - s1.headX * k1, oy = headTop - s1.top * k1;
          const t = TURN[i - 1];
          if (i > 1 && t) {
            // later poses: zoomed to the profile's head size, placed between "same skull" and "same ear"
            k = k1 * t.zoom;
            const cx = headX - st.headX * k, cy = headTop - st.top * k;
            const ex = ox + t1.ear[0] * k1 - t.ear[0] * k, ey = oy + t1.ear[1] * k1 - t.ear[1] * k;
            ox = lerp(cx, ex, t.earAlign); oy = lerp(cy, ey, t.earAlign);
          }
          c.drawImage(im, ox + dx, oy, st.w * k, st.h * k);
        }
      }
      c.restore();
    };

    const n = fig.states.filter((_, i) => this.fig['state' + (i + 1)]).length;
    const tt = Math.min(turn, n), i = Math.floor(tt), k = tt - i;
    if (k < 0.001 || i >= n) { ctx.globalAlpha = fade; drawPose(ctx, Math.min(i, n), 0); }
    else {
      // the next pose is painted over the last one in brush strokes, while he eases round
      const sh = Wd * 0.012;
      ctx.globalAlpha = fade * (1 - smooth(0.6, 1, k));
      drawPose(ctx, i, sh * k);
      const off = this.off || (this.off = document.createElement('canvas'));
      if (off.width !== Wd || off.height !== Hd) { off.width = Wd; off.height = Hd; }
      const o = off.getContext('2d');
      o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1;
      o.clearRect(0, 0, Wd, Hd);
      o.imageSmoothingQuality = 'high';
      drawPose(o, i + 1, -sh * (1 - k));
      const mk = this.maskMix || (this.maskMix = document.createElement('canvas'));
      const M = this.masks, q = k * (M.length - 1), j = Math.floor(q);
      mk.width = M[0].width; mk.height = M[0].height;
      const mx = mk.getContext('2d');
      mx.drawImage(M[j], 0, 0);
      if (j + 1 < M.length) { mx.globalAlpha = q - j; mx.drawImage(M[j + 1], 0, 0); }
      o.globalCompositeOperation = 'destination-in';
      o.drawImage(mk, 0, 0, Wd, Hd);
      ctx.globalAlpha = fade * smooth(0, 0.3, k);         // first strokes arrive faintly
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (F) { const m = DEPTH / Math.max(0.02, DEPTH - figZ); ctx.translate(F[0], F[1]); ctx.scale(m, m); ctx.translate(-F[0], -F[1]); }
      ctx.drawImage(off, 0, 0);
    }
    ctx.restore();
  }

  painting(ctx, it, f, S, light) {
    const { x, h, w } = it, y = it.y ?? PCY;
    const L = x - w / 2, T = y - h / 2;
    // soft layered cast shadow (avoids expensive per-frame Gaussian shadowBlur)
    const sx = L - f, sy = T - f, sw = w + 2 * f, sh = h + 2 * f;
    ctx.fillStyle = 'rgba(0,0,0,0.11)'; ctx.fillRect(sx - 1.8, sy - 0.5, sw + 3.6, sh + 3.8);
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(sx - 1.1, sy + 0.2, sw + 2.2, sh + 2.6);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(sx - 0.5, sy + 0.7, sw + 1.0, sh + 1.6);
    ctx.fillStyle = 'rgba(0,0,0,0.26)'; ctx.fillRect(sx, sy + 1.0, sw, sh + 0.9);
    // gilded frame
    const g = ctx.createLinearGradient(L - f, T - f, L + w + f, T + h + f);
    g.addColorStop(0, '#f2d38b'); g.addColorStop(0.25, '#a8772c'); g.addColorStop(0.5, '#e6bd68'); g.addColorStop(0.75, '#7e561e'); g.addColorStop(1, '#c99a48');
    ctx.fillStyle = g; ctx.fillRect(L - f, T - f, w + 2 * f, h + 2 * f);
    ctx.strokeStyle = 'rgba(60,38,10,0.7)'; ctx.lineWidth = f * 0.16;
    ctx.strokeRect(L - f * 0.55, T - f * 0.55, w + f * 1.1, h + f * 1.1);
    ctx.strokeStyle = 'rgba(255,236,180,0.55)'; ctx.lineWidth = f * 0.08;
    ctx.strokeRect(L - f * 0.92, T - f * 0.92, w + f * 1.84, h + f * 1.84);
    ctx.fillStyle = '#20180d'; ctx.fillRect(L - f * 0.22, T - f * 0.22, w + f * 0.44, h + f * 0.44);
    // the painting itself — pick the sharpest source for the size on screen
    let src = it.bmp || it.img;
    const px = h * S;
    if (it.hd && src && px > (src.height || src.naturalHeight) * 1.05) src = it.hd;
    else if (it.img && src === it.bmp && px > it.bmp.height * 1.05) src = it.img;
    if (src) ctx.drawImage(src, L, T, w, h);
    else { ctx.fillStyle = '#2b3550'; ctx.fillRect(L, T, w, h); }
    if (light > 0.01) {
      const lg = ctx.createLinearGradient(0, T, 0, T + h);
      lg.addColorStop(0, `rgba(255,224,170,${0.07 * light})`); lg.addColorStop(0.5, 'rgba(0,0,0,0)'); lg.addColorStop(1, `rgba(0,0,0,${0.22 * light})`);
      ctx.fillStyle = lg; ctx.fillRect(L, T, w, h);
    }
    // museum label
    if (it !== this.end) {
      const lx = L + w + f + 2, ly = T + h - 3.2;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(lx + 0.15, ly + 0.25, 6, 3.4);
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(lx, ly, 6, 3.4);
      ctx.fillStyle = 'rgba(40,30,20,0.75)'; ctx.fillRect(lx + 0.7, ly + 0.8, 4.2, 0.36);
      ctx.fillStyle = 'rgba(40,30,20,0.4)'; ctx.fillRect(lx + 0.7, ly + 1.55, 3.2, 0.24); ctx.fillRect(lx + 0.7, ly + 2.1, 3.8, 0.24);
    }
  }

  door(ctx) {
    const x = X_DOOR, w = 36, top = 20, r = w / 2;
    const path = () => { ctx.beginPath(); ctx.moveTo(x - r, FLOOR); ctx.lineTo(x - r, top + r); ctx.arc(x, top + r, r, Math.PI, 0); ctx.lineTo(x + r, FLOOR); ctx.closePath(); };
    ctx.save(); path(); ctx.clip();
    ctx.fillStyle = '#081430'; ctx.fillRect(x - r, top, w, FLOOR - top);
    if (this.sky) {
      const ia = this.sky.width / this.sky.height, hh = FLOOR - top, ww = hh * ia;
      ctx.drawImage(this.sky, x - ww * 0.55, top, ww, hh);
    }
    const g = ctx.createLinearGradient(0, top, 0, FLOOR);
    g.addColorStop(0, 'rgba(5,10,30,0.1)'); g.addColorStop(0.75, 'rgba(5,10,30,0.25)'); g.addColorStop(1, 'rgba(5,10,30,0.85)');
    ctx.fillStyle = g; ctx.fillRect(x - r, top, w, FLOOR - top);
    ctx.restore();
    // stone casing
    ctx.lineWidth = 2.2; ctx.strokeStyle = '#2a3247'; path(); ctx.stroke();
    ctx.lineWidth = 0.4; ctx.strokeStyle = 'rgba(232,206,150,0.55)';
    ctx.beginPath(); ctx.moveTo(x - r - 1.3, FLOOR); ctx.lineTo(x - r - 1.3, top + r); ctx.arc(x, top + r, r + 1.3, Math.PI, 0); ctx.lineTo(x + r + 1.3, FLOOR); ctx.stroke();
    // keystone
    ctx.fillStyle = '#c9a35a'; ctx.beginPath(); ctx.moveTo(x - 1.6, top - 2); ctx.lineTo(x + 1.6, top - 2); ctx.lineTo(x + 1, top + 1.2); ctx.lineTo(x - 1, top + 1.2); ctx.fill();
  }

  wallTitle(ctx, S, cx, cy, Wd, Hd) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const sx = wx => Wd / 2 + (wx - cx) * S, sy = wy => Hd / 2 + (wy - cy) * S;
    const X = X_DOOR - 66;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(242,193,78,0.85)';
    ctx.font = `400 ${1.5 * S}px Cinzel, serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${0.6 * S}px`;
    ctx.fillText('GALLERY  I', sx(X), sy(25));
    ctx.fillStyle = 'rgba(244,228,193,0.92)';
    ctx.font = `400 ${4.2 * S}px Cinzel, serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${0.5 * S}px`;
    ctx.fillText('VINCENT', sx(X), sy(33));
    ctx.fillText('VAN GOGH', sx(X), sy(39));
    ctx.font = `italic 400 ${1.9 * S}px "Cormorant Garamond", serif`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillStyle = 'rgba(244,228,193,0.6)';
    ctx.fillText('1853 — 1890', sx(X), sy(44));
    ctx.fillStyle = 'rgba(242,193,78,0.6)';
    ctx.fillRect(sx(X - 6), sy(46.4), 12 * S, Math.max(1, 0.18 * S));
    ctx.restore();
  }
}
