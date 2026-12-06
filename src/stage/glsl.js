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
// Per-mode composite shaders (split out so each shader compiles in ms
// and keeps GPU register pressure minimal instead of one uber-shader)
// ------------------------------------------------------------------
const commonHeader = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTexA, uTexB;
uniform float uKindA, uKindB;
uniform vec4 uCoverA, uCoverB;
uniform vec2 uRes, uPar, uMouse;
uniform float uT, uSweep, uSeed, uAspB, uMouseAmt, uDim, uTime;

vec2 coverUv(vec4 cov, vec2 uv){ return cov.xy + (uv + uPar) * cov.zw; }
vec2 stirUv(vec2 uv, float asp){
  if (uMouseAmt > 0.001) {
    vec2 d = (uv - uMouse) * vec2(asp, 1.0);
    float f = exp(-dot(d, d) / 0.02) * uMouseAmt;
    uv += vec2(-d.y, d.x) / vec2(asp, 1.0) * f * 0.05;
  }
  return uv;
}
vec3 rawA(vec2 uv){ return uKindA > 0.5 ? texture2D(uTexA, uv).rgb : texture2D(uTexA, coverUv(uCoverA, uv)).rgb; }
vec3 rawB(vec2 uv){ return uKindB > 0.5 ? texture2D(uTexB, uv).rgb : texture2D(uTexB, coverUv(uCoverB, uv)).rgb; }
`;

const hashes = /* glsl */ `
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
`;

const finaleAnimChunk = /* glsl */ `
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
  float water = smoothstep(0.785, 0.81, q.y) * smoothstep(0.99, 0.95, q.y) * smoothstep(0.2, 0.25, q.x) * smoothstep(0.66, 0.6, q.x);
  float rip = sin(q.y * 340.0 - uTime * 2.4 + snoise(q * vec2(5.0, 40.0) + uTime * 0.2) * 2.5);
  p.x += water * rip * 0.0018 * amt;
  // gentle crisp swirl flow (tight amplitude prevents double-exposure blur on fine brushwork)
  vec2 v = flowAt(q) * sky * amt;
  float T = uTime * 0.14;
  float ph0 = fract(T), ph1 = fract(T + 0.5);
  vec2 o0 = v * (ph0 - 0.5) * 0.0085, o1 = v * (ph1 - 0.5) * 0.0085;
  vec3 c = mix(texture2D(tex, p - vec2(o0.x, -o0.y)).rgb, texture2D(tex, p - vec2(o1.x, -o1.y)).rgb, abs(ph0 - 0.5) * 2.0);
  // subtle contrast-adaptive micro-sharpen so the village & sky swirls look razor-crisp on HD screens
  vec2 px = vec2(1.0 / 2560.0, 1.0 / 1440.0);
  vec3 blur4 = 0.25 * (
    texture2D(tex, p + vec2(px.x, 0.0)).rgb + texture2D(tex, p - vec2(px.x, 0.0)).rgb +
    texture2D(tex, p + vec2(0.0, px.y)).rgb + texture2D(tex, p - vec2(0.0, px.y)).rgb
  );
  c = clamp(c + (c - blur4) * 0.32, 0.0, 1.0);
  // crisp breathing starlight (tighter mip & higher threshold so clouds stay sharp)
  vec3 g = textureLod(tex, p, 2.5).rgb;
  float tw = 0.5 + 0.5 * sin(uTime * 1.7 + snoise(q * 9.0) * 6.2832);
  float up = 1.0 - smoothstep(0.55, 0.75, q.y);
  c += max(g - 0.62, 0.0) * (0.22 + 0.45 * tw) * up * amt;
  c *= 1.0 + smoothstep(0.80, 0.96, lum(c)) * (tw - 0.4) * 0.12 * up * amt;
  // warm village windows flicker cleanly like candle light
  vec3 gw = textureLod(tex, p, 2.0).rgb;
  float warm = smoothstep(0.08, 0.28, c.r - c.b) * step(0.52, q.y);
  float warmH = smoothstep(0.08, 0.28, gw.r - gw.b) * step(0.52, q.y);
  float fl = 0.5 + 0.5 * snoise(vec2(floor(q.x * 70.0) * 1.7 + floor(q.y * 50.0) * 3.1, uTime * 2.6));
  c *= 1.0 + warm * (fl - 0.35) * 0.30 * amt;
  c += gw * warmH * fl * 0.14 * amt;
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
`;

const makePaintChunk = isDroste => /* glsl */ `
vec3 sampleBp(vec2 bp, float lod){
  ${isDroste
    ? 'return textureLod(uTexB, bp, lod).rgb;'
    : 'return uKindB > 0.5 ? textureLod(uTexB, bp, 0.0).rgb : textureLod(uTexB, coverUv(uCoverB, bp), lod).rgb;'}
}
float sweepOrder(vec2 p){
  if (uSweep < 0.5) return 1.0 - p.y;
  if (uSweep < 1.5) return clamp(length(p - 0.5) * 1.35, 0.0, 1.0);
  if (uSweep < 2.5) return p.x;
  return p.y;
}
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
      if (abs(y) > halfW * 1.25) continue;
      float prof = pow(sin(3.14159 * clamp(u * 0.9 + 0.05, 0.0, 1.0)), 0.4) * (0.88 + 0.12 * sin(u * 7.0 + h.x * 20.0));
      float w = halfW * prof;
      float yy = abs(y) / max(w, 1e-3);
      if (yy > 1.22) continue;
      float br = snoise(vec2(u * 1.6, y / halfW * 4.5) + h * 37.0) * 0.5 + 0.5;
      float br2 = snoise(vec2(u * 0.7, y / halfW * 11.0) + h * 11.0) * 0.5 + 0.5;
      float edge = 1.0 - smoothstep(0.72, 1.0, yy + (br - 0.5) * 0.4);
      float dry = smoothstep(0.55, 1.0, u) * smoothstep(0.35, 0.7, br2);
      float a = edge * (1.0 - dry * 0.9) * smoothstep(head, head - 0.05, u);
      if (a <= 0.02) continue;
      cover = 1.0 - (1.0 - cover) * (1.0 - a);
      if (order > topOrder && a > 0.3) {
        vec3 col = detail > 0.5 ? sampleBp(bp, lod) : sampleBp(ctrBp, lod);
        col *= 0.84 + 0.3 * mix(br, br2, 0.5);
        col += (y / halfW) * 0.03 + (1.0 - yy) * 0.025;
        topCol = col; topOrder = order;
      }
    }
  }
  return vec4(topCol, cover);
}
vec3 paintOver(vec3 base, vec2 bp, float asp, float t, vec3 exact){
  if (t <= 0.0) return base;
  if (t >= 1.0) return exact;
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
`;

export const modeFrags = {
  // 0: single painting or procedural sky (ultra-fast compile & render)
  0: /* glsl */ `${commonHeader}
void main(){
  vec2 uv = stirUv(vUv, uRes.x / uRes.y);
  gl_FragColor = vec4(rawA(uv) * uDim, 1.0);
}`,

  // 1: brush-stroke paint-over (paintIn, tilt, brush)
  1: /* glsl */ `${commonHeader}${noise}${hashes}${makePaintChunk(false)}
void main(){
  float asp = uRes.x / uRes.y;
  vec2 uv = stirUv(vUv, asp);
  vec3 col = paintOver(rawA(uv), uv, asp, uT, rawB(uv));
  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 2: Droste picture-inside-picture zoom
  2: /* glsl */ `${commonHeader}
uniform mat3 uHinv;
uniform vec4 uView0, uView1;
uniform float uRound;
${noise}${hashes}${makePaintChunk(true)}
float easeIO(float x){ return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5; }
void main(){
  float asp = uRes.x / uRes.y;
  vec2 uv = stirUv(vUv, asp);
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
  if (uRound > 0.0) {
    float R = 0.5 * mix(uRound, 1.66, smoothstep(0.52, 0.9, uT));
    float L = length((bq - 0.5) * vec2(uAspB, 1.0));
    a *= 1.0 - 0.55 * smoothstep(R * 1.14, R, L) * step(R, L);
    inside *= smoothstep(R, R * 0.93, L);
  }
  float kb = smoothstep(0.8, 1.0, uT);
  vec2 bp = mix(clamp(bq, 0.0, 1.0), coverUv(uCoverB, uv), kb);
  vec3 exact = texture2D(uTexB, bp).rgb;
  vec3 painted = paintOver(a, bp, uAspB, clamp((uT - 0.06) / 0.8, 0.0, 1.0), exact);
  vec3 col = mix(a, painted, max(inside, kb));
  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 3: gentle crossfade (reduced motion / fallback)
  3: /* glsl */ `${commonHeader}
void main(){
  vec2 uv = stirUv(vUv, uRes.x / uRes.y);
  vec3 col = mix(rawA(uv), rawB(uv), smoothstep(0.0, 1.0, uT));
  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 4: match cut (moon -> sunflower swirl)
  4: /* glsl */ `${commonHeader}
uniform vec2 uMC;
${noise}
void main(){
  float asp = uRes.x / uRes.y;
  vec2 uv = stirUv(vUv, asp);
  vec2 rel = (uv - uMC) * vec2(asp, 1.0);
  float d = length(rel), ang = atan(rel.y, rel.x);
  float n = snoise(vec2(ang * 2.5, d * 5.0 - uT * 3.0)) * 0.12 + snoise(rel * 8.0 + uT) * 0.05;
  float rad = uT * uT * 2.2;
  float m = smoothstep(rad + 0.05, rad - 0.05, d + n) * smoothstep(0.0, 0.06, uT);
  float tw = exp(-d * 1.6) * 1.4;
  float aA = uT * tw, aB = -(1.0 - uT) * tw;
  vec2 rA = mat2(cos(aA), sin(aA), -sin(aA), cos(aA)) * rel;
  vec2 rB = mat2(cos(aB), sin(aB), -sin(aB), cos(aB)) * rel;
  vec3 col = mix(rawA(uMC + rA / vec2(asp, 1.0)), rawB(uMC + rB / vec2(asp, 1.0)), m);
  float edge = (d + n - rad) / 0.035;
  col += vec3(1.0, 0.82, 0.38) * exp(-edge * edge) * 0.45 * sin(3.14159 * uT);
  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 5: Japanese ink wash bloom
  5: /* glsl */ `${commonHeader}${noise}${hashes}
void main(){
  float asp = uRes.x / uRes.y;
  vec2 uv = stirUv(vUv, asp);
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
  vec3 a = rawA(uv + bleed), b = rawB(uv - bleed);
  a *= 1.0 - 0.35 * smoothstep(-0.12, 0.0, e) * (1.0 - m);
  vec3 col = mix(a, b, m);
  float rim = exp(-pow(e / 0.018, 2.0)) * (1.0 - smoothstep(0.8, 1.0, uT));
  col = mix(col, vec3(0.07, 0.05, 0.06), rim * 0.85);
  col = mix(col, col * vec3(0.92, 0.9, 0.95), smoothstep(0.0, 0.08, e) * (1.0 - smoothstep(0.08, 0.25, e)) * (1.0 - uT));
  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 6: plum petals carried by wind
  6: /* glsl */ `${commonHeader}${noise}${hashes}
void main(){
  float asp = uRes.x / uRes.y;
  vec2 uv = stirUv(vUv, asp);
  float f = mix(-0.25, 1.25, uT);
  float fx = uv.x + snoise(vec2(uv.y * 2.5, uT * 3.0)) * 0.07 + snoise(vec2(uv.y * 9.0, uT * 5.0)) * 0.02;
  float ahead = fx - f;
  float m = smoothstep(0.02, -0.08, ahead);
  float push = exp(-max(ahead, 0.0) * 9.0) * step(0.0, ahead);
  vec2 uA = uv - vec2(push * 0.035, sin(uv.x * 30.0 + uT * 20.0) * push * 0.006);
  float sway = exp(-max(-ahead, 0.0) * 5.0) * step(ahead, 0.0);
  vec2 uB = uv + vec2(sin(uv.y * 24.0 - uT * 14.0) * 0.007 * sway, 0.0);
  vec3 col = mix(rawA(uA), rawB(uB), m);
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
  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 7: Wheatfield crows lift off (positions precomputed & culled on CPU)
  7: /* glsl */ `${commonHeader}
uniform sampler2D uFly;
uniform float uFlyOn;
uniform vec4 uCrows[92];
uniform vec4 uCrowPos[92];
uniform float uCrowN, uCrowAsp;
${noise}${hashes}
float crowShape(vec2 l, float flap){
  float ax = abs(l.x);
  float wy = ax * 0.8 * flap - ax * ax * 0.9 + 0.04;
  float th = 0.085 * (1.0 - ax / 0.42) + 0.02;
  float wing = smoothstep(th, th * 0.4, abs(l.y - wy)) * step(ax, 0.42);
  float body = smoothstep(0.09, 0.06, length(l * vec2(1.8, 2.6)));
  return max(wing, body);
}
void main(){
  float asp = uRes.x / uRes.y;
  vec2 uv = stirUv(vUv, asp);
  vec2 p = uv * vec2(asp, 1.0);
  float n = snoise(p * 2.2 + uT * 0.6) * 0.5 + snoise(p * 7.0) * 0.15;
  float e = uT * 2.1 - (1.0 - uv.y) * 0.9 - 1.05 + n * 0.35 + smoothstep(0.85, 1.0, uT) * 2.0;
  float m = smoothstep(0.0, 0.12, e);
  vec2 pa = coverUv(uCoverA, uv);
  vec3 baseA = rawA(uv);
  if (uFlyOn > 0.5) {
    vec4 fl = texture2D(uFly, pa);
    float left = smoothstep(0.0, 0.06, uT);
    baseA = mix(baseA, fl.rgb, fl.a * left);
  }
  vec3 col = mix(baseA * (1.0 - 0.25 * smoothstep(0.3, 1.0, uT)), rawB(uv), m);
  col += vec3(1.0, 0.95, 0.82) * exp(-e * e / 0.01) * 0.3 * (1.0 - uT);
  if (uFlyOn > 0.5 && uCrowN > 0.5) {
    float shadow = 0.0, crowA = 0.0; vec3 crowC = vec3(0.0);
    for (int i = 0; i < 92; i++) {
      if (float(i) >= uCrowN) break;
      vec4 p4 = uCrowPos[i];
      vec4 c = uCrows[i];
      vec2 L = (pa - p4.xy) * p4.z;
      float hw = c.z * uCrowAsp;
      float limY = max(c.w, hw * 0.9) * 1.2;
      if (abs(L.x) > c.z * 1.2 + 0.01 || abs(L.y) > limY + 0.02) continue;
      float lt = p4.w;
      float pop = smoothstep(0.0, 0.18, lt) * (1.0 + 0.25 * sin(3.14159 * smoothstep(0.0, 0.3, lt)));
      float morph = smoothstep(0.1, 0.3, lt);
      vec2 Ls = L - vec2(0.006, -0.012) * pop;
      if (morph < 0.99 && abs(Ls.x) < c.z && abs(Ls.y) < c.w) shadow = max(shadow, textureLod(uFly, c.xy + Ls, 0.0).a * pop * (1.0 - morph) * 0.45);
      if (abs(L.x) > c.z * 1.2 || abs(L.y) > limY) continue;
      float ap = morph < 0.99 ? textureLod(uFly, c.xy + L, 0.0).a * step(abs(L.x), c.z) * step(abs(L.y), c.w) : 0.0;
      float hi = hash12(c.xy * 113.7 + 4.7);
      float flap = sin(uTime * 9.0 + hi * 40.0 + lt * 20.0);
      float aS = morph > 0.01 ? crowShape(vec2(L.x * uCrowAsp, L.y) / hw * 0.42, flap) : 0.0;
      float a = mix(ap, aS, morph);
      if (a > crowA) { crowA = a; crowC = mix(morph < 0.99 ? textureLod(uTexA, c.xy + L, 0.0).rgb * 0.85 : vec3(0.04, 0.04, 0.06), vec3(0.04, 0.04, 0.06), morph); }
    }
    col *= 1.0 - shadow * (1.0 - m);
    col = mix(col, crowC, crowA * (1.0 - smoothstep(0.92, 1.0, uT)));
  }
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
  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 8: 5-beat World-Space Panoramic Journey (Almond Blossom -> Open Van Gogh Sky -> Starry Village):
  //    Beat 1 (0.00-0.18): Flock of 74 small painted petals detaches from Almond Blossom branches & drifts right.
  //    Beat 2 (0.16-0.48): Camera physically pans right past the edge of Almond Blossom into a generated
  //                        Van Gogh impasto sky (turquoise day -> golden-violet twilight -> cobalt night)
  //                        tracking the whole flock completely outside the painting.
  //    Beat 3 (0.46-0.63): Once outside the painting, camera zooms onto 1 small hero petal while the
  //                        remaining flock blurs out (DOF mipmap bokeh) and fades away.
  //    Beat 4 (0.63-0.80): Solo small petal swoops 1 full 360° loop on the deep blue sky with a stardust ribbon.
  //    Beat 5 (0.78-1.00): Petal dives into the blue sky, ignites into a star, and paints Starry Village outward 360°.
  8: /* glsl */ `${commonHeader}
uniform sampler2D uFly;
uniform float uFlyOn;
uniform vec4 uCrows[92];      // Beat 1-3: companion small petals (cx,cy,hw,hh)
uniform vec4 uCrowPos[92];    // Beat 1-3: screen(x,y,sc,rot) | Beat 4: trail points (x,y,alpha,width)
uniform float uCrowN, uCrowAsp;
uniform vec4 uHeroSrc;        // small hero petal in almond UV: cx, cy, hw, hh
uniform vec4 uHeroCur;        // small hero petal on screen: x, y, scale, rot
uniform vec4 uHeroFx;         // x: flutterScaleX, y: starMorph (0..1), z: glowAmt, w: alpha
uniform vec4 uStarInfo;       // xy: target star screen pos, z: trailCount, w: companionFade
uniform vec4 uCam;            // xy: world camera center (wx, wy), z: camZoom, w: companionBlurLod
${noise}${hashes}${finaleAnimChunk}

// Procedurally painted Van Gogh open-sky panorama extending seamlessly right of Almond Blossom (wx >= 1.0)
// Travels smoothly across space: spring turquoise (wx=1.0) -> golden-violet twilight (wx=1.85) -> deep starry cobalt (wx>=2.45)
vec3 journeySky(vec2 w, float asp){
  // Two parallax sky layers in world space (domain-warped fbm — authentic oil clouds & impasto dabs, zero ring artifacts!)
  vec2 pFar = vec2(w.x * asp * 0.68, w.y);
  vec2 pMid = vec2(w.x * asp * 1.12, w.y);

  // Soft domain warp for organic wind-swept Van Gogh sky currents
  vec2 warp = vec2(
    snoise(pFar * vec2(0.85, 1.45) + vec2(1.3, 2.7)),
    snoise(pFar * vec2(0.95, 1.35) + vec2(5.8, -1.4))
  );
  vec2 qFar = pFar + warp * 0.24;
  vec2 qMid = pMid + warp * 0.16;

  // Painterly cloud banks & broken horizontal-curved impasto brushwork (matches Almond Blossom & Starry Night!)
  float cloud = fbm(qFar * vec2(1.15, 1.85) + vec2(0.4, -0.3)) * 0.5 + 0.5;
  float band  = fbm(qMid * vec2(0.9, 3.2) + vec2(2.1, 0.7)) * 0.5 + 0.5;
  // Short overlapping Van Gogh oil-paint brush dabs (stretched horizontally along wind, broken along X)
  float dab1 = snoise(vec2(qMid.x * 4.2 + warp.y * 1.2, qMid.y * 18.0 + warp.x * 2.2)) * 0.5 + 0.5;
  float dab2 = snoise(vec2(qMid.x * 8.5 - warp.x * 1.4, qMid.y * 34.0 - warp.y * 2.5) + 7.1) * 0.5 + 0.5;
  float impasto = mix(dab1, dab2, 0.42);
  float wisp = smoothstep(0.38, 0.84, cloud * 0.65 + band * 0.35);

  // Palette progression strictly driven by WORLD X distance traveled outside Almond Blossom!
  float toDusk  = smoothstep(1.16, 1.90, w.x);
  float toNight = smoothstep(1.85, 2.55, w.x);

  // Exact turquoise-teal right-edge sky color of Almond Blossom (0.437, 0.616, 0.643)
  vec3 dayBase   = vec3(0.437, 0.616, 0.643);
  vec3 dayCloud  = vec3(0.665, 0.785, 0.765);
  vec3 duskBase  = vec3(0.185, 0.305, 0.535);
  vec3 duskWarm  = vec3(0.790, 0.585, 0.445);
  vec3 duskViol  = vec3(0.310, 0.295, 0.545);
  vec3 nightDeep = vec3(0.026, 0.068, 0.205);
  vec3 nightSwrl = vec3(0.078, 0.182, 0.425);

  vec3 dayCol = mix(dayBase, dayCloud, wisp * 0.42);
  dayCol *= 0.93 + 0.14 * impasto;

  vec3 duskCol = mix(duskBase, duskViol, smoothstep(0.28, 0.88, w.y));
  duskCol = mix(duskCol, duskWarm, smoothstep(0.34, 0.82, cloud * 0.6 + dab1 * 0.4) * smoothstep(0.88, 0.10, w.y) * 0.68);
  duskCol *= 0.90 + 0.20 * impasto;

  vec3 nightCol = mix(nightDeep, nightSwrl, smoothstep(0.26, 0.84, cloud * 0.55 + band * 0.45));
  nightCol *= 0.88 + 0.24 * impasto;

  vec3 sky = mix(dayCol, duskCol, toDusk);
  sky = mix(sky, nightCol, toNight);

  // Faint early stars twinkling as the flock enters the deep blue night sky (wx > 2.15)
  if (toNight > 0.25) {
    vec2 sg = pFar * 10.5;
    vec2 sc = floor(sg), sl = fract(sg) - 0.5;
    vec2 sh = hash22(sc + 19.3);
    if (sh.x < 0.15) {
      sl -= (sh - 0.5) * 0.55;
      float sd = length(sl);
      float st = exp(-sd * sd / 0.0045) * smoothstep(0.25, 0.95, toNight) * (0.65 + 0.35 * sin(uTime * 2.0 + sh.y * 25.0));
      sky += vec3(0.95, 0.92, 0.76) * st * 0.52;
    }
  }
  return sky;
}

void main(){
  float asp = uRes.x / uRes.y;
  vec2 uv = stirUv(vUv, asp);
  float t = clamp(uT, 0.0, 1.0);
  vec2 p = uv * vec2(asp, 1.0);

  // Map screen pixel to continuous WORLD coordinates via panning/zooming camera uCam
  vec2 w = uCam.xy + (uv - 0.5) * uCam.z;

  // ---- Seamless world backdrop:
  //      wx < 1.0: pure Almond Blossom (slides completely off the left edge as camera pans right!)
  //      wx >= 1.0: generated Van Gogh impasto open sky journey (turquoise -> twilight -> deep blue night)
  vec3 col;
  float edgeNoise = snoise(vec2(w.y * 5.5, 1.7)) * 0.025;
  float inSky = smoothstep(0.92, 1.01, w.x + edgeNoise);

  vec3 skyCol = inSky > 0.001 ? journeySky(w, asp) : vec3(0.0);
  if (inSky < 0.999) {
    // Inside Almond Blossom: keep original pure daylight painting (ZERO artificial blue tint over it!)
    vec2 pa = clamp(coverUv(uCoverA, clamp(w, vec2(0.001), vec2(0.999))), vec2(0.001), vec2(0.999));
    vec3 colA = texture2D(uTexA, pa).rgb;
    if (uFlyOn > 0.5) {
      vec4 fl = texture2D(uFly, pa);
      float vacate = smoothstep(0.0, 0.04, t - pa.x * 0.05);
      colA = mix(colA, fl.rgb, fl.a * vacate);
    }
    col = mix(colA, skyCol, inSky);
  } else {
    col = skyCol;
  }

  // Subtle cobalt glow cradling the solo petal once it enters the deep blue night sky
  if (t > 0.52) {
    vec2 dHero = (uv - uHeroCur.xy) * vec2(asp, 1.0);
    col += vec3(0.07, 0.16, 0.36) * exp(-dot(dHero, dHero) / 0.15) * smoothstep(0.52, 0.68, t) * (1.0 - smoothstep(0.86, 0.98, t));
  }

  // ---- Beat 5 backdrop: Starry Village painted & illuminated 360° outward FROM the hero's star!
  if (t > 0.76) {
    vec2 pb = clamp(coverUv(uCoverB, uv), vec2(0.001), vec2(0.999));
    vec3 colB = uKindB > 0.5 ? texture2D(uTexB, uv).rgb : anim(uTexB, pb, 1.0);
    vec2 ds = (uv - uStarInfo.xy) * vec2(asp, 1.0);
    float dist = length(ds);
    float rotA = dist * 2.4 - t * 3.4;
    vec2 rds = mat2(cos(rotA), -sin(rotA), sin(rotA), cos(rotA)) * ds;
    float swirl = snoise(rds * 3.8 + vec2(1.7, -t * 1.2)) * 0.09
                + snoise(rds * 8.2 - vec2(t * 1.8, 2.3)) * 0.04;
    float p5 = smoothstep(0.77, 0.988, t);
    float radius = p5 * 1.84;
    float dEff = dist + swirl;
    float paintMask = smoothstep(radius + 0.16, radius - 0.20, dEff);
    float starLead = smoothstep(radius + 0.36, radius - 0.04, dEff) * smoothstep(0.58, 0.90, lum(colB));
    float mask = max(paintMask, starLead * 0.85);
    mask = mix(mask, 1.0, smoothstep(0.96, 1.0, t));

    col = mix(col, colB, mask);

    float rim = exp(-pow((dEff - radius) / 0.075, 2.0)) * smoothstep(0.77, 0.83, t) * (1.0 - smoothstep(0.93, 1.0, t));
    float stroke = 0.55 + 0.45 * snoise(rds * 13.0 - vec2(t * 4.0, 0.0));
    col += mix(vec3(0.28, 0.58, 0.96), vec3(1.0, 0.88, 0.52), stroke) * rim * 0.48;
  }

  // ---- Beat 1-3: Flock of 73 SMALL real painted petals flying out of Almond Blossom with the hero,
  //                then softly blurring out (real GPU mipmap DOF bokeh!) & fading in Beat 3
  float compFade = uStarInfo.w;
  if (uFlyOn > 0.5 && uCrowN > 0.5 && compFade > 0.005) {
    float blurLod = uCam.w;
    // As petals fly into twilight/night sky, tint them gently with warm dusk -> cool starlight
    float duskMix = smoothstep(1.3, 2.35, uCam.x);
    vec3 petTint = mix(vec3(1.0), vec3(0.94, 0.92, 1.06), duskMix);
    for (int i = 0; i < 92; i++) {
      if (float(i) >= uCrowN) break;
      vec4 p4 = uCrowPos[i];
      vec4 c = uCrows[i];
      vec2 d = (uv - p4.xy) * vec2(asp, 1.0);
      float sc = p4.z;
      float rad = max(c.z * uCrowAsp, c.w) * sc * (1.2 + 0.28 * blurLod);
      if (abs(d.x) > rad || abs(d.y) > rad) continue;
      float ca = cos(p4.w), sa = sin(p4.w);
      vec2 dr = mat2(ca, sa, -sa, ca) * d;
      vec2 duv = vec2(dr.x / (uCrowAsp * sc), dr.y / sc);
      float lim = 1.0 + 0.22 * blurLod;
      if (abs(duv.x) > c.z * lim || abs(duv.y) > c.w * lim) continue;
      float ell = smoothstep(1.05, 0.65, length(duv / (c.zw * lim)));
      float rawA = textureLod(uFly, c.xy + clamp(duv, -c.zw, c.zw), blurLod).a;
      float a = smoothstep(0.14, 0.72, rawA) * ell * compFade;
      if (a > 0.015) {
        vec3 pc = textureLod(uTexA, c.xy + clamp(duv, -c.zw, c.zw), blurLod).rgb * petTint;
        col = mix(col, pc, a * (0.95 - 0.25 * min(1.0, blurLod * 0.35)));
      }
    }
  }

  // ---- Beat 4: Silky 36-segment continuous golden-blue stardust ribbon trailing behind the looping small petal
  float trailN = uStarInfo.z;
  if (trailN > 1.5) {
    float trailGlow = 0.0;
    vec2 aPt = uHeroCur.xy * vec2(asp, 1.0);
    for (int i = 0; i < 36; i++) {
      if (float(i) >= trailN) break;
      vec4 tp = uCrowPos[i];
      vec2 bPt = tp.xy * vec2(asp, 1.0);
      vec2 ab = bPt - aPt;
      float ab2 = dot(ab, ab);
      float h = ab2 > 1e-7 ? clamp(dot(p - aPt, ab) / ab2, 0.0, 1.0) : 0.0;
      vec2 dp = p - (aPt + ab * h);
      float d2 = dot(dp, dp);
      float r2 = tp.w * tp.w;
      if (d2 < r2 * 10.0) {
        trailGlow = max(trailGlow, exp(-d2 / r2) * tp.z);
      }
      aPt = bPt;
    }
    float sparkle = 0.78 + 0.22 * snoise(p * 26.0 - vec2(t * 8.0, 0.0));
    col += mix(vec3(0.42, 0.72, 1.0), vec3(1.0, 0.91, 0.62), clamp(trailGlow * 1.15, 0.0, 1.0)) * trailGlow * sparkle * 0.72;
  }

  // ---- SMALL HERO PETAL: flies inside the flock out of the painting -> zoomed into sharp focus ->
  //                        swoops 1 loop on the blue sky -> ignites into star & paints Starry Village!
  if (uFlyOn > 0.5 && uHeroFx.w > 0.005) {
    vec2 hd = (uv - uHeroCur.xy) * vec2(asp, 1.0);
    float hsc = uHeroCur.z;
    float starMorph = uHeroFx.y;
    float glowAmt = uHeroFx.z;
    float hAlpha = uHeroFx.w;
    float hDist = length(hd);

    if (glowAmt > 0.005 && hDist < 0.34) {
      float halo = exp(-hDist * hDist / (0.0020 + 0.0068 * starMorph));
      float core = exp(-hDist * hDist / (0.00016 + 0.00046 * starMorph));
      float aR = uHeroCur.w * 0.35 + t * 2.2;
      vec2 sr = mat2(cos(aR), sin(aR), -sin(aR), cos(aR)) * hd;
      float rays = (exp(-abs(sr.x) * 85.0 - abs(sr.y) * 11.0) + exp(-abs(sr.y) * 85.0 - abs(sr.x) * 11.0)) * starMorph;
      col += vec3(1.0, 0.92, 0.66) * (halo * 0.68 + core * (0.9 + 0.75 * starMorph) + rays * 0.85) * glowAmt * hAlpha;
    }

    float hRad = max(uHeroSrc.z * uCrowAsp, uHeroSrc.w) * hsc * 1.3;
    if (hDist < hRad && starMorph < 0.98) {
      float ch = cos(uHeroCur.w), sh = sin(uHeroCur.w);
      vec2 hr = mat2(ch, sh, -sh, ch) * hd;
      hr.x /= max(0.46, uHeroFx.x);
      vec2 huv = vec2(hr.x / (uCrowAsp * hsc), hr.y / hsc);
      if (abs(huv.x) <= uHeroSrc.z && abs(huv.y) <= uHeroSrc.w) {
        float ell = smoothstep(1.04, 0.68, length(huv / uHeroSrc.zw));
        float paH = smoothstep(0.16, 0.74, textureLod(uFly, uHeroSrc.xy + huv, 0.0).a) * ell;
        if (paH > 0.02) {
          vec3 pCol = textureLod(uTexA, uHeroSrc.xy + huv, 0.0).rgb;
          pCol = mix(pCol, vec3(1.0, 0.97, 0.82) * 1.32, starMorph * 0.90);
          float vis = paH * (1.0 - smoothstep(0.45, 0.96, starMorph)) * hAlpha;
          col = mix(col, pCol, vis);
          col += vec3(1.0, 0.93, 0.70) * paH * glowAmt * 0.30 * hAlpha;
        }
      }
    }
  }

  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 9: Living finale ("starry village") behind the epilogue
  9: /* glsl */ `${commonHeader}${noise}${hashes}${finaleAnimChunk}
void main(){
  vec2 uv = stirUv(vUv, uRes.x / uRes.y);
  vec3 col = uKindA > 0.5 ? texture2D(uTexA, uv).rgb : anim(uTexA, coverUv(uCoverA, uv), 1.0);
  gl_FragColor = vec4(col * uDim, 1.0);
}`,

  // 10: Continuous Sky Pan + Swirling Sky Morph (Rhône -> The Starry Night)
  10: /* glsl */ `${commonHeader}${noise}
float lum(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }

vec2 swirlField(vec2 uv, float asp){
  vec2 a = vec2(asp, 1.0);
  vec2 v = vec2(0.0);
  // vortices aligned with The Starry Night's actual sky currents
  vec2 d1 = (uv - vec2(0.47, 0.64)) * a;
  v += vec2(-d1.y, d1.x) * exp(-dot(d1, d1) / 0.085) * 1.35;
  vec2 d2 = (uv - vec2(0.71, 0.50)) * a;
  v += vec2(d2.y, -d2.x) * exp(-dot(d2, d2) / 0.048) * 1.15;
  vec2 d3 = (uv - vec2(0.24, 0.76)) * a;
  v += vec2(-d3.y, d3.x) * exp(-dot(d3, d3) / 0.055) * 0.85;
  vec2 d4 = (uv - vec2(0.90, 0.85)) * a;
  v += vec2(-d4.y, d4.x) * exp(-dot(d4, d4) / 0.032) * 0.75;
  // gentle S-wave wind + organic brushstroke curl
  vec2 p = uv * a;
  float n = snoise(p * 2.4 + vec2(0.0, -uT * 1.6));
  float n2 = snoise(p * 5.2 + vec2(3.7, -uT * 2.4));
  v += vec2(0.22 + 0.18 * sin(uv.y * 5.5 + uT * 2.5), 0.14 * cos(uv.x * 4.5)) * smoothstep(0.12, 0.75, uv.y);
  v += vec2(cos(n * 3.14159), sin(n * 3.14159)) * (0.28 + 0.12 * n2);
  return v / a;
}

void main(){
  float asp = uRes.x / uRes.y;
  vec2 uv = stirUv(vUv, asp);
  float t = clamp(uT, 0.0, 1.0);
  float bell = sin(3.14159265 * t);
  float env = bell * pow(max(bell, 0.0), 0.25);

  vec2 flow = swirlField(uv, asp);
  float flowMag = length(flow * vec2(asp, 1.0));

  // dampen displacement near viewport borders so outer edges never clamp/stretch
  float edgeFade = smoothstep(0.0, 0.07, uv.x) * smoothstep(1.0, 0.93, uv.x)
                 * smoothstep(0.0, 0.09, uv.y) * smoothstep(1.0, 0.93, uv.y);

  // optical-flow matched displacement: A winds into the vortex, B unwinds out of the exact same vortex
  vec2 offA = flow * (0.145 * pow(t, 0.85) * env * edgeFade);
  vec2 offB = flow * (0.145 * pow(1.0 - t, 0.85) * env * edgeFade);
  vec2 pA = clamp(coverUv(uCoverA, uv - offA), vec2(0.001), vec2(0.999));
  vec2 pB = clamp(coverUv(uCoverB, uv + offB), vec2(0.001), vec2(0.999));

  // subtle impasto directional streak along the vortex tangent at peak motion (zero at t=0 and t=1)
  vec2 dir = flow * (0.011 * env * edgeFade);
  vec3 cA = mix(texture2D(uTexA, pA).rgb,
                0.5 * (texture2D(uTexA, clamp(pA - dir, 0.001, 0.999)).rgb + texture2D(uTexA, clamp(pA + dir, 0.001, 0.999)).rgb),
                0.55 * env);
  vec3 cB = mix(texture2D(uTexB, pB).rgb,
                0.5 * (texture2D(uTexB, clamp(pB - dir, 0.001, 0.999)).rgb + texture2D(uTexB, clamp(pB + dir, 0.001, 0.999)).rgb),
                0.55 * env);

  // sky-first swirling wave reveal: guaranteed m=0 at t=0 and m=1 at t=1 everywhere with zero pop
  vec2 p = uv * vec2(asp, 1.0);
  float streak = snoise(p * 3.2 - flow * 1.4 + vec2(0.0, t * 1.8));
  float skyLead = (1.0 - uv.y) * 0.22
                + (0.14 - clamp(flowMag * 0.08, 0.0, 0.14))
                + (streak * 0.5 + 0.5) * 0.14; // strictly in [0.0, 0.50]
  float prog = mix(-0.22, 0.72, smoothstep(0.0, 1.0, t));
  float m = smoothstep(skyLead - 0.22, skyLead + 0.22, prog);

  vec3 col = mix(cA, cB, m);

  // stars from Rhône bloom into swirling golden-cerulean halos as they meet The Starry Night's sky
  vec3 haloA = textureLod(uTexA, pA, 3.5).rgb;
  vec3 haloB = textureLod(uTexB, pB, 3.5).rgb;
  vec3 starGlow = max(mix(haloA, haloB, m) - 0.42, 0.0);
  float skyZone = smoothstep(0.18, 0.72, uv.y);
  col += starGlow * vec3(1.15, 0.95, 0.58) * (0.42 * env * skyZone);

  // delicate luminous paint ribbon riding along the morph crest
  float crest = exp(-pow((m - 0.5) / 0.22, 2.0)) * env;
  float ribbon = smoothstep(0.1, 0.85, flowMag) * (0.5 + 0.5 * streak);
  col += mix(vec3(0.24, 0.52, 0.88), vec3(0.98, 0.84, 0.42), smoothstep(0.35, 0.8, uv.y + streak * 0.2)) * crest * ribbon * 0.22;

  gl_FragColor = vec4(col * uDim, 1.0);
}`,
};
