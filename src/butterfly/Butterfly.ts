/**
 * Issef. A procedural 3D butterfly: lettered, veined, iridescent wings; segmented body;
 * steering-based flight with banking, bursts and glides; perching; birth from letters.
 */
import * as THREE from "three";
import { loveLetter } from "../content/loveLetter";
import { canvas2d, damp, glow, SERIF, smooth, V } from "../worlds/kit";
import { COLS, type GlyphAtlas } from "../typography/atlas";

const SIZE = 512;
// wing space: x 0..1.3 (outward), y -1..1 (forward)
const px = (x: number) => (x / 1.3) * SIZE;
const py = (y: number) => ((1 - y) / 2) * SIZE;

type Seg = number[];
const FORE: Seg[] = [[0.02, 0.12], [0.3, 0.62, 0.75, 0.98, 1.18, 0.86], [1.32, 0.78, 1.14, 0.42, 1.0, 0.2], [0.86, -0.02, 0.45, -0.06, 0.04, -0.01]];
const HIND: Seg[] = [[0.02, 0.0], [0.4, 0.05, 0.86, -0.04, 0.9, -0.33], [0.93, -0.6, 0.74, -0.86, 0.5, -0.88], [0.24, -0.9, 0.1, -0.55, 0.02, -0.16]];

function trace(path: CanvasRenderingContext2D | THREE.Shape, segs: Seg[], map: (x: number, y: number) => [number, number]) {
  path.moveTo(...map(segs[0][0], segs[0][1]));
  for (const s of segs.slice(1)) path.bezierCurveTo(...map(s[0], s[1]), ...map(s[2], s[3]), ...map(s[4], s[5]));
}

/** R = lettering, G = veins, B = margin & spots, A = silhouette */
function wingTexture(segs: Seg[], fore: boolean, mirrorText: boolean) {
  const layer = (draw: (g: CanvasRenderingContext2D) => void) => {
    const [, g] = canvas2d(SIZE, SIZE);
    g.fillStyle = g.strokeStyle = "#fff";
    g.lineCap = "round";
    draw(g);
    return g.getImageData(0, 0, SIZE, SIZE).data;
  };
  const outline = (g: CanvasRenderingContext2D) => {
    g.beginPath();
    trace(g, segs, (x, y) => [px(x), py(y)]);
    g.closePath();
  };
  const root: [number, number] = [0.03, fore ? 0.04 : -0.06];
  const tips: [number, number][] = fore
    ? [[0.5, 0.74], [0.85, 0.86], [1.14, 0.8], [1.1, 0.56], [1.0, 0.32], [0.82, 0.1], [0.5, 0.0]]
    : [[0.62, -0.08], [0.86, -0.3], [0.8, -0.62], [0.6, -0.82], [0.34, -0.8], [0.14, -0.55]];
  const mask = layer((g) => {
    outline(g);
    g.fill();
  });
  const veins = layer((g) => {
    outline(g);
    g.clip();
    tips.forEach(([x, y], i) => {
      const bend = (i - tips.length / 2) * 0.03;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(px(root[0]), py(root[1]));
      g.quadraticCurveTo(px(x * 0.5), py(y * 0.5 + root[1] * 0.5 - bend), px(x), py(y));
      g.stroke();
      g.lineWidth = 2;
      for (const t of [0.45, 0.68]) {
        g.beginPath();
        g.moveTo(px(x * t), py(y * t));
        g.quadraticCurveTo(px(x * (t + 0.16)), py(y * (t + 0.1) + 0.08), px(x * (t + 0.3) + 0.04), py(y * (t + 0.24) + 0.12));
        g.stroke();
      }
    });
  });
  const margin = layer((g) => {
    outline(g);
    g.save();
    g.clip();
    g.lineWidth = 44;
    g.filter = "blur(6px)";
    outline(g);
    g.stroke();
    g.restore();
    g.filter = "none";
    for (let i = 1; i < tips.length; i++)
      for (let k = 0; k < 3; k++) {
        const a = tips[i - 1],
          b = tips[i],
          t = k / 3;
        g.globalCompositeOperation = "destination-out";
        g.beginPath();
        g.arc(px((a[0] + (b[0] - a[0]) * t) * 0.93), py((a[1] + (b[1] - a[1]) * t) * 0.93 + root[1] * 0.07), 4 + (k % 2) * 2, 0, 7);
        g.fill();
        g.globalCompositeOperation = "source-over";
      }
  });
  const letters = layer((g) => {
    outline(g);
    g.clip();
    g.textAlign = "center";
    g.textBaseline = "middle";
    const words = loveLetter.butterfly.wingWords;
    const lines = tips.slice(0, -1).map((t, i) => [(t[0] + tips[i + 1][0]) / 2, (t[1] + tips[i + 1][1]) / 2]);
    lines.forEach(([x, y], i) => {
      const word = words[(i + (fore ? 0 : 3)) % words.length];
      g.save();
      g.translate(px(x * 0.57), py(y * 0.57 + root[1] * 0.43));
      let a = Math.atan2(py(y) - py(root[1]), px(x) - px(root[0]));
      if (mirrorText) {
        a = -a;
        g.scale(-1, 1);
        g.rotate(a);
      } else g.rotate(a);
      g.font = `italic 600 ${fore ? 40 : 34}px ${SERIF}`;
      g.fillText(word, 0, 0);
      g.restore();
    });
  });
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const s = (y * SIZE + x) * 4,
        d = ((SIZE - 1 - y) * SIZE + x) * 4; // flip for GL
      data[d] = letters[s + 3];
      data[d + 1] = veins[s + 3];
      data[d + 2] = margin[s + 3];
      data[d + 3] = mask[s + 3];
    }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function wingMaterial(map: THREE.Texture, reveal: THREE.IUniform, time: THREE.IUniform) {
  const c = loveLetter.butterfly.colors;
  const u = (h: string) => ({ value: new THREE.Color(h) });
  return new THREE.ShaderMaterial({
    uniforms: { tOwnMap: { value: map }, uReveal: reveal, uTime: time, uInner: u(c.inner), uMid: u(c.mid), uOuter: u(c.outer), uPearl: u(c.pearl), uGold: u(c.glow), uSilver: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN, vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz;
      vN=normalize(mat3(modelMatrix)*vec3(0.0,1.0,0.0)); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D tOwnMap; uniform float uReveal, uTime, uSilver; uniform vec3 uInner,uMid,uOuter,uPearl,uGold;
      varying vec2 vUv; varying vec3 vN, vW;
      void main(){
        vec4 t = texture2D(tOwnMap, vUv);
        float r = length((vUv-vec2(0.0,0.5))*vec2(1.3,2.0));
        float reveal = smoothstep(r*0.7, r*0.7+0.25, uReveal*1.5);
        if (t.a*reveal < 0.04) discard;
        vec3 V = normalize(cameraPosition-vW); vec3 n = normalize(vN);
        float ndv = abs(dot(n,V));
        float irid = sin(ndv*7.0 + r*5.0 + uTime*0.4)*0.5+0.5;
        vec3 col = mix(uInner, uMid, smoothstep(0.12,0.62,r));
        col = mix(col, uOuter, smoothstep(0.72,1.2,r));
        col = mix(col, uPearl, irid*0.28);
        col = mix(col, vec3(0.78,0.82,0.95), uSilver*0.5);
        // light passing through the membrane + rim
        float back = max(dot(-V, normalize(vec3(-0.3,0.7,0.5))),0.0);
        col += uMid*back*0.25;
        col += uPearl*pow(1.0-ndv,3.0)*0.5;
        col = mix(col, vec3(0.03,0.04,0.13), t.b*0.8);
        col = mix(col, uPearl, t.g*0.5);
        col = mix(col, uGold*1.35, t.r*0.95);
        float a = clamp(0.56 + t.g*0.25 + t.b*0.35 + t.r*0.44 + pow(1.0-ndv,3.0)*0.3, 0.0, 0.97);
        gl_FragColor = vec4(col, a*t.a*reveal);
      }`,
  });
}

function wingGeometry(segs: Seg[], mirror: boolean) {
  const s = new THREE.Shape();
  trace(s, segs, (x, y) => [x, y]);
  const g = new THREE.ShapeGeometry(s, 14);
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    uv.setXY(i, x / 1.3, (y + 1) / 2);
    p.setXYZ(i, mirror ? -x : x, Math.sin(x * 2.4) * 0.035, y); // gentle camber
  }
  return g;
}

export type Goal = (out: THREE.Vector3) => THREE.Vector3;
export type Mood = "curious" | "playful" | "calm" | "perched" | "folded" | "guide";

export class Butterfly {
  group = new THREE.Group();
  private body = new THREE.Group();
  private wings: THREE.Group[] = [];
  private reveal = { value: 0 };
  private bodyReveal = 0;
  private time = { value: 0 };
  private halo = glow("#7fd8ff", 1.7, 0.16);
  private mats: THREE.ShaderMaterial[] = [];

  pos = V(0, 0, 0);
  private vel = V(0, 0, 0);
  private heading = V(0, 1, 0);
  private up = V(0, 0, 1);
  private flapPhase = 0;
  private flapAmp = 1;
  private t = 0;
  private wobble = V(0, 0, 0);
  private wobbleT = 0;

  visible = false;
  goal: Goal = (o) => o.set(0, 0, 0);
  perch = false;
  folded = false;
  mood: Mood = "curious";
  /** 1 = settled on something */
  landed = 0;
  scale = 0.3;
  targetScale = 0.3;
  onLand: (() => void) | null = null;
  onWing: (() => void) | null = null;

  trail: THREE.Points;
  private trailPos = new Float32Array(120 * 3);
  private trailAge = new Float32Array(120).fill(9);
  private trailI = 0;
  private trailClock = 0;

  constructor() {
    for (const side of [1, -1]) {
      for (const fore of [true, false]) {
        const segs = fore ? FORE : HIND;
        const mat = wingMaterial(wingTexture(segs, fore, side < 0), this.reveal, this.time);
        this.mats.push(mat);
        const pivot = new THREE.Group();
        const mesh = new THREE.Mesh(wingGeometry(segs, side < 0), mat);
        mesh.renderOrder = fore ? 6 : 5;
        mesh.position.y = fore ? 0.012 : -0.008;
        pivot.add(mesh);
        pivot.userData = { side, fore };
        this.wings.push(pivot);
        this.group.add(pivot);
      }
    }
    const skin = new THREE.ShaderMaterial({
      vertexShader: `varying vec3 vN,vV; varying float vZ; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=-mv.xyz; vZ=(modelMatrix*vec4(position,1.0)).y; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vN,vV; void main(){ vec3 n=normalize(vN); float f=pow(1.0-abs(dot(n,normalize(vV))),2.0);
        float d=dot(n,normalize(vec3(-0.4,0.7,0.6)))*0.5+0.5; gl_FragColor=vec4(vec3(0.07,0.07,0.17)+vec3(0.16,0.2,0.36)*d*d+vec3(0.95,0.78,0.5)*f*0.8,1.0); }`,
    });
    const ball = (r: number, z: number, sz: number, y = 0) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), skin);
      m.position.set(0, y, z);
      m.scale.z = sz;
      this.body.add(m);
      return m;
    };
    ball(0.075, 0.27, 1); // head
    ball(0.092, 0.08, 1.7); // thorax
    for (let i = 0; i < 6; i++) ball(0.072 - i * 0.008, -0.12 - i * 0.092, 1.25, -i * i * 0.002); // abdomen
    for (const s of [1, -1]) {
      ball(0.028, 0.32, 1, 0.025).position.x = s * 0.055; // eyes
      const curve = new THREE.QuadraticBezierCurve3(V(s * 0.03, 0.04, 0.31), V(s * 0.1, 0.16, 0.66), V(s * 0.3, 0.14, 0.82));
      this.body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.008, 5), skin));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), skin);
      tip.position.copy(curve.v2);
      this.body.add(tip);
      for (let k = 0; k < 3; k++) {
        const z = 0.16 - k * 0.09;
        const leg = new THREE.QuadraticBezierCurve3(V(s * 0.05, -0.04, z), V(s * 0.17, -0.05, z + 0.04 - k * 0.04), V(s * 0.19, -0.17, z + 0.05 - k * 0.07));
        this.body.add(new THREE.Mesh(new THREE.TubeGeometry(leg, 8, 0.007, 4), skin));
      }
    }
    this.group.add(this.body, this.halo);
    this.group.visible = false;

    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3));
    tg.setAttribute("aAge", new THREE.BufferAttribute(this.trailAge, 1));
    this.trail = new THREE.Points(
      tg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float aAge; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv;
          vA=max(0.0,1.0-aAge/1.6); gl_PointSize=clamp(36.0*vA*projectionMatrix[1][1]/-mv.z,0.0,12.0); }`,
        fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-0.5); gl_FragColor=vec4(1.0,0.8,0.45,smoothstep(0.5,0.0,d)*vA*0.8); }`,
      }),
    );
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 7;
  }

  set silver(v: number) {
    this.mats.forEach((m) => (m.uniforms.uSilver.value = v));
  }

  /** Appear (already grown) at a position. */
  show(at?: THREE.Vector3) {
    if (!this.visible && at) {
      this.pos.copy(at);
      this.vel.set(0, 0, 0);
    }
    this.visible = true;
    this.reveal.value = this.bodyReveal = 1;
    this.trail.visible = true;
  }

  hide() {
    this.visible = false;
    this.trail.visible = false;
    this.trailAge.fill(9);
  }

  /** 0..1 progressive creation: body first, then wings, then patterns */
  setBirth(k: number) {
    this.visible = true;
    this.trail.visible = true;
    this.bodyReveal = smooth(k, 0.15, 0.45);
    this.reveal.value = smooth(k, 0.4, 1);
  }

  flyTo(goal: Goal, mood: Mood = "curious") {
    this.goal = goal;
    this.mood = mood;
    this.perch = mood === "perched" || mood === "folded";
    this.folded = mood === "folded";
  }

  /** skip the journey (scene jumps and deterministic tests) */
  warp() {
    this.goal(this.pos);
    this.vel.set(0, 0, 0);
    this.scale = this.targetScale;
    this.landed = this.perch ? 1 : 0;
    this.trailAge.fill(9);
  }

  /** points over the body and wings in local space, for the birth from letters */
  samplePoints(n: number) {
    const out = new Float32Array(n * 3);
    const delay = new Float32Array(n);
    const meshes = this.wings.map((w) => w.children[0] as THREE.Mesh);
    for (let i = 0; i < n; i++) {
      if (i < n * 0.14) {
        out.set([(Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.1, 0.3 - Math.random() * 0.9], i * 3);
        delay[i] = Math.random() * 0.15;
        continue;
      }
      const g = meshes[i % meshes.length].geometry;
      const p = g.attributes.position as THREE.BufferAttribute,
        idx = g.index!;
      const t = Math.floor(Math.random() * (idx.count / 3)) * 3;
      let a = Math.random(),
        b = Math.random();
      if (a + b > 1) [a, b] = [1 - a, 1 - b];
      const [i0, i1, i2] = [idx.getX(t), idx.getX(t + 1), idx.getX(t + 2)];
      for (let c = 0; c < 3; c++) {
        const v0 = p.array[i0 * 3 + c],
          v1 = p.array[i1 * 3 + c],
          v2 = p.array[i2 * 3 + c];
        out[i * 3 + c] = v0 + (v1 - v0) * a + (v2 - v0) * b;
      }
      delay[i] = 0.2 + Math.min(0.55, Math.hypot(out[i * 3], out[i * 3 + 2]) * 0.4);
    }
    return { pos: out, delay };
  }

  update(dt: number, camera: THREE.PerspectiveCamera, reduced: boolean) {
    this.group.visible = this.visible;
    if (dt <= 0) return;
    for (let i = 0; i < this.trailAge.length; i++) this.trailAge[i] += dt;
    (this.trail.geometry.attributes.aAge as THREE.BufferAttribute).needsUpdate = true;
    if (!this.visible) return;
    this.t += dt;
    this.time.value = this.t;

    const goal = this.goal(V(0, 0, 0));
    const to = goal.clone().sub(this.pos);
    const dist = to.length();
    const unit = Math.max(0.05, this.scale);
    // small unpredictable corrections
    this.wobbleT -= dt;
    if (this.wobbleT <= 0) {
      this.wobbleT = 0.25 + Math.random() * 0.55;
      this.wobble.set(Math.random() - 0.5, Math.random() - 0.5, (Math.random() - 0.5) * 0.5);
    }
    const restless = this.mood === "playful" ? 3.4 : this.mood === "calm" ? 1.1 : this.mood === "guide" ? 1.6 : 2.2;
    const near = smooth(dist, 0, unit * 4);
    const maxSpeed = (this.mood === "calm" ? 2.2 : 4.2) * Math.max(0.6, unit * 2.4);
    const desired = to.multiplyScalar(dist > 1e-4 ? Math.min(maxSpeed, dist * 2.1) / dist : 0);
    desired.addScaledVector(this.wobble, restless * unit * 3 * (this.perch ? near : 0.35 + 0.65 * near));
    const before = this.vel.clone();
    this.vel.lerp(desired, 1 - Math.exp(-(this.perch && near < 0.6 ? 6 : 2.3) * dt));
    this.pos.addScaledVector(this.vel, dt);

    const wasLanded = this.landed;
    this.landed = damp(this.landed, this.perch && dist < unit * 0.7 ? 1 : 0, this.perch ? 3.5 : 6, dt);
    if (this.landed > 0.5) this.pos.lerp(goal, 1 - Math.exp(-7 * dt));
    if (wasLanded < 0.6 && this.landed >= 0.6) this.onLand?.();

    // orientation: show the wing surface to the viewer, head toward travel, bank in turns
    const toCam = camera.position.clone().sub(this.pos).normalize();
    const camUp = V(0, 1, 0).applyQuaternion(camera.quaternion);
    const camRight = V(1, 0, 0).applyQuaternion(camera.quaternion);
    const tilt = this.landed > 0.5 ? (this.folded ? 0.15 : 0.7) : 0.62;
    const upGoal = camUp.clone().multiplyScalar(1 - tilt).addScaledVector(toCam, tilt);
    if (this.folded) upGoal.addScaledVector(camRight, 0.9 * this.landed).add(camUp.clone().multiplyScalar(0.5));
    const fGoal = camUp.clone().multiplyScalar(0.75).addScaledVector(camRight, THREE.MathUtils.clamp(this.vel.dot(camRight) / (maxSpeed * 0.6), -1, 1) * 0.95);
    fGoal.addScaledVector(camUp, (this.vel.dot(camUp) / maxSpeed) * 0.5);
    if (this.landed > 0.5) fGoal.copy(camUp).addScaledVector(camRight, this.folded ? -0.5 : 0.35);
    this.heading.lerp(fGoal.normalize(), 1 - Math.exp(-3.5 * dt)).normalize();
    const turn = THREE.MathUtils.clamp(this.vel.clone().sub(before).dot(camRight) / Math.max(dt, 1e-3) / 10, -0.7, 0.7);
    upGoal.addScaledVector(camRight, turn * (1 - this.landed)).normalize();
    this.up.lerp(upGoal, 1 - Math.exp(-5 * dt)).normalize();
    const f = this.heading.clone().addScaledVector(this.up, -this.heading.dot(this.up)).normalize();
    const r = this.up.clone().cross(f).normalize();
    this.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, f.clone().cross(r), f));

    // wing beat: bursts and short glides in flight, slow breathing when resting
    const flying = 1 - this.landed;
    const glide = smooth(Math.sin(this.t * 1.7) + Math.sin(this.t * 2.9 + 1), 1.0, 1.5) * (reduced ? 0 : 1);
    const hz = flying > 0.5 ? (5.2 + Math.min(2.5, this.vel.length() / unit / 3)) * (1 - glide * 0.75) : 0.42;
    const prev = this.flapPhase;
    this.flapPhase += dt * Math.PI * 2 * hz * (reduced ? 0.4 : 1);
    if (flying > 0.5 && Math.floor(prev / 6.283) !== Math.floor(this.flapPhase / 6.283) && Math.random() < 0.3) this.onWing?.();
    this.flapAmp = damp(this.flapAmp, flying > 0.5 ? 1 - glide * 0.7 : 0.35, 4, dt);
    for (const w of this.wings) {
      const { side, fore } = w.userData as { side: number; fore: boolean };
      const s = Math.sin(this.flapPhase - (fore ? 0 : 0.45));
      let a = flying > 0.5 ? 0.16 + s * 0.85 * this.flapAmp : 0.2 + (s * 0.5 + 0.5) * 0.5;
      if (this.folded) a = THREE.MathUtils.lerp(a, 1.38 + s * 0.02, this.landed);
      w.rotation.z = side * a * (fore ? 1 : 0.9);
    }
    this.body.position.y = -Math.sin(this.flapPhase) * 0.05 * flying;
    this.group.position.copy(this.pos).addScaledVector(this.up, Math.sin(this.flapPhase - 1.2) * 0.07 * unit * flying);
    this.scale = damp(this.scale, this.targetScale, 2, dt);
    this.group.scale.setScalar(this.scale);
    this.body.scale.setScalar(Math.max(0.001, this.bodyReveal));
    (this.halo.material as THREE.SpriteMaterial).opacity = 0.14 * this.bodyReveal;

    this.trailClock += dt;
    if (this.trailClock > 0.045 && this.vel.length() > unit * 0.9 && flying > 0.5 && !reduced) {
      this.trailClock = 0;
      const i = this.trailI++ % this.trailAge.length;
      this.pos.clone().addScaledVector(f, -0.6 * unit).add(V(Math.random() - 0.5, Math.random() - 0.5, 0).multiplyScalar(unit * 0.4)).toArray(this.trailPos, i * 3);
      this.trailAge[i] = 0;
      this.trail.geometry.attributes.position.needsUpdate = true;
    }
  }
}

/** The word "farachaa" dissolving into hundreds of letters that build the butterfly. */
export class BirthSwarm {
  mesh: THREE.Mesh;
  private uniforms;

  constructor(atlas: GlyphAtlas, butterfly: Butterfly, sources: THREE.Vector3[], count: number) {
    const { pos, delay } = butterfly.samplePoints(count);
    const word = "farachaa";
    const from = new Float32Array(count * 3),
      cell = new Float32Array(count),
      rnd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const s = sources[i % sources.length];
      from.set([s.x + (Math.random() - 0.5) * 0.06, s.y + (Math.random() - 0.5) * 0.08, s.z], i * 3);
      cell[i] = atlas.index(word[i % word.length]);
      rnd[i] = Math.random();
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = count;
    g.setAttribute("aFrom", new THREE.InstancedBufferAttribute(from, 3));
    g.setAttribute("aTo", new THREE.InstancedBufferAttribute(pos, 3));
    g.setAttribute("aD", new THREE.InstancedBufferAttribute(delay, 1));
    g.setAttribute("aCell", new THREE.InstancedBufferAttribute(cell, 1));
    g.setAttribute("aR", new THREE.InstancedBufferAttribute(rnd, 1));
    this.uniforms = { uP: { value: 0 }, uTime: { value: 0 }, uBody: { value: new THREE.Matrix4() }, tAtlas: { value: atlas.texture }, uRows: { value: atlas.rows }, uScale: { value: 1 } };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec3 aFrom,aTo; attribute float aD,aCell,aR; uniform float uP,uTime,uRows,uScale; uniform mat4 uBody;
          varying vec2 vUv; varying float vA; varying vec3 vC;
          void main(){
            float k=clamp((uP*1.35 - aD*0.75 - aR*0.1)/0.5,0.0,1.0); float e=k*k*(3.0-2.0*k);
            vec3 to=(uBody*vec4(aTo,1.0)).xyz;
            vec3 p=mix(aFrom,to,e);
            float arc=sin(e*3.14159)+min(uP*6.0,1.0)*(1.0-e)*0.5;
            p+=vec3(sin(aR*50.0+uTime*1.3+e*5.0), cos(aR*31.0+uTime), sin(aR*77.0+uTime*0.8))*arc*(0.25+aR*0.9)*uScale;
            vec4 mv=viewMatrix*vec4(p,1.0);
            float s=uScale*(0.42-0.26*e)*(0.7+aR*0.7);
            mv.xy+=position.xy*s; gl_Position=projectionMatrix*mv;
            float c=mod(aCell,${COLS}.0), r=floor(aCell/${COLS}.0+0.001);
            vUv=vec2((c+0.5+position.x)/${COLS}.0,(r+0.5-position.y)/uRows);
            vC=mix(vec3(1.0,0.78,0.4), vec3(0.45,0.85,1.0), smoothstep(0.3,1.0,e)*aR);
            vA=smoothstep(0.0,0.06,uP)*(1.0-smoothstep(0.86,1.0,uP));
          }`,
        fragmentShader: `uniform sampler2D tAtlas; varying vec2 vUv; varying float vA; varying vec3 vC;
          void main(){ float s=texture2D(tAtlas,vUv).r; float a=smoothstep(0.62,0.8,s)*vA; float halo=smoothstep(0.3,0.75,s)*0.18*vA;
            if(a+halo<0.01) discard; gl_FragColor=vec4(vC,a*0.85+halo); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  update(p: number, time: number, butterfly: Butterfly) {
    this.uniforms.uP.value = p;
    this.uniforms.uTime.value = time;
    butterfly.group.updateMatrixWorld(true);
    this.uniforms.uBody.value.copy(butterfly.group.matrixWorld);
    this.uniforms.uScale.value = butterfly.scale * 0.45;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
