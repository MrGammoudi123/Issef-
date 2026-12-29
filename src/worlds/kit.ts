/** Small shared tools for the set pieces: canvas textures, glows, crystal, baked mini-roses, disposal. */
import * as THREE from "three";
import { petalPoint, rosePetals } from "../garden/petal";
import type { RosePalette } from "../content/loveLetter";

export interface World {
  group: THREE.Group;
  update(dt: number, time: number, camera: THREE.PerspectiveCamera): void;
  dispose(): void;
}

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const SERIF = '"Cormorant Garamond", Georgia, serif';
export const HAND = '"Caveat", cursive';
export const smooth = THREE.MathUtils.smoothstep;
export const damp = (v: number, t: number, k: number, dt: number) => t + (v - t) * Math.exp(-k * dt);

export function canvas2d(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const [c, g] = canvas2d(w, h);
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

export function textTexture(text: string, color: string, font = `italic 600 72px ${SERIF}`, glow = 14) {
  const [, m] = canvas2d(8, 8);
  m.font = font;
  const w = Math.ceil(m.measureText(text).width) + 60;
  const tex = canvasTexture(w, 128, (g) => {
    g.font = font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = color;
    g.lineWidth = 9;
    g.lineJoin = "round";
    g.strokeStyle = "rgba(40,4,26,0.72)";
    g.strokeText(text, w / 2, 66);
    g.shadowBlur = glow;
    g.fillStyle = color;
    g.fillText(text, w / 2, 66);
  });
  return { tex, aspect: w / 128 };
}

export function textSprite(text: string, color: string, height: number, font?: string) {
  const { tex, aspect } = textTexture(text, color, font);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(height * aspect, height, 1);
  s.userData = { text, base: s.scale.clone() };
  return s;
}

let glowTex: THREE.Texture | null = null;
export function glowTexture() {
  return (glowTex ??= canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.2, "rgba(255,255,255,0.55)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }));
}

export function glow(color: string, size: number, opacity = 1) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  s.scale.setScalar(size);
  return s;
}

export function sparkles(count: number, color: string, spread: THREE.Vector3, size: number, speed = 0.3) {
  const pos = new Float32Array(count * 3),
    rnd = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([(Math.random() - 0.5) * spread.x, (Math.random() - 0.5) * spread.y, (Math.random() - 0.5) * spread.z], i * 3);
    rnd[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aR", new THREE.BufferAttribute(rnd, 1));
  const uniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uSize: { value: size }, uFade: { value: 1 }, uSpeed: { value: speed } };
  const points = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aR; uniform float uTime,uSize,uSpeed; varying float vA;
        void main(){ vec3 p=position; float t=uTime*uSpeed;
          p+=vec3(sin(t*1.3+aR*40.0),sin(t+aR*60.0),cos(t*0.9+aR*20.0))*0.35;
          vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp(uSize*(0.5+aR)*projectionMatrix[1][1]*320.0/-mv.z,1.0,48.0);
          vA=0.45+0.55*sin(uTime*(1.0+aR*2.0)+aR*30.0); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uFade; varying float vA;
        void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.0,d); gl_FragColor=vec4(uColor, a*a*vA*uFade); }`,
    }),
  );
  points.frustumCulled = false;
  return { points, uniforms };
}

/**
 * Crystal without a transmission pass: an analytic environment is reflected and refracted
 * per colour channel (dispersion), mixed by Fresnel. Cheap enough for phones.
 */
export function crystalMaterial(tint: string, opacity = 0.92) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uTint: { value: new THREE.Color(tint) }, uOpacity: { value: opacity }, uGlow: { value: 0 } },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN, vW, vL; void main(){ vL=position; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz;
      vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform float uTime, uOpacity, uGlow; uniform vec3 uTint; varying vec3 vN, vW, vL;
      vec3 env(vec3 d){
        vec3 c = mix(vec3(0.3,0.08,0.18), vec3(0.72,0.5,0.66), smoothstep(-0.6,0.9,d.y));
        c += vec3(0.6,0.5,0.55)*pow(abs(sin(d.x*5.0+d.y*3.0+uTime*0.25)),12.0);
        c += vec3(1.0,0.82,0.55)*pow(max(dot(d,normalize(vec3(-0.6,0.7,0.5))),0.0),18.0)*1.5;
        c += vec3(0.6,0.75,1.0)*pow(max(dot(d,normalize(vec3(0.8,0.2,0.4))),0.0),30.0)*1.2;
        c += vec3(1.0,0.45,0.65)*pow(max(dot(d,normalize(vec3(0.2,-0.8,0.3))),0.0),6.0)*0.6;
        float b = sin(d.x*9.0+uTime*0.3)*sin(d.y*11.0)*sin(d.z*8.0-uTime*0.2);
        c += vec3(1.0,0.9,0.8)*smoothstep(0.55,0.9,b)*0.7;
        return c; }
      void main(){
        vec3 n = normalize(vN); vec3 I = normalize(vW-cameraPosition); if(dot(n,I)>0.0) n=-n;
        // cut facets
        vec3 cell = floor(vL*5.5+vec3(vL.y*2.0, vL.x*1.5, 0.0));
        n = normalize(n + (fract(sin(vec3(dot(cell,vec3(12.9,78.2,37.7)), dot(cell,vec3(39.3,11.1,83.1)), dot(cell,vec3(73.1,52.2,9.3))))*43758.5)-0.5)*0.42);
        vec3 refr = vec3(env(refract(I,n,0.68)).r, env(refract(I,n,0.66)).g, env(refract(I,n,0.64)).b);
        vec3 refl = env(reflect(I,n));
        float F = 0.06 + 0.94*pow(1.0-max(dot(-I,n),0.0), 4.0);
        vec3 col = mix(refr*(0.45+uTint*1.0), refl*1.3, F);
        col += uTint*F*0.45 + uTint*uGlow;
        col += vec3(1.0)*pow(max(dot(reflect(I,n),normalize(vec3(-0.3,0.5,0.8))),0.0),60.0)*0.8;
        gl_FragColor = vec4(col, clamp(uOpacity*(0.72+F*0.5),0.0,1.0)); }`,
  });
}

/** A whole rose baked into one vertex-coloured geometry: for bouquets of small blooms. */
export function miniRoseGeometry(p: RosePalette, seed: number, bloom = 0.85, count = 18) {
  const petals = rosePetals(seed, count);
  const NU = 6,
    NV = 6;
  const pos: number[] = [],
    col: number[] = [],
    idx: number[] = [];
  const deep = new THREE.Color(p.deep),
    mid = new THREE.Color(p.mid),
    light = new THREE.Color(p.light),
    edge = new THREE.Color(p.edge),
    c = new THREE.Color();
  let base = 0;
  for (const pt of petals) {
    for (let j = 0; j <= NV; j++)
      for (let i = 0; i <= NU; i++) {
        const u = (i / NU) * 2 - 1,
          v = j / NV;
        pos.push(...petalPoint(u, v, pt, bloom));
        c.copy(deep).lerp(mid, smooth(v * 0.8 + pt.a[1] * 0.3, 0.1, 0.8));
        c.lerp(light, smooth(v, 0.55, 1) * 0.55);
        if (j === NV) c.lerp(edge, 0.6);
        c.multiplyScalar(0.72 + 0.28 * Math.abs(Math.sin(pt.a[0] * 1.7)) + v * 0.12);
        col.push(c.r, c.g, c.b);
      }
    for (let j = 0; j < NV; j++)
      for (let i = 0; i < NU; i++) {
        const k = base + j * (NU + 1) + i;
        idx.push(k, k + 1, k + NU + 2, k, k + NU + 2, k + NU + 1);
      }
    base += (NU + 1) * (NV + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Free every geometry, material and texture below a node. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh & { dispose?: () => void };
    if (m.geometry && !(o as THREE.Sprite).isSprite) m.geometry.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture && v !== glowTex) v.dispose();
      const u = (mat as THREE.ShaderMaterial).uniforms;
      if (u) for (const k in u) if (k.startsWith("tOwn") && u[k].value) (u[k].value as THREE.Texture).dispose();
      mat.dispose();
    }
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    if ((o as THREE.Light).isLight) (o as THREE.DirectionalLight).shadow?.dispose();
  });
  root.removeFromParent();
}
