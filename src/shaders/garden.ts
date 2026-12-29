import { PETAL_GLSL } from "../garden/petal";
import { COLS } from "../typography/atlas";

const GLYPH_COMMON = /* glsl */ `
uniform float uTime, uAspect, uPointerStr, uFocus, uMotion, uRows;
uniform vec2 uPointer;
uniform vec3 uWave;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha, vSoft;
const vec3 LIGHT = vec3(-0.394, 0.69, 0.607);
const vec3 GOLD = vec3(0.914, 0.749, 0.514);

vec2 atlasUv(float cell, vec2 corner) {
  float c = mod(cell, ${COLS}.0);
  float r = floor(cell / ${COLS}.0 + 0.001);
  return vec2((c + 0.5 + corner.x) / ${COLS}.0, (r + 0.5 - corner.y) / uRows);
}
// pointer "breeze" and tap wave, applied in view space
float stir(inout vec4 mv) {
  vec4 clip = projectionMatrix * mv;
  vec2 d = (clip.xy / max(clip.w, 0.001) - uPointer) * vec2(uAspect, 1.0);
  float f = exp(-dot(d, d) * 38.0) * uPointerStr * uMotion;
  mv.xy += normalize(d + 1e-4) * f * 0.085;
  mv.z += f * 0.1;
  float ring = length((clip.xy / max(clip.w, 0.001) - uWave.xy) * vec2(uAspect, 1.0)) - uWave.z * 1.1;
  float w = exp(-ring * ring * 70.0) * exp(-uWave.z * 1.5) * uMotion;
  mv.z += w * 0.16;
  return f * 0.35 + w * 0.8;
}
void depthLook(vec4 mv) {
  float dist = -mv.z;
  vAlpha *= exp(-max(dist - uFocus - 1.2, 0.0) * 0.085);
  vSoft = clamp((abs(dist - uFocus) - 1.3) * 0.11, 0.0, 0.45);
}
`;

export const GLYPH_FRAG = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha, vSoft;
void main() {
  float s = texture2D(uAtlas, vUv).r;
  float fw = fwidth(s);
  float w = fw * 0.75 + vSoft * 0.2 + 0.001;
  float th = 0.75 - clamp(fw * 0.35, 0.0, 0.13);
  float a = smoothstep(th - w, th + w, s) * vAlpha;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

export const PETAL_GLYPH_VERT = /* glsl */ `
${PETAL_GLSL}
${GLYPH_COMMON}
attribute vec2 aUV;
attribute vec4 aA, aB, aSeed;
attribute vec3 aStart;
attribute float aCell;
uniform float uBloom, uSpread, uAssemble, uSize, uFade, uWarm, uPulse, uUnfinished, uDrift, uDim, uPix;
uniform vec4 uPerch;
uniform vec3 uDeep, uMid, uLight, uEdge;

void main() {
  float u = aUV.x, v = aUV.y, rnd = aSeed.x, edge = aSeed.w;
  vec3 p = petalPoint(u, v, aA, aB, uBloom, uSpread);
  vec3 du = petalPoint(u + 0.012, v, aA, aB, uBloom, uSpread) - p;
  vec3 dv = petalPoint(u, v + 0.012, aA, aB, uBloom, uSpread) - p;
  vec3 n = normalize(cross(du, dv));

  float d = aA.y * 0.55 + v * 0.3 + rnd * 0.2;
  float k = clamp((uAssemble * 1.5 - d) / 0.45, 0.0, 1.0);
  float e = k * k * (3.0 - 2.0 * k);
  if (rnd < uUnfinished) e *= 0.0;

  vec3 pos = p;
  if (e < 1.0) {
    float tt = uTime * 0.11 * uMotion;
    vec3 start = aStart + vec3(sin(tt * 2.0 + rnd * 31.0), cos(tt * 1.6 + rnd * 17.0), sin(tt + rnd * 53.0)) * 0.22;
    if (rnd < uUnfinished) start = p * 1.25 + normalize(p + vec3(0.0, 0.4, 0.0)) * (0.2 + 1.1 * fract(rnd * 37.0)) +
      vec3(sin(uTime * 0.31 + rnd * 90.0), sin(uTime * 0.23 + rnd * 70.0), cos(uTime * 0.27 + rnd * 50.0)) * 0.16 * uMotion;
    pos = mix(start, p, e);
    float sw = (1.0 - e) * (1.0 - e) * 3.2 * uMotion;
    float cs = cos(sw), sn = sin(sw);
    pos.xz = mat2(cs, sn, -sn, cs) * pos.xz;
    pos.y += sin(e * 3.14159) * 0.28;
  }
  pos *= 1.0 + 0.008 * sin(uTime * 0.75 + aB.w * 6.0 + v * 2.0) * uMotion;
  pos.y -= uPerch.w * exp(-dot(p - uPerch.xyz, p - uPerch.xyz) * 9.0) * 0.1;
  // a few letters wander away, linger, and come home
  if (rnd > 0.93 && uDrift > 0.0) {
    float f = fract(rnd * 191.0);
    pos += (normalize(p + vec3(0.0, 0.3, 0.0)) * (0.5 + 1.9 * f) +
      vec3(sin(uTime * 0.3 + f * 40.0), cos(uTime * 0.24 + f * 30.0), 0.0) * 0.25) * uDrift * e;
  }

  float scale = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vec3 nv = normalize(normalMatrix * n);
  vec3 T = normalize(normalMatrix * du);
  vec3 B = normalize(normalMatrix * dv);
  vec3 V = normalize(-mv.xyz);
  float inner = 0.0;
  if (dot(nv, V) < 0.0) { nv = -nv; inner = 1.0; }
  if (dot(cross(T, B), nv) < 0.0) T = -T;
  B = normalize(B - T * dot(T, B));
  float glow = stir(mv);

  float flatness = e * e;
  T = normalize(mix(vec3(1.0, 0.0, 0.0), T, flatness));
  B = normalize(mix(vec3(0.0, 1.0, 0.0), B, flatness));
  float size = uSize * aSeed.y * scale * (rnd < uUnfinished ? 1.15 : 1.0);
  mv.xyz += nv * 0.014 * scale * e + (T * position.x + B * position.y) * size;
  gl_Position = projectionMatrix * mv;

  float height = smoothstep(0.0, 0.95, v * 0.72 + aA.y * 0.34);
  vec3 body = mix(uMid, uLight, smoothstep(0.35, 1.0, aSeed.z * 0.6 + v * 0.5));
  vec3 col = mix(uDeep * 1.7, body, height);
  float diff = dot(nv, LIGHT) * 0.5 + 0.5;
  col *= 0.42 + 0.82 * diff * diff + 0.1;
  float rim = pow(1.0 - abs(dot(nv, V)), 3.0);
  col += uEdge * rim * 0.32 * height;
  if (edge > 0.5) col = mix(col, uEdge, 0.58) * (0.9 + 0.35 * diff);
  col *= 1.0 - inner * 0.12;
  col = mix(mix(GOLD, uLight, rnd) * 0.9, col, smoothstep(0.55, 1.0, e));
  col += GOLD * (uWarm * (1.0 - v * 0.7) * (1.0 - aA.y * 0.6) * 0.8);
  col += GOLD * uPulse * smoothstep(0.3, 0.0, aA.y) * 0.9;
  col += GOLD * glow;
  vColor = col;
  vUv = atlasUv(aCell, position.xy);
  col *= 1.0 - uDim * 0.62;
  vColor = col;
  vAlpha = uFade * (1.0 - uDim * 0.45) * mix(0.3 + 0.5 * fract(rnd * 7.0), 0.96, e);
  if (rnd < uUnfinished) { vColor = mix(uLight, GOLD, fract(rnd * 13.0)); vAlpha = uFade * 0.75 * min(uAssemble * 2.0, 1.0); }
  // letters still waiting to attach must not crowd the lens in close-ups
  vAlpha *= mix(smoothstep(2.0, 7.5, -mv.z) * 0.85, 1.0, smoothstep(0.35, 0.95, e));
  // tiny rim letters would alias into dots: let the petal's own lip take over at a distance
  if (edge > 0.5) vAlpha *= mix(0.08, 0.85, smoothstep(7.0, 22.0, size * uPix / -mv.z));
  depthLook(mv);
}
`;

export const PETAL_SURF_VERT = /* glsl */ `
${PETAL_GLSL}
attribute vec2 aUV;
attribute vec4 aA, aB;
uniform float uBloom, uSpread, uAssemble, uTime, uMotion, uUnfinished, uAspect, uPointerStr;
uniform vec2 uPointer;
uniform vec4 uPerch;
varying vec2 vP;
varying vec3 vN, vV;
varying float vT, vAppear, vDist;
void main() {
  float u = aUV.x, v = aUV.y;
  vec3 p = petalPoint(u, v, aA, aB, uBloom, uSpread);
  vec3 du = petalPoint(u + 0.012, v, aA, aB, uBloom, uSpread) - p;
  vec3 dv = petalPoint(u, v + 0.012, aA, aB, uBloom, uSpread) - p;
  p *= 1.0 + 0.008 * sin(uTime * 0.75 + aB.w * 6.0 + v * 2.0) * uMotion;
  p.y -= uPerch.w * exp(-dot(p - uPerch.xyz, p - uPerch.xyz) * 9.0) * 0.1;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * mv;
  vec2 wd = (clip.xy / max(clip.w, 0.001) - uPointer) * vec2(uAspect, 1.0);
  float wf = exp(-dot(wd, wd) * 38.0) * uPointerStr * uMotion;
  mv.xy += normalize(wd + 1e-4) * wf * 0.085;
  mv.z += wf * 0.1;
  vN = normalize(normalMatrix * cross(du, dv));
  vV = -mv.xyz;
  vP = aUV;
  vT = aA.y;
  float d = aA.y * 0.55 + v * 0.3 + 0.12;
  vAppear = clamp((uAssemble * 1.5 - d - 0.22) / 0.4, 0.0, 1.0) * (1.0 - uUnfinished * v * 0.6);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

export const PETAL_SURF_FRAG = /* glsl */ `
uniform vec3 uDeep, uMid, uLight, uEdge;
uniform float uFade, uFocus, uWarm, uPulse, uDim, uGhost;
varying vec2 vP;
varying vec3 vN, vV;
varying float vT, vAppear, vDist;
const vec3 LIGHT = vec3(-0.394, 0.69, 0.607);
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + 1.0), f.x), f.y); }
void main() {
  if (vAppear * uFade <= ign(gl_FragCoord.xy) + 0.001) discard;
  float u = vP.x, v = vP.y;
  vec3 n = normalize(vN), V = normalize(vV);
  float inner = 0.0;
  if (dot(n, V) < 0.0) { n = -n; inner = 1.0; }
  // procedural normal map: branching veins and cell grain, bent in screen space
  float grain = vnoise(vec2(u * 11.0, v * 9.0) + vT * 17.0);
  float height_ = sin(u * 30.0 / (0.35 + v) + grain * 2.2) * 0.5 * smoothstep(0.05, 0.45, v) + vnoise(vec2(u * 38.0, v * 30.0)) * 0.45;
  n = normalize(n - vec3(dFdx(height_), dFdy(height_), 0.0) * 0.32);
  float ao = smoothstep(0.02, 1.0, v * 0.78 + vT * 0.3);
  ao *= 1.0 - 0.22 * smoothstep(0.55, 1.0, abs(u)) * (1.0 - v);
  float diff = dot(n, LIGHT) * 0.5 + 0.5;
  vec3 col = mix(uDeep * 0.22, mix(uDeep * 0.95, uMid * 0.62, smoothstep(0.55, 1.0, v)), ao);
  col *= 0.35 + 1.05 * diff * diff;
  // light passing through thin petals
  float back = max(dot(-n, vec3(0.3, -0.2, -0.93)), 0.0) + max(dot(n, vec3(0.8, 0.1, -0.55)), 0.0);
  col += uMid * back * 0.13 * ao;
  float fres = pow(1.0 - abs(dot(n, V)), 2.6);
  col += uMid * fres * 0.3 * ao;
  // velvet-satin: roughness varies across each petal
  float rough = vnoise(vec2(u * 3.0, v * 4.0) + vT * 9.0);
  col += mix(uLight, vec3(1.0, 0.92, 0.85), 0.5) * pow(max(dot(n, normalize(LIGHT + V)), 0.0), mix(34.0, 7.0, rough)) * mix(0.2, 0.07, rough) * ao;
  col *= 0.94 + 0.12 * grain;
  // luminous rim: this is what draws the silhouette of every petal
  float rim = max(smoothstep(0.93 - fwidth(v) * 1.5, 1.0, v), smoothstep(0.95, 1.0, abs(u)) * smoothstep(0.35, 0.9, v));
  col = mix(col, mix(uLight, uEdge, 0.55) * (0.42 + 0.42 * diff), rim * 0.52);
  col *= 1.0 - inner * 0.16;
  col += vec3(0.914, 0.749, 0.514) * (uWarm * (1.0 - v) * 0.45 + uPulse * smoothstep(0.3, 0.0, vT) * 0.35);
  col = mix(vec3(0.035, 0.024, 0.07), col, exp(-max(vDist - uFocus - 1.2, 0.0) * 0.08));
  col *= 1.0 - uDim * 0.62;
  float alpha = 1.0;
  if (uGhost > 0.0) {
    float edge = max(rim, fres);
    col = mix(col, vec3(0.62, 0.6, 0.74) + vec3(0.38) * edge + 0.1 * diff, uGhost);
    alpha = mix(1.0, 0.36 + 0.55 * edge, uGhost);
  }
  gl_FragColor = vec4(col, alpha);
}
`;

const BEZIER = /* glsl */ `
uniform vec3 uP0, uP1, uP2, uP3;
uniform float uGrow, uRadius;
vec3 bez(float s) { float w = 1.0 - s; return w*w*w*uP0 + 3.0*w*w*s*uP1 + 3.0*w*s*s*uP2 + s*s*s*uP3; }
void frame(float s, out vec3 c, out vec3 t, out vec3 a, out vec3 b) {
  c = bez(s);
  t = normalize(bez(min(s + 0.01, 1.0)) - bez(max(s - 0.01, 0.0)));
  a = normalize(cross(t, vec3(0.0, 0.0, 1.0)));
  b = cross(t, a);
}
`;

export const STEM_VERT = /* glsl */ `
${BEZIER}
attribute vec2 aS;
varying vec3 vN, vV;
varying float vS;
void main() {
  float s = max(aS.x, 1.0 - uGrow);
  vec3 c, t, a, b;
  frame(s, c, t, a, b);
  vec3 n = a * cos(aS.y) + b * sin(aS.y);
  float tip = smoothstep(0.0, 0.08, s - (1.0 - uGrow));
  float rad = uRadius * (s < 0.03 ? 1.8 - s * 26.0 : 1.0) * (uGrow < 0.99 ? 0.25 + 0.75 * tip : 1.0) * (1.0 - 0.45 * smoothstep(0.75, 1.0, s));
  if (uGrow <= 0.001) rad = 0.0;
  vec4 mv = modelViewMatrix * vec4(c + n * rad, 1.0);
  vN = normalize(normalMatrix * n);
  vV = -mv.xyz;
  vS = s;
  gl_Position = projectionMatrix * mv;
}
`;

export const STEM_FRAG = /* glsl */ `
uniform float uFade;
varying vec3 vN, vV;
varying float vS;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  if (uFade <= ign(gl_FragCoord.xy) + 0.001) discard;
  vec3 n = normalize(vN);
  float diff = dot(n, vec3(-0.394, 0.69, 0.607)) * 0.5 + 0.5;
  float rim = pow(1.0 - abs(dot(n, normalize(vV))), 2.0);
  vec3 col = mix(vec3(0.05, 0.085, 0.072), vec3(0.19, 0.25, 0.17), diff * diff) + vec3(0.42, 0.38, 0.22) * rim * 0.4;
  col *= 1.0 - 0.55 * smoothstep(0.55, 1.0, vS);
  gl_FragColor = vec4(col, 1.0);
}
`;

export const STEM_GLYPH_VERT = /* glsl */ `
${BEZIER}
${GLYPH_COMMON}
attribute vec3 aS; // s, angle, rand
attribute float aCell;
uniform float uSize, uFade;
void main() {
  vec3 c, t, a, b;
  frame(aS.x, c, t, a, b);
  vec3 n = a * cos(aS.y) + b * sin(aS.y);
  vec4 mv = modelViewMatrix * vec4(c + n * uRadius * 1.25, 1.0);
  vec3 nv = normalize(normalMatrix * n);
  vec3 T = normalize(normalMatrix * t); // letters read along the stem
  if (T.y < 0.0) T = -T;
  vec3 B = normalize(cross(normalize(-mv.xyz), T));
  float glow = stir(mv);
  float vis = smoothstep(0.0, 0.07, uGrow - (1.0 - aS.x));
  mv.xyz += (T * position.x + B * position.y) * uSize * (0.85 + 0.3 * aS.z);
  gl_Position = projectionMatrix * mv;
  float diff = max(dot(nv, LIGHT), 0.0);
  vColor = mix(vec3(0.3, 0.42, 0.28), vec3(0.82, 0.74, 0.47), aS.z * 0.6 + diff * 0.4) + GOLD * glow;
  vUv = atlasUv(aCell, position.xy);
  vAlpha = uFade * vis * (0.55 + 0.45 * diff) * (1.0 - 0.6 * smoothstep(0.6, 1.0, aS.x));
  depthLook(mv);
}
`;

/** Letters glued to static geometry: leaves, sepals, ribbon, golden thread. */
export const STATIC_GLYPH_VERT = /* glsl */ `
${GLYPH_COMMON}
attribute vec3 aPos, aT, aN;
attribute vec4 aData; // cell, size, tone, delay
uniform float uGrow, uFade, uSize;
uniform vec3 uColorA, uColorB;
void main() {
  float vis = smoothstep(0.0, 0.12, uGrow * 1.12 - aData.w);
  float scale = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
  vec3 nv = normalize(normalMatrix * aN);
  vec3 T = normalize(normalMatrix * aT);
  vec3 V = normalize(-mv.xyz);
  if (dot(nv, V) < 0.0) nv = -nv;
  vec3 B = normalize(cross(nv, T));
  if (B.y < -0.15) { B = -B; T = -T; }
  float glow = stir(mv);
  mv.y += (1.0 - vis) * 0.25;
  mv.xyz += nv * 0.012 * scale + (T * position.x + B * position.y) * uSize * aData.y * scale;
  gl_Position = projectionMatrix * mv;
  float diff = dot(nv, LIGHT) * 0.5 + 0.5;
  vColor = mix(uColorA, uColorB, aData.z) * (0.5 + 0.8 * diff) + GOLD * glow;
  vUv = atlasUv(aData.x, position.xy);
  vAlpha = uFade * vis;
  depthLook(mv);
}
`;

export const LEAF_VERT = /* glsl */ `
attribute vec2 aUV;
varying vec2 vP;
varying vec3 vN, vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  vP = aUV;
  gl_Position = projectionMatrix * mv;
}
`;

export const LEAF_FRAG = /* glsl */ `
uniform float uFade, uGrow;
uniform vec3 uColorA;
varying vec2 vP;
varying vec3 vN, vV;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  if (min(uFade, (uGrow - vP.x * 0.7) * 3.0) <= ign(gl_FragCoord.xy) + 0.001) discard;
  vec3 n = normalize(vN), V = normalize(vV);
  if (dot(n, V) < 0.0) n = -n;
  float diff = dot(n, vec3(-0.394, 0.69, 0.607)) * 0.5 + 0.5;
  float mid = 1.0 - smoothstep(0.0, 0.07, abs(vP.y));
  float rim = smoothstep(0.82, 1.0, abs(vP.y));
  vec3 col = uColorA * (0.22 + 0.75 * diff * diff) * (0.6 + 0.4 * vP.x);
  col += vec3(0.3, 0.29, 0.17) * (mid * 0.25 + rim * 0.2);
  gl_FragColor = vec4(col, 1.0);
}
`;
