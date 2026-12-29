/** Post-credits: a folded paper letter that opens in 3D, and whose first letters lift to spell HOB. */
import * as THREE from "three";
import { loveLetter } from "../content/loveLetter";
import { canvasTexture, damp, disposeTree, glow, HAND, smooth, V, type World } from "./kit";

const W = 2;
const H = 2.4; // three folding panels of 0.8

export class SecretLetter implements World {
  group = new THREE.Group();
  private panels: THREE.Group[] = [];
  private initials: { mesh: THREE.Mesh; home: THREE.Vector3; halo: THREE.Sprite }[] = [];
  private flock: THREE.Group[] = [];
  private paper = new THREE.Group();
  opened = false;
  /** seconds since opening */
  t = 0;
  arrive = 0;

  constructor() {
    const S = loveLetter.secretLetter;
    const PW = 800,
      PH = 960;
    const measure = document.createElement("canvas").getContext("2d")!;
    measure.font = `600 80px ${HAND}`;
    // wrap each of the three lines into at most two rows
    const rows = S.lines.map((line) => {
      const words = line.split(" ");
      const out = [""];
      for (const w of words) {
        const next = out[out.length - 1] ? out[out.length - 1] + " " + w : w;
        if (measure.measureText(next).width > 640 && out[out.length - 1]) out.push(w);
        else out[out.length - 1] = next;
      }
      return out;
    });
    const firsts: { ch: string; x: number; y: number }[] = [];
    const paint = canvasTexture(PW, PH, (g) => {
      const grad = g.createLinearGradient(0, 0, PW, PH);
      grad.addColorStop(0, "#fff8ea");
      grad.addColorStop(1, "#f3e2c8");
      g.fillStyle = grad;
      g.fillRect(0, 0, PW, PH);
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = `rgba(130,90,50,${Math.random() * 0.08})`;
        g.fillRect(Math.random() * PW, Math.random() * PH, 2, 2);
      }
      g.fillStyle = "#43254a";
      g.font = `600 80px ${HAND}`;
      rows.forEach((block, i) => {
        const top = i * 320 + 150 - (block.length - 1) * 42;
        block.forEach((row, k) => {
          const x = (PW - measure.measureText(row).width) / 2;
          if (k === 0) {
            const first = row[0];
            firsts.push({ ch: first, x: x + measure.measureText(first).width / 2, y: top - 26 });
            g.fillText(row, x, top);
          } else g.fillText(row, x, top + k * 88);
        });
      });
    });

    const back = new THREE.MeshBasicMaterial({ color: "#ead5b8", side: THREE.BackSide });
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.PlaneGeometry(W, H / 3, 1, 1);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setY(k, (2 - i + uv.getY(k)) / 3);
      const pivot = new THREE.Group(); // hinge at the shared crease
      const front = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: paint, color: "#b9aea6" }));
      const rear = new THREE.Mesh(geo, back);
      const y = i === 0 ? H / 6 : i === 2 ? -H / 6 : 0;
      front.position.y = rear.position.y = y;
      pivot.position.y = i === 0 ? H / 6 : i === 2 ? -H / 6 : 0;
      pivot.add(front, rear);
      this.panels.push(pivot);
      this.paper.add(pivot);
    }
    const seal = new THREE.Mesh(new THREE.CircleGeometry(0.17, 28), new THREE.MeshBasicMaterial({ color: "#a3163f" }));
    seal.name = "seal";
    this.paper.add(seal);
    const halo = glow("#ffd9a0", 4.2, 0.14);
    halo.position.z = -0.4;
    this.paper.add(halo);
    this.group.add(this.paper);

    firsts.forEach((f) => {
      const tex = canvasTexture(128, 128, (g) => {
        g.fillStyle = "#43254a";
        g.font = `600 80px ${HAND}`;
        g.textAlign = "center";
        g.fillText(f.ch, 64, 90);
      });
      const gold = canvasTexture(128, 128, (g) => {
        g.fillStyle = "#ffd57e";
        g.shadowColor = "#ffb347";
        g.shadowBlur = 16;
        g.font = `600 80px ${HAND}`;
        g.textAlign = "center";
        g.fillText(f.ch, 64, 90);
        g.fillText(f.ch, 64, 90);
      });
      const size = (128 / PW) * W;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      mesh.userData = { ink: tex, gold };
      const home = V((f.x / PW - 0.5) * W, (0.5 - f.y / PH) * H, 0.02);
      mesh.position.copy(home);
      mesh.renderOrder = 9;
      const h = glow("#ffb65c", 0.55, 0);
      this.initials.push({ mesh, home, halo: h });
      this.group.add(mesh, h);
    });

    const wing = new THREE.CircleGeometry(0.07, 10);
    wing.scale(1, 0.75, 1);
    wing.translate(0.062, 0, 0);
    const colors = ["#ffd27a", "#8fe6ff", "#ffb3d0"];
    const mats = colors.map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    for (let i = 0; i < 60; i++) {
      const g = new THREE.Group();
      for (const s of [1, -1]) {
        const w = new THREE.Mesh(wing, mats[i % 3]);
        w.scale.x = s;
        g.add(w);
      }
      g.visible = false;
      this.flock.push(g);
      this.group.add(g);
    }
    this.update(0, 0);
  }

  open() {
    if (this.opened) return false;
    this.opened = true;
    this.t = 0;
    return true;
  }

  pick(ray: THREE.Raycaster) {
    return ray.intersectObject(this.paper, true).some((h) => !(h.object as THREE.Sprite).isSprite);
  }

  update(dt: number, time: number) {
    if (this.opened) this.t += dt;
    this.arrive = damp(this.arrive, 1, 1.1, dt);
    const t = this.t;
    const a = smooth(t, 0.1, 1.5),
      b = smooth(t, 0.9, 2.4);
    this.panels[0].rotation.x = (1 - b) * (Math.PI - 0.03);
    this.panels[2].rotation.x = -(1 - a) * (Math.PI - 0.02);
    this.panels[0].position.z = (1 - b) * 0.03;
    this.panels[2].position.z = (1 - a) * 0.015;
    const seal = this.paper.getObjectByName("seal")!;
    seal.visible = t < 0.2;
    seal.position.z = 0.08;
    const fold = smooth(t, 0, 2.2);
    this.group.scale.setScalar(THREE.MathUtils.lerp(0.45, 1, fold) * (0.3 + 0.7 * this.arrive));
    this.paper.rotation.y = (1 - fold) * Math.sin(time * 0.9) * 0.18;
    // glow → detach → spell → scatter into butterflies
    const lit = smooth(t, 6.5, 7.5),
      fly = smooth(t, 8.2, 10.2),
      burst = smooth(t, 12, 12.8);
    this.initials.forEach((it, i) => {
      const m = it.mesh.material as THREE.MeshBasicMaterial;
      m.opacity = lit > 0.1 ? 1 : 0;
      const want = lit > 0.1 ? it.mesh.userData.gold : it.mesh.userData.ink;
      if (m.map !== want) m.map = want;
      it.mesh.visible = this.opened && t > 1.9 && burst < 0.6;
      it.mesh.position.copy(it.home).lerp(V((i - 1) * 0.62, 1.72, 0.45), fly);
      it.mesh.scale.setScalar(1 + lit * 0.35 + fly * 2.4);
      it.halo.position.copy(it.mesh.position);
      (it.halo.material as THREE.SpriteMaterial).opacity = lit * (1 - burst) * (0.28 + 0.12 * Math.sin(time * 4 + i));
      it.halo.scale.setScalar(0.5 + fly);
    });
    this.flock.forEach((g, i) => {
      const h = (i * 0.618) % 1,
        k = smooth(t, 12 + h * 1.2, 17 + h * 2);
      g.visible = t > 12 + h * 1.2 && k < 0.999;
      const who = i % 3;
      g.position.set((who - 1) * 0.62 + Math.sin(i * 3.7 + k * 5) * k * 1.4 + (h - 0.5) * 0.4, 1.72 + k * k * 4.5 + Math.sin(i * 5.3) * 0.2, 0.5 + Math.cos(i * 2.1 + k * 4) * k);
      g.rotation.x = 1.15;
      g.children.forEach((w, j) => (w.rotation.y = (j ? -1 : 1) * Math.sin(time * 16 + i) * 1.1));
    });
  }

  dispose() {
    this.initials.forEach((i) => {
      (i.mesh.userData.ink as THREE.Texture).dispose();
      (i.mesh.userData.gold as THREE.Texture).dispose();
    });
    disposeTree(this.group);
  }
}
