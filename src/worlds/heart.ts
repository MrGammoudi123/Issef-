/**
 * Rose 3: two streams of typography (Issef warm gold, Raja soft pink) that orbit, are braided by
 * the butterfly, form a 3D heart made only of letters, then pour into the petals.
 */
import * as THREE from "three";
import { loveLetter, type QuoteId } from "../content/loveLetter";
import { COLS, type GlyphAtlas } from "../typography/atlas";
import { damp, disposeTree, smooth, textSprite, V, type World } from "./kit";

export class HeartStreams implements World {
  group = new THREE.Group();
  private uniforms;
  private words: THREE.Sprite[] = [];
  merge = 0;
  mergeTarget = 0;
  pour = 0;
  pourTarget = 0;

  constructor(atlas: GlyphAtlas, center: THREE.Vector3, low: boolean) {
    this.group.position.copy(center);
    const S = loveLetter.streams;
    const per = low ? 700 : 1500;
    const count = per * 2;
    const heart = new Float32Array(count * 3),
      info = new Float32Array(count * 4);
    // each stream spells its words in proportion to how often they were written
    const spell = (list: { w: string; n: number }[]) => {
      const total = list.reduce((a, b) => a + b.n, 0);
      const out: string[] = [];
      list.forEach((e) => {
        for (let i = 0; i < Math.max(1, Math.round((e.n / total) * 24)); i++) out.push(e.w);
      });
      for (let i = out.length - 1; i > 0; i--) {
        const j = (i * 7919) % (i + 1);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return Array.from(out.join(" ") + " " + S.extra.join(" ") + " ").filter((c) => c !== " ");
    };
    const streams = [spell(S.sender.words), spell(S.recipient.words)];
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const who = i < per ? 0 : 1,
        k = i % per;
      // heart volume, denser on its shell
      const t = r() * Math.PI * 2,
        depth = r() * 2 - 1,
        shell = Math.sqrt(1 - depth * depth) * (0.62 + 0.38 * Math.pow(r(), 0.35));
      const hx = 16 * Math.pow(Math.sin(t), 3),
        hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      heart.set([(hx * shell) / 13.5, ((hy + 2.5) * shell) / 13.5, depth * 0.42], i * 3);
      info.set([k / per, who, atlas.index(streams[who][k % streams[who].length]), r()], i * 4);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = count;
    g.setAttribute("aHeart", new THREE.InstancedBufferAttribute(heart, 3));
    g.setAttribute("aInfo", new THREE.InstancedBufferAttribute(info, 4));
    this.uniforms = {
      uTime: { value: 0 },
      uMerge: { value: 0 },
      uPour: { value: 0 },
      uFade: { value: 0 },
      uRows: { value: atlas.rows },
      tAtlas: { value: atlas.texture },
      uA: { value: new THREE.Color(S.sender.color) },
      uB: { value: new THREE.Color(S.recipient.color) },
    };
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        vertexShader: `attribute vec3 aHeart; attribute vec4 aInfo; uniform float uTime,uMerge,uPour,uRows; uniform vec3 uA,uB;
          varying vec2 vUv; varying vec3 vC; varying float vA;
          void main(){
            float s=aInfo.x, who=aInfo.y, rnd=aInfo.w;
            // ribbon path: two interleaved orbits
            float a = s*9.0 - uTime*0.35 + who*3.14159;
            float rad = 1.35 + 0.28*sin(s*14.0+who*2.0) + (rnd-0.5)*0.1;
            vec3 orbit = vec3(cos(a)*rad, (s-0.5)*2.9 + sin(a*0.7+who*3.1)*0.35 + (rnd-0.5)*0.12, sin(a)*rad*0.75);
            float m = clamp(uMerge*1.6 - rnd*0.6,0.0,1.0); m=m*m*(3.0-2.0*m);
            vec3 h = aHeart*1.25; float beat = 1.0+0.045*pow(max(sin(uTime*2.4),0.0),8.0); h*=beat;
            float yaw = sin(uTime*0.3)*0.45; h.xz = mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*h.xz;
            vec3 p = mix(orbit,h,m);
            p += vec3(sin(rnd*40.0+m*6.0),cos(rnd*23.0),sin(rnd*61.0))*sin(m*3.14159)*0.5;
            float q = clamp(uPour*1.7 - rnd*0.7,0.0,1.0); q=q*q;
            vec3 rose = vec3(cos(rnd*83.0)*0.55*rnd, sin(rnd*47.0)*0.15, sin(rnd*83.0)*0.55*rnd);
            p = mix(p, rose, q);
            vec4 mv = modelViewMatrix*vec4(p,1.0);
            float size = mix(0.15,0.12,m)*(0.75+rnd*0.55)*(1.0-q*0.6);
            mv.xy += position.xy*size; gl_Position = projectionMatrix*mv;
            float c=mod(aInfo.z,${COLS}.0), r=floor(aInfo.z/${COLS}.0+0.001);
            vUv=vec2((c+0.5+position.x)/${COLS}.0,(r+0.5-position.y)/uRows);
            vec3 col = who<0.5?uA:uB;
            vC = mix(col, mix(col, vec3(1.0,0.93,0.9), 0.3), m*rnd) * (0.75 + 0.35*clamp(p.z+0.5,0.0,1.0));
            vA = (1.0-smoothstep(0.7,1.0,q));
          }`,
        fragmentShader: `uniform sampler2D tAtlas; uniform float uFade; varying vec2 vUv; varying vec3 vC; varying float vA;
          void main(){ float s=texture2D(tAtlas,vUv).r; float w=fwidth(s)*0.8+0.001; float a=smoothstep(0.69-w,0.69+w,s)*vA*uFade; if(a<0.02) discard; gl_FragColor=vec4(vC,a); }`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    this.group.add(mesh);

    // touchable words, sized by message counts
    ([S.sender, S.recipient] as const).forEach((stream, who) =>
      stream.words.slice(0, 3).forEach((e, i) => {
        const sp = textSprite(e.w, stream.color, 0.26 + 0.2 * Math.sqrt(e.n / 1000));
        sp.userData = { ...sp.userData, who, i, quote: e.q as QuoteId };
        sp.renderOrder = 5;
        sp.material.depthTest = false;
        this.words.push(sp);
        this.group.add(sp);
      }),
    );
  }

  pick(ray: THREE.Raycaster): { word: string; quote: QuoteId } | null {
    const hit = ray.intersectObjects(this.words).find((h) => (h.object as THREE.Sprite).material.opacity > 0.3);
    if (!hit) return null;
    hit.object.userData.pop = 1;
    return { word: hit.object.userData.text, quote: hit.object.userData.quote };
  }

  wordAt(i: number) {
    const w = this.words[i % this.words.length];
    w.userData.pop = 1;
    return { word: w.userData.text as string, quote: w.userData.quote as QuoteId };
  }

  update(dt: number, time: number) {
    this.merge = THREE.MathUtils.clamp(this.merge + THREE.MathUtils.clamp(this.mergeTarget - this.merge, -dt, dt / 5), 0, 1);
    this.pour = THREE.MathUtils.clamp(this.pour + THREE.MathUtils.clamp(this.pourTarget - this.pour, -dt, dt / 3.5), 0, 1);
    const u = this.uniforms;
    u.uTime.value = time;
    u.uMerge.value = this.merge;
    u.uPour.value = this.pour;
    u.uFade.value = damp(u.uFade.value, 1, 1.2, dt);
    for (const w of this.words) {
      const { who, i } = w.userData as { who: number; i: number };
      const a = time * 0.28 + who * Math.PI + i * 2.09;
      w.position.set(Math.cos(a) * 1.25, (i - 1) * 0.95 + (who ? -0.35 : 0.35) + Math.sin(time * 0.6 + i) * 0.1, Math.sin(a) * 0.7 + 0.9);
      w.userData.pop = Math.max(0, (w.userData.pop ?? 0) - dt);
      w.scale.copy(w.userData.base).multiplyScalar(1 + w.userData.pop * 0.5);
      w.material.opacity = u.uFade.value * (1 - smooth(this.merge, 0, 0.4)) * (w.position.z < 0.4 ? 0.65 : 1);
    }
  }

  get done() {
    return this.pour > 0.995;
  }

  dispose() {
    disposeTree(this.group);
  }
}

export const heartCenter = (p: THREE.Vector3) => p.clone().add(V(0, 0.1, 0.9));
