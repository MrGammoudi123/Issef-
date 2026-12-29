/**
 * Little living things: memory bubbles, the real-time Tunis sky, the field of flowers behind the
 * lights of each day, the empty letters of the unwritten rose and Raja's own planted flowers.
 */
import * as THREE from "three";
import { loveLetter, quotes, type QuoteId } from "../content/loveLetter";
import type { Experience } from "../core/Experience";
import type { GlyphAtlas } from "../typography/atlas";
import { canvasTexture, damp, glow, miniRoseGeometry, SERIF, sparkles, V, type World } from "./kit";

export class GardenExtras implements World {
  group = new THREE.Group();
  private bubble: THREE.Sprite | null = null;
  private bubbleAge = 0;
  private bubbleWait = 9;
  private bubbleIndex = 0;
  private bubbleTex: THREE.Texture;
  private field: THREE.InstancedMesh;
  private fieldShow = 0;
  fieldTarget = 0;
  private empty: THREE.Sprite[] = [];
  emptyTarget = 0;
  private sky = new THREE.Group();
  private skySpark;
  private flies: THREE.Group[] = [];
  private mine = new THREE.Group();
  private mineGeo: THREE.BufferGeometry;
  private mineMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  night = false;

  constructor(_atlas: GlyphAtlas, low: boolean) {
    this.bubbleTex = canvasTexture(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 20, 64, 64, 62);
      r.addColorStop(0, "rgba(255,220,240,0.02)");
      r.addColorStop(0.82, "rgba(190,215,255,0.16)");
      r.addColorStop(0.95, "rgba(255,230,250,0.75)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = "rgba(255,255,255,0.85)";
      g.lineWidth = 5;
      g.lineCap = "round";
      g.beginPath();
      g.arc(64, 64, 45, 3.6, 4.5);
      g.stroke();
      g.fillStyle = "#fff6ea";
      g.font = `italic 600 40px ${SERIF}`;
      g.textAlign = "center";
      g.fillText("♡", 64, 77);
    });

    // an enormous garden of small flowers below the lights
    const ch = loveLetter.chapters;
    this.field = new THREE.InstancedMesh(miniRoseGeometry({ deep: "#8a4a55", mid: "#f4b4ae", light: "#fff0df", edge: "#ffffff" }, 5, 0.9, 12), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), low ? 130 : 320);
    const o = new THREE.Object3D(),
      c = new THREE.Color();
    for (let i = 0; i < this.field.count; i++) {
      const a = i * 2.39996,
        r = 2.4 + Math.sqrt(i / this.field.count) * 17;
      o.position.set(Math.cos(a) * r, -6 + Math.sin(i * 1.7) * 0.5 + r * 0.06, Math.sin(a) * r * 0.62 - 7);
      o.scale.setScalar(0.24 + (i % 5) * 0.05);
      o.rotation.set(0.55, a, 0);
      o.updateMatrix();
      this.field.setMatrixAt(i, o.matrix);
      this.field.setColorAt(i, c.set(ch[i % ch.length].palette.mid).lerp(new THREE.Color("#ffffff"), 0.35));
    }
    this.field.visible = false;
    this.group.add(this.field);

    // empty letters: outlines only, nothing written inside yet
    for (let i = 0; i < 9; i++) {
      const tex = canvasTexture(96, 96, (g) => {
        g.strokeStyle = "#f4efff";
        g.lineWidth = 1.6;
        g.shadowColor = "#cbbcff";
        g.shadowBlur = 10;
        g.font = `italic 600 70px ${SERIF}`;
        g.textAlign = "center";
        g.strokeText("IssefRaja"[i], 48, 68);
      });
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.scale.setScalar(0.42);
      this.empty.push(s);
      this.group.add(s);
    }

    this.skySpark = sparkles(low ? 90 : 220, "#ffffff", V(30, 13, 8), 0.09, 0.15);
    this.skySpark.points.position.set(0, 2, -5);
    this.sky.add(this.skySpark.points);
    const orb = glow("#ffffff", 6, 0.55);
    orb.name = "orb";
    this.sky.add(orb);
    const wing = new THREE.CircleGeometry(0.11, 10);
    wing.scale(1, 0.75, 1);
    wing.translate(0.1, 0, 0);
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      const m = new THREE.MeshBasicMaterial({ color: ["#ffb3d0", "#ffd27a", "#8fe6ff"][i % 3], side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
      for (const s of [1, -1]) {
        const w = new THREE.Mesh(wing, m);
        w.scale.x = s;
        g.add(w);
      }
      this.flies.push(g);
      this.sky.add(g);
    }
    this.sky.visible = false;
    this.group.add(this.sky, this.mine);
    this.mineGeo = miniRoseGeometry({ deep: "#7a3560", mid: "#ff9fc6", light: "#fff0f6", edge: "#ffe3a8" }, 12, 0.85, 16);
  }

  setTime(hour: number | null) {
    const mood =
      hour === null || hour < 5 || hour >= 20
        ? { name: "night", label: "Lil fi Tounes", top: "#050a24", low: "#151a45", orb: "#aebdff", spark: "#e8edff" }
        : hour < 11
          ? { name: "morning", label: "Dima n7ebek", top: "#35456e", low: "#c98576", orb: "#ffd9a8", spark: "#fff0e0" }
          : hour < 17
            ? { name: "afternoon", label: "Nhar mnawar", top: "#3c6a9c", low: "#b99a96", orb: "#fff4cf", spark: "#fff6c8" }
            : { name: "evening", label: "3chiya dhahbiya", top: "#2d2352", low: "#c2663f", orb: "#ffb257", spark: "#ffd59a" };
    this.sky.visible = hour !== null;
    this.night = hour !== null && mood.name === "night";
    const orb = this.sky.getObjectByName("orb") as THREE.Sprite;
    orb.material.color.set(mood.orb);
    orb.position.set(mood.name === "morning" ? -5 : mood.name === "evening" ? 5 : 3, mood.name === "morning" || mood.name === "evening" ? 1.5 : 5.5, -9);
    this.skySpark.uniforms.uColor.value.set(mood.spark);
    this.flies.forEach((f) => (f.visible = mood.name === "afternoon" || mood.name === "morning"));
    return mood;
  }

  restoreFlowers(list: { text: string; at: number }[]) {
    this.mine.clear();
    list.forEach((f, i) => {
      const m = new THREE.Mesh(this.mineGeo, this.mineMat);
      m.position.set((i % 2 ? 1 : -1) * (1.9 + (i % 3) * 0.3), -2.3 - Math.floor(i / 2) * 0.55, 1.2);
      m.scale.setScalar(0.42);
      m.rotation.set(0.9, i, 0);
      m.userData.text = f.text;
      const halo = glow("#ffd9a0", 2.6, 0.3);
      m.add(halo);
      this.mine.add(m);
    });
  }

  clearTransient() {
    this.fieldTarget = this.fieldShow = 0;
    this.field.visible = false;
    this.emptyTarget = 0;
    this.empty.forEach((e) => (e.material.opacity = 0));
    this.popBubble();
    this.bubbleWait = 9;
  }

  private popBubble() {
    if (!this.bubble) return;
    this.bubble.removeFromParent();
    this.bubble.material.dispose();
    this.bubble = null;
  }

  tap(ray: THREE.Raycaster, x: Experience): boolean {
    if (this.bubble && ray.ray.distanceToPoint(this.bubble.position) < this.bubble.scale.x * 0.6) {
      const ids = loveLetter.bubbles;
      const id = ids[this.bubbleIndex++ % ids.length] as QuoteId;
      this.popBubble();
      x.sfx("drop");
      x.quote(id, "center", 0);
      x.after(4.2, () => x.text.close("center"));
      return true;
    }
    if (this.mine.visible && x.free) {
      const hit = ray.intersectObjects(this.mine.children, false)[0];
      if (hit) {
        const page = x.text.page("bottom");
        x.text.add(page, hit.object.userData.text, "message small", null, 0, 1.2);
        return true;
      }
    }
    return false;
  }

  /** used by tests and auto mode */
  spawnBubble(x: Experience) {
    this.popBubble();
    this.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bubbleTex, transparent: true, depthWrite: false }));
    const d = x.camera.position.distanceTo(x.director.pose.target) * 0.85;
    x.screenPoint((Math.random() > 0.5 ? 0.68 : -0.68) * (x.portrait ? 1 : 0.8), -0.05, d, this.bubble.position);
    this.bubble.scale.setScalar(x.spanScale(0.15, d) * 2.4);
    this.bubbleAge = 0;
    this.group.add(this.bubble);
  }

  update(dt: number, time: number, _camera: THREE.PerspectiveCamera, x?: Experience) {
    if (x) {
      const calm = x.free || (x.world === "garden" && x.sceneData.chapter >= 1 && x.beatIndex > 0 && !x.auto);
      if (!this.bubble && calm && !x.photo && x.secretFor < 0 && loveLetter.bubbles.length) {
        this.bubbleWait -= dt;
        if (this.bubbleWait <= 0) {
          this.bubbleWait = 17;
          this.spawnBubble(x);
        }
      }
      this.mine.visible = x.free && x.focused < 0;
    }
    if (this.bubble) {
      this.bubbleAge += dt;
      this.bubble.position.y += dt * 0.11;
      this.bubble.position.x += Math.sin(time * 1.3) * dt * 0.08;
      this.bubble.material.opacity = Math.min(1, this.bubbleAge) * Math.max(0, Math.min(1, 9 - this.bubbleAge));
      if (this.bubbleAge > 9) this.popBubble();
    }
    this.fieldShow = damp(this.fieldShow, this.fieldTarget, 0.8, dt);
    this.field.visible = this.fieldShow > 0.01;
    this.field.position.y = (1 - this.fieldShow) * -6;
    this.empty.forEach((s, i) => {
      const k = (time * 0.11 + i / this.empty.length) % 1;
      s.position.set(Math.sin(i * 2.4 + time * 0.3) * (0.5 + k * 0.7), -0.1 + k * 2.4, 4.6 + Math.cos(i * 3.1) * 0.4);
      s.material.opacity = damp(s.material.opacity, this.emptyTarget * Math.sin(k * Math.PI) * 0.9, 3, dt);
      s.visible = s.material.opacity > 0.01;
    });
    if (this.sky.visible) {
      this.skySpark.uniforms.uTime.value = time;
      this.flies.forEach((f, i) => {
        const a = time * (0.22 + i * 0.04) + i * 2;
        f.position.set(Math.sin(a) * (2.6 + i * 0.5), 1 + Math.sin(a * 2.3) * 1.2 + i * 0.3, Math.cos(a) * 2);
        f.rotation.set(1.1, 0, Math.cos(a) * 0.5);
        f.children.forEach((w, j) => (w.rotation.y = (j ? -1 : 1) * Math.sin(time * 13 + i) * 1.1));
      });
    }
  }

  dispose() {
    this.popBubble();
  }
}

export const allQuotes = quotes;
