/**
 * Large shapes made of tiny letters ("Raja", the date), and shells of whole words
 * that briefly bloom around a rose.
 */
import * as THREE from "three";
import { FONT_FAMILY, type GlyphAtlas } from "./atlas";
import { GLYPH_FRAG } from "../shaders/garden";
import { COLS } from "./atlas";
import { quadGeometry, type Uniforms } from "../garden/rose";
import { rng } from "../garden/petal";

const VERT = /* glsl */ `
attribute vec3 aTarget, aStart, aT;
attribute vec3 aData; // cell, rand, size
uniform float uTime, uForm, uCollapse, uSize, uFade, uRows, uMotion, uAspect, uPointerStr;
uniform vec2 uPointer;
uniform vec3 uSeed, uColorA, uColorB;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha, vSoft;
void main() {
  float rnd = aData.y;
  float k = clamp((uForm * 1.55 - rnd * 0.55) / 1.0, 0.0, 1.0);
  float e = k * k * (3.0 - 2.0 * k);
  float tt = uTime * 0.16 * uMotion;
  vec3 s = aStart;
  float a = tt * (0.6 + rnd) + (1.0 - e) * 2.6 * uMotion;
  s.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * s.xz;
  vec3 pos = mix(s, aTarget, e);
  pos += vec3(sin(uTime * 0.9 + rnd * 40.0), cos(uTime * 0.7 + rnd * 23.0), sin(uTime * 0.5 + rnd * 61.0)) * 0.016 * uMotion;
  float c = clamp(uCollapse * 1.5 - rnd * 0.5, 0.0, 1.0);
  c = c * c * (3.0 - 2.0 * c);
  if (c > 0.0) {
    vec3 rel = pos - uSeed;
    float sw = c * 7.0 * uMotion;
    rel.xz = mat2(cos(sw), sin(sw), -sin(sw), cos(sw)) * rel.xz;
    pos = uSeed + rel * (1.0 - c);
    pos.x += sin(c * 3.14159) * sin(rnd * 9.0) * 0.6;
  }
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vec3 T = vec3(1.0, 0.0, 0.0);
  if (dot(aT, aT) > 0.5) {
    T = normalize(normalMatrix * aT);
    if (T.x < 0.0) T = -T;
  }
  vec3 B = vec3(-T.y, T.x, 0.0);
  vec4 clip = projectionMatrix * mv;
  vec2 pd = (clip.xy / max(clip.w, 0.001) - uPointer) * vec2(uAspect, 1.0);
  mv.xy += normalize(pd + 1e-4) * exp(-dot(pd, pd) * 30.0) * uPointerStr * uMotion * 0.35;
  mv.xyz += (T * position.x + B * position.y) * uSize * aData.z;
  gl_Position = projectionMatrix * mv;
  float cc = mod(aData.x, ${COLS}.0);
  float rr = floor(aData.x / ${COLS}.0 + 0.001);
  vUv = vec2((cc + 0.5 + position.x) / ${COLS}.0, (rr + 0.5 - position.y) / uRows);
  float twinkle = 0.82 + 0.18 * sin(uTime * 1.7 + rnd * 90.0);
  vColor = mix(uColorA, uColorB, fract(rnd * 7.31)) * twinkle;
  vAlpha = uFade * mix(0.35, 1.0, e) * (1.0 - smoothstep(0.82, 1.0, c)) * smoothstep(0.0, 0.08, uForm + 0.001);
  vSoft = 0.0;
}
`;

export class WordCloud {
  mesh: THREE.Mesh;
  uniforms: Uniforms;
  form = 0;
  formTarget = 0;
  formSpeed = 0.25;
  collapse = 0;
  collapseTarget = 0;

  constructor(shared: Uniforms, geo: THREE.InstancedBufferGeometry, colorA: string, colorB: string, size: number) {
    this.uniforms = {
      ...shared,
      uForm: { value: 0 },
      uCollapse: { value: 0 },
      uFade: { value: 1 },
      uSize: { value: size },
      uSeed: { value: new THREE.Vector3() },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
    };
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GLYPH_FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  update(dt: number) {
    const toward = (v: number, t: number, s: number) => (v < t ? Math.min(t, v + s * dt) : Math.max(t, v - s * dt));
    this.form = toward(this.form, this.formTarget, this.formSpeed);
    this.collapse = toward(this.collapse, this.collapseTarget, 0.27);
    this.uniforms.uForm.value = this.form;
    this.uniforms.uCollapse.value = this.collapse;
    this.mesh.visible = this.form > 0.001 && this.collapse < 0.999;
  }

  reset(form = 0, collapse = 0) {
    this.form = this.formTarget = form;
    this.collapse = this.collapseTarget = collapse;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

function build(targets: THREE.Vector3[], starts: THREE.Vector3[], tangents: THREE.Vector3[], data: number[]) {
  const geo = quadGeometry();
  const f = (v: THREE.Vector3[]) => new THREE.InstancedBufferAttribute(new Float32Array(v.flatMap((p) => [p.x, p.y, p.z])), 3);
  geo.setAttribute("aTarget", f(targets));
  geo.setAttribute("aStart", f(starts));
  geo.setAttribute("aT", f(tangents));
  geo.setAttribute("aData", new THREE.InstancedBufferAttribute(new Float32Array(data), 3));
  geo.instanceCount = targets.length;
  return geo;
}

/** Samples the filled shape of `word` and places one small letter at every sample. */
export function shapeGeometry(atlas: GlyphAtlas, word: string, fill: string, width: number, center: THREE.Vector3, spacing: number, seed: number) {
  const r = rng(seed);
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  const font = `italic 600 200px "${FONT_FAMILY}", Georgia, serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(word).width) + 40;
  cv.width = w;
  cv.height = 290;
  ctx.font = font;
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(word, 20, 210);
  const img = ctx.getImageData(0, 0, w, 290).data;
  const scale = width / (w - 40);
  const chars = Array.from(fill.replace(/\s+/g, ""));
  const t: THREE.Vector3[] = [],
    s: THREE.Vector3[] = [],
    tg: THREE.Vector3[] = [],
    data: number[] = [];
  let i = 0;
  for (let y = 0; y < 290; y += spacing)
    for (let x = 0; x < w; x += spacing * 0.82) {
      const px = Math.round(x + (r() - 0.5) * spacing * 0.5),
        py = Math.round(y + (r() - 0.5) * spacing * 0.4);
      if (px < 0 || py < 0 || px >= w || py >= 290 || img[(py * w + px) * 4 + 3] < 140) continue;
      t.push(new THREE.Vector3((px - w / 2) * scale, (140 - py) * scale, (r() - 0.5) * 0.16).add(center));
      const th = r() * Math.PI * 2,
        rad = 2 + r() * 6;
      s.push(new THREE.Vector3(Math.cos(th) * rad, (r() - 0.5) * 6, Math.sin(th) * rad * 0.6).add(center));
      tg.push(new THREE.Vector3());
      data.push(atlas.index(chars[i++ % chars.length]), r(), 0.8 + r() * 0.45);
    }
  return build(t, s, tg, data);
}

/** Whole, readable words floating on a shell around a flower. */
export function wordShellGeometry(atlas: GlyphAtlas, text: string, center: THREE.Vector3, size: number, count: number, seed: number) {
  const r = rng(seed);
  const words = text.split(/\s+/).filter((w) => w.length > 1);
  const t: THREE.Vector3[] = [],
    s: THREE.Vector3[] = [],
    tg: THREE.Vector3[] = [],
    data: number[] = [];
  for (let k = 0; k < count; k++) {
    const word = words[k % words.length];
    const y = 1 - (2 * (k + 0.5)) / count;
    const rad = Math.sqrt(1 - y * y);
    const th = k * 2.39996;
    const R = 1.7 + r() * 1.1;
    const at = new THREE.Vector3(Math.cos(th) * rad * R * 1.05, y * R * 1.25, Math.sin(th) * rad * R * 0.7).add(center);
    const tangent = new THREE.Vector3(1, (r() - 0.5) * 0.3, 0).normalize();
    let off = -word.length * size * 0.17;
    for (const ch of word) {
      const adv = Math.max(0.2, atlas.advance(ch)) * size;
      t.push(at.clone().addScaledVector(tangent, off + adv / 2));
      s.push(new THREE.Vector3((r() - 0.5) * 0.4, r() * 0.4, (r() - 0.5) * 0.4).add(center));
      tg.push(tangent);
      data.push(atlas.index(ch), (k * 0.137) % 1, 1);
      off += adv;
    }
  }
  return build(t, s, tg, data);
}
