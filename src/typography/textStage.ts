/**
 * Sentences: real letters lift off the petals, fly in screen space and settle exactly
 * onto crisp DOM typography; on dismissal they travel home again.
 * All animation is driven by the engine clock (deterministic for video export).
 */
import * as THREE from "three";
import { BASELINE, CELL, COLS, FONT_PX, type GlyphAtlas } from "./atlas";
import { GLYPH_FRAG } from "../shaders/garden";
import { quadGeometry, type Uniforms } from "../garden/rose";

export type Zone = "bottom" | "top" | "center" | "foot";

const VERT = /* glsl */ `
attribute vec3 aStart, aTarget; // target: x, y (css px), cell size (css px)
attribute vec3 aInfo; // cell, delay, rand
uniform float uP, uRows;
uniform vec2 uRes;
varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha, vSoft;
void main() {
  float k = clamp((uP - aInfo.y * 0.42) / 0.58, 0.0, 1.0);
  float e = k < 0.5 ? 4.0 * k * k * k : 1.0 - pow(-2.0 * k + 2.0, 3.0) / 2.0;
  vec4 clip = projectionMatrix * viewMatrix * vec4(aStart, 1.0);
  vec2 from = vec2(clip.x / clip.w * 0.5 + 0.5, 0.5 - clip.y / clip.w * 0.5) * uRes;
  vec2 to = aTarget.xy;
  vec2 dir = to - from;
  vec2 perp = vec2(-dir.y, dir.x) / max(length(dir), 1.0);
  float arc = sin(e * 3.14159);
  vec2 p = mix(from, to, e) + perp * arc * (aInfo.z - 0.5) * min(uRes.x, uRes.y) * 0.34;
  p.y -= arc * 36.0 * aInfo.z;
  float size = mix(13.0, aTarget.z, e) * (1.0 + arc * 0.35 * aInfo.z);
  float a = (1.0 - e) * (aInfo.z - 0.5) * 5.0;
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
  p += vec2(q.x, -q.y);
  gl_Position = vec4(p.x / uRes.x * 2.0 - 1.0, 1.0 - p.y / uRes.y * 2.0, 0.0, 1.0);
  float c = mod(aInfo.x, ${COLS}.0);
  float r = floor(aInfo.x / ${COLS}.0 + 0.001);
  vUv = vec2((c + 0.5 + position.x) / ${COLS}.0, (r + 0.5 - position.y) / uRows);
  vColor = mix(vec3(1.0, 0.67, 0.78), vec3(1.0, 0.953, 0.902), e);
  vColor = mix(vColor, vec3(0.96, 0.8, 0.55), arc * 0.7);
  vAlpha = smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.86, 1.0, k));
  vSoft = 0.0;
}
`;

interface Line {
  el: HTMLElement;
  chars: { el: HTMLElement; ch: string; delay: number }[];
  p: number;
  dir: 1 | -1;
  wait: number;
  dur: number;
  mesh: THREE.Mesh | null;
  starts: THREE.Vector3[] | null;
}

export interface Page {
  el: HTMLElement;
  zone: Zone;
  lines: Line[];
  closing: boolean;
}

export type SourceFn = (ch: string, index: number, out: THREE.Vector3) => THREE.Vector3;

export class TextStage {
  pages: Page[] = [];
  reduced = false;
  /** > 1 shortens the flight of the letters (film pacing) */
  pace = 1;

  constructor(
    private root: HTMLElement,
    private scene: THREE.Scene | null,
    private atlas: GlyphAtlas | null,
    private shared: Uniforms,
    private res: THREE.Vector2,
  ) {}

  page(zone: Zone, extra = ""): Page {
    this.close(zone);
    const el = document.createElement("div");
    el.className = `zone zone-${zone} ${extra}`;
    this.root.appendChild(el);
    const page = { el, zone, lines: [], closing: false };
    this.pages.push(page);
    return page;
  }

  current(zone: Zone) {
    return this.pages.find((p) => p.zone === zone && !p.closing);
  }

  add(page: Page, text: string, cls: string, source: SourceFn | null, delay = 0, dur = 2.6): HTMLElement {
    const el = document.createElement("p");
    el.className = `line ${cls}`;
    el.setAttribute("aria-label", text);
    const chars: Line["chars"] = [];
    const total = Math.max(1, text.replace(/\s/g, "").length);
    let n = 0;
    text.split("\n").forEach((part, pi) => {
      if (pi) el.appendChild(document.createElement("br"));
      part.split(" ").forEach((word, wi) => {
        if (wi) el.appendChild(document.createTextNode(" "));
        const w = document.createElement("span");
        w.className = "word";
        w.setAttribute("aria-hidden", "true");
        for (const ch of word) {
          const s = document.createElement("span");
          s.textContent = ch;
          s.style.opacity = "0";
          w.appendChild(s);
          chars.push({ el: s, ch, delay: n++ / total });
        }
        el.appendChild(w);
      });
    });
    page.el.appendChild(el);
    const line: Line = { el, chars, p: 0, dir: 1, wait: delay / this.pace, dur: this.reduced ? 1 : dur / this.pace, mesh: null, starts: null };
    page.lines.push(line);
    if (source && !this.reduced && this.scene && this.atlas && !cls.includes("script")) {
      line.starts = chars.map((c, i) => source(c.ch, i, new THREE.Vector3()).clone());
    }
    // lines already on this page may have moved: rebuild all targets
    page.lines.forEach((l) => this.layout(l));
    return el;
  }

  private layout(line: Line) {
    if (!line.starts || !this.scene || !this.atlas) return;
    const style = getComputedStyle(line.el);
    const size = parseFloat(style.fontSize);
    const base = this.root.getBoundingClientRect();
    const n = line.chars.length;
    const start = new Float32Array(n * 3),
      target = new Float32Array(n * 3),
      info = new Float32Array(n * 3);
    line.chars.forEach((c, i) => {
      const r = c.el.getBoundingClientRect();
      const baseline = r.top - base.top + r.height * 0.763;
      line.starts![i].toArray(start, i * 3);
      target.set([r.left - base.left + r.width / 2, baseline - ((BASELINE - CELL / 2) * size) / FONT_PX, (size * CELL) / FONT_PX], i * 3);
      info.set([this.atlas!.index(c.ch), c.delay, (i * 0.618034) % 1], i * 3);
    });
    if (!line.mesh) {
      const geo = quadGeometry();
      geo.instanceCount = n;
      geo.setAttribute("aStart", new THREE.InstancedBufferAttribute(start, 3));
      geo.setAttribute("aTarget", new THREE.InstancedBufferAttribute(target, 3));
      geo.setAttribute("aInfo", new THREE.InstancedBufferAttribute(info, 3));
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: GLYPH_FRAG,
        uniforms: { ...this.shared, uP: { value: line.p }, uRes: { value: this.res } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      line.mesh = new THREE.Mesh(geo, mat);
      line.mesh.frustumCulled = false;
      line.mesh.renderOrder = 10;
      this.scene.add(line.mesh);
    } else {
      const a = line.mesh.geometry.getAttribute("aTarget") as THREE.BufferAttribute;
      (a.array as Float32Array).set(target);
      a.needsUpdate = true;
    }
  }

  relayout() {
    this.pages.forEach((p) => p.lines.forEach((l) => this.layout(l)));
  }

  close(zone?: Zone) {
    for (const p of this.pages) {
      if (p.closing || (zone && p.zone !== zone)) continue;
      p.closing = true;
      p.el.classList.add("closing");
      p.lines.forEach((l) => {
        l.dir = -1;
        l.wait = 0;
      });
    }
  }

  clear() {
    this.pages.forEach((p) => {
      p.lines.forEach((l) => this.drop(l));
      p.el.remove();
    });
    this.pages = [];
  }

  private drop(l: Line) {
    if (!l.mesh) return;
    this.scene?.remove(l.mesh);
    l.mesh.geometry.dispose();
    (l.mesh.material as THREE.Material).dispose();
    l.mesh = null;
  }

  update(dt: number) {
    for (let i = this.pages.length - 1; i >= 0; i--) {
      const page = this.pages[i];
      let alive = !page.closing;
      for (const l of page.lines) {
        if (l.wait > 0) {
          l.wait -= dt;
          alive = true;
          continue;
        }
        const before = l.p;
        l.p = THREE.MathUtils.clamp(l.p + (l.dir * dt) / (l.dir < 0 ? l.dur * 0.55 : l.dur), 0, 1);
        if (l.p > 0) alive = true;
        if (l.mesh) {
          (l.mesh.material as THREE.ShaderMaterial).uniforms.uP.value = l.p;
          l.mesh.visible = l.p > 0 && l.p < 1;
        }
        if (l.p === before) continue;
        const flying = !!l.mesh;
        const script = l.el.classList.contains("script");
        for (const c of l.chars) {
          let o: number;
          if (flying) {
            const k = THREE.MathUtils.clamp((l.p - c.delay * 0.42) / 0.58, 0, 1);
            o = THREE.MathUtils.smoothstep(k, 0.82, 1);
          } else {
            // handwriting / reduced motion: letters appear one after another
            o = THREE.MathUtils.clamp(script ? (l.p * 1.15 - c.delay) * 9 : l.p * 1.6 - c.delay * 0.6, 0, 1);
          }
          c.el.style.opacity = o.toFixed(3);
        }
      }
      if (!alive) {
        page.lines.forEach((l) => this.drop(l));
        page.el.remove();
        this.pages.splice(i, 1);
      }
    }
  }
}
