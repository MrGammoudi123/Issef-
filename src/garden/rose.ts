/** A rose: petal surfaces + thousands of letters written in rows across every petal. */
import * as THREE from "three";
import type { GlyphAtlas } from "../typography/atlas";
import { petalPoint, rng, rosePetals, type PetalParams } from "./petal";
import { Stem } from "./stem";
import {
  GLYPH_FRAG,
  PETAL_GLYPH_VERT,
  PETAL_SURF_FRAG,
  PETAL_SURF_VERT,
} from "../shaders/garden";
import type { RosePalette } from "../content/loveLetter";

export type Uniforms = Record<string, THREE.IUniform>;

export function quadGeometry(): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export function glyphMaterial(vertex: string, uniforms: Uniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: GLYPH_FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export interface RoseOptions {
  seed: number;
  palette: RosePalette;
  bloom: number;
  text: string;
  /** 1 = richest; smaller values write bigger, fewer letters. */
  density: number;
  petals?: number;
  unfinished?: number;
  /** white translucent petals (the unwritten rose) */
  ghost?: boolean;
}

interface GlyphRec {
  u: number;
  v: number;
  petal: number;
}

export class Rose {
  head = new THREE.Group();
  stem: Stem;
  petals: PetalParams[];
  uniforms: Uniforms;
  glyphCount = 0;
  private glyphs: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private surface: THREE.Mesh;
  private recs: GlyphRec[] = [];
  private byChar = new Map<string, number[]>();

  bloom = 0.05;
  bloomTarget = 0.05;
  assemble = 0;
  assembleTarget = 0;
  assembleSpeed = 0.2;
  grow = 0;
  growTarget = 0;
  spread = 0;
  spreadTarget = 0;
  warm = 0;
  warmTarget = 0;
  pulse = 0;
  drift = 0;
  driftTarget = 0;
  dim = 0;
  dimTarget = 0;
  fade = 1;
  fadeTarget = 1;
  lod = 1;
  readonly restBloom: number;
  private dew: THREE.InstancedMesh | null = null;
  private dewAt: { petal: number; u: number; v: number; s: number }[] = [];
  private dewState = -1;
  private perchPetal = 0;
  /** weight of something resting on the perch petal */
  weight = 0;

  constructor(atlas: GlyphAtlas, shared: Uniforms, private opts: RoseOptions) {
    this.restBloom = opts.bloom;
    this.petals = rosePetals(opts.seed, opts.petals ?? 30);
    const c = (hex: string) => ({ value: new THREE.Color(hex) });
    this.uniforms = {
      ...shared,
      uBloom: { value: 0 },
      uSpread: { value: 0 },
      uAssemble: { value: 0 },
      uSize: { value: 0.078 / Math.sqrt(opts.density) },
      uFade: { value: 1 },
      uWarm: { value: 0 },
      uPulse: { value: 0 },
      uUnfinished: { value: opts.unfinished ?? 0 },
      uDrift: { value: 0 },
      uDim: { value: 0 },
      uGhost: { value: opts.ghost ? 1 : 0 },
      uPerch: { value: new THREE.Vector4(0, 0, 0, 0) },
      uDeep: c(opts.palette.deep),
      uMid: c(opts.palette.mid),
      uLight: c(opts.palette.light),
      uEdge: c(opts.palette.edge),
    };
    this.glyphs = new THREE.Mesh(this.buildGlyphs(atlas), glyphMaterial(PETAL_GLYPH_VERT, this.uniforms));
    this.surface = new THREE.Mesh(
      this.buildSurface(),
      new THREE.ShaderMaterial({
        vertexShader: PETAL_SURF_VERT,
        fragmentShader: PETAL_SURF_FRAG,
        uniforms: this.uniforms,
        side: THREE.DoubleSide,
        transparent: !!opts.ghost,
        depthWrite: !opts.ghost,
      }),
    );
    this.glyphs.frustumCulled = this.surface.frustumCulled = false;
    this.glyphs.renderOrder = 2;
    this.head.add(this.surface, this.glyphs);
    this.stem = new Stem(atlas, shared, opts.seed, opts.text, opts.density, opts.palette);
    this.head.add(this.stem.sepals);
    // the outer petal the butterfly likes: the one facing up and forward
    let best = -9;
    this.petals.forEach((p, i) => {
      if (p.a[1] < 0.62) return;
      const q = petalPoint(0, 0.93, p, opts.bloom);
      const score = q[1] * 0.5 + q[2] - Math.abs(q[0]) * 0.3 - i * 0.001;
      if (score > best) {
        best = score;
        this.perchPetal = i;
      }
    });
    if (!opts.ghost) this.buildDew();
  }

  private buildDew() {
    const r = rng(this.opts.seed * 13 + 1);
    const outer = this.petals.map((p, i) => ({ p, i })).filter((o) => o.p.a[1] > 0.55);
    for (let k = 0; k < 13; k++) this.dewAt.push({ petal: outer[Math.floor(r() * outer.length)].i, u: (r() - 0.5) * 1.2, v: 0.55 + r() * 0.34, s: 0.016 + r() * r() * 0.03 });
    const mat = new THREE.ShaderMaterial({
      uniforms: { uFade: this.uniforms.uFade, uTint: this.uniforms.uLight },
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      // a tiny lens: dark at the top, the flower's light gathered at the bottom, two sharp glints
      fragmentShader: `uniform float uFade; uniform vec3 uTint; varying vec3 vN, vV; void main(){
        vec3 n = normalize(vN), V = normalize(vV);
        float f = pow(1.0 - max(dot(n, V), 0.0), 2.5);
        vec3 col = mix(uTint * 1.15, vec3(0.08, 0.03, 0.08), smoothstep(-0.55, 0.45, n.y));
        col += vec3(0.75, 0.85, 1.0) * f;
        float g = pow(max(dot(n, normalize(vec3(-0.4, 0.65, 0.65))), 0.0), 60.0) + 0.6 * pow(max(dot(n, normalize(vec3(0.3, -0.5, 0.8))), 0.0), 90.0);
        col += vec3(1.0) * g;
        gl_FragColor = vec4(col, clamp(0.3 + f * 0.55 + g, 0.0, 1.0) * uFade); }`,
    });
    this.dew = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), mat, this.dewAt.length);
    this.dew.frustumCulled = false;
    this.dew.renderOrder = 3;
    this.head.add(this.dew);
  }

  private placeDew() {
    if (!this.dew) return;
    const key = Math.round(this.bloom * 200) + Math.round(this.spread * 200) * 1000;
    if (key === this.dewState) return;
    this.dewState = key;
    const o = new THREE.Object3D();
    this.dewAt.forEach((d, i) => {
      const p = this.petals[d.petal];
      const at = (u: number, v: number) => new THREE.Vector3(...petalPoint(u, v, p, this.bloom, this.spread));
      const a = at(d.u, d.v);
      const n = at(d.u + 0.03, d.v).sub(a).cross(at(d.u, d.v + 0.03).sub(a)).normalize();
      if (n.y < 0) n.negate();
      o.position.copy(a).addScaledVector(n, d.s * 0.7);
      o.scale.setScalar(d.s);
      o.updateMatrix();
      this.dew!.setMatrixAt(i, o.matrix);
    });
    this.dew.instanceMatrix.needsUpdate = true;
  }

  /** index of a dew drop under the ray, or -1 */
  pickDew(ray: THREE.Raycaster): number {
    if (!this.dew || !this.head.visible || this.assemble < 0.8) return -1;
    const m = new THREE.Matrix4(),
      p = new THREE.Vector3();
    for (let i = 0; i < this.dewAt.length; i++) {
      this.dew.getMatrixAt(i, m);
      p.setFromMatrixPosition(m).applyMatrix4(this.head.matrixWorld);
      if (ray.ray.distanceSqToPoint(p) < 0.006) return i;
    }
    return -1;
  }

  /** world position where a visitor can rest */
  perchPoint(out: THREE.Vector3): THREE.Vector3 {
    const p = petalPoint(0, 0.93, this.petals[this.perchPetal], this.bloom, this.spread);
    (this.uniforms.uPerch.value as THREE.Vector4).set(p[0], p[1], p[2], this.weight);
    this.head.updateWorldMatrix(true, false);
    out.set(p[0], p[1] + 0.09 - this.weight * 0.1, p[2]);
    return out.applyMatrix4(this.head.matrixWorld);
  }

  /** a petal dips and recovers when something lands */
  land() {
    this.weight = 1.8;
  }

  private buildSurface(): THREE.BufferGeometry {
    const NU = 12,
      NV = 12;
    const uv: number[] = [],
      a: number[] = [],
      b: number[] = [],
      idx: number[] = [];
    let base = 0;
    for (const p of this.petals) {
      for (let j = 0; j <= NV; j++)
        for (let i = 0; i <= NU; i++) {
          uv.push((i / NU) * 2 - 1, 1 - Math.pow(1 - j / NV, 1.35));
          a.push(...p.a);
          b.push(...p.b);
        }
      for (let j = 0; j < NV; j++)
        for (let i = 0; i < NU; i++) {
          const k = base + j * (NU + 1) + i;
          idx.push(k, k + 1, k + NU + 2, k, k + NU + 2, k + NU + 1);
        }
      base += (NU + 1) * (NV + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(base * 3), 3));
    g.setAttribute("aUV", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("aA", new THREE.Float32BufferAttribute(a, 4));
    g.setAttribute("aB", new THREE.Float32BufferAttribute(b, 4));
    g.setIndex(idx);
    return g;
  }

  private buildGlyphs(atlas: GlyphAtlas): THREE.InstancedBufferGeometry {
    const rand = rng(this.opts.seed * 7 + 3);
    const stream = Array.from(this.opts.text.replace(/\s+/g, " ") + " ");
    let cursor = 0;
    const size = 0.078 / Math.sqrt(this.opts.density);
    const lineH = size * 0.66;
    const list: { u: number; v: number; petal: number; ch: string; size: number; tone: number; edge: number }[] = [];
    const next = () => stream[cursor++ % stream.length];

    this.petals.forEach((p, pi) => {
      const bloom = this.opts.bloom;
      const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      // writes text along a parametric path (u(s), v(s)) using true arc length
      const write = (at: (s: number) => [number, number], scale: number, edge: number) => {
        const N = 14;
        const acc = [0];
        let prev = petalPoint(...at(0), p, bloom);
        for (let i = 1; i <= N; i++) {
          const q = petalPoint(...at(i / N), p, bloom);
          acc.push(acc[i - 1] + dist(prev, q));
          prev = q;
        }
        let s = rand() * size * 0.3;
        let seg = 1;
        const tone = rand();
        while (s < acc[N]) {
          const ch = next();
          const adv = ch === " " ? size * 0.2 : Math.max(atlas.advance(ch), 0.16) * size * scale * 1.12;
          const mid = s + adv / 2;
          while (seg < N && acc[seg] < mid) seg++;
          const f = (seg - 1 + Math.min(1, (mid - acc[seg - 1]) / Math.max(1e-5, acc[seg] - acc[seg - 1]))) / N;
          if (ch !== " " && mid <= acc[N]) {
            const [u, v] = at(f);
            list.push({ u, v, petal: pi, ch, size: scale * (0.9 + rand() * 0.22), tone: (tone + rand() * 0.45) % 1, edge });
          }
          s += adv;
        }
      };

      let len = 0;
      let prev = petalPoint(0, 0.1, p, bloom);
      for (let i = 1; i <= 8; i++) {
        const q = petalPoint(0, 0.1 + (i / 8) * 0.9, p, bloom);
        len += dist(prev, q);
        prev = q;
      }
      const rows = Math.max(2, Math.round((len * 0.82) / lineH));
      for (let row = 0; row < rows; row++) {
        const v = 0.2 + 0.72 * (row / Math.max(1, rows - 1));
        const lim = 0.95;
        write((s) => [-lim + 2 * lim * s, v + (rand() - 0.5) * 0.004], 1, 0);
      }
      write((s) => [-1 + 2 * s, 0.985], 0.82, 1); // the lip of the petal
      if (p.a[1] > 0.3) {
        write((s) => [-0.985, 0.45 + 0.52 * s], 0.72, 1);
        write((s) => [0.985, 0.45 + 0.52 * s], 0.72, 1);
      }
    });

    // shuffle so that drawing a prefix is a uniform level of detail
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }

    const n = list.length;
    const uv = new Float32Array(n * 2),
      a = new Float32Array(n * 4),
      b = new Float32Array(n * 4),
      seed = new Float32Array(n * 4),
      start = new Float32Array(n * 3),
      cell = new Float32Array(n);
    list.forEach((g, i) => {
      uv.set([g.u, g.v], i * 2);
      a.set(this.petals[g.petal].a, i * 4);
      b.set(this.petals[g.petal].b, i * 4);
      seed.set([rand(), g.size, g.tone, g.edge], i * 4);
      // dormant cloud: a loose spiral galaxy around the seed
      const th = rand() * Math.PI * 2,
        rr = 0.9 + Math.pow(rand(), 0.7) * 3.2;
      start.set([Math.cos(th) * rr, (rand() - 0.45) * 2.8, Math.sin(th) * rr * 0.7], i * 3);
      cell[i] = atlas.index(g.ch);
      this.recs.push({ u: g.u, v: g.v, petal: g.petal });
      let arr = this.byChar.get(g.ch);
      if (!arr) this.byChar.set(g.ch, (arr = []));
      arr.push(i);
    });
    const geo = quadGeometry();
    const inst = (name: string, arr: Float32Array, size: number) => geo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, size));
    inst("aUV", uv, 2);
    inst("aA", a, 4);
    inst("aB", b, 4);
    inst("aSeed", seed, 4);
    inst("aStart", start, 3);
    inst("aCell", cell, 1);
    geo.instanceCount = n;
    this.glyphCount = n;
    return geo;
  }

  /** World position of a real letter on a petal that matches `ch` (so sentences lift out of the flower). */
  sourceFor(ch: string, pick: number, out: THREE.Vector3): THREE.Vector3 {
    const arr = this.byChar.get(ch) ?? this.byChar.get(ch.toLowerCase());
    const i = arr ? arr[Math.floor(pick * arr.length) % arr.length] : Math.floor(pick * this.recs.length);
    const r = this.recs[i];
    const p = petalPoint(r.u, r.v, this.petals[r.petal], this.bloom, this.spread);
    this.head.updateWorldMatrix(true, false);
    return out.set(p[0], p[1], p[2]).applyMatrix4(this.head.matrixWorld);
  }

  get activeGlyphs() {
    return this.head.visible ? this.glyphs.geometry.instanceCount : 0;
  }

  /** Jump straight to the targets (used when skipping around the story). */
  settle() {
    this.bloom = this.bloomTarget;
    this.assemble = this.assembleTarget;
    this.grow = this.growTarget;
    this.fade = this.fadeTarget;
    this.spread = this.spreadTarget;
    this.warm = this.warmTarget;
    this.drift = this.driftTarget;
    this.dim = this.dimTarget;
  }

  update(dt: number) {
    const toward = (v: number, t: number, speed: number) => (v < t ? Math.min(t, v + speed * dt) : Math.max(t, v - speed * dt));
    const damp = (v: number, t: number, k: number) => t + (v - t) * Math.exp(-k * dt);
    this.assemble = toward(this.assemble, this.assembleTarget, this.assembleSpeed);
    this.bloom = damp(this.bloom, this.bloomTarget, 0.75);
    this.grow = toward(this.grow, this.growTarget, 0.3);
    this.fade = damp(this.fade, this.fadeTarget, 2.2);
    this.spread = damp(this.spread, this.spreadTarget, 1.8);
    this.warm = damp(this.warm, this.warmTarget, 1.6);
    this.drift = damp(this.drift, this.driftTarget, 0.7);
    const u = this.uniforms;
    u.uDrift.value = this.drift;
    this.dim = damp(this.dim, this.dimTarget, 1.6);
    u.uDim.value = this.dim;
    u.uAssemble.value = this.assemble;
    u.uBloom.value = this.bloom;
    u.uFade.value = this.fade;
    u.uSpread.value = this.spread;
    u.uWarm.value = this.warm;
    u.uPulse.value = this.pulse;
    this.weight = damp(this.weight, 0, 1.4);
    (u.uPerch.value as THREE.Vector4).w = this.weight;
    this.placeDew();
    if (this.dew) this.dew.visible = this.assemble > 0.85;
    this.head.visible = (this.assemble > 0.001 || this.grow > 0.001) && this.fade > 0.01;
    this.glyphs.visible = this.assemble > 0.001 && !this.opts.ghost;
    this.surface.visible = this.assemble > 0.2;
    const count = Math.max(1, Math.floor(this.glyphCount * this.lod));
    this.glyphs.geometry.instanceCount = count;
    u.uSize.value = (0.078 / Math.sqrt(this.opts.density)) * Math.min(1.5, Math.pow(this.lod, -0.4));
    this.stem.update(this.head, this.grow, this.fade);
  }

  dispose() {
    for (const m of [this.glyphs, this.surface]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.stem.dispose();
    if (this.dew) {
      this.dew.geometry.dispose();
      (this.dew.material as THREE.Material).dispose();
      this.dew.dispose();
    }
  }
}
