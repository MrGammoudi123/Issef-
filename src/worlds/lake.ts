/** Rose 4: a moon over a real planar reflection, ripples, caustics, mist, fireflies and a constellation. */
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { loveLetter } from "../content/loveLetter";
import { canvasTexture, damp, disposeTree, glow, miniRoseGeometry, smooth, sparkles, textSprite, V, type World } from "./kit";

const WATER_Y = -3.1;
const MAX_RIPPLES = 6;

// stroke font for the constellation (unit box per glyph)
const STROKES: Record<string, number[][][]> = {
  I: [[[0.2, 1], [0.8, 1]], [[0.5, 1], [0.5, 0]], [[0.2, 0], [0.8, 0]]],
  e: [[[0.15, 0.33], [0.85, 0.33], [0.7, 0.62], [0.35, 0.62], [0.15, 0.33], [0.35, 0], [0.8, 0.06]]],
  s: [[[0.8, 0.55], [0.5, 0.62], [0.2, 0.52], [0.25, 0.36], [0.72, 0.28], [0.8, 0.1], [0.5, 0], [0.18, 0.07]]],
  f: [[[0.82, 0.8], [0.58, 0.86], [0.4, 0.7], [0.4, 0]], [[0.15, 0.5], [0.72, 0.5]]],
  R: [[[0.15, 0], [0.15, 1], [0.65, 1], [0.85, 0.77], [0.65, 0.52], [0.15, 0.52]], [[0.48, 0.52], [0.85, 0]]],
  j: [[[0.65, 0.62], [0.65, -0.2], [0.45, -0.4], [0.2, -0.3]], [[0.65, 0.82], [0.65, 0.94]]],
  a: [[[0.75, 0.55], [0.35, 0.62], [0.15, 0.3], [0.35, 0], [0.75, 0.15]], [[0.75, 0.62], [0.75, 0.1], [0.9, 0]]],
  "♡": [[[0.5, 0.1], [0.1, 0.55], [0.22, 0.85], [0.5, 0.65], [0.78, 0.85], [0.9, 0.55], [0.5, 0.1]]],
};

export class Lake implements World {
  group = new THREE.Group();
  private water: Reflector;
  private ripples: THREE.Vector3[] = Array.from({ length: MAX_RIPPLES }, () => V(0, 0, 99));
  private next = 0;
  private words: THREE.Sprite[] = [];
  private lines: THREE.LineSegments;
  private stars: THREE.Points;
  private segments = 0;
  constellation = 0;
  private built = 0;
  private fire;
  private mist: THREE.ShaderMaterial[] = [];
  private floaters: THREE.Mesh[] = [];
  private moonGroup = new THREE.Group();
  lastRipple = V(0, WATER_Y, 2);
  private frame = 0;

  constructor(center: THREE.Vector3, low: boolean) {
    this.group.position.set(center.x, 0, center.z);

    const shader = {
      name: "lake",
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uTime: { value: 0 },
        uRip: { value: this.ripples },
      },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        void main(){ vUv = textureMatrix*vec4(position,1.0); vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform vec3 uRip[${MAX_RIPPLES}]; varying vec4 vUv; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.0),f.x), f.y); }
        float caustic(vec2 p){ float c=0.0; for(int i=0;i<2;i++){ vec2 q=p*(1.0+float(i)*0.7)+vec2(noise(p+uTime*0.21),noise(p-uTime*0.17))*1.6;
          c+=pow(1.0-abs(noise(q+uTime*0.12*float(i+1))*2.0-1.0),7.0); } return c*0.5; }
        void main(){
          vec2 p=vW.xz;
          vec2 g=vec2(noise(p*1.1+vec2(uTime*0.25,0.0))-0.5, noise(p*1.7-vec2(0.0,uTime*0.2))-0.5)*0.35
                +vec2(noise(p*4.0+uTime*0.6)-0.5, noise(p*4.3-uTime*0.5)-0.5)*0.12;
          float crest=0.0;
          for(int i=0;i<${MAX_RIPPLES};i++){ vec2 d=p-uRip[i].xy; float r=length(d); float age=uRip[i].z;
            float front=r-age*1.5; float env=exp(-front*front*3.0)*exp(-age*0.75);
            float wave=sin(front*11.0)*env; g+=normalize(d+1e-4)*wave*0.55; crest+=max(wave,0.0); }
          vec4 uv=vUv; uv.xy+=g*uv.w*0.12;
          vec3 refl=texture2DProj(tDiffuse,uv).rgb;
          vec3 V=normalize(cameraPosition-vW); vec3 n=normalize(vec3(-g.x,1.6,-g.y));
          float F=0.25+0.75*pow(1.0-max(dot(n,V),0.0),3.0);
          vec3 deep=vec3(0.012,0.022,0.07);
          vec3 col=mix(deep, refl*vec3(0.55,0.64,0.95)+deep, clamp(F+0.25,0.0,1.0));
          // moonlight: caustic net near the light path + glint
          float path=exp(-pow((p.x+g.x*2.0)*0.42,2.0));
          col+=vec3(0.16,0.24,0.5)*caustic(p*1.25)*(0.05+0.22*path);
          vec3 L=normalize(vec3(0.0,0.42,-1.0));
          col+=vec3(0.75,0.8,1.0)*pow(max(dot(reflect(-L,n),V),0.0),90.0)*0.4;
          col+=vec3(0.5,0.65,1.0)*crest*0.45;
          float far=smoothstep(8.0,28.0,length(p));
          col=mix(col,vec3(0.035,0.035,0.11),far);
          gl_FragColor=vec4(col,1.0);
        }`,
    };
    this.water = new Reflector(new THREE.CircleGeometry(34, 48), { shader, textureWidth: low ? 256 : 512, textureHeight: low ? 256 : 768, multisample: 0 });
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER_Y;
    // Reflector clones the uniforms: keep our ripple array shared
    (this.water.material as THREE.ShaderMaterial).uniforms.uRip.value = this.ripples;
    const render = this.water.onBeforeRender;
    this.water.onBeforeRender = (...a) => {
      if (this.frame++ % (low ? 3 : 2) === 0) render.apply(this.water, a);
    };
    this.group.add(this.water);

    // moon with maria painted by value noise
    const moonTex = canvasTexture(256, 256, (g) => {
      g.fillStyle = "#c3c9ea";
      g.fillRect(0, 0, 256, 256);
      let s = 5;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 260; i++) {
        const x = r() * 256,
          y = r() * 256,
          rad = 2 + r() * r() * 34;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, `rgba(130,138,185,${0.08 + r() * 0.2})`);
        gr.addColorStop(1, "rgba(130,138,185,0)");
        g.fillStyle = gr;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    });
    const moon = new THREE.Mesh(new THREE.CircleGeometry(1.45, 48), new THREE.MeshBasicMaterial({ map: moonTex }));
    const halo = glow("#9fb0ff", 8, 0.32);
    halo.position.z = -0.1;
    this.moonGroup.add(halo, moon);
    this.moonGroup.position.set(1.6, 5.2, -17);
    this.group.add(this.moonGroup);

    // distant garden silhouettes
    const sil = canvasTexture(1024, 256, (g) => {
      g.fillStyle = "#070a1d";
      let s = 11;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 120; i++) {
        const x = r() * 1024,
          h = 30 + r() * r() * 150,
          w = 12 + r() * 34;
        g.beginPath();
        g.ellipse(x, 256 - h * 0.45, w, h * 0.55, 0, 0, 7);
        g.fill();
        g.fillRect(x - 2, 256 - h * 0.45, 4, h);
        for (let k = 0; k < 8; k++) {
          g.beginPath();
          g.arc(x + (r() - 0.5) * w * 2.4, 256 - h * 0.5 - r() * h * 0.5, 3 + r() * 9, 0, 7);
          g.fill();
        }
      }
    });
    const trees = new THREE.Mesh(new THREE.PlaneGeometry(48, 6), new THREE.MeshBasicMaterial({ map: sil, transparent: true, depthWrite: false }));
    trees.position.set(0, WATER_Y + 2.7, -16);
    this.group.add(trees);

    // layered drifting mist and two moonlight shafts
    const mistMat = (alpha: number, seed: number, shaft = false) => {
      const m = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uA: { value: alpha }, uS: { value: seed } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `uniform float uTime,uA,uS; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+1.0),f.x), f.y); }
          void main(){ float v=${
            shaft
              ? "n(vec2(vUv.x*9.0+uS, uTime*0.12))*smoothstep(0.0,0.3,vUv.x)*smoothstep(1.0,0.7,vUv.x)*smoothstep(0.0,0.7,vUv.y)*smoothstep(1.0,0.75,vUv.y)"
              : "(n(vUv*vec2(9.0,2.5)+vec2(uTime*0.09+uS,uS))*0.65+n(vUv*vec2(23.0,6.0)-vec2(uTime*0.13,0.0))*0.35)*smoothstep(0.0,0.45,vUv.y)*smoothstep(1.0,0.45,vUv.y)*smoothstep(0.0,0.2,vUv.x)*smoothstep(1.0,0.8,vUv.x)"
          };
            gl_FragColor=vec4(0.34,0.4,0.72, v*uA); }`,
      });
      this.mist.push(m);
      return m;
    };
    [-11, -6.5, -2].forEach((z, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 1.9), mistMat(0.24 - i * 0.05, i * 7.3));
      m.position.set(0, WATER_Y + 0.5, z);
      this.group.add(m);
    });
    for (const k of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 12), mistMat(0.09, k * 3.1, true));
      s.position.set(1.2 + k * 2.4, 1, -10);
      s.rotation.z = k * 0.32;
      this.group.add(s);
    }

    this.fire = sparkles(low ? 40 : 90, "#d8ff9a", V(16, 4, 12), 0.085, 0.45);
    this.fire.points.position.y = -0.8;
    this.group.add(this.fire.points);

    // floating petals
    const petalGeo = miniRoseGeometry({ deep: "#5c4a8c", mid: "#a996dc", light: "#e4dcff", edge: "#ffffff" }, 9, 1, 6);
    const petalMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(petalGeo, petalMat);
      const a = i * 2.4;
      m.position.set(Math.cos(a) * (1.8 + i * 0.5), WATER_Y + 0.03, Math.sin(a) * (1.4 + i * 0.3) + 1);
      m.scale.set(0.22, 0.08, 0.22);
      m.userData.base = m.position.clone();
      this.floaters.push(m);
      this.group.add(m);
    }

    // words resting just under the surface
    loveLetter.moon.hidden.forEach((w, i) => {
      const s = textSprite(w, "#cfe0ff", 0.55);
      const a = (i / loveLetter.moon.hidden.length) * Math.PI * 2 + 0.4;
      s.position.set(Math.cos(a) * 1.9, WATER_Y + 0.22, Math.sin(a) * 1.7 + 2.6);
      s.material.opacity = 0;
      s.userData.show = 0;
      this.words.push(s);
      this.group.add(s);
    });

    // the constellation "Issef ♡ Raja", two rows so it fits a phone
    const rows = loveLetter.moon.constellation.split(" ♡ ");
    const layout: [string, number, number][] = [];
    // each row is centred on the heart, whatever the length of the name
    const centred = (i: number, n: number, step: number) => (i - (n - 1) / 2) * step - 0.36;
    [...rows[0]].forEach((c, i) => layout.push([c, centred(i, rows[0].length, 0.8), 1.55]));
    layout.push(["♡", -0.4, 0.25]);
    [...(rows[1] ?? "")].forEach((c, i) => layout.push([c, centred(i, rows[1].length, 0.85), -1.15]));
    const seg: number[] = [],
      star: number[] = [];
    for (const [ch, ox, oy] of layout)
      for (const stroke of STROKES[ch] ?? []) {
        stroke.forEach(([x, y], i) => {
          const p = [ox + x * 0.72, oy + y * 0.95, 0];
          star.push(...p);
          if (i) seg.push(ox + stroke[i - 1][0] * 0.72, oy + stroke[i - 1][1] * 0.95, 0, ...p);
        });
      }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(seg, 3));
    this.segments = seg.length / 3;
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: "#aebcff", transparent: true, opacity: 0.75 }));
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(star, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: "#ffffff", size: 0.13, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const sky = new THREE.Group();
    sky.name = "sky";
    sky.add(this.lines, this.stars);
    sky.position.set(0, 2.6, -4);
    lg.setDrawRange(0, 0);
    this.group.add(sky);
    const more = sparkles(low ? 80 : 200, "#dfe6ff", V(40, 12, 2), 0.09, 0.05);
    more.points.position.set(0, 4.5, -18);
    this.group.add(more.points);
    more.points.onBeforeRender = () => (more.uniforms.uTime.value = this.fire.uniforms.uTime.value);
  }

  /** world-space touch on the water */
  touch(ray: THREE.Ray): THREE.Vector3 | null {
    const p = ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -WATER_Y), V(0, 0, 0));
    if (!p || p.distanceTo(this.group.position) > 16) return null;
    this.ripple(p);
    return p;
  }

  ripple(p: THREE.Vector3) {
    // the water plane is rotated, so its shader works in world xz
    this.ripples[this.next++ % MAX_RIPPLES].set(p.x, p.z, 0);
    this.lastRipple.copy(p).setY(WATER_Y + 0.4);
    for (const w of this.words) {
      const wp = w.getWorldPosition(V(0, 0, 0));
      if (Math.hypot(wp.x - p.x, wp.z - p.z) < 1.5) w.userData.show = 4.5;
    }
  }

  /** used by auto mode and the accessible button */
  rippleWord(i: number) {
    const w = this.words[i % this.words.length];
    this.ripple(w.getWorldPosition(V(0, 0, 0)).setY(WATER_Y));
  }

  connect() {
    this.constellation = 1;
  }

  update(dt: number, time: number) {
    for (const r of this.ripples) r.z += dt;
    (this.water.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    this.mist.forEach((m) => (m.uniforms.uTime.value = time));
    this.fire.uniforms.uTime.value = time;
    for (const w of this.words) {
      w.userData.show = Math.max(0, w.userData.show - dt);
      w.material.opacity = damp(w.material.opacity, smooth(w.userData.show, 0, 1) * 0.95, 4, dt);
    }
    this.floaters.forEach((f, i) => {
      const b = f.userData.base as THREE.Vector3;
      f.position.x = b.x + Math.sin(time * 0.12 + i) * 0.3;
      f.rotation.y = time * 0.1 + i;
      f.position.y = b.y + Math.sin(time + i * 2) * 0.012;
    });
    this.built = THREE.MathUtils.clamp(this.built + (this.constellation ? dt / 5 : -dt), 0, 1);
    // the moon rises out of the way while the names are written in stars
    this.moonGroup.position.set(1.6 + this.built * 2, 5.2 + this.built * 4.2, -17);
    this.lines.geometry.setDrawRange(0, Math.floor((this.built * this.segments) / 2) * 2);
    (this.stars.material as THREE.PointsMaterial).opacity = 0.25 + this.built * 0.75;
  }

  dispose() {
    this.water.getRenderTarget().dispose();
    disposeTree(this.group);
  }
}
