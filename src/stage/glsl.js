// Shared GLSL chunks
export const noise = /* glsl */ `
vec3 _perm(vec3 x){ return mod(((x*34.0)+1.0)*x, 289.0); }
float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v -   i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = _perm(_perm(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m; m = m*m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++){ s += a * snoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
`;

export const fullscreenVert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// ------------------------------------------------------------------
// Living sky: swirling Van Gogh night rendered procedurally
// ------------------------------------------------------------------
export const skyFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform float uMouseAmt;
${noise}

vec2 swirl(vec2 p, vec2 c, float strength, float radius){
  vec2 d = p - c;
  float r2 = dot(d, d);
  float a = strength * exp(-r2 / (radius * radius));
  float s = sin(a), co = cos(a);
  return c + mat2(co, -s, s, co) * d;
}

vec3 star(vec2 p, vec2 c, float rad, float t, vec3 tint){
  float d = length(p - c);
  float halo = exp(-d * d / (rad * rad));
  float rings = 0.5 + 0.5 * sin(d * 140.0 / (rad * 10.0) - t);
  float core = smoothstep(rad * 0.28, 0.0, d);
  return tint * (halo * (0.35 + 0.45 * rings) + core * 1.4);
}

void main(){
  float asp = uRes.x / uRes.y;
  vec2 p = vec2(vUv.x * asp, vUv.y);
  float t = uTime * 0.035;

  vec2 q = p;
  q = swirl(q, vec2(0.52 * asp, 0.64), 2.8 + sin(t * 4.0) * 0.35, 0.24);
  q = swirl(q, vec2(0.30 * asp, 0.58), -2.0, 0.14);
  q = swirl(q, vec2(0.78 * asp, 0.50), 1.7, 0.17);
  q = swirl(q, vec2(uMouse.x * asp, uMouse.y), 2.6 * uMouseAmt, 0.13);

  vec2 w = vec2(fbm(q * 1.5 + vec2(t, -t)), fbm(q * 1.5 + vec2(5.2, 1.3) - t));
  vec2 r = q + 0.32 * w;
  float flowAng = fbm(r * 1.1 + t * 0.6) * 3.14159;
  mat2 R = mat2(cos(flowAng), -sin(flowAng), sin(flowAng), cos(flowAng));
  vec2 sp = R * r;
  float streak  = snoise(vec2(sp.x * 4.0, sp.y * 60.0)) * 0.5 + 0.5;
  float streak2 = snoise(vec2(sp.x * 9.0, sp.y * 130.0) + 3.0) * 0.5 + 0.5;
  float band = fbm(r * 2.1 - t) * 0.5 + 0.5;

  vec3 navy   = vec3(0.020, 0.040, 0.115);
  vec3 ultra  = vec3(0.075, 0.140, 0.390);
  vec3 cobalt = vec3(0.160, 0.320, 0.660);
  vec3 teal   = vec3(0.300, 0.560, 0.640);
  vec3 cream  = vec3(0.950, 0.880, 0.620);

  vec3 col = mix(navy, ultra, smoothstep(0.28, 0.78, band));
  col = mix(col, cobalt, smoothstep(0.55, 0.92, band) * streak);
  col = mix(col, teal, smoothstep(0.62, 0.95, band * streak2) * 0.75);
  col += cream * smoothstep(0.80, 1.0, band * streak) * 0.22;
  col *= 0.72 + 0.38 * streak;

  // stars & moon
  float tw = uTime * 1.6;
  vec3 gold = vec3(1.0, 0.82, 0.38);
  vec3 pale = vec3(0.95, 0.95, 0.80);
  col += star(p, vec2(0.12 * asp, 0.86), 0.050, tw, pale) * (0.8 + 0.2 * sin(uTime * 1.3));
  col += star(p, vec2(0.33 * asp, 0.93), 0.030, tw, gold);
  col += star(p, vec2(0.45 * asp, 0.80), 0.036, tw + 1.0, pale) * (0.8 + 0.2 * sin(uTime * 0.9 + 2.0));
  col += star(p, vec2(0.66 * asp, 0.90), 0.034, tw + 2.0, gold);
  col += star(p, vec2(0.22 * asp, 0.70), 0.026, tw + 3.0, gold) * (0.7 + 0.3 * sin(uTime * 2.1));
  col += star(p, vec2(0.60 * asp, 0.72), 0.042, tw + 0.5, pale);
  col += star(p, vec2(0.92 * asp, 0.62), 0.030, tw + 4.0, gold);
  col += star(p, vec2(0.05 * asp, 0.55), 0.022, tw + 5.0, pale);
  // crescent moon
  vec2 mc = vec2(0.86 * asp, 0.84);
  float md = length(p - mc);
  float crescent = smoothstep(0.052, 0.046, md) * smoothstep(0.036, 0.046, length(p - mc - vec2(0.018, 0.012)));
  col += vec3(1.0, 0.72, 0.25) * crescent * 1.2;
  col += vec3(1.0, 0.80, 0.35) * exp(-md * md / 0.012) * (0.30 + 0.12 * sin(md * 120.0 - tw));

  // mouse glow
  vec2 mp = vec2(uMouse.x * asp, uMouse.y);
  col += vec3(0.95, 0.80, 0.45) * exp(-dot(p - mp, p - mp) / 0.006) * 0.18 * uMouseAmt;

  col *= mix(0.42, 1.05, smoothstep(0.0, 0.85, vUv.y));
  gl_FragColor = vec4(col, 1.0);
}
`;


export const copyFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
void main(){ gl_FragColor = vec4(texture2D(uTex, vUv).rgb, 1.0); }
`;

// ------------------------------------------------------------------
// Composite: one painting, or the next one arriving — painted over in
// brush strokes, or dived into as a picture inside the picture (Droste zoom).
// ------------------------------------------------------------------
export const compositeFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTexA, uTexB;
uniform float uKindA, uKindB;
uniform vec4 uCoverA, uCoverB;
uniform vec2 uRes, uPar, uMouse;
uniform float uMode, uT, uSweep, uSeed, uAspB, uMouseAmt, uDim, uTime, uAnimA, uAnimB;
uniform mat3 uHinv;
uniform vec4 uView0, uView1;
uniform float uRound;
uniform vec2 uMC;
uniform sampler2D uFly;      // crows lifted out of the wheatfield: RGB = sky without them, A = where they were
uniform float uFlyOn;
uniform vec4 uCrows[160];     // each painted crow: centre xy, half size zw (picture uv)
uniform float uCrowN, uCrowAsp;
${noise}

float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }

vec2 coverUv(vec4 cov, vec2 uv){ return cov.xy + (uv + uPar) * cov.zw; }

// ---- the finale ("starry village") comes alive: the sky turns in its swirls,
// stars breathe, the lake ripples, windows flicker, now and then a star falls.
// q = image uv measured from the top-left of the picture.
const float FA = 1.7778;
vec2 swirlV(vec2 q, vec2 c, float r, float s){
  vec2 d = (q - c) * vec2(FA, 1.0);
  return vec2(-d.y, d.x) / vec2(FA, 1.0) * exp(-dot(d, d) / (r * r)) * s / r;
}
float skyMask(vec2 q){
  float lo = mix(0.48, 0.6, smoothstep(0.5, 0.56, q.x) * smoothstep(0.82, 0.74, q.x));
  return smoothstep(lo + 0.05, lo - 0.04, q.y);
}
vec2 flowAt(vec2 q){
  vec2 v = swirlV(q, vec2(0.3125, 0.166), 0.13, 1.1)
         + swirlV(q, vec2(0.508, 0.356), 0.18, 1.0)
         + swirlV(q, vec2(0.667, 0.141), 0.10, 1.0)
         + swirlV(q, vec2(0.654, 0.496), 0.11, 1.0)
         + swirlV(q, vec2(0.904, 0.081), 0.12, 0.9);
  v += vec2(0.3, 0.05 * sin(q.x * 9.0));
  v += 0.22 * vec2(snoise(q * 3.0 + 11.0), snoise(q * 3.0 - 7.0));
  return v;
}
vec3 anim(sampler2D tex, vec2 p, float amt){
  vec2 q = vec2(p.x, 1.0 - p.y);
  float sky = skyMask(q);
  // lake: ripples shake the reflections sideways
  float water = smoothstep(0.785, 0.81, q.y) * smoothstep(0.99, 0.95, q.y) * smoothstep(0.2, 0.25, q.x) * smoothstep(0.66, 0.6, q.x);
  float rip = sin(q.y * 340.0 - uTime * 2.4 + snoise(q * vec2(5.0, 40.0) + uTime * 0.2) * 2.5);
  p.x += water * rip * 0.0022 * amt;
  // sky: two-phase flow map along the swirls
  vec2 v = flowAt(q) * sky * amt;
  float T = uTime * 0.16;
  float ph0 = fract(T), ph1 = fract(T + 0.5);
  vec2 o0 = v * (ph0 - 0.5) * 0.024, o1 = v * (ph1 - 0.5) * 0.024;
  vec3 c = mix(texture2D(tex, p - vec2(o0.x, -o0.y)).rgb, texture2D(tex, p - vec2(o1.x, -o1.y)).rgb, abs(ph0 - 0.5) * 2.0);
  // stars & moons breathe: halo from a blurred copy, each light on its own rhythm
  vec3 g = textureLod(tex, p, 4.0).rgb;
  float tw = 0.5 + 0.5 * sin(uTime * 1.7 + snoise(q * 9.0) * 6.2832);
  float up = 1.0 - smoothstep(0.55, 0.75, q.y);
  c += max(g - 0.5, 0.0) * (0.25 + 0.55 * tw) * up * amt;
  c *= 1.0 + smoothstep(0.78, 0.96, lum(c)) * (tw - 0.4) * 0.14 * up * amt;
  // warm windows flicker like candle light
  vec3 gw = textureLod(tex, p, 3.0).rgb;
  float warm = smoothstep(0.05, 0.25, c.r - c.b) * step(0.5, q.y);
  float warmH = smoothstep(0.05, 0.25, gw.r - gw.b) * step(0.5, q.y);
  float fl = 0.5 + 0.5 * snoise(vec2(floor(q.x * 70.0) * 1.7 + floor(q.y * 50.0) * 3.1, uTime * 2.6));
  c *= 1.0 + warm * (fl - 0.35) * 0.35 * amt;
  c += gw * warmH * fl * 0.22 * amt;
  // a shooting star every ~11 s
  float k = floor(uTime / 11.0), s = fract(uTime / 11.0) / 0.075;
  if (s < 1.0) {
    vec2 h = hash22(vec2(k, 3.7));
    vec2 a = vec2(0.1 + 0.6 * h.x, 0.04 + 0.16 * h.y) * vec2(FA, 1.0);
    vec2 dir = normalize(vec2(1.0, 0.32 + 0.3 * h.y));
    vec2 head = a + dir * 0.55 * s;
    vec2 Q = q * vec2(FA, 1.0) - head;
    float along = -dot(Q, dir), across = dot(Q, vec2(-dir.y, dir.x));
    float tail = clamp(1.0 - along / 0.22, 0.0, 1.0) * step(-0.004, along);
    float line = exp(-across * across / 0.0000045) * tail * tail;
    c += vec3(1.0, 0.94, 0.78) * (line * 1.4 + exp(-dot(Q, Q) / 0.00004) * 1.2) * sin(3.14159 * s) * sky * amt;
  }
  return c;
}

vec3 srcA(vec2 uv){
  if (uKindA > 0.5) return texture2D(uTexA, uv).rgb;
  vec2 p = coverUv(uCoverA, uv);
  return uAnimA > 0.001 ? anim(uTexA, p, uAnimA) : texture2D(uTexA, p).rgb;
}
vec3 srcB(vec2 uv){
  if (uKindB > 0.5) return texture2D(uTexB, uv).rgb;
  vec2 p = coverUv(uCoverB, uv);
  return uAnimB > 0.001 ? anim(uTexB, p, uAnimB) : texture2D(uTexB, p).rgb;
}

// colour of the painting being painted, at "brush space" coordinate bp
vec3 sampleBp(vec2 bp, float lod){
  if (uMode > 1.5 && uMode < 2.5) return textureLod(uTexB, bp, lod).rgb;   // droste: bp is painting uv
  if (uKindB > 0.5) return textureLod(uTexB, bp, 0.0).rgb;                  // live render target
  return textureLod(uTexB, coverUv(uCoverB, bp), lod).rgb;
}

float sweepOrder(vec2 p){
  if (uSweep < 0.5) return 1.0 - p.y;                         // top -> bottom
  if (uSweep < 1.5) return clamp(length(p - 0.5) * 1.35, 0.0, 1.0); // centre -> out
  if (uSweep < 2.5) return p.x;                               // left -> right
  return p.y;                                                 // bottom -> top
}

// direction strokes follow: along the forms of the picture, swirling where it is flat
float strokeAngle(vec2 bp, float asp, float L){
  float e = L < -0.5 ? 0.02 : 0.014;
  float lx = lum(sampleBp(bp + vec2(e / asp, 0.0), L)) - lum(sampleBp(bp - vec2(e / asp, 0.0), L));
  float ly = lum(sampleBp(bp + vec2(0.0, e), L)) - lum(sampleBp(bp - vec2(0.0, e), L));
  float aEdge = atan(ly, lx) + 1.5708;
  float m = clamp(length(vec2(lx, ly)) * 7.0, 0.0, 1.0);
  float aFlow = snoise(vec2(bp.x * asp, bp.y) * 1.7 + uSeed * 3.1) * 2.4 + 0.5;
  vec2 v = mix(vec2(cos(2.0 * aFlow), sin(2.0 * aFlow)), vec2(cos(2.0 * aEdge), sin(2.0 * aEdge)), m);
  return atan(v.y, v.x) * 0.5;
}

// one layer of brush strokes laid on a jittered grid. Returns colour + coverage.
vec4 paintLayer(vec2 bp, float asp, float cell, float prog, float seed, float lod, float detail, float ang){
  if (prog <= 0.0) return vec4(0.0);
  vec2 P = vec2(bp.x * asp, bp.y) / cell;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 ci = floor(P);
  vec3 topCol = sampleBp(bp, lod);
  float topOrder = -1.0;
  float cover = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 c = ci + vec2(float(i), float(j));
      vec2 h = hash22(c + seed * 17.0);
      vec2 ctr = c + 0.5 + (h - 0.5) * 0.7;
      vec2 ctrBp = vec2(ctr.x * cell / asp, ctr.y * cell);
      float order = clamp(0.6 * sweepOrder(ctrBp) + 0.4 * hash12(c * 1.37 + seed * 7.0), 0.0, 1.0);
      float local = clamp((prog * 1.3 - order) / 0.3, 0.0, 1.0);
      if (local <= 0.0) continue;
      vec2 d = P - ctr;
      float x = dot(d, dir), y = dot(d, nrm);
      float halfLen = 0.9 + 0.45 * h.x;
      float halfW = 0.38 + 0.17 * h.y;
      float u = (x + halfLen) / (2.0 * halfLen);
      if (u < 0.0 || u > 1.0) continue;
      float head = local * 1.06;
      if (u > head) continue;
      float prof = pow(sin(3.14159 * clamp(u * 0.9 + 0.05, 0.0, 1.0)), 0.4) * (0.88 + 0.12 * sin(u * 7.0 + h.x * 20.0));
      float w = halfW * prof;
      float yy = abs(y) / max(w, 1e-3);
      float br = snoise(vec2(u * 1.6, y / halfW * 4.5) + h * 37.0) * 0.5 + 0.5;
      float br2 = snoise(vec2(u * 0.7, y / halfW * 11.0) + h * 11.0) * 0.5 + 0.5;
      float edge = 1.0 - smoothstep(0.72, 1.0, yy + (br - 0.5) * 0.4);
      float dry = smoothstep(0.55, 1.0, u) * smoothstep(0.35, 0.7, br2);   // dry-brush tail
      float a = edge * (1.0 - dry * 0.9) * smoothstep(head, head - 0.05, u);
      if (a <= 0.02) continue;
      cover = 1.0 - (1.0 - cover) * (1.0 - a);
      if (order > topOrder && a > 0.3) {
        vec3 col = detail > 0.5 ? sampleBp(bp, lod) : sampleBp(ctrBp, lod);
        col *= 0.84 + 0.3 * mix(br, br2, 0.5);           // bristle streaks
        col += (y / halfW) * 0.03 + (1.0 - yy) * 0.025;  // impasto ridge catching light
        topCol = col; topOrder = order;
      }
    }
  }
  return vec4(topCol, cover);
}

// paint picture B over 'base' from coarse blocking-in to fine detail, then settle on the exact image
vec3 paintOver(vec3 base, vec2 bp, float asp, float t, vec3 exact){
  if (t <= 0.0) return base;
  float ang = strokeAngle(bp, asp, 4.5);
  vec3 col = base;
  vec4 L = paintLayer(bp, asp, 0.085, clamp(t / 0.5, 0.0, 1.0), uSeed + 1.0, 5.0, 0.0, ang);
  col = mix(col, L.rgb, L.a);
  L = paintLayer(bp, asp, 0.04, clamp((t - 0.22) / 0.48, 0.0, 1.0), uSeed + 2.0, 3.2, 0.0, ang);
  col = mix(col, L.rgb, L.a);
  L = paintLayer(bp, asp, 0.019, clamp((t - 0.45) / 0.43, 0.0, 1.0), uSeed + 3.0, 0.8, 1.0, ang);
  col = mix(col, L.rgb, L.a);
  return mix(col, exact, smoothstep(0.86, 1.0, t));
}

// the museum is shown through living brush strokes (flat dabs of colour, like an animated oil painting)

// one crow as a brush mark: an "M" of two wings around a small body; l spans about -0.42..0.42
float crowShape(vec2 l, float flap){
  float ax = abs(l.x);
  float wy = ax * 0.8 * flap - ax * ax * 0.9 + 0.04;
  float th = 0.085 * (1.0 - ax / 0.42) + 0.02;
  float wing = smoothstep(th, th * 0.4, abs(l.y - wy)) * step(ax, 0.42);
  float body = smoothstep(0.09, 0.06, length(l * vec2(1.8, 2.6)));
  return max(wing, body);
}

float easeIO(float x){ return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5; }

void main(){
  vec2 uv = vUv;
  float asp = uRes.x / uRes.y;
  if (uMouseAmt > 0.001) {                   // the paint stirs around the pointer
    vec2 d = (uv - uMouse) * vec2(asp, 1.0);
    float f = exp(-dot(d, d) / 0.02) * uMouseAmt;
    uv += vec2(-d.y, d.x) / vec2(asp, 1.0) * f * 0.05;
  }
  vec3 col;
  if (uMode < 0.5) {
    col = srcA(uv);
  } else if (uMode < 1.5) {
    col = paintOver(srcA(uv), uv, asp, uT, srcB(uv));
  } else if (uMode < 2.5) {
    float e = easeIO(clamp(uT, 0.0, 1.0));
    float r = uView1.z / uView0.z;
    vec2 F = (uView1.xy - uView0.xy * r) / (1.0 - r);
    float k = pow(r, e);
    vec2 pA = F + (uView0.xy - F) * k + (uv - 0.5) * uView0.zw * k;
    vec3 a = texture2D(uTexA, pA).rgb;
    vec3 q = uHinv * vec3(pA, 1.0);
    vec2 bq = q.xy / q.z;
    vec2 ins = step(vec2(0.0), bq) * step(bq, vec2(1.0));
    float inside = ins.x * ins.y;
    if (uRound > 0.0) {                      // through the pupil: a round window that opens to fill the box
      float R = 0.5 * mix(uRound, 1.66, smoothstep(0.52, 0.9, uT));
      float L = length((bq - 0.5) * vec2(uAspB, 1.0));
      a *= 1.0 - 0.55 * smoothstep(R * 1.14, R, L) * step(R, L);  // thin dark edge of the pupil
      inside *= smoothstep(R, R * 0.93, L);
    }
    float kb = smoothstep(0.8, 1.0, uT);
    vec2 bp = mix(clamp(bq, 0.0, 1.0), coverUv(uCoverB, uv), kb);
    vec3 exact = texture2D(uTexB, bp).rgb;
    vec3 painted = paintOver(a, bp, uAspB, clamp((uT - 0.06) / 0.8, 0.0, 1.0), exact);
    col = mix(a, painted, max(inside, kb));
  } else if (uMode > 3.5 && uMode < 4.5) {
    // match cut: the round shape we zoomed into swirls and becomes the next picture's round shape
    vec2 rel = (uv - uMC) * vec2(asp, 1.0);
    float d = length(rel), ang = atan(rel.y, rel.x);
    float n = snoise(vec2(ang * 2.5, d * 5.0 - uT * 3.0)) * 0.12 + snoise(rel * 8.0 + uT) * 0.05;
    float rad = uT * uT * 2.2;
    float m = smoothstep(rad + 0.05, rad - 0.05, d + n) * smoothstep(0.0, 0.06, uT);
    float tw = exp(-d * 1.6) * 1.4;
    float aA = uT * tw, aB = -(1.0 - uT) * tw;
    vec2 rA = mat2(cos(aA), sin(aA), -sin(aA), cos(aA)) * rel;
    vec2 rB = mat2(cos(aB), sin(aB), -sin(aB), cos(aB)) * rel;
    col = mix(srcA(uMC + rA / vec2(asp, 1.0)), srcB(uMC + rB / vec2(asp, 1.0)), m);
    float edge = (d + n - rad) / 0.035;
    col += vec3(1.0, 0.82, 0.38) * exp(-edge * edge) * 0.45 * sin(3.14159 * uT);   // a ring of golden light
  } else if (uMode > 4.5 && uMode < 5.5) {
    // ink wash: the next picture blooms out of drops of ink that soak and spread through the paper
    vec2 p = uv * vec2(asp, 1.0);
    float field = -1.0;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      vec2 s = (vec2(0.12, 0.15) + hash22(vec2(fi * 7.1, uSeed + 3.0)) * vec2(0.76, 0.7)) * vec2(asp, 1.0);
      float t0 = fi * 0.07;
      float r = max(0.0, uT - t0) * (0.55 + 0.35 * hash12(vec2(fi, 9.3)));
      field = max(field, r - length(p - s));
    }
    float e = field + snoise(p * 3.0 + uSeed) * 0.07 + snoise(p * 14.0) * 0.022 + smoothstep(0.85, 1.0, uT) * 2.0;
    float m = smoothstep(0.0, 0.015, e);
    vec2 bleed = vec2(snoise(p * 9.0), snoise(p * 9.0 + 5.0)) * 0.006 * exp(-abs(e) * 30.0);
    vec3 a = srcA(uv + bleed), b = srcB(uv - bleed);
    a *= 1.0 - 0.35 * smoothstep(-0.12, 0.0, e) * (1.0 - m);                    // wet paper darkens ahead of the ink
    col = mix(a, b, m);
    float rim = exp(-pow(e / 0.018, 2.0)) * (1.0 - smoothstep(0.8, 1.0, uT));
    col = mix(col, vec3(0.07, 0.05, 0.06), rim * 0.85);                         // sumi-ink edge
    col = mix(col, col * vec3(0.92, 0.9, 0.95), smoothstep(0.0, 0.08, e) * (1.0 - smoothstep(0.08, 0.25, e)) * (1.0 - uT));
  } else if (uMode > 5.5 && uMode < 6.5) {
    // wind: a gust sweeps left to right carrying plum petals; behind it the next picture is already there
    float f = mix(-0.25, 1.25, uT);
    float fx = uv.x + snoise(vec2(uv.y * 2.5, uT * 3.0)) * 0.07 + snoise(vec2(uv.y * 9.0, uT * 5.0)) * 0.02;
    float ahead = fx - f;                                   // > 0: the gust has not reached here yet
    float m = smoothstep(0.02, -0.08, ahead);
    float push = exp(-max(ahead, 0.0) * 9.0) * step(0.0, ahead);
    vec2 uA = uv - vec2(push * 0.035, sin(uv.x * 30.0 + uT * 20.0) * push * 0.006);
    float sway = exp(-max(-ahead, 0.0) * 5.0) * step(ahead, 0.0);
    vec2 uB = uv + vec2(sin(uv.y * 24.0 - uT * 14.0) * 0.007 * sway, 0.0);   // the wheat still bends
    col = mix(srcA(uA), srcB(uB), m);
    col += vec3(1.0, 0.96, 0.85) * exp(-ahead * ahead / 0.004) * 0.12;
    vec2 p = uv * vec2(asp, 1.0);
    float vis = smoothstep(0.0, 0.08, uT) * (1.0 - smoothstep(0.88, 1.0, uT));
    for (int L = 0; L < 3; L++) {
      float fl = float(L), sc = 4.5 + fl * 3.0;
      vec2 q = p * sc - vec2(uT * (16.0 + fl * 10.0), sin(p.x * 3.0 + fl) * 0.6 + uT * 2.0);
      vec2 c = floor(q), l = fract(q) - 0.5, h = hash22(c + fl * 13.0);
      if (h.x > 0.42) continue;
      l -= (h - 0.5) * 0.5;
      float an = h.y * 6.28 + uT * 14.0 + fl;
      vec2 r = mat2(cos(an), sin(an), -sin(an), cos(an)) * l;
      float d = length(r * vec2(1.0, 2.3)), sz = 0.15 + 0.1 * h.y;
      float near = exp(-pow((uv.x - f + 0.05) / 0.32, 2.0));
      float pet = smoothstep(sz, sz * 0.55, d) * near * vis;
      col = mix(col, vec3(1.0, 0.92, 0.93) * (0.82 + 0.25 * r.x / sz), pet * 0.92);
    }
  } else if (uMode > 6.5 && uMode < 7.5) {
    // crows: Vincent's own crows pop out of the canvas, beat their wings and fly off first;
    // the rest of the flock follows, then the storm breaks into spring sky
    vec2 p = uv * vec2(asp, 1.0);
    float n = snoise(p * 2.2 + uT * 0.6) * 0.5 + snoise(p * 7.0) * 0.15;
    float e = uT * 2.1 - (1.0 - uv.y) * 0.9 - 1.05 + n * 0.35 + smoothstep(0.85, 1.0, uT) * 2.0;
    float m = smoothstep(0.0, 0.12, e);
    vec2 pa = coverUv(uCoverA, uv);
    vec3 baseA = srcA(uv);
    if (uFlyOn > 0.5) {
      vec4 fl = texture2D(uFly, pa);
      float left = smoothstep(0.0, 0.06, uT);                   // they leave their place on the canvas
      baseA = mix(baseA, fl.rgb, fl.a * left);
    }
    col = mix(baseA * (1.0 - 0.25 * smoothstep(0.3, 1.0, uT)), srcB(uv), m);
    col += vec3(1.0, 0.95, 0.82) * exp(-e * e / 0.01) * 0.3 * (1.0 - uT);
    // the painted crows, each a sprite cut from the picture
    if (uFlyOn > 0.5) {
      float shadow = 0.0, crowA = 0.0; vec3 crowC = vec3(0.0);
      for (int i = 0; i < 160; i++) {
        if (float(i) >= uCrowN) break;
        vec4 c = uCrows[i];
        float hi = hash12(vec2(float(i), 4.7));
        float lt = clamp((uT - 0.01 - 0.16 * hi - 0.08 * (1.0 - c.x)) / 0.42, 0.0, 1.0);   // right ones first
        float pop = smoothstep(0.0, 0.18, lt) * (1.0 + 0.25 * sin(3.14159 * smoothstep(0.0, 0.3, lt)));
        float fly = pow(smoothstep(0.12, 1.0, lt), 1.6);
        float s = 1.0 + 0.45 * pop + 1.6 * fly;                  // out of the canvas, then towards us
        vec2 pos = c.xy + vec2(0.12 + 0.18 * hi, 0.004 * pop) * fly * 2.0 + vec2(0.0, 1.05 + 0.3 * hi) * fly;
        vec2 L = (pa - pos) / s;
        float hw = c.z * uCrowAsp;                               // half wingspan, in picture-height units
        float morph = smoothstep(0.1, 0.3, lt);                  // his broken strokes become one clean crow
        vec2 Ls = (pa - pos - vec2(0.006, -0.012) * pop * s) / s;   // drop shadow on the canvas
        if (abs(Ls.x) < c.z && abs(Ls.y) < c.w) shadow = max(shadow, texture2D(uFly, c.xy + Ls).a * pop * (1.0 - morph) * 0.45);
        if (abs(L.x) > c.z * 1.2 || abs(L.y) > max(c.w, hw * 0.9) * 1.2) continue;
        float ap = texture2D(uFly, c.xy + L).a * step(abs(L.x), c.z) * step(abs(L.y), c.w);
        float flap = sin(uTime * 9.0 + hi * 40.0 + lt * 20.0);
        float aS = crowShape(vec2(L.x * uCrowAsp, L.y) / hw * 0.42, flap);
        float a = mix(ap, aS, morph);
        if (a > crowA) { crowA = a; crowC = mix(texture2D(uTexA, c.xy + L).rgb * 0.85, vec3(0.04, 0.04, 0.06), morph); }
      }
      col *= 1.0 - shadow * (1.0 - m);
      col = mix(col, crowC, crowA * (1.0 - smoothstep(0.92, 1.0, uT)));
    }
    // the flock follows from below once his crows are away
    float birds = 0.0;
    for (int L = 0; L < 3; L++) {
      float fl = float(L), sc = 2.6 + fl * 2.2;
      vec2 q = p * sc - vec2(uT * (2.0 + fl * 1.5), (uT - 0.27) * (8.0 + fl * 5.0));
      vec2 c = floor(q), l = fract(q) - 0.5, h = hash22(c + fl * 7.0 + 2.0);
      if (h.x > 0.13 + fl * 0.03) continue;
      l -= (h - 0.5) * 0.4;
      l /= 0.55 + 0.45 * h.y;
      birds = max(birds, crowShape(l, sin(uTime * 9.0 + h.y * 40.0 + uT * 30.0)));
    }
    col = mix(col, vec3(0.04, 0.04, 0.06), birds * smoothstep(0.24, 0.36, uT) * (1.0 - smoothstep(0.85, 1.0, uT)) * 0.95);
  } else if (uMode > 7.5 && uMode < 8.5) {
    // petals to stars: the almond blossoms drift up through the dusk and become the stars of the last night
    vec2 p = uv * vec2(asp, 1.0);
    float n = snoise(p * 2.5 + 3.0) * 0.3;
    float e = uT * 1.6 - (1.0 - uv.y) * 0.8 - 0.3 + n + smoothstep(0.85, 1.0, uT) * 2.0;   // night falls from the top
    float m = smoothstep(0.0, 0.25, e);
    vec3 a = srcA(uv) * mix(1.0, 0.45, smoothstep(0.0, 0.7, uT)) * mix(vec3(1.0), vec3(0.6, 0.7, 1.0), uT);
    col = mix(a, srcB(uv), m);
    float vis = smoothstep(0.02, 0.15, uT) * (1.0 - smoothstep(0.85, 1.0, uT));
    for (int L = 0; L < 3; L++) {
      float fl = float(L), sc = 9.0 + fl * 6.0;
      vec2 q = p * sc - vec2(sin(p.y * 4.0 + fl) * 0.8 + uT * 1.5, uT * (10.0 + fl * 6.0));
      vec2 c = floor(q), l = fract(q) - 0.5, h = hash22(c + fl * 5.0 + 9.0);
      if (h.x > 0.16 + fl * 0.04) continue;
      l -= (h - 0.5) * 0.5;
      float k = smoothstep(0.25, 0.75, uT + (uv.y - 0.5) * 0.5 + (h.y - 0.5) * 0.2);   // petal -> star
      float an = h.y * 6.28 + uT * 8.0;
      vec2 r = mat2(cos(an), sin(an), -sin(an), cos(an)) * l;
      float d = length(r * vec2(1.0, mix(2.0, 1.0, k)));
      float sz = mix(0.17 + 0.08 * h.y, 0.035, k);
      vec3 pc = mix(vec3(1.0, 0.95, 0.96), vec3(1.0, 0.92, 0.65), k);
      col = mix(col, pc, smoothstep(sz, sz * 0.55, d) * vis * 0.95);
      col += pc * exp(-d * d / 0.006) * k * 0.7 * vis;
    }
  } else {
    col = mix(srcA(uv), srcB(uv), smoothstep(0.0, 1.0, uT));
  }
  gl_FragColor = vec4(col * uDim, 1.0);
}
`;
