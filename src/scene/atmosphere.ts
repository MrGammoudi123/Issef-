/** Night sky, golden dust, bokeh, distant letters, drifting petals, ribbon, thread, day-lights. */
import * as THREE from "three";
import { COLS, type GlyphAtlas } from "../typography/atlas";
import { petalPoint, rng } from "../garden/petal";
import { staticGlyphMesh, type StaticGlyph } from "../garden/stem";
import type { Uniforms } from "../garden/rose";

export function background(shared: Uniforms) {
  const uniforms = { ...shared, uWarmth: { value: 0 }, uGlow: { value: new THREE.Vector2(0, 0.1) }, uGlowPower: { value: 0.4 }, uSkyMix: { value: 0 }, uSkyTop: { value: new THREE.Color("#050611") }, uSkyLow: { value: new THREE.Color("#050611") } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform float uTime, uAspect, uWarmth, uGlowPower, uSkyMix;
        uniform vec3 uSkyTop, uSkyLow;
        uniform vec2 uGlow;
        varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.0),f.x), f.y); }
        void main(){
          vec2 p = vUv * vec2(max(uAspect,1.0), max(1.0/uAspect,1.0));
          vec3 col = mix(vec3(0.014,0.015,0.040), vec3(0.020,0.024,0.066), smoothstep(-1.2,1.2,p.y));
          float n = noise(p*1.3 + uTime*0.012) * 0.65 + noise(p*3.1 - uTime*0.018) * 0.35;
          col += vec3(0.090,0.026,0.092) * smoothstep(0.42,0.95,n) * 0.55;
          vec2 g = (vUv - uGlow) * vec2(uAspect, 1.0);
          float glow = exp(-dot(g,g) * 2.1 / max(uAspect, 0.55));
          col = mix(col, mix(uSkyLow, uSkyTop, smoothstep(-1.0, 1.0, p.y)) * (0.92 + 0.16 * n), uSkyMix);
          col += mix(vec3(0.125,0.030,0.095), vec3(0.170,0.068,0.060), uWarmth) * glow * uGlowPower;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/** Soft points: gold dust (small) and bokeh (large, faint). */
export function dust(shared: Uniforms, count: number, seed: number, size: number, alpha: number, spread: THREE.Vector3, soft: number) {
  const r = rng(seed);
  const pos = new Float32Array(count * 3),
    rnd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(r() - 0.5) * spread.x, (r() - 0.5) * spread.y, (r() - 0.5) * spread.z], i * 3);
    rnd[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aR", new THREE.BufferAttribute(rnd, 1));
  const uniforms = { ...shared, uAlpha: { value: alpha }, uPix: shared.uPix, uBoost: { value: 0 } };
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute float aR; uniform float uTime, uPix, uMotion, uBoost; varying float vA; varying vec3 vC;
        void main(){
          vec3 p = position;
          float t = uTime * uMotion;
          p.y += mod(t*(0.03+aR*0.05) + aR*20.0, 6.0) - 3.0;
          p.x += sin(t*0.13 + aR*30.0)*0.6; p.z += cos(t*0.11 + aR*50.0)*0.5;
          vec4 mv = modelViewMatrix * vec4(p,1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(90.0, uPix * ${size.toFixed(3)} * (0.4 + aR*aR*1.4) / max(-mv.z, 0.5));
          vA = (0.55 + 0.45*sin(uTime*(0.5+aR) + aR*80.0)) * (1.0 + uBoost) * smoothstep(1.0, 4.0, -mv.z);
          vC = mix(vec3(0.91,0.75,0.51), vec3(1.0,0.62,0.76), step(0.68, aR));
        }`,
      fragmentShader: `
        uniform float uAlpha; varying float vA; varying vec3 vC;
        void main(){
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = ${soft > 0.5 ? "smoothstep(1.0, 0.75, d) * (0.6 + 0.4*d*d)" : "exp(-d*d*4.5) * smoothstep(1.0,0.6,d)"};
          gl_FragColor = vec4(vC, a * vA * uAlpha);
        }`,
    }),
  );
  points.frustumCulled = false;
  return { points, uniforms };
}

/** Faint distant letters; a few are the initials I and E that now and then brighten. */
export function farLetters(shared: Uniforms, atlas: GlyphAtlas, text: string, count: number) {
  const r = rng(5);
  const chars = Array.from(text.replace(/\s+/g, ""));
  const pos = new Float32Array(count * 3),
    data = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const initial = i % 23 === 0;
    pos.set([(r() - 0.5) * 60, (r() - 0.3) * 30, -9 - r() * 18], i * 3);
    data.set([atlas.index(initial ? (i % 46 === 0 ? "I" : "E") : chars[i % chars.length]), initial ? 1 + r() : r()], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aData", new THREE.BufferAttribute(data, 2));
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec2 aData; uniform float uTime, uPix, uMotion; varying float vA, vCell;
        void main(){
          vec3 p = position; p.y += sin(uTime*0.09*uMotion + aData.y*40.0)*0.5;
          vec4 mv = modelViewMatrix * vec4(p,1.0);
          gl_Position = projectionMatrix * mv;
          float initial = step(1.0, aData.y);
          gl_PointSize = uPix * (0.2 + initial*0.14) / max(-mv.z,1.0);
          float flare = initial * pow(max(0.0, sin(uTime*0.21 + aData.y*9.0)), 16.0);
          vA = 0.13 + 0.1*fract(aData.y*5.0) + flare*0.7; vCell = aData.x;
        }`,
      fragmentShader: `
        uniform sampler2D uAtlas; uniform float uRows; varying float vA, vCell;
        void main(){
          float c = mod(vCell, ${COLS}.0), row = floor(vCell/${COLS}.0 + 0.001);
          float s = texture2D(uAtlas, vec2((c + gl_PointCoord.x)/${COLS}.0, (row + gl_PointCoord.y)/uRows)).r;
          float a = smoothstep(0.55, 0.85, s);
          if (a < 0.02) discard;
          gl_FragColor = vec4(0.86, 0.66, 0.68, a*vA);
        }`,
    }),
  );
  points.frustumCulled = false;
  return points;
}

/** A handful of real petals falling slowly. Each can be touched. */
export class DriftingPetals {
  mesh: THREE.InstancedMesh;
  private seeds: number[][] = [];
  private dummy = new THREE.Object3D();
  center = new THREE.Vector3();

  constructor(count: number) {
    const NU = 8,
      NV = 8;
    const p = { a: [Math.PI / 2, 1, 0.55, 1], b: [0.9, 0.55, 0.6, 0.4] } as Parameters<typeof petalPoint>[2];
    const pos: number[] = [],
      col: number[] = [],
      idx: number[] = [];
    for (let j = 0; j <= NV; j++)
      for (let i = 0; i <= NU; i++) {
        const u = (i / NU) * 2 - 1,
          v = j / NV;
        const q = petalPoint(u, v, p, 0.9);
        pos.push(q[0] * 0.24, (q[1] - 0.25) * 0.24, (q[2] - 0.5) * 0.24);
        const rim = v > 0.9 || Math.abs(u) > 0.9 ? 1 : 0;
        const c = new THREE.Color("#5a1538").lerp(new THREE.Color(rim ? "#ffd8e8" : "#d5628f"), v);
        col.push(c.r, c.g, c.b);
      }
    for (let j = 0; j < NV; j++)
      for (let i = 0; i < NU; i++) {
        const k = j * (NU + 1) + i;
        idx.push(k, k + 1, k + NU + 2, k, k + NU + 2, k + NU + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.82 }), count);
    this.mesh.frustumCulled = false;
    const r = rng(91);
    for (let i = 0; i < count; i++) this.seeds.push([r(), r(), r(), r()]);
  }

  update(time: number) {
    this.seeds.forEach(([a, b, c, d], i) => {
      const fall = (time * (0.14 + d * 0.16) + b * 14) % 14;
      this.dummy.position.set(
        this.center.x + (a - 0.5) * 11 + Math.sin(time * 0.3 + c * 9) * 0.7,
        this.center.y + 7 - fall,
        this.center.z + (c - 0.45) * 7,
      );
      this.dummy.rotation.set(time * (0.2 + a * 0.4) + c * 6, time * 0.17 + d * 6, Math.sin(time * 0.4 + b * 6));
      this.dummy.scale.setScalar(0.6 + d * 0.7);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.boundingSphere = null;
  }
}

/** Ribbon tying the bouquet, woven from names and the date. */
export function ribbon(shared: Uniforms, atlas: GlyphAtlas, words: string[], tie: THREE.Vector3) {
  const text = Array.from(words.join(" · ") + " · ");
  const glyphs: StaticGlyph[] = [];
  let c = 0;
  const paths: { f: (s: number) => THREE.Vector3; rows: number; width: number; start: number; dur: number }[] = [];
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).add(tie);
  // wrap around the stems
  paths.push({ f: (s) => v(Math.sin(s * Math.PI * 6) * 0.48, -0.3 + s * 0.65 + Math.sin(s * 19) * 0.02, Math.cos(s * Math.PI * 6) * 0.4), rows: 3, width: 0.2, start: 0, dur: 0.5 });
  // bow loops and tails
  for (const side of [-1, 1]) {
    paths.push({
      f: (s) => {
        const a = s * Math.PI * 2;
        return v(side * (1 - Math.cos(a)) * 0.55, Math.sin(a) * 0.3 + (1 - Math.cos(a)) * 0.12, 0.46 + Math.sin(a / 2) * 0.12);
      },
      rows: 3,
      width: 0.18,
      start: 0.45,
      dur: 0.3,
    });
    paths.push({
      f: (s) => v(side * (0.08 + s * 1.1 + Math.sin(s * 6) * 0.14), -s * 2.0, 0.48 + Math.sin(s * 8 + side) * 0.22),
      rows: 3,
      width: 0.19,
      start: 0.6,
      dur: 0.4,
    });
  }
  for (const p of paths) {
    let len = 0;
    for (let i = 0; i < 40; i++) len += p.f(i / 40).distanceTo(p.f((i + 1) / 40));
    for (let row = 0; row < p.rows; row++) {
      let d = 0;
      while (d < len) {
        const s = d / len;
        const ch = text[c++ % text.length];
        const a = p.f(s),
          t = p.f(Math.min(1, s + 0.005)).sub(p.f(Math.max(0, s - 0.005))).normalize();
        const n = a.clone().sub(tie).setY(0).normalize();
        const up = new THREE.Vector3().crossVectors(n, t).normalize();
        if (up.y < 0) up.negate();
        a.addScaledVector(up, (row - (p.rows - 1) / 2) * (p.width / p.rows) * 1.15);
        a.addScaledVector(n, 0.035);
        if (ch !== " " && row === 1) glyphs.push({ p: a, t, n, cell: atlas.index(ch), size: row === 1 ? 1.15 : 0.8, tone: row === 1 ? 0.9 : 0.25, delay: p.start + s * p.dur });
        d += ch === " " ? 0.03 : Math.max(0.2, atlas.advance(ch)) * 0.11;
      }
    }
  }
  const uniforms: Uniforms = {
    ...shared,
    uGrow: { value: 0 },
    uFade: { value: 1 },
    uSize: { value: 0.11 },
    uColorA: { value: new THREE.Color("#c98a62") },
    uColorB: { value: new THREE.Color("#fff0d2") },
  };
  const mesh = staticGlyphMesh(glyphs, uniforms);
  // the satin itself, with a gold hem; it unrolls with the same progress as the lettering
  for (const p of paths) {
    const N = 90;
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const a = p.f(s), t = p.f(Math.min(1, s + 0.005)).sub(p.f(Math.max(0, s - 0.005))).normalize();
      const n = a.clone().sub(tie).setY(0).normalize();
      const up = new THREE.Vector3().crossVectors(n, t).normalize();
      if (up.y < 0) up.negate();
      for (const side of [-1, 1]) {
        const q = a.clone().addScaledVector(up, side * p.width * 0.62);
        pos.push(q.x, q.y, q.z);
        uv.push(s, side);
        nor.push(n.x, n.y, n.z);
      }
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    const strip = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uGrow: uniforms.uGrow, uFade: uniforms.uFade, uStart: { value: p.start }, uDur: { value: p.dur } },
      side: THREE.DoubleSide, transparent: true,
      vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uGrow, uFade, uStart, uDur; varying vec2 vUv; varying vec3 vN, vV;
        void main(){ if (uGrow * 1.02 < uStart + vUv.x * uDur) discard;
          float sheen = pow(abs(sin(vUv.x * 11.0 + vUv.y * 1.3)), 6.0);
          vec3 col = mix(vec3(0.36, 0.04, 0.14), vec3(0.66, 0.15, 0.3), sheen * 0.7 + 0.3 * abs(dot(normalize(vN), normalize(vV))));
          col = mix(col, vec3(0.95, 0.76, 0.45), smoothstep(0.82, 0.9, abs(vUv.y)));
          gl_FragColor = vec4(col, uFade); }`,
    }));
    strip.frustumCulled = false;
    mesh.add(strip);
  }
  return { mesh, uniforms };
}

/** A golden thread of letters that leads from flower to flower. */
export function goldenThread(shared: Uniforms, atlas: GlyphAtlas, points: THREE.Vector3[], text: string) {
  const curve = new THREE.CatmullRomCurve3(points);
  const chars = Array.from(text.replace(/\s+/g, ""));
  const count = Math.floor(curve.getLength() / 0.05);
  const glyphs: StaticGlyph[] = [];
  for (let i = 0; i < count; i++) {
    const s = i / count;
    glyphs.push({
      p: curve.getPointAt(s),
      t: curve.getTangentAt(s),
      n: new THREE.Vector3(0, 0, 1),
      cell: atlas.index(chars[i % chars.length]),
      size: 0.8 + 0.3 * Math.sin(i * 0.7),
      tone: (i % 7) / 7,
      delay: s,
    });
  }
  const uniforms: Uniforms = {
    ...shared,
    uGrow: { value: 0 },
    uFade: { value: 0.75 },
    uSize: { value: 0.075 },
    uColorA: { value: new THREE.Color("#a97b45") },
    uColorB: { value: new THREE.Color("#f3d29c") },
  };
  return { mesh: staticGlyphMesh(glyphs, uniforms), uniforms };
}

/**
 * The hidden surprise: one small light for every day since the story began,
 * arranged like the seeds of a flower behind the bouquet.
 */
export class DayLights {
  points: THREE.Points;
  count: number;
  positions: THREE.Vector3[] = [];
  private uniforms: Uniforms;
  show = 0;
  target = 0;

  constructor(shared: Uniforms, days: number, center: THREE.Vector3) {
    this.count = Math.max(0, Math.min(3650, days));
    const spacing = 4.7 / Math.sqrt(Math.max(120, this.count));
    const pos = new Float32Array(this.count * 3),
      idx = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const r = spacing * Math.sqrt(i + 6),
        a = i * 2.39996323;
      const p = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -1.9 - r * 0.08).add(center);
      this.positions.push(p);
      p.toArray(pos, i * 3);
      idx[i] = i;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aI", new THREE.BufferAttribute(idx, 1));
    this.uniforms = { ...shared, uShow: { value: 0 }, uLast: { value: this.count - 1 }, uPick: { value: -1 } };
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute float aI; uniform float uTime, uPix, uShow, uLast, uPick; varying float vA; varying float vT;
          void main(){
            vec4 mv = modelViewMatrix * vec4(position,1.0);
            gl_Position = projectionMatrix * mv;
            float today = step(abs(aI - uLast), 0.5), pick = step(abs(aI - uPick), 0.5);
            float born = smoothstep(0.0, 0.04, uShow - aI/(uLast+1.0)*0.96);
            float beat = 1.0 + today*(1.6 + 0.6*sin(uTime*2.2)) + pick*2.2;
            gl_PointSize = uPix * 0.145 * beat * born / max(-mv.z, 1.0);
            vA = born * (0.62 + 0.38*sin(uTime*0.8 + aI*0.37));
            vT = max(today, pick);
          }`,
        fragmentShader: `
          varying float vA; varying float vT;
          void main(){
            float d = length(gl_PointCoord-0.5)*2.0;
            float a = (exp(-d*d*9.0) + exp(-d*d*2.5)*0.25) * smoothstep(1.0,0.7,d);
            gl_FragColor = vec4(mix(vec3(0.95,0.76,0.46), vec3(1.0,0.9,0.85), vT), a*vA*0.9);
          }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  pick(i: number) {
    this.uniforms.uPick.value = i;
  }

  update(dt: number) {
    this.show = this.target > this.show ? Math.min(this.target, this.show + dt * 0.16) : this.target;
    this.uniforms.uShow.value = this.show;
    this.points.visible = this.show > 0;
  }
}

/** A fingertip leaves a short trail of luminous letters. */
export class Trail {
  points: THREE.Points;
  private N = 48;
  private i = 0;
  private word: number[];
  private pos = new Float32Array(48 * 3);
  private data = new Float32Array(48 * 2); // cell, birth

  constructor(shared: Uniforms, atlas: GlyphAtlas, word: string) {
    this.word = Array.from(word.replace(/\s+/g, "")).map((c) => atlas.index(c));
    this.data.fill(-100);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("aData", new THREE.BufferAttribute(this.data, 2));
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: `
          attribute vec2 aData; uniform float uTime, uDpr; varying float vA, vCell;
          void main(){
            float age = uTime - aData.y;
            gl_Position = vec4(position.xy + vec2(0.0, age*0.05), 0.0, 1.0);
            gl_PointSize = 24.0 * uDpr * (1.0 - age*0.3);
            vA = clamp(1.0 - age/1.4, 0.0, 1.0) * step(0.0, age); vCell = aData.x;
          }`,
        fragmentShader: `
          uniform sampler2D uAtlas; uniform float uRows; varying float vA, vCell;
          void main(){
            float c = mod(vCell, ${COLS}.0), row = floor(vCell/${COLS}.0 + 0.001);
            float s = texture2D(uAtlas, vec2((c + gl_PointCoord.x)/${COLS}.0, (row + gl_PointCoord.y)/uRows)).r;
            float a = smoothstep(0.66, 0.82, s) * vA;
            if (a < 0.02) discard;
            gl_FragColor = vec4(1.0, 0.83, 0.74, a);
          }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 11;
  }

  add(x: number, y: number, time: number) {
    const k = this.i % this.N;
    this.pos.set([x, y, 0], k * 3);
    this.data.set([this.word[this.i % this.word.length], time], k * 2);
    this.i++;
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aData.needsUpdate = true;
  }
}
