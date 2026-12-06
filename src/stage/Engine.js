import * as THREE from 'three';
import { fullscreenVert, skyFrag, copyFrag, modeFrags } from './glsl.js';
import { img, aspectOf, chain, finale, LEN } from '../data.js';
import crowList from '../crows.json';
import almondData from '../almond.json';

const ZOOM = 1.035;
const MAX_CROWS = 92;
const CROW_ASP = aspectOf('crows');
const ALMOND_ASP = aspectOf('almond');
const FINALE_ASP = aspectOf(finale.key);
const fract = x => x - Math.floor(x);
function hash12(px, py) {
  let x = fract(px * 0.1031), y = fract(py * 0.1031), z = x;
  const d = x * (y + 33.33) + y * (z + 33.33) + z * (x + 33.33);
  x += d; y += d; z += d;
  return fract((x + y) * z);
}
const CROWS = crowList.slice(0, MAX_CROWS).map((c, i) => ({
  cx: c[0], cy: c[1], cz: c[2], cw: c[3], hi: hash12(i, 4.7),
  rx0: c[2] * 1.25 + 0.01, ry0: Math.max(c[3], c[2] * CROW_ASP * 0.9) * 1.25 + 0.02,
}));
const ALMOND_HERO = {
  cx: almondData.hero[0], cy: almondData.hero[1], hw: almondData.hero[2], hh: almondData.hero[3],
};
const ALMOND_PETALS = almondData.petals.slice(0, MAX_CROWS).map((p, i) => ({
  cx: p[0], cy: p[1], hw: p[2], hh: p[3],
  h1: hash12(i + 1.3, 9.1), h2: hash12(i + 7.7, 3.3),
}));

/** Cover-fit an image into the screen keeping a focal point in view → uv transform (ox, oy, sx, sy), GL y-up. */
export function coverOf(imgAspect, screenAspect, focal = [0.5, 0.5]) {
  let sx = Math.min(1, screenAspect / imgAspect) / ZOOM;
  let sy = Math.min(1, imgAspect / screenAspect) / ZOOM;
  const fx = focal[0], fy = 1 - focal[1];
  const ox = Math.min(Math.max(fx - sx / 2, 0), 1 - sx);
  const oy = Math.min(Math.max(fy - sy / 2, 0), 1 - sy);
  return new THREE.Vector4(ox, oy, sx, sy);
}

/** Homography mapping the unit square onto quad (BL, BR, TR, TL), returned inverted (quad → square). */
function quadInverse([q0, q1, q2, q3]) {
  const [x0, y0] = q0, [x1, y1] = q1, [x2, y2] = q2, [x3, y3] = q3;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g, h;
  if (Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9) {
    a = x1 - x0; b = x3 - x0; c = x0; d = y1 - y0; e = y3 - y0; f = y0; g = 0; h = 0;
  } else {
    const det = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
    a = x1 - x0 + g * x1; b = x3 - x0 + h * x3; c = x0;
    d = y1 - y0 + g * y1; e = y3 - y0 + h * y3; f = y0;
  }
  return new THREE.Matrix3().set(a, b, c, d, e, f, g, h, 1).invert();
}

/** Build the scroll timeline: list of segments with start/end in "screen units". */
export function buildTimeline() {
  const segs = [];
  let u = 0;
  const push = (type, len, extra = {}) => { segs.push({ type, start: u, end: u + len, len, ...extra }); u += len; };
  push('paintIn', LEN.paintIn);
  push('walk', LEN.walk);
  push('approach', LEN.approach);
  chain.forEach((s, i) => {
    push('hold', LEN.hold, { i });
    if (i < chain.length - 1) push(s.into.type, LEN[s.into.type], { i });
  });
  push('exit', LEN.exit, { i: chain.length - 1 });
  return { segs, total: u };
}

export class Engine {
  constructor(canvas, { mobile = false, reducedMotion = false, gallery } = {}) {
    this.gallery = gallery;
    this.mobile = mobile;
    this.reduced = reducedMotion;
    this.timeline = buildTimeline();
    this.P = 0;                 // position along the timeline (units)
    this.dim = 1;
    this.textures = new Map();
    this.loading = new Map();
    this._uploadQ = [];
    this._keep = null;
    this._texVer = 0;
    this._resizeVer = 0;
    this._lastStatic = '';
    this._paintInAt = -1;
    this.mouse = new THREE.Vector2(0.5, 0.5);
    this.mouseTarget = new THREE.Vector2(0.5, 0.5);
    this.mouseAmt = 0;
    this.par = new THREE.Vector2();
    this.clock = new THREE.Clock();
    this.state = { seg: null, t: 0 };

    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.LinearSRGBColorSpace;   // keep raw sRGB values end to end
    r.setClearColor(0x050a1a, 1);
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    r.setPixelRatio(this.dpr);
    this.maxAniso = Math.min(4, r.capabilities.getMaxAnisotropy());
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.blank = new THREE.DataTexture(new Uint8Array([8, 14, 34, 255]), 1, 1); this.blank.needsUpdate = true;

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const quad = mat => { const s = new THREE.Scene(); const m = new THREE.Mesh(quadGeo, mat); m.frustumCulled = false; s.add(m); return s; };
    this._makeQuad = quad;
    const rt = (opts = {}) => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, ...opts });

    this.skyRT = rt();
    this.skyMat = new THREE.ShaderMaterial({ vertexShader: fullscreenVert, fragmentShader: skyFrag, depthTest: false,
      uniforms: { uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uMouse: { value: this.mouse }, uMouseAmt: { value: 0 } } });
    this.skyScene = quad(this.skyMat);

    // the 2D museum canvas, uploaded only while the brush paints it in over the sky
    this.galTex = new THREE.CanvasTexture(gallery.canvas);
    this.galTex.minFilter = THREE.LinearFilter; this.galTex.generateMipmaps = false;

    this.compRT = rt();
    this.uniforms = {
      uTexA: { value: this.blank }, uTexB: { value: this.blank }, uKindA: { value: 0 }, uKindB: { value: 0 },
      uCoverA: { value: new THREE.Vector4(0, 0, 1, 1) }, uCoverB: { value: new THREE.Vector4(0, 0, 1, 1) },
      uRes: { value: new THREE.Vector2(1, 1) }, uPar: { value: this.par }, uMouse: { value: this.mouse },
      uMode: { value: 0 }, uT: { value: 0 }, uSweep: { value: 0 }, uSeed: { value: 0 }, uAspB: { value: 1 },
      uMouseAmt: { value: 0 }, uDim: { value: 1 }, uTime: { value: 0 }, uHinv: { value: new THREE.Matrix3() },
      uView0: { value: new THREE.Vector4() }, uView1: { value: new THREE.Vector4() }, uRound: { value: 0 }, uMC: { value: new THREE.Vector2(0.5, 0.5) }, uFly: { value: this.blank }, uFlyOn: { value: 0 },
      uCrows: { value: Array.from({ length: MAX_CROWS }, () => new THREE.Vector4()) },
      uCrowPos: { value: Array.from({ length: MAX_CROWS }, () => new THREE.Vector4()) },
      uCrowN: { value: 0 }, uCrowAsp: { value: CROW_ASP },
      uHeroSrc: { value: new THREE.Vector4(ALMOND_HERO.cx, ALMOND_HERO.cy, ALMOND_HERO.hw, ALMOND_HERO.hh) },
      uHeroCur: { value: new THREE.Vector4() },
      uHeroFx: { value: new THREE.Vector4(1, 0, 0, 0) },
    };
    this.comp = { uniforms: this.uniforms };
    this._modeScenes = new Map();
    this._warmed = new Set();
    this.sceneFor(0);
    this.copyMat = new THREE.ShaderMaterial({ vertexShader: fullscreenVert, fragmentShader: copyFrag, depthTest: false, uniforms: { uTex: { value: this.compRT.texture } } });
    this.copyScene = quad(this.copyMat);

    this.resize();
    window.addEventListener('resize', () => { clearTimeout(this._rt); this._rt = setTimeout(() => this.resize(), 150); });
    document.addEventListener('visibilitychange', () => { this.hidden = document.hidden; if (!this.hidden) this._lastStatic = ''; });
  }

  sceneFor(mode) {
    let sc = this._modeScenes.get(mode);
    if (!sc) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: fullscreenVert,
        fragmentShader: modeFrags[mode] || modeFrags[0],
        depthTest: false,
      });
      mat.uniforms = this.uniforms;
      sc = this._makeQuad(mat);
      this._modeScenes.set(mode, sc);
    }
    return sc;
  }

  warmMode(mode) {
    if (this._warmed.has(mode)) return;
    this._warmed.add(mode);
    const sc = this.sceneFor(mode);
    if (this.renderer.compileAsync) this.renderer.compileAsync(sc, this.camera).catch(() => {});
  }

  // ---------------- assets ----------------
  loadTexture(key) {
    if (this.textures.has(key)) return Promise.resolve(this.textures.get(key));
    if (this.loading.has(key)) return this.loading.get(key);
    const hdOnly = key === 'crows-fly' || key === 'almond-fly';
    const size = this.mobile && !hdOnly ? 'md' : 'hd';
    const url = img(key, size);
    const p = new Promise(resolve => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => {
        const done = () => {
          if (this._keep && !this._keep.has(key)) { this.loading.delete(key); resolve(null); return; }
          const tex = new THREE.Texture(image);
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.anisotropy = this.maxAniso;
          tex.needsUpdate = true;
          this._uploadQ.push({ key, tex, resolve });
        };
        if (image.decode) image.decode().then(done, done); else done();
      };
      image.onerror = () => { this.loading.delete(key); resolve(null); };
      image.src = url;
    });
    this.loading.set(key, p);
    return p;
  }

  /** flush at most one decoded texture upload to the GPU per frame to prevent scroll stutters */
  flushUpload() {
    while (this._uploadQ.length) {
      const job = this._uploadQ.shift();
      if (this._keep && !this._keep.has(job.key)) {
        job.tex.dispose();
        this.loading.delete(job.key);
        job.resolve(null);
        continue;
      }
      this.renderer.initTexture(job.tex);
      this.textures.set(job.key, job.tex);
      this.loading.delete(job.key);
      this._texVer++;
      job.resolve(job.tex);
      break;
    }
  }

  /** keep textures in a sliding window around the current chain position, freeing distant VRAM */
  manage(ci) {
    const behind = 1, ahead = this.mobile ? 1 : 2;
    const keep = new Set(chain.filter((_, i) => i >= ci - behind && i <= ci + ahead).map(s => s.key));
    if (ci >= chain.length - 2) { keep.add(finale.key); keep.add('almond-fly'); }
    const crowIdx = chain.findIndex(s => s.key === 'crows');
    if (ci >= crowIdx - 1 && ci <= crowIdx + 1) keep.add('crows-fly');
    this._keep = keep;
    keep.forEach(k => this.loadTexture(k));
    for (const [k, t] of this.textures) {
      if (!keep.has(k)) { t.dispose(); this.textures.delete(k); }
    }
    // pre-warm upcoming transition shaders asynchronously (non-blocking)
    if (!this.reduced) {
      const typeToMode = { brush: 1, tilt: 10, droste: 2, match: 4, ink: 5, wind: 6, crows: 7 };
      for (let j = ci; j <= Math.min(chain.length - 1, ci + 1); j++) {
        const m = typeToMode[chain[j]?.into?.type];
        if (m) this.warmMode(m);
      }
      if (ci >= chain.length - 2) { this.warmMode(8); this.warmMode(9); }
    }
  }

  /** prefetch textures for a target timeline position (e.g. nav/dot click) while smooth-scrolling there */
  prefetchFor(P) {
    const { seg } = this.segmentAt(P);
    const ci = seg.i ?? (seg.type === 'after' ? chain.length - 1 : 0);
    if (seg.type !== 'before') { this._lastCi = ci; this.manage(ci); }
  }

  // ---------------- sizing ----------------
  resize() {
    this.w = window.innerWidth; this.h = window.innerHeight;
    const r = this.renderer;
    r.setSize(this.w, this.h, false);
    const bw = Math.round(this.w * this.dpr), bh = Math.round(this.h * this.dpr);
    const s = (k) => [Math.max(2, Math.round(bw * k)), Math.max(2, Math.round(bh * k))];
    this.skyRT.setSize(...s(this.mobile ? 0.32 : 0.38));
    this.compRT.setSize(...s(this.mobile ? 0.5 : 0.65));
    this.skyMat.uniforms.uRes.value.set(this.w, this.h);
    this.comp.uniforms.uRes.value.set(bw, bh);
    this.gallery.resize();
    this.aspect = this.w / this.h;
    this._resizeVer++;
    this._paintInAt = -1;
    this._lastStatic = '';
  }

  setPointer(x, y) { this.mouseTarget.set(x / this.w, 1 - y / this.h); this.lastMove = performance.now(); }

  // ---------------- timeline lookup ----------------
  segmentAt(P) {
    const { segs, total } = this.timeline;
    if (P <= 0) return { seg: { type: 'before' }, t: 0 };
    if (P >= total) return { seg: { type: 'after' }, t: 1 };
    for (const s of segs) if (P < s.end) return { seg: s, t: (P - s.start) / s.len };
    return { seg: { type: 'after' }, t: 1 };
  }
  segStart(type, i) { const s = this.timeline.segs.find(x => x.type === type && (i === undefined || x.i === i)); return s ? s.start : 0; }

  // ---------------- source helpers ----------------
  setSource(which, src) {
    const u = this.comp.uniforms;
    if (src === 'sky') { u['uTex' + which].value = this.skyRT.texture; u['uKind' + which].value = 1; return true; }
    if (src === 'museum') { u['uTex' + which].value = this.galTex; u['uKind' + which].value = 1; return false; }
    const tex = this.textures.get(src.key);
    if (!tex) { u['uTex' + which].value = this.skyRT.texture; u['uKind' + which].value = 1; return true; }
    u['uTex' + which].value = tex; u['uKind' + which].value = 0;
    u['uCover' + which].value.copy(coverOf(aspectOf(src.key), this.aspect, src.focal));
    return false;
  }

  droste(i) {
    const A = chain[i], B = chain[i + 1];
    const aA = aspectOf(A.key);
    let q = A.into.quad;
    if (A.into.eye) {                     // a box around the iris, shaped like the next picture
      const [cx, cy, r] = A.into.eye, w = (aspectOf(B.key) * 2 * r) / aA;
      q = [[cx - w / 2, cy - r], [cx + w / 2, cy - r], [cx + w / 2, cy + r], [cx - w / 2, cy + r]];
    }
    const quad = q.map(([x, y]) => [x / 100, 1 - y / 100]);   // TL, TR, BR, BL in GL uv
    const [TL, TR, BR, BL] = quad;
    const u = this.comp.uniforms;
    u.uHinv.value.copy(quadInverse([BL, BR, TR, TL]));
    const cov = coverOf(aA, this.aspect, A.focal);
    u.uView0.value.set(cov.x + cov.z / 2, cov.y + cov.w / 2, cov.z, cov.w);
    const xs = quad.map(q => q[0]), ys = quad.map(q => q[1]);
    const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
    const cx = xs.reduce((a, b) => a + b) / 4, cy = ys.reduce((a, b) => a + b) / 4;
    let w, h;
    if ((bw * aA) / bh > this.aspect) { h = bh * 0.88; w = (h * this.aspect) / aA; } else { w = bw * 0.88; h = (w * aA) / this.aspect; }
    u.uView1.value.set(cx, cy, w, h);
    u.uAspB.value = aspectOf(B.key);
    u.uRound.value = A.into.eye ? A.into.eye[3] / A.into.eye[2] : 0;   // pupil size relative to the picture box
  }

  /** match cut: zoom into a round shape of A, swap to the matching shape of B at the same spot, zoom out */
  matchCut(i, t) {
    const A = chain[i], B = chain[i + 1], { from, to } = A.into, u = this.comp.uniforms;
    const Rs = 0.6 * Math.min(1, this.aspect);             // the shape's radius at the swap, in screen heights (narrow side on phones)
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const syA = from[2] / 100 / Rs, sxA = (syA * this.aspect) / aspectOf(A.key);
    const A1 = new THREE.Vector4(clamp(from[0] / 100 - sxA / 2, 0, 1 - sxA), clamp(1 - from[1] / 100 - syA / 2, 0, 1 - syA), sxA, syA);
    const mx = (from[0] / 100 - A1.x) / sxA, my = (1 - from[1] / 100 - A1.y) / syA;   // where the shape sits on screen
    const syB = to[2] / 100 / Rs, sxB = (syB * this.aspect) / aspectOf(B.key);
    const B1 = new THREE.Vector4(to[0] / 100 - mx * sxB, 1 - to[1] / 100 - my * syB, sxB, syB);
    // dive in, settle on the shape while it turns into the other one, then pull out of it
    u.uCoverA.value.copy(zoomTo(u.uCoverA.value, A1, ease(clamp(t / 0.5, 0, 1))));
    u.uCoverB.value.copy(zoomTo(B1, u.uCoverB.value, ease(clamp((t - 0.5) / 0.5, 0, 1))));
    u.uMC.value.set(mx, my);
    u.uT.value = smooth(0.36, 0.66, t);
  }

  /** Precompute crow positions on CPU and cull crows that have flown off screen. */
  updateCrows(t) {
    const u = this.comp.uniforms;
    const cov = u.uCoverA.value;
    const minX = cov.x - 0.04, maxX = cov.x + cov.z + 0.04;
    const minY = cov.y - 0.04, maxY = cov.y + cov.w + 0.04;
    const uCrows = u.uCrows.value, uPos = u.uCrowPos.value;
    let n = 0;
    for (let i = 0; i < CROWS.length; i++) {
      const c = CROWS[i];
      const lt = Math.min(1, Math.max(0, (t - 0.01 - 0.16 * c.hi - 0.08 * (1 - c.cx)) / 0.42));
      const pop = smooth(0, 0.18, lt) * (1 + 0.25 * Math.sin(Math.PI * smooth(0, 0.3, lt)));
      const fly = Math.pow(smooth(0.12, 1, lt), 1.6);
      const s = 1 + 0.45 * pop + 1.6 * fly;
      const px = c.cx + (0.12 + 0.18 * c.hi) * fly * 2;
      const py = c.cy + 0.004 * pop * fly * 2 + (1.05 + 0.3 * c.hi) * fly;
      const rx = c.rx0 * s, ry = c.ry0 * s;
      if (px + rx < minX || px - rx > maxX || py + ry < minY || py - ry > maxY) continue;
      uCrows[n].set(c.cx, c.cy, c.cz, c.cw);
      uPos[n].set(px, py, 1 / s, lt);
      n++;
    }
    u.uCrowN.value = n;
  }

  /**
   * Compute Almond Blossom -> Starry Village (Type A) camera pan, detached petals, and hero blossom tracking.
   * All blossoms start at their exact pixel locations on Almond Blossom; camera tracks 1 hero blossom
   * left -> right on the wind as day pans into starry night, then the hero blooms into a star in the finale.
   */
  updateAlmond(t) {
    const u = this.comp.uniforms;
    const covA0 = coverOf(ALMOND_ASP, this.aspect, chain[chain.length - 1].focal);
    const covB1 = coverOf(FINALE_ASP, this.aspect, finale.focal);
    const e = ease(t);
    const zoom = 1 - 0.14 * Math.sin(Math.PI * t);

    // Camera pans left -> right following the wind-blown hero blossom:
    // Almond Blossom (A) glides to the left; Starry Village (B) glides in smoothly from the right
    const sxA = covA0.z * zoom, syA = covA0.w * zoom;
    const oxA = Math.min(1 - sxA, Math.max(0, covA0.x + (covA0.z - sxA) * 0.5 + 0.16 * e));
    const oyA = Math.min(1 - syA, Math.max(0, covA0.y + (covA0.w - syA) * 0.5 - 0.04 * Math.sin(Math.PI * t)));
    u.uCoverA.value.set(oxA, oyA, sxA, syA);

    const sxB = covB1.z * zoom, syB = covB1.w * zoom;
    const oxB = Math.min(1 - sxB, Math.max(0, covB1.x + (covB1.z - sxB) * 0.5 - 0.14 * (1 - e)));
    const oyB = Math.min(1 - syB, Math.max(0, covB1.y + (covB1.w - syB) * 0.5 + 0.03 * Math.sin(Math.PI * t)));
    u.uCoverB.value.set(oxB, oyB, sxB, syB);

    // Hero blossom: lifts off its exact branch spot on the left, dips gently, rides wind left -> right,
    // and lands right on the bright swirling star at (0.654, 0.504) in Starry Village
    const sx0 = (ALMOND_HERO.cx - covA0.x) / covA0.z;
    const sy0 = (ALMOND_HERO.cy - covA0.y) / covA0.w;
    const sx1 = (0.654 - covB1.x) / covB1.z;
    const sy1 = (0.504 - covB1.y) / covB1.w;

    const flight = ease(Math.min(1, Math.max(0, (t - 0.02) / 0.86)));
    const hx = sx0 + (sx1 - sx0) * flight;
    const dip = -0.105 * Math.sin(Math.PI * Math.min(1, flight * 1.4)) * (1 - flight);
    const wave = 0.055 * Math.sin(flight * Math.PI * 2.1) * Math.sin(Math.PI * flight);
    const hy = sy0 + (sy1 - sy0) * flight + dip + wave;

    const sc0 = 1 / covA0.w;
    const closeup = Math.sin(Math.PI * Math.min(1, flight * 1.05));
    const starMorph = smooth(0.70, 0.94, t);
    const hsc = sc0 * (1 + 0.72 * closeup) * (1 - 0.45 * starMorph);
    const hRot = (0.38 * Math.sin(flight * 5.0) + flight * 1.9) * smooth(0.01, 0.15, t);
    const flutterX = 1 - 0.34 * (0.5 - 0.5 * Math.cos(flight * 7.8)) * smooth(0.04, 0.20, t) * (1 - starMorph);
    const glowAmt = smooth(0.42, 0.84, t) * (1 - smooth(0.93, 1.0, t));
    const hAlpha = 1 - smooth(0.95, 1.0, t);

    u.uHeroCur.value.set(hx, hy, hsc, hRot);
    u.uHeroFx.value.set(flutterX, starMorph, glowAmt, hAlpha);

    // Companion real painted blossoms detaching from the branches & drifting left -> right with parallax
    const uCrows = u.uCrows.value, uPos = u.uCrowPos.value;
    let n = 0;
    const curSc = 1 / syA;
    for (let i = 0; i < ALMOND_PETALS.length; i++) {
      const p = ALMOND_PETALS[i];
      const t0 = 0.01 + p.cx * 0.09 + p.h1 * 0.06;
      const lt = Math.min(1, Math.max(0, (t - t0) / 0.78));
      // exact starting position on the moving Almond Blossom canvas
      let px = (p.cx - oxA) / sxA;
      let py = (p.cy - oyA) / syA;
      let sc = curSc;
      let rot = 0;
      if (lt > 0) {
        const depth = 0.65 + p.h2 * 0.85; // parallax layer: far (0.65) .. close foreground (1.50)
        const fall = Math.pow(lt, 1.15);
        const gust = Math.pow(lt, 1.32);
        // drift rightward with the wind, fall softly downward, bob in the breeze
        px += (0.48 + 0.55 * depth) * gust;
        py += -(0.18 + 0.14 * p.h1) * fall + 0.045 * Math.sin(lt * 7.5 + p.h1 * 12) * Math.sin(Math.PI * lt);
        sc = curSc * (1 + (depth - 0.85) * 0.42 * smooth(0, 0.35, lt));
        rot = (p.h1 > 0.5 ? 1 : -1) * (1.8 + 2.4 * p.h2) * lt + 0.4 * Math.sin(lt * 6 + p.h2 * 9);
      }
      if (px < -0.18 || px > 1.18 || py < -0.18 || py > 1.18) continue;
      uCrows[n].set(p.cx, p.cy, p.hw, p.hh);
      uPos[n].set(px, py, sc, rot);
      n++;
    }
    u.uCrowN.value = n;
  }

  // ---------------- frame ----------------
  render() {
    if (this.hidden) return;
    this.flushUpload();
    const now = performance.now();
    const time = this.clock.getElapsedTime();
    const r = this.renderer, u = this.comp.uniforms;
    const { seg, t } = this.segmentAt(this.P);
    this.state = { seg, t };

    this.mouse.lerp(this.mouseTarget, 0.08);
    const active = !this.mobile && now - (this.lastMove || 0) < 1400;
    this.mouseAmt += ((active ? 1 : 0) - this.mouseAmt) * 0.04;
    if (!active && this.mouseAmt < 0.0008) this.mouseAmt = 0;

    let mode = 0, needSky = false, heavy = false, live = 0, gal = 0, skipGL = false;
    u.uT.value = t;
    u.uSeed.value = (seg.i ?? 0) * 3.7 + (seg.type === 'exit' ? 9 : 0);

    switch (seg.type) {
      case 'before':
        needSky = this.setSource('A', 'sky'); break;
      case 'after':                               // the finale lives on behind the epilogue
        needSky = this.setSource('A', finale); live = 1;
        if (!needSky && !this.reduced) mode = 9;
        break;
      case 'paintIn':
        needSky = this.setSource('A', 'sky'); this.setSource('B', 'museum');
        if (this._paintInAt < 0 || now - this._paintInAt > 150) {
          this.gallery.draw('walk', 0, time); this.galTex.needsUpdate = true;
          this._paintInAt = now;
        }
        mode = this.reduced ? 3 : 1; u.uSweep.value = 3; heavy = true; break;
      case 'walk':
        this.gallery.draw('walk', t, time); gal = 1; skipGL = true; break;
      case 'approach':
        this.gallery.draw('approach', t, time); gal = 1 - smooth(0.95, 1, t);
        if (t < 0.9) skipGL = true; else needSky = this.setSource('A', chain[0]);
        break;
      case 'hold':
        needSky = this.setSource('A', chain[seg.i]);
        live = Math.min(smooth(0, 0.18, t), 1 - smooth(0.82, 1, t)); break;
      case 'droste': case 'brush': {
        needSky = this.setSource('A', chain[seg.i]);
        needSky = this.setSource('B', chain[seg.i + 1]) || needSky;
        const drosteOk = seg.type === 'droste' && u.uKindA.value === 0 && u.uKindB.value === 0;
        if (this.reduced) mode = 3;
        else if (drosteOk) { this.droste(seg.i); mode = 2; }
        else { mode = 1; u.uSweep.value = chain[seg.i].into.sweep ?? 1; }
        heavy = mode !== 3; break;
      }
      case 'tilt': {
        // continuous one-arc sky pan + swirling sky morph:
        // Rhône lifts smoothly into its starry sky as vortices awaken and morph directly into The Starry Night,
        // which glides down into its full framing without any stop or seam
        needSky = this.setSource('A', chain[seg.i]);
        needSky = this.setSource('B', chain[seg.i + 1]) || needSky;
        if (this.reduced || u.uKindA.value !== 0 || u.uKindB.value !== 0) { mode = 3; break; }
        const e = ease(t);
        u.uCoverA.value.copy(skyward(u.uCoverA.value, e, 0.22));
        u.uCoverB.value.copy(skyward(u.uCoverB.value, 1 - e, 0.22));
        u.uT.value = t;
        mode = 10; heavy = this.mobile; break;
      }
      case 'match': case 'ink': case 'wind': case 'crows': {
        needSky = this.setSource('A', chain[seg.i]);
        needSky = this.setSource('B', chain[seg.i + 1]) || needSky;
        if (this.reduced || u.uKindA.value !== 0 || u.uKindB.value !== 0) { mode = 3; break; }
        heavy = true;
        if (seg.type === 'crows') {             // the painted crows fly out too, when their layer is ready
          const fly = this.textures.get('crows-fly');
          const flyOn = fly && chain[seg.i].key === 'crows' ? 1 : 0;
          u.uCrowAsp.value = CROW_ASP;
          u.uFly.value = fly || this.blank; u.uFlyOn.value = flyOn;
          if (flyOn) this.updateCrows(t);
        }
        if (seg.type !== 'match') { mode = { ink: 5, wind: 6, crows: 7 }[seg.type]; break; }
        this.matchCut(seg.i, t); mode = 4; break;
      }
      case 'exit': {
        needSky = this.setSource('A', chain[seg.i]);
        needSky = this.setSource('B', finale) || needSky;
        if (this.reduced || u.uKindA.value !== 0 || u.uKindB.value !== 0) {
          mode = this.reduced ? 3 : 1; u.uSweep.value = 0; heavy = mode !== 3; break;
        }
        const fly = this.textures.get('almond-fly');
        const flyOn = fly ? 1 : 0;
        u.uCrowAsp.value = ALMOND_ASP;
        u.uFly.value = fly || this.blank; u.uFlyOn.value = flyOn;
        this.updateAlmond(t);
        mode = 8; heavy = this.mobile; break;
      }
    }
    u.uMode.value = mode;
    if (gal !== this._gal) { this._gal = gal; this.gallery.canvas.style.opacity = gal; this.gallery.canvas.style.visibility = gal > 0 ? 'visible' : 'hidden'; }
    this.par.set((this.mouse.x - 0.5) * 0.014 * live, (this.mouse.y - 0.5) * 0.014 * live);
    u.uMouseAmt.value = this.mouseAmt * live;
    u.uDim.value = this.dim;
    u.uTime.value = time;

    // skip redundant WebGL draws when viewing a completely static painting and pointer is idle
    const isStatic = !skipGL && !needSky && mode === 0 && u.uMouseAmt.value < 0.0005;
    if (isStatic) {
      const sk = `${seg.type}:${seg.i}:${u.uTexA.value.id}:${this.dim.toFixed(3)}:${this.par.x.toFixed(4)}:${this.par.y.toFixed(4)}:${this._texVer}:${this._resizeVer}`;
      if (sk === this._lastStatic) {
        const ci = seg.i ?? 0;
        if (ci !== this._lastCi) { this._lastCi = ci; this.manage(ci); }
        return;
      }
      this._lastStatic = sk;
    } else {
      this._lastStatic = '';
    }

    if (needSky) {
      this.skyMat.uniforms.uTime.value = time;
      this.skyMat.uniforms.uMouseAmt.value = this.mouseAmt;
      r.setRenderTarget(this.skyRT); r.render(this.skyScene, this.camera);
    }
    if (skipGL) { /* the gallery canvas covers the screen */ }
    else {
      const sc = this.sceneFor(mode);
      if (heavy) {
        r.setRenderTarget(this.compRT); r.render(sc, this.camera);
        r.setRenderTarget(null); r.render(this.copyScene, this.camera);
      } else {
        r.setRenderTarget(null); r.render(sc, this.camera);
      }
    }

    if (seg.type !== 'before') {
      const ci = seg.i ?? (seg.type === 'approach' ? 0 : seg.type === 'after' ? chain.length - 1 : 0);
      if (ci !== this._lastCi) { this._lastCi = ci; this.manage(ci); }
    }
  }
}

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
/** a cover framing moved towards the top of the picture and zoomed in by up to 'zoom', by amount e (0..1) */
function skyward(cov, e, zoom) {
  const k = 1 - zoom * e, sx = cov.z * k, sy = cov.w * k;
  const cx = cov.x + cov.z / 2;
  const ox = Math.min(Math.max(cx - sx / 2, 0), 1 - sx);
  const oyTop = 1 - sy, oy = cov.y + (oyTop - cov.y) * e;
  return new THREE.Vector4(ox, Math.min(oy, oyTop), sx, sy);
}

/** cover framing between c0 and c1 by e, zooming about the fixed point so the motion is a straight dive */
function zoomTo(c0, c1, e) {
  const r = c1.w / c0.w;
  if (Math.abs(1 - r) < 1e-4) return new THREE.Vector4().lerpVectors(c0, c1, e);
  const k = Math.pow(r, e);
  const fx = (c1.x - c0.x * r) / (1 - r), fy = (c1.y - c0.y * r) / (1 - r);
  return new THREE.Vector4(fx + (c0.x - fx) * k, fy + (c0.y - fy) * k, c0.z * k, c0.w * k);
}
