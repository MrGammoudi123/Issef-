/**
 * Rose 6: an antique mirror that reflects the virtual garden (never a camera), six crystal
 * fragments — one for each thing Issef loves — and the refractive crystal name "RAJA".
 */
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { loveLetter } from "../content/loveLetter";
import { crystalMaterial, damp, disposeTree, glow, miniRoseGeometry, smooth, sparkles, textSprite, V, type World } from "./kit";

export const MIRROR_ORIGIN = V(0, -120, 0);
const TINTS = ["#ff9dbb", "#ffc46b", "#8fd2ff", "#9df0c4", "#c9b0ff", "#ffe9d2"];

function letterShape(ch: string): THREE.Shape {
  const s = new THREE.Shape();
  const P: Record<string, [number, number][]> = {
    R: [[0, 0], [0.27, 0], [0.27, 0.46], [0.43, 0.46], [0.67, 0], [0.98, 0], [0.7, 0.52], [0.83, 0.62], [0.89, 0.83], [0.82, 1.06], [0.65, 1.17], [0.43, 1.2], [0, 1.2]],
    J: [[0.74, 1.2], [0.74, 0.36], [0.68, 0.15], [0.55, 0.03], [0.36, -0.01], [0.18, 0.03], [0.05, 0.14], [0, 0.31], [0, 0.45], [0.25, 0.45], [0.26, 0.31], [0.31, 0.24], [0.37, 0.22], [0.44, 0.25], [0.47, 0.36], [0.47, 1.2]],
    A: [[0, 0], [0.3, 0], [0.38, 0.27], [0.66, 0.27], [0.74, 0], [1.04, 0], [0.68, 1.2], [0.36, 1.2]],
  };
  const pts = P[ch] ?? P.A;
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  if (ch === "R") {
    const bowl: [number, number][] = [[0.27, 0.68], [0.48, 0.68], [0.59, 0.73], [0.63, 0.83], [0.59, 0.93], [0.48, 0.98], [0.27, 0.98]];
    const h = new THREE.Path();
    bowl.forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y)));
    s.holes.push(h);
  }
  if (ch === "A") {
    const h = new THREE.Path();
    h.moveTo(0.44, 0.47);
    h.lineTo(0.52, 0.78);
    h.lineTo(0.6, 0.47);
    s.holes.push(h);
  }
  return s;
}

export class Mirror implements World {
  group = new THREE.Group();
  private frameGroup = new THREE.Group();
  private surface: Reflector;
  private shards: { mesh: THREE.Group; mat: THREE.ShaderMaterial; label: THREE.Sprite; home: THREE.Vector3; out: THREE.Vector3; found: number }[] = [];
  private sculpture = new THREE.Group();
  private crystalMats: THREE.ShaderMaterial[] = [];
  private blooms: THREE.InstancedMesh;
  private warm = glow("#ffb45e", 14, 0);
  private rings: THREE.Mesh[] = [];
  private minis: THREE.Group[] = [];
  private patterns: ReturnType<typeof sparkles>;
  private stars;
  private frame = 0;
  private wave = 99;
  split = 0;
  splitTarget = 0;
  assemble = 0;
  assembleTarget = 0;
  rotation = 0;
  private fx: number[] = [-1, -1, -1, -1, -1, -1];
  onSound: ((s: "crystal" | "wave") => void) | null = null;
  /** top of the final letter "A" */
  readonly perch = V(0, 0, 0);
  private crownAt = V(0, 0, 0);

  constructor(low: boolean) {
    this.group.position.copy(MIRROR_ORIGIN);
    const gold = new THREE.MeshStandardMaterial({ color: "#d6a85a", roughness: 0.28, metalness: 0.75, emissive: "#3a2208" });
    const darkGold = new THREE.MeshStandardMaterial({ color: "#8a6230", roughness: 0.45, metalness: 0.7, emissive: "#1c0f04" });
    this.group.add(new THREE.HemisphereLight("#ffe2d0", "#2a0614", 1.7));
    const key = new THREE.DirectionalLight("#ffd9a8", 2.6);
    key.position.set(-3, 4, 5);
    this.group.add(key, key.target);
    key.target.position.copy(MIRROR_ORIGIN);

    // surface: planar reflection with an antique tint and a travelling wave of light
    const shader = {
      name: "mirror",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 }, uWave: { value: 99 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vP; void main(){ vP=position.xy; vUv=textureMatrix*vec4(position,1.0); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uWave; varying vec4 vUv; varying vec2 vP;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.0),f.x), f.y); }
        void main(){
          float r=length(vP*vec2(1.0,0.76));
          float ring=r-uWave*1.7; float w=exp(-ring*ring*26.0)*exp(-uWave*0.9);
          vec4 uv=vUv; uv.xy+=(vec2(n(vP*2.2),n(vP*2.2+9.0))-0.5)*0.012*uv.w + normalize(vP+1e-4)*w*0.06*uv.w;
          vec3 refl=texture2DProj(tDiffuse,uv).rgb;
          float fox=smoothstep(0.55,1.2,r)*n(vP*7.0);
          vec3 col=refl*vec3(1.05,0.92,0.88)*0.85+vec3(0.07,0.03,0.05);
          col+=vec3(0.16,0.1,0.14)*smoothstep(0.3,1.0,n(vec2(vP.x*1.4+vP.y*0.8,uTime*0.08)*1.3));
          col=mix(col, vec3(0.2,0.12,0.07), fox*0.55);
          col+=vec3(1.0,0.82,0.6)*w*1.4;
          gl_FragColor=vec4(col,1.0); }`,
    };
    this.surface = new Reflector(new THREE.CircleGeometry(1.3, 64), { shader, textureWidth: low ? 256 : 640, textureHeight: low ? 320 : 840, multisample: 0 });
    this.surface.scale.set(1, 1.32, 1);
    const render = this.surface.onBeforeRender;
    this.surface.onBeforeRender = (...a) => {
      if (this.frame++ % (low ? 3 : 2) === 0) render.apply(this.surface, a);
    };
    this.frameGroup.add(this.surface);
    for (const [r, t, m] of [[1.38, 0.1, gold], [1.5, 0.035, darkGold], [1.29, 0.03, gold]] as const) {
      const tor = new THREE.Mesh(new THREE.TorusGeometry(r, t, 14, 96), m);
      tor.scale.set(1, (1.32 * 1.3 + (r - 1.3)) / r, 1);
      this.frameGroup.add(tor);
    }
    const bead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.038, 8, 6), gold, 110);
    const leaf = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), darkGold, 56);
    const d = new THREE.Object3D();
    for (let i = 0; i < 110; i++) {
      const a = (i / 110) * Math.PI * 2;
      d.position.set(Math.cos(a) * 1.445, Math.sin(a) * 1.86, 0.06);
      d.scale.setScalar(1);
      d.updateMatrix();
      bead.setMatrixAt(i, d.matrix);
    }
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2;
      d.position.set(Math.cos(a) * 1.58, Math.sin(a) * 2.0, -0.02);
      d.rotation.z = Math.atan2(Math.sin(a) * 1.5, Math.cos(a) * 2) + (i % 2 ? 0.8 : -0.8);
      d.scale.set(1.25, 0.45, 0.3);
      d.updateMatrix();
      leaf.setMatrixAt(i, d.matrix);
    }
    this.frameGroup.add(bead, leaf);

    // real flowers around the frame (also what the glass reflects)
    const geo = miniRoseGeometry(loveLetter.chapters[5].palette, 631, 0.9);
    const geo2 = miniRoseGeometry(loveLetter.chapters[1].palette, 207, 0.8);
    const fm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const place = (x: number, y: number, z: number, s: number, g = geo, parent: THREE.Object3D = this.frameGroup) => {
      const m = new THREE.Mesh(g, fm);
      m.position.set(x, y, z);
      m.scale.setScalar(s);
      m.rotation.set(Math.PI / 2 - 0.3 + y * 0.06, 0, -x * 0.2);
      parent.add(m);
    };
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i - 4) * 0.27;
      place(Math.cos(a) * 1.55, Math.sin(a) * 1.9, 0.18 + (i % 2) * 0.1, 0.26 - Math.abs(i - 4) * 0.022, i % 2 ? geo2 : geo);
    }
    place(1.05, 1.5, 0.1, 0.2);
    place(1.4, 1.1, 0.05, 0.14, geo2);
    place(-1.2, 1.4, 0.05, 0.15, geo2);
    for (let i = 0; i < 22; i++) {
      const s = i % 2 ? -1 : 1;
      place(s * (1.2 + (i % 5) * 1.3), -3.5 + ((i * 7) % 11) * 0.7, 18 + (i % 3) * 1.6, 1.3, i % 3 ? geo : geo2, this.group);
    }
    this.group.add(this.frameGroup);

    // six fragments: wedges of the mirror, extruded and bevelled
    loveLetter.mirror.fragments.forEach((f, i) => {
      const a0 = (i / 6) * Math.PI * 2 + Math.PI / 2 - Math.PI / 6;
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      for (let k = 0; k <= 8; k++) {
        const a = a0 + (k / 8) * (Math.PI / 3);
        shape.lineTo(Math.cos(a) * 1.22, Math.sin(a) * 1.6);
      }
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.05, bevelSegments: 1 });
      const c = a0 + Math.PI / 6;
      const home = V(Math.cos(c) * 0.7, Math.sin(c) * 0.92, 0.06);
      g.translate(-home.x, -home.y, -0.035);
      const mat = crystalMaterial(TINTS[i], 0.8);
      this.crystalMats.push(mat);
      const mesh = new THREE.Group();
      const body = new THREE.Mesh(g, mat);
      body.userData.frag = i;
      mesh.add(body);
      const label = textSprite(f.title, "#fff0d8", 0.24);
      label.position.z = 0.25;
      label.userData.frag = i;
      mesh.add(label);
      mesh.visible = false;
      const out = V(i % 2 ? 0.93 : -0.93, 0, 0.55);
      const slot: [number, number][] = [[-0.82, 1.55], [0.82, 1.55], [-1.02, 0.05], [1.02, 0.05], [-0.82, -1.45], [0.82, -1.45]];
      out.set(slot[i][0], slot[i][1], 0.55);
      this.group.add(mesh);
      this.shards.push({ mesh, mat, label, home, out, found: 0 });
    });

    // crystal name: the V2 letters, scaled evenly when needed to keep the original 3.2-wide span
    const letters = [...loveLetter.mirror.crystal].map((ch) => {
      const g = new THREE.ExtrudeGeometry(letterShape(ch), { depth: 0.3, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.09, bevelSegments: 2 });
      g.translate(0, -0.6, -0.15);
      g.computeBoundingBox();
      return { ch, g, min: g.boundingBox!.min.x + 0.05, width: g.boundingBox!.max.x - g.boundingBox!.min.x - 0.1 };
    });
    const GAP = 0.13;
    const total = letters.reduce((w, l) => w + l.width, GAP * (letters.length - 1));
    const fit = Math.min(1, 3.2 / total);
    let x = 0.1 - (total * fit) / 2;
    for (const { ch, g, min, width } of letters) {
      g.translate(-min, 0, 0);
      g.scale(fit, fit, fit);
      g.translate(x, 0, 0);
      const mat = crystalMaterial(ch === "R" ? "#ff9dbb" : ch === "J" ? "#ffe0c2" : "#e3a6ff", 0.95);
      this.crystalMats.push(mat);
      this.sculpture.add(new THREE.Mesh(g, mat));
      this.crownAt.set(x + (width * fit) / 2, 0.6 * fit + 0.22, 0.1);
      x += (width + GAP) * fit;
    }
    const under = glow("#ff6f9f", 4.5, 0.35);
    under.position.set(0, -0.6, -0.6);
    this.sculpture.add(under);
    this.sculpture.visible = false;
    this.group.add(this.sculpture);

    // effect pools
    this.blooms = new THREE.InstancedMesh(geo2, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 34);
    this.blooms.visible = false;
    this.blooms.frustumCulled = false;
    this.group.add(this.blooms, this.warm);
    this.warm.position.z = -0.8;
    for (let i = 0; i < 4; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 90), new THREE.MeshBasicMaterial({ color: "#a9ddff", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      r.position.z = 0.7;
      this.rings.push(r);
      this.group.add(r);
    }
    const wingGeo = new THREE.CircleGeometry(0.075, 10);
    wingGeo.scale(1, 0.72, 1);
    wingGeo.translate(0.068, 0, 0);
    const wingMat = new THREE.MeshBasicMaterial({ color: "#8fe6ff", transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      for (const s of [1, -1]) {
        const w = new THREE.Mesh(wingGeo, wingMat);
        w.scale.x = s;
        g.add(w);
      }
      g.visible = false;
      this.minis.push(g);
      this.group.add(g);
    }
    // stars gathered into little flowers and hearts
    this.patterns = sparkles(1, "#fff6dd", V(0, 0, 0), 0.075, 0);
    const pos: number[] = [],
      rnd: number[] = [];
    for (let k = 0; k < 7; k++) {
      const cx = Math.cos(k * 2.4) * 1.2,
        cy = Math.sin(k * 2.4) * 1.5;
      for (let i = 0; i < 40; i++) {
        const t = (i / 40) * Math.PI * 2,
          rr = (0.12 + (k % 3) * 0.04) * (k % 2 ? 1 : Math.abs(Math.cos(t * 2.5)) + 0.25);
        pos.push(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr, 0.8);
        rnd.push((i * 0.37) % 1);
      }
    }
    this.patterns.points.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    this.patterns.points.geometry.setAttribute("aR", new THREE.Float32BufferAttribute(rnd, 1));
    this.patterns.points.visible = false;
    this.group.add(this.patterns.points);
    this.stars = sparkles(low ? 70 : 180, "#ffdba6", V(7, 7, 4), 0.055, 0.22);
    this.group.add(this.stars.points);
  }

  /** first touch: a wave of light, then the gentle separation */
  touch() {
    if (this.splitTarget) return;
    this.wave = 0;
    this.splitTarget = 1;
    this.onSound?.("wave");
  }

  get found() {
    return this.shards.filter((s) => s.found > 0).length;
  }

  reveal(i: number) {
    const s = this.shards[i];
    if (!s) return;
    if (!this.splitTarget) this.touch();
    s.found = 1;
    this.fx[i] = 0;
    this.onSound?.("crystal");
  }

  pick(ray: THREE.Raycaster): number | "mirror" | null {
    if (this.assembleTarget) return null;
    if (this.split > 0.6) {
      const hit = ray.intersectObjects(this.shards.map((s) => s.mesh), true)[0];
      if (hit) return hit.object.userData.frag as number;
      return null;
    }
    return ray.intersectObject(this.surface).length ? "mirror" : null;
  }

  resetState(splitDone = false, done = false) {
    this.splitTarget = this.split = splitDone ? 1 : 0;
    this.assembleTarget = this.assemble = done ? 1 : 0;
    this.shards.forEach((s) => (s.found = done ? 1 : 0));
    this.fx.fill(-1);
    this.wave = 99;
  }

  update(dt: number, time: number, camera: THREE.PerspectiveCamera) {
    this.wave += dt;
    const u = (this.surface.material as THREE.ShaderMaterial).uniforms;
    u.uTime.value = time;
    u.uWave.value = this.wave;
    if (this.splitTarget && this.wave > 0.9) this.split = Math.min(1, this.split + dt / 2.2);
    this.assemble = THREE.MathUtils.clamp(this.assemble + (this.assembleTarget ? dt / 4 : -dt), 0, 1);
    const e = smooth(this.split, 0, 1),
      a = smooth(this.assemble, 0, 0.75);
    this.surface.visible = this.assemble < 0.99;
    this.frameGroup.position.z = -e * 1.6;
    this.crystalMats.forEach((m) => (m.uniforms.uTime.value = time));
    const narrow = Math.min(1, camera.aspect * 1.6);
    this.shards.forEach((s, i) => {
      s.mesh.visible = this.split > 0.001 && this.assemble < 0.99;
      const p = s.mesh.position.copy(s.home).lerp(V(s.out.x * narrow, s.out.y, s.out.z), e);
      p.y += Math.sin(time * 0.8 + i * 1.3) * 0.05 * e;
      p.lerp(V(0, 0, 0.6), a);
      s.mesh.scale.setScalar(THREE.MathUtils.lerp(1, 0.56, e) * (1 - a * 0.85) * (1 + (this.fx[i] >= 0 ? Math.exp(-this.fx[i] * 2) * 0.25 : 0)));
      s.mesh.rotation.set(Math.sin(time * 0.5 + i) * 0.28 * e, Math.sin(time * 0.37 + i * 2) * 0.4 * e + a * 6, a * 3);
      s.mat.uniforms.uGlow.value = damp(s.mat.uniforms.uGlow.value, s.found ? 0.2 : 0.02, 2, dt);
      s.label.material.opacity = e * (1 - a);
      s.label.scale.copy(s.label.userData.base).multiplyScalar(2.3);
    });
    this.sculpture.visible = this.assemble > 0.4;
    const k = smooth(this.assemble, 0.4, 1);
    this.sculpture.scale.setScalar((0.2 + 0.8 * k) * Math.min(1, camera.aspect * 1.45));
    this.sculpture.rotation.y = this.rotation + Math.sin(time * 0.35) * 0.28 + (1 - k) * 4;
    this.sculpture.rotation.x = Math.sin(time * 0.27) * 0.06;
    this.sculpture.updateMatrixWorld(true);
    this.perch.copy(this.crownAt);
    this.sculpture.localToWorld(this.perch);

    for (let i = 0; i < 6; i++) if (this.fx[i] >= 0) this.fx[i] += dt;
    const env = (t: number, len = 5) => (t < 0 ? 0 : smooth(t, 0, 0.5) * (1 - smooth(t, len - 1.4, len)));
    const [bloom, warm, waves, fly, tiny] = this.fx;
    this.blooms.visible = env(bloom) > 0;
    if (this.blooms.visible) {
      const d = new THREE.Object3D();
      for (let i = 0; i < this.blooms.count; i++) {
        const h = (i * 0.618) % 1,
          a2 = i * 2.4;
        const r = smooth(bloom, h * 0.5, 2.2 + h) * (0.7 + h * 1.9);
        d.position.set(Math.cos(a2) * r * 0.8, Math.sin(a2) * r, 0.2 + h * 0.6);
        d.rotation.set(Math.PI / 2, a2 + time * 0.4, 0);
        d.scale.setScalar(Math.max(0.001, (0.07 + h * 0.11) * env(bloom)));
        d.updateMatrix();
        this.blooms.setMatrixAt(i, d.matrix);
      }
      this.blooms.instanceMatrix.needsUpdate = true;
    }
    (this.warm.material as THREE.SpriteMaterial).opacity = env(warm) * 0.62;
    this.rings.forEach((r, i) => {
      const t = waves >= 0 ? waves - i * 0.45 : -1;
      r.scale.setScalar(0.2 + Math.max(0, t) * 0.85);
      (r.material as THREE.MeshBasicMaterial).opacity = t > 0 ? Math.max(0, 1 - t / 2.8) * 0.8 : 0;
    });
    this.minis.forEach((m, i) => {
      m.visible = env(fly, 6) > 0.01;
      const a2 = i * 0.7 + time * (0.9 + (i % 3) * 0.3);
      m.position.set(this.shards[3].mesh.position.x + Math.cos(a2) * (0.3 + (i % 4) * 0.16), this.shards[3].mesh.position.y + Math.sin(a2 * 1.4) * 0.5, 0.9 + Math.sin(a2) * 0.3);
      m.scale.setScalar(env(fly, 6));
      m.rotation.x = 1.1;
      m.children.forEach((w, j) => (w.rotation.y = (j ? -1 : 1) * Math.sin(time * 17 + i) * 1.1));
    });
    this.patterns.points.visible = env(tiny, 6) > 0;
    this.patterns.uniforms.uFade.value = env(tiny, 6);
    this.patterns.uniforms.uTime.value = time;
    this.patterns.points.scale.setScalar(0.7 + smooth(tiny, 0, 1.5) * 0.3);
    this.stars.uniforms.uTime.value = time;
  }

  dispose() {
    this.surface.getRenderTarget().dispose();
    disposeTree(this.group);
  }
}
