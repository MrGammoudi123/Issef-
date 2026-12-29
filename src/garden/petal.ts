/**
 * Parametric rose petal. u ∈ [-1,1] runs across the petal, v ∈ [0,1] from base to tip.
 * The GLSL below and the TypeScript `petalPoint` are the same function, so letters drawn
 * on the GPU and letters lifted off on the CPU agree exactly.
 *
 * A = (azimuth, layer t: 0 centre → 1 outer, half angular width, scale)
 * B = (radius, height, edge curl, seed)
 */
export type Vec4 = [number, number, number, number];
export interface PetalParams {
  a: Vec4;
  b: Vec4;
}

export const PETAL_GLSL = /* glsl */ `
vec3 petalPoint(float u, float v, vec4 A, vec4 B, float bloom, float spread) {
  float t = A.y;
  float au = abs(u);
  float vv = v * (1.0 - 0.17*au*au*au - 0.04*exp(-u*u*30.0));
  float open = clamp(bloom*1.3 - (1.0-t)*0.3, 0.0, 1.0);
  open = open * smoothstep(0.04, 0.95, t) + spread*(1.0 - t*0.55)*0.6;
  float R = B.x * mix(0.62, 1.0, clamp(bloom + spread*0.3, 0.0, 1.0));
  float H = B.y;
  float base = -0.13*t;
  vec2 P0 = vec2(0.025, base);
  vec2 P1 = vec2(R*mix(0.75, 1.12, t), base - 0.015);
  vec2 P2 = vec2(R*(1.06 + open*0.02), H*0.55 - open*t*0.2);
  vec2 P3 = vec2(R*mix(mix(0.5, 0.44, t), mix(0.82, 1.34, t), open), H - open*t*t*0.34);
  float w = 1.0 - vv;
  vec2 q = w*w*w*P0 + 3.0*w*w*vv*P1 + 3.0*w*vv*vv*P2 + vv*vv*vv*P3;
  float r = q.x;
  float y = q.y;
  float c = smoothstep(0.66, 1.0, vv); c *= c;
  float curl = B.z * clamp(open + 0.15*t, 0.0, 1.0);
  r += curl*0.27*c*(1.0 - 0.45*u*u);
  y -= curl*0.2*c*(1.0 - 0.35*u*u);
  float halfA = A.z * (0.3 + 0.7*sin(min(vv*1.3, 1.0)*1.5707963)) * (1.0 - 0.08*open);
  float th = A.x + u*halfA + 0.16*(vv - 0.5)*(1.0 - t);
  r *= 1.0 + 0.085*u*u*u*u*vv*open;
  r += u*0.026*(0.35 + t)*vv;
  float c2 = c * (0.4 + t);
  r += 0.016*sin(u*7.0 + B.w*20.0)*c2;
  y += 0.028*sin(u*4.2 + B.w*6.283)*vv*vv*vv*t + 0.012*sin(u*11.0 + B.w*40.0)*c2 - 0.05*au*au*c*t;
  vec3 p = vec3(cos(th)*r, y, sin(th)*r);
  float flat_ = open*t*t*0.42;
  if (flat_ > 0.0) {
    float x = u*halfA*r*0.95;
    float rr = r*(1.0 - 0.05*u*u);
    vec3 q2 = vec3(cos(A.x)*rr - sin(A.x)*x, y, sin(A.x)*rr + cos(A.x)*x);
    p = mix(p, q2, flat_);
  }
  return p * A.w;
}
`;

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function petalPoint(u: number, v: number, p: PetalParams, bloom: number, spread = 0): [number, number, number] {
  const [a0, t, aw, scale] = p.a;
  const [bR, H, bCurl, seed] = p.b;
  const au = Math.abs(u);
  const vv = v * (1 - 0.17 * au * au * au - 0.04 * Math.exp(-u * u * 30));
  let open = clamp(bloom * 1.3 - (1 - t) * 0.3, 0, 1);
  open = open * smooth(0.04, 0.95, t) + spread * (1 - t * 0.55) * 0.6;
  const R = bR * mix(0.62, 1, clamp(bloom + spread * 0.3, 0, 1));
  const base = -0.13 * t;
  const w = 1 - vv;
  const k0 = w * w * w,
    k1 = 3 * w * w * vv,
    k2 = 3 * w * vv * vv,
    k3 = vv * vv * vv;
  let r =
    k0 * 0.025 +
    k1 * R * mix(0.75, 1.12, t) +
    k2 * R * (1.06 + open * 0.02) +
    k3 * R * mix(mix(0.5, 0.44, t), mix(0.82, 1.34, t), open);
  let y = k0 * base + k1 * (base - 0.015) + k2 * (H * 0.55 - open * t * 0.2) + k3 * (H - open * t * t * 0.34);
  let c = smooth(0.66, 1, vv);
  c *= c;
  const curl = bCurl * clamp(open + 0.15 * t, 0, 1);
  r += curl * 0.27 * c * (1 - 0.45 * u * u);
  y -= curl * 0.2 * c * (1 - 0.35 * u * u);
  const halfA = aw * (0.3 + 0.7 * Math.sin(Math.min(vv * 1.3, 1) * 1.5707963)) * (1 - 0.08 * open);
  const th = a0 + u * halfA + 0.16 * (vv - 0.5) * (1 - t);
  r *= 1 + 0.085 * u * u * u * u * vv * open;
  r += u * 0.026 * (0.35 + t) * vv;
  const c2 = c * (0.4 + t);
  r += 0.016 * Math.sin(u * 7 + seed * 20) * c2;
  y +=
    0.028 * Math.sin(u * 4.2 + seed * 6.283) * vv * vv * vv * t +
    0.012 * Math.sin(u * 11 + seed * 40) * c2 -
    0.05 * au * au * c * t;
  let x = Math.cos(th) * r;
  let z = Math.sin(th) * r;
  const flat = open * t * t * 0.42;
  if (flat > 0) {
    const xx = u * halfA * r * 0.95;
    const rr = r * (1 - 0.05 * u * u);
    x = mix(x, Math.cos(a0) * rr - Math.sin(a0) * xx, flat);
    z = mix(z, Math.sin(a0) * rr + Math.cos(a0) * xx, flat);
  }
  return [x * scale, y * scale, z * scale];
}

/** Deterministic PRNG (mulberry32) so every visit grows the same garden. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rosePetals(seed: number, count = 30): PetalParams[] {
  const r = rng(seed);
  const spin = r() * Math.PI * 2;
  const curlBias = 0.75 + r() * 0.5;
  const out: PetalParams[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const jitter = r() - 0.5;
    const az = spin + i * 2.39996323 + jitter * 0.28;
    const halfW = mix(2.55, 0.84, Math.pow(t, 0.55)) * (0.93 + r() * 0.14);
    const radius = mix(0.07, 0.86, Math.pow(t, 0.92)) * (0.95 + r() * 0.1);
    const height = mix(0.74, 0.66, t) + (t < 0.3 ? (r() - 0.3) * 0.09 : (r() - 0.5) * 0.11);
    const curl = t * t * curlBias * (0.55 + r() * 0.75);
    out.push({ a: [az, t, halfW, 0.97 + r() * 0.06], b: [radius, height, curl, r()] });
  }
  return out;
}
