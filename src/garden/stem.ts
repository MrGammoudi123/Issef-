/** Curved stem, leaves and sepals — all of them written with letters. */
import * as THREE from "three";
import type { GlyphAtlas } from "../typography/atlas";
import { rng } from "./petal";
import { LEAF_FRAG, LEAF_VERT, STATIC_GLYPH_VERT, STEM_FRAG, STEM_GLYPH_VERT, STEM_VERT } from "../shaders/garden";
import { glyphMaterial, quadGeometry, type Uniforms } from "./rose";
import type { RosePalette } from "../content/loveLetter";

export interface StaticGlyph {
  p: THREE.Vector3;
  t: THREE.Vector3;
  n: THREE.Vector3;
  cell: number;
  size: number;
  tone: number;
  delay: number;
}

export function staticGlyphMesh(glyphs: StaticGlyph[], uniforms: Uniforms) {
  const n = glyphs.length;
  const pos = new Float32Array(n * 3),
    t = new Float32Array(n * 3),
    nn = new Float32Array(n * 3),
    data = new Float32Array(n * 4);
  glyphs.forEach((g, i) => {
    g.p.toArray(pos, i * 3);
    g.t.toArray(t, i * 3);
    g.n.toArray(nn, i * 3);
    data.set([g.cell, g.size, g.tone, g.delay], i * 4);
  });
  const geo = quadGeometry();
  geo.setAttribute("aPos", new THREE.InstancedBufferAttribute(pos, 3));
  geo.setAttribute("aT", new THREE.InstancedBufferAttribute(t, 3));
  geo.setAttribute("aN", new THREE.InstancedBufferAttribute(nn, 3));
  geo.setAttribute("aData", new THREE.InstancedBufferAttribute(data, 4));
  geo.instanceCount = n;
  const mesh = new THREE.Mesh(geo, glyphMaterial(STATIC_GLYPH_VERT, uniforms));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

interface LeafShape {
  matrix: THREE.Matrix4;
  length: number;
  width: number;
  droop: number;
  fold: number;
}

function leafPoint(x: number, y: number, s: LeafShape, out = new THREE.Vector3()) {
  const serr = 1 - 0.07 * ((x * 13) % 1);
  const w = Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.pow(x, 0.72))), 0.9) * s.width * serr;
  out.set(x * s.length, Math.abs(y) * w * s.fold - s.droop * x * x * s.length + 0.015 * Math.sin(x * 9 + y * 3), y * w);
  return out.applyMatrix4(s.matrix);
}

/** Merge several leaves into one surface mesh + one letter mesh. */
function buildLeaves(shapes: LeafShape[], atlas: GlyphAtlas, text: string, size: number, seed: number, surf: Uniforms, glyph: Uniforms) {
  const r = rng(seed);
  const NU = 26,
    NV = 8;
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  const glyphs: StaticGlyph[] = [];
  const chars = Array.from(text.replace(/\s+/g, ""));
  let c = 0;
  let base = 0;
  for (const s of shapes) {
    for (let j = 0; j <= NV; j++)
      for (let i = 0; i <= NU; i++) {
        const x = i / NU,
          y = (j / NV) * 2 - 1;
        leafPoint(x, y, s).toArray(pos, pos.length);
        uv.push(x, y);
      }
    for (let j = 0; j < NV; j++)
      for (let i = 0; i < NU; i++) {
        const k = base + j * (NU + 1) + i;
        idx.push(k, k + 1, k + NU + 2, k, k + NU + 2, k + NU + 1);
      }
    base += (NU + 1) * (NV + 1);

    const line = (at: (f: number) => [number, number], scale: number, tone: number) => {
      let len = 0;
      let prev = leafPoint(...at(0), s);
      for (let i = 1; i <= 10; i++) {
        const q = leafPoint(...at(i / 10), s);
        len += prev.distanceTo(q);
        prev = q;
      }
      const count = Math.floor(len / (size * scale * 0.46));
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count;
        const [x, y] = at(f);
        const p = leafPoint(x, y, s);
        const t = leafPoint(...at(Math.min(1, f + 0.03)), s).sub(leafPoint(...at(Math.max(0, f - 0.03)), s)).normalize();
        const across = leafPoint(x, y + 0.05, s).sub(leafPoint(x, y - 0.05, s));
        const along = leafPoint(x + 0.02, y, s).sub(leafPoint(x - 0.02, y, s));
        const n = across.cross(along).normalize();
        glyphs.push({ p, t, n, cell: atlas.index(chars[c++ % chars.length]), size: scale, tone: tone + r() * 0.2, delay: x * 0.8 });
      }
    };
    line((f) => [0.04 + 0.92 * f, 0], 0.95, 0.8);
    for (const side of [-1, 1]) {
      for (let v = 0; v < 4; v++) {
        const x0 = 0.12 + v * 0.18;
        line((f) => [x0 + 0.2 * f, side * (0.08 + 0.76 * f * (1 - 0.2 * f))], 0.72, 0.3);
      }
      line((f) => [0.05 + 0.93 * f, side * 0.96], 0.6, 0.55);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aUV", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const surface = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: LEAF_VERT, fragmentShader: LEAF_FRAG, uniforms: surf, side: THREE.DoubleSide }));
  surface.frustumCulled = false;
  const letters = staticGlyphMesh(glyphs, { ...glyph, uSize: { value: size } });
  return { surface, letters };
}

export class Stem {
  group = new THREE.Group(); // world space
  sepals = new THREE.Group(); // head space
  p0 = new THREE.Vector3();
  p1 = new THREE.Vector3();
  p2 = new THREE.Vector3();
  p3 = new THREE.Vector3();
  private uniforms: Uniforms;
  private sepalU: Uniforms;
  private leafU: Uniforms;
  private leaves: { node: THREE.Group; s: number; yaw: number }[] = [];
  private meshes: THREE.Mesh[] = [];

  constructor(atlas: GlyphAtlas, shared: Uniforms, seed: number, text: string, density: number, palette: RosePalette) {
    const r = rng(seed * 31);
    this.uniforms = {
      ...shared,
      uP0: { value: this.p0 },
      uP1: { value: this.p1 },
      uP2: { value: this.p2 },
      uP3: { value: this.p3 },
      uGrow: { value: 0 },
      uRadius: { value: 0.052 },
      uFade: { value: 1 },
      uSize: { value: 0.062 },
    };
    // stem tube
    const NS = 60,
      NA = 7;
    const aS: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= NA; j++) aS.push(i / NS, (j / NA) * Math.PI * 2);
    for (let i = 0; i < NS; i++)
      for (let j = 0; j < NA; j++) {
        const k = i * (NA + 1) + j;
        idx.push(k, k + 1, k + NA + 2, k, k + NA + 2, k + NA + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((aS.length / 2) * 3), 3));
    g.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 2));
    g.setIndex(idx);
    const tube = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: STEM_VERT, fragmentShader: STEM_FRAG, uniforms: this.uniforms, side: THREE.DoubleSide }));

    // letters spiralling along the stem
    const chars = Array.from(text.replace(/\s+/g, ""));
    const count = Math.round(520 * density);
    const gs = new Float32Array(count * 3),
      cell = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const line = i % 4;
      const s = Math.min(0.995, (Math.floor(i / 4) + 0.5) / (count / 4));
      gs.set([s, s * 11 + (line * Math.PI) / 2, r()], i * 3);
      cell[i] = atlas.index(chars[Math.floor(i / 4 + line * 23) % chars.length]);
    }
    const q = quadGeometry();
    q.setAttribute("aS", new THREE.InstancedBufferAttribute(gs, 3));
    q.setAttribute("aCell", new THREE.InstancedBufferAttribute(cell, 1));
    q.instanceCount = count;
    const letters = new THREE.Mesh(q, glyphMaterial(STEM_GLYPH_VERT, this.uniforms));
    letters.renderOrder = 2;
    tube.frustumCulled = letters.frustumCulled = false;
    this.group.add(tube, letters);
    this.meshes.push(tube, letters);

    // leaves
    this.leafU = { uFade: { value: 1 }, uGrow: { value: 0 }, uColorA: { value: new THREE.Color("#31503f") } };
    const leafGlyphU: Uniforms = {
      ...shared,
      uGrow: this.leafU.uGrow,
      uFade: this.leafU.uFade,
      uColorA: { value: new THREE.Color("#5f8561") },
      uColorB: { value: new THREE.Color("#d9c98c") },
    };
    const specs = [
      { s: 0.24, yaw: 0.25 + r() * 0.4, len: 0.95 },
      { s: 0.43, yaw: Math.PI - 0.2 - r() * 0.5, len: 1.1 },
      { s: 0.62, yaw: -0.5 + r() * 0.5, len: 0.8 },
    ];
    specs.forEach((sp, k) => {
      const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.75 + r() * 0.3, 0, 0.32 + r() * 0.2, "ZXY"));
      const built = buildLeaves([{ matrix: m, length: sp.len, width: sp.len * 0.27, droop: 0.28, fold: 0.3 }], atlas, text, 0.062 / Math.sqrt(density), seed + k, this.leafU, leafGlyphU);
      const node = new THREE.Group();
      node.add(built.surface, built.letters);
      this.group.add(node);
      this.meshes.push(built.surface, built.letters);
      this.leaves.push({ node, s: sp.s, yaw: sp.yaw });
    });

    // sepals hugging the base of the flower
    this.sepalU = { uFade: { value: 1 }, uGrow: { value: 0 }, uColorA: { value: new THREE.Color("#3a5b43") } };
    const sepalGlyphU: Uniforms = {
      ...shared,
      uGrow: this.sepalU.uGrow,
      uFade: this.sepalU.uFade,
      uColorA: { value: new THREE.Color("#769163") },
      uColorB: { value: new THREE.Color(palette.edge) },
    };
    const shapes: LeafShape[] = [];
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Matrix4()
        .makeRotationY((i / 5) * Math.PI * 2 + r() * 0.4)
        .multiply(new THREE.Matrix4().makeTranslation(0.05, -0.1, 0))
        .multiply(new THREE.Matrix4().makeRotationZ(0.12 + r() * 0.2));
      shapes.push({ matrix: m, length: 0.78 + r() * 0.3, width: 0.11, droop: 0.42 + r() * 0.2, fold: 0.5 });
    }
    const sep = buildLeaves(shapes, atlas, text, 0.048, seed + 9, this.sepalU, sepalGlyphU);
    this.sepals.add(sep.surface, sep.letters);
    this.meshes.push(sep.surface, sep.letters);
  }

  point(s: number, out: THREE.Vector3) {
    const w = 1 - s;
    return out
      .set(0, 0, 0)
      .addScaledVector(this.p0, w * w * w)
      .addScaledVector(this.p1, 3 * w * w * s)
      .addScaledVector(this.p2, 3 * w * s * s)
      .addScaledVector(this.p3, s * s * s);
  }

  update(head: THREE.Group, grow: number, fade: number) {
    this.group.visible = grow > 0.001 && fade > 0.01;
    this.uniforms.uGrow.value = grow;
    this.uniforms.uFade.value = fade;
    this.uniforms.uRadius.value = 0.052 * Math.min(1, head.scale.x + 0.15);
    this.leaves.forEach((l) => {
      this.point(l.s, l.node.position);
      l.node.rotation.y = l.yaw;
      const g = THREE.MathUtils.clamp((grow - (1 - l.s)) * 3, 0, 1);
      l.node.scale.setScalar(head.scale.x * (0.35 + 0.65 * g));
      l.node.visible = g > 0;
    });
    this.leafU.uFade.value = this.sepalU.uFade.value = fade;
    this.leafU.uGrow.value = THREE.MathUtils.clamp(grow * 1.6 - 0.4, 0, 1);
    this.sepalU.uGrow.value = THREE.MathUtils.clamp(grow * 3 - 2, 0, 1);
    this.sepals.visible = this.sepalU.uGrow.value > 0;
  }

  dispose() {
    for (const m of this.meshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
