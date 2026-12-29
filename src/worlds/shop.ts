/**
 * Rose 5: "A7lemna" — a miniature Tunisian stationery shop (papeterie) inside the flower.
 * A dream shared, not a memory. PBR materials, one soft shadow-casting sun, six working objects.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { loveLetter } from "../content/loveLetter";
import { petalPoint, rng, rosePetals } from "../garden/petal";
import { canvasTexture, damp, disposeTree, glow, HAND, SERIF, smooth, sparkles, V, type World } from "./kit";

export const SHOP_ORIGIN = V(0, -60, 0);
export type ShopItem = "door" | "pencil" | "notebook" | "calculator" | "colors" | "counter";

export class Shop implements World {
  group = new THREE.Group();
  private r = rng(55);
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private targets: THREE.Object3D[] = [];
  private door = new THREE.Group();
  private pencil = new THREE.Group();
  private paper!: THREE.Mesh;
  private paperCtx!: CanvasRenderingContext2D;
  private paperTex!: THREE.CanvasTexture;
  private cover = new THREE.Group();
  private pages: THREE.Group[] = [];
  private calcCtx!: CanvasRenderingContext2D;
  private calcTex!: THREE.CanvasTexture;
  private colored: THREE.Group[] = [];
  private drawCtx!: CanvasRenderingContext2D;
  private drawTex!: THREE.CanvasTexture;
  private receipt = new THREE.Group();
  private curtains: THREE.Group[] = [];
  private scraps: THREE.InstancedMesh;
  private dust;
  /** seconds since each object was touched; -1 = untouched */
  state: Record<ShopItem, number> = { door: -1, pencil: -1, notebook: -1, calculator: -1, colors: -1, counter: -1 };
  curtain = 0;
  curtainTarget = 0;
  dissolve = 0;
  dissolving = false;
  onSound: ((s: "door" | "pencil" | "page" | "click" | "paper") => void) | null = null;
  /** where the butterfly rests: the tip of a pencil by the till */
  readonly perch = V(1.02, 1.62, 1.32).add(SHOP_ORIGIN);

  private mat(color: string, rough = 0.75, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}) {
    const key = color + rough + metal + Object.keys(extra).join();
    let m = this.mats.get(key);
    if (!m || extra.map) this.mats.set(key, (m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra })));
    return m;
  }

  private add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.group, shadow = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  private box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, parent?: THREE.Object3D, rough = 0.75, radius = 0.015) {
    const g = Math.min(w, h, d) > 0.05 ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
    return this.add(g, this.mat(color, rough), x, y, z, parent);
  }
  private cyl(r: number, h: number, color: string, x: number, y: number, z: number, parent?: THREE.Object3D, seg = 12, top = r) {
    return this.add(new THREE.CylinderGeometry(top, r, h, seg), this.mat(color, 0.55), x, y, z, parent);
  }

  /** a surface with a canvas painted on it */
  private panel(w: number, h: number, pw: number, ph: number, draw: (g: CanvasRenderingContext2D) => void, lit = true) {
    let ctx!: CanvasRenderingContext2D;
    const tex = canvasTexture(pw, ph, (g) => {
      ctx = g;
      draw(g);
    });
    const mat = lit
      ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide })
      : new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.receiveShadow = true;
    return { mesh, ctx, tex };
  }

  private pencilMesh(color: string, len = 0.5) {
    const g = new THREE.Group();
    this.cyl(0.022, len, color, 0, 0, 0, g, 6);
    this.cyl(0.022, 0.07, "#e3bd8c", 0, len / 2 + 0.035, 0, g, 6, 0.006);
    this.cyl(0.007, 0.022, color, 0, len / 2 + 0.078, 0, g, 6, 0.001);
    this.cyl(0.024, 0.035, "#cfcfd6", 0, -len / 2 - 0.016, 0, g, 8);
    this.cyl(0.023, 0.04, "#f29db0", 0, -len / 2 - 0.052, 0, g, 8);
    return g;
  }

  private tag(id: ShopItem, o: THREE.Object3D, hitW: number, hitH: number, hitD: number, at: THREE.Vector3) {
    // generous invisible hit box so phone fingers do not need precision
    const hit = new THREE.Mesh(new THREE.BoxGeometry(hitW, hitH, hitD), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.copy(at);
    hit.userData.item = id;
    this.group.add(hit);
    this.targets.push(hit);
    o.userData.item = id;
  }

  constructor(low: boolean) {
    this.group.position.copy(SHOP_ORIGIN);
    const pastel = ["#e8798f", "#f2b45c", "#8fc1b5", "#7f9bd1", "#c59ad6", "#f4d58d", "#ef9f87", "#9fc27a"];
    const pick = () => pastel[Math.floor(this.r() * pastel.length)];

    // warm sun through the windows + soft fill
    this.group.add(new THREE.HemisphereLight("#fff0dc", "#6a3b32", 1.55));
    const sun = new THREE.DirectionalLight("#ffd29a", 2.1);
    sun.position.set(-2.6, 4.5, 4);
    sun.target.position.set(0, 0.5, 0);
    sun.castShadow = !low;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0008;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3, near: 1, far: 14 });
    this.group.add(sun, sun.target);

    // floor, pavement, back wall, sides
    const tiles = canvasTexture(256, 256, (g) => {
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          g.fillStyle = (x + y) % 2 ? "#d9b99a" : "#f0dcc2";
          g.fillRect(x * 32, y * 32, 32, 32);
          g.fillStyle = "rgba(80,40,20,0.14)";
          g.fillRect(x * 32, y * 32, 32, 1.5);
          g.fillRect(x * 32, y * 32, 1.5, 32);
        }
    });
    this.add(new THREE.BoxGeometry(4.4, 0.12, 3.2), this.mat("#ffffff", 0.45, 0, { map: tiles }), 0, -0.06, 0.2);
    this.box(5.4, 0.1, 4.4, "#9c8476", 0, -0.18, 0.5, undefined, 0.95);
    this.box(4.4, 3.15, 0.12, "#f3dcc4", 0, 1.57, -1.42);
    this.box(0.12, 3.15, 2.0, "#eccdb3", -2.2, 1.57, -0.45);
    this.box(0.12, 3.15, 2.0, "#eccdb3", 2.2, 1.57, -0.45);

    // storefront: posts, lintel, striped awning, sign, Tunisian blue frame and tiles
    const blue = "#2d6f9f";
    for (const x of [-2.14, 2.14]) this.box(0.2, 3.15, 0.22, blue, x, 1.57, 1.62, undefined, 0.6);
    this.box(4.5, 0.2, 0.24, blue, 0, 3.12, 1.62);
    for (let i = 0; i < 15; i++) {
      const s = this.box(0.29, 0.04, 0.55, i % 2 ? "#f6e7d6" : "#d8607a", -2.04 + i * 0.292, 3.12, 1.9);
      s.rotation.x = 0.42;
      const flap = this.cyl(0.145, 0.03, i % 2 ? "#f6e7d6" : "#d8607a", -2.04 + i * 0.292, 3.0, 2.15, undefined, 14);
      flap.rotation.x = Math.PI / 2;
      flap.scale.z = 0.7;
    }
    const sign = this.panel(3.1, 0.62, 1024, 204, (g) => {
      g.fillStyle = "#6b3421";
      g.fillRect(0, 0, 1024, 204);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(255,210,160,${0.02 + this.r() * 0.05})`;
        g.fillRect(0, this.r() * 204, 1024, 2 + this.r() * 4);
      }
      g.strokeStyle = "#f2cf8a";
      g.lineWidth = 8;
      g.strokeRect(14, 14, 996, 176);
      g.fillStyle = "#fff0d6";
      g.font = `italic 600 112px ${SERIF}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(loveLetter.shop.sign, 512, 108);
    });
    sign.mesh.position.set(0, 3.55, 1.7);
    this.group.add(sign.mesh);
    this.box(3.2, 0.7, 0.08, "#4e2517", 0, 3.55, 1.64);
    const zellige = canvasTexture(128, 32, (g) => {
      g.fillStyle = "#f4ead8";
      g.fillRect(0, 0, 128, 32);
      for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(i * 32 + 16, 16);
        g.fillStyle = "#2d6f9f";
        g.fillRect(-9, -9, 18, 18);
        g.rotate(Math.PI / 4);
        g.fillRect(-9, -9, 18, 18);
        g.fillStyle = "#e5b455";
        g.fillRect(-5, -5, 10, 10);
        g.restore();
      }
    });
    zellige.wrapS = THREE.RepeatWrapping;
    zellige.repeat.set(3, 1);
    for (const x of [-1.45, 1.45]) this.add(new THREE.BoxGeometry(1.2, 0.2, 0.1), this.mat("#ffffff", 0.35, 0, { map: zellige }), x, 0.1, 1.65);

    // shop windows with a warm sheen
    const glass = new THREE.MeshPhysicalMaterial({ color: "#cfeaff", roughness: 0.08, metalness: 0, transparent: true, opacity: 0.13, depthWrite: false });
    // one display window; the middle stays open so the counter can be seen and touched
    for (const x of [1.14, 2.02]) this.box(0.05, 2.75, 0.06, blue, x, 1.6, 1.66);
    this.box(0.93, 0.05, 0.06, blue, 1.58, 2.6, 1.66);
    this.add(new THREE.PlaneGeometry(0.88, 2.4), glass, 1.58, 1.4, 1.66, this.group, false);
    this.box(0.05, 2.75, 0.06, blue, -1.09, 1.6, 1.66);
    this.box(0.93, 0.05, 0.06, blue, -1.56, 2.6, 1.66);

    // entrance door, hinged on its left
    this.door.position.set(-2.02, 0, 1.66);
    for (const x of [0.03, 0.87]) this.box(0.07, 2.4, 0.07, blue, x, 1.2, 0, this.door);
    for (const y of [0.05, 0.75, 2.38]) this.box(0.9, 0.09, 0.07, blue, 0.45, y, 0, this.door);
    this.box(0.82, 0.66, 0.03, "#3a85b5", 0.45, 0.4, 0, this.door);
    this.add(new THREE.PlaneGeometry(0.8, 1.6), glass, 0.45, 1.56, 0, this.door, false);
    this.cyl(0.035, 0.05, "#f2cf8a", 0.77, 1.1, 0.07, this.door).rotation.x = Math.PI / 2;
    this.group.add(this.door);
    this.tag("door", this.door, 0.9, 1.5, 0.2, V(-1.57, 1.75, 1.72));
    const bell = this.cyl(0.09, 0.1, "#e0b25a", -1.3, 2.5, 1.6, undefined, 12, 0.02);
    bell.name = "bell";

    // shelves full of stationery
    const shelfY = [0.95, 1.55, 2.15, 2.72];
    for (const y of shelfY) this.box(4.2, 0.055, 0.36, "#a5683f", 0, y, -1.18, undefined, 0.5);
    for (const x of [-2.08, -0.7, 0.7, 2.08]) this.box(0.055, 2.0, 0.34, "#8d5533", x, 1.82, -1.18);
    for (let s = 0; s < 4; s++) {
      let x = -1.98;
      while (x < 1.96) {
        const bay = this.r();
        const y = shelfY[s] + 0.028;
        if (bay < 0.4) {
          const n = 3 + Math.floor(this.r() * 5);
          for (let i = 0; i < n && x < 1.96; i++) {
            const h = 0.3 + this.r() * 0.16,
              c = pick();
            this.box(0.07, h, 0.24, c, x, y + h / 2, -1.18);
            this.box(0.072, 0.05, 0.245, "#fdf3e2", x, y + h * 0.68, -1.18);
            x += 0.082;
          }
          x += 0.08;
        } else if (bay < 0.62) {
          const c = pick();
          this.cyl(0.11, 0.2, c, x + 0.1, y + 0.1, -1.14, undefined, 16);
          for (let i = 0; i < 7; i++) {
            const p = this.pencilMesh(pick(), 0.26);
            p.position.set(x + 0.1 + (this.r() - 0.5) * 0.13, y + 0.25, -1.14 + (this.r() - 0.5) * 0.1);
            p.rotation.z = (this.r() - 0.5) * 0.5;
            this.group.add(p);
          }
          x += 0.3;
        } else if (bay < 0.82) {
          for (let i = 0; i < 6; i++) this.box(0.34, 0.028, 0.26, i % 3 ? "#fbf6ec" : pick(), x + 0.18 + (this.r() - 0.5) * 0.03, y + 0.016 + i * 0.031, -1.16);
          x += 0.46;
        } else {
          for (let i = 0; i < 3; i++) {
            const m = this.cyl(0.034, 0.3, pick(), x + 0.04 + i * 0.085, y + 0.15, -1.14);
            this.cyl(0.036, 0.09, "#2f2a38", 0, 0.14, 0, m);
          }
          this.box(0.16, 0.09, 0.1, "#f08ca0", x + 0.32, y + 0.045, -1.1);
          this.box(0.17, 0.05, 0.11, "#4d78c2", x + 0.32, y + 0.115, -1.1);
          x += 0.5;
        }
      }
    }
    // school bags
    for (const [x, c] of [[-1.72, "#d65a74"], [-1.18, "#3f7fae"], [-0.66, "#e7a33e"]] as const) {
      const bag = new THREE.Group();
      this.box(0.46, 0.52, 0.24, c, 0, 0.26, 0, bag, 0.85, 0.11);
      this.box(0.34, 0.22, 0.08, c, 0, 0.17, 0.14, bag, 0.85, 0.035);
      this.box(0.3, 0.014, 0.01, "#fbe7c6", 0, 0.25, 0.186, bag);
      this.add(new THREE.TorusGeometry(0.09, 0.022, 8, 20, Math.PI), this.mat(c, 0.8), 0, 0.52, 0, bag);
      bag.position.set(x, 0, -0.78);
      bag.rotation.y = 0.12;
      this.group.add(bag);
    }
    // rulers hanging, and a rotating display of cards
    for (let i = 0; i < 4; i++) {
      const rl = this.box(0.09, 0.85, 0.012, ["#f4d58d", "#8fc1b5", "#ef9f87", "#c59ad6"][i], -2.11, 1.75, -0.2 + i * 0.17);
      rl.rotation.y = Math.PI / 2;
      for (let k = 0; k < 14; k++) this.box(k % 5 ? 0.025 : 0.045, 0.006, 0.004, "#4a3550", -2.098, 1.38 + k * 0.056, -0.17 + i * 0.17).rotation.y = Math.PI / 2;
    }
    this.cyl(0.02, 1.1, "#c9a15b", 1.72, 0.55, -0.6);
    for (let i = 0; i < 9; i++) {
      const c = this.box(0.16, 0.22, 0.012, pick(), 1.72 + Math.cos(i * 2.1) * 0.13, 0.55 + Math.floor(i / 3) * 0.27, -0.6 + Math.sin(i * 2.1) * 0.13);
      c.rotation.y = -i * 2.1 + Math.PI / 2;
    }

    // two small figures working together — deliberately faceless
    const person = (x: number, z: number, body: string, hair: string, long: boolean, name: string) => {
      const g = new THREE.Group();
      this.cyl(0.19, 0.62, body, 0, 0.72, 0, g, 16, 0.12);
      for (const s of [-0.07, 0.07]) this.cyl(0.05, 0.44, "#4b3f5c", s, 0.22, 0, g);
      this.add(new THREE.SphereGeometry(0.17, 20, 16), this.mat("#e9bd98", 0.8), 0, 1.22, 0, g);
      const h = this.add(new THREE.SphereGeometry(0.185, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), this.mat(hair, 0.9), 0, 1.25, -0.012, g);
      h.rotation.x = -0.28;
      if (long) this.add(new THREE.CapsuleGeometry(0.15, 0.3, 6, 16), this.mat(hair, 0.9), 0, 1.08, -0.085, g);
      for (const s of [-1, 1]) {
        const arm = this.cyl(0.036, 0.4, body, s * 0.18, 0.82, 0.05, g);
        arm.rotation.z = s * 0.35;
        arm.rotation.x = -0.45;
      }
      const label = this.panel(0.34, 0.13, 128, 48, (c) => {
        c.fillStyle = "#fff6e6";
        c.fillRect(0, 0, 128, 48);
        c.fillStyle = "#6b3421";
        c.font = `600 36px ${HAND}`;
        c.textAlign = "center";
        c.fillText(name, 64, 36);
      });
      label.mesh.position.set(0, 0.88, 0.19);
      g.add(label.mesh);
      g.position.set(x, 0, z);
      this.group.add(g);
      return g;
    };
    person(0.25, -0.42, "#4a86b0", "#241712", false, loveLetter.sender).name = "sender";
    person(0.82, -0.35, "#e27f9a", "#2a1610", true, loveLetter.recipient).name = "recipient";

    // sales counter
    this.box(2.3, 0.82, 0.55, "#b77a4c", 0.62, 0.41, 0.42, undefined, 0.55, 0.03);
    this.box(2.46, 0.07, 0.68, "#6d3f28", 0.62, 0.86, 0.42, undefined, 0.3);
    for (let i = 0; i < 6; i++) this.box(0.3, 0.6, 0.02, "#a56a40", -0.33 + i * 0.38, 0.42, 0.7);
    const top = 0.9;

    // cash register
    this.box(0.46, 0.2, 0.38, "#3b7f86", 1.5, top + 0.1, 0.34);
    const screen = this.box(0.3, 0.14, 0.05, "#22303a", 1.5, top + 0.32, 0.2);
    screen.rotation.x = -0.2;
    for (let i = 0; i < 12; i++) this.box(0.055, 0.025, 0.045, "#f6e7d6", 1.37 + (i % 4) * 0.085, top + 0.21, 0.3 + Math.floor(i / 4) * 0.07);
    // receipt that prints out of the register
    const rc = this.panel(0.46, 0.6, 360, 470, (g) => {
      g.fillStyle = "#fffaf0";
      g.fillRect(0, 0, 360, 470);
      g.fillStyle = "#4a2f2a";
      g.textAlign = "center";
      const L = loveLetter.shop.receipt;
      g.font = `600 58px ${HAND}`;
      g.fillText(L[0], 180, 74);
      g.font = `500 44px ${HAND}`;
      g.fillText(L[1], 180, 150);
      g.fillText(L[2], 180, 210);
      g.setLineDash([9, 7]);
      g.beginPath();
      g.moveTo(24, 260);
      g.lineTo(336, 260);
      g.stroke();
      const words = L[3].split(" ");
      g.fillText(words.slice(0, 2).join(" "), 180, 320);
      g.fillText(words.slice(2).join(" "), 180, 376);
      g.font = `500 30px ${HAND}`;
      g.fillText("♡ ♡ ♡", 180, 440);
    });
    rc.mesh.position.y = 0.3;
    this.receipt.add(rc.mesh);
    this.receipt.position.set(1.5, top + 0.2, 0.66);
    this.receipt.scale.set(1, 0.001, 1);
    this.receipt.visible = false;
    this.group.add(this.receipt);
    this.tag("counter", this.receipt, 0.55, 0.45, 0.5, V(1.55, top + 0.12, 0.45));

    // calculator, facing the customer
    const calc = new THREE.Group();
    this.box(0.46, 0.34, 0.05, "#34303e", 0, 0, 0, calc);
    const disp = this.panel(0.41, 0.1, 410, 100, () => undefined, false);
    disp.mesh.position.set(0, 0.09, 0.029);
    calc.add(disp.mesh);
    this.calcCtx = disp.ctx;
    this.calcTex = disp.tex;
    this.drawCalc("0");
    for (let i = 0; i < 12; i++) this.box(0.072, 0.042, 0.02, i % 4 === 3 ? "#f29db0" : "#efe6da", -0.147 + (i % 4) * 0.098, 0.0 - Math.floor(i / 4) * 0.057, 0.032, calc);
    calc.position.set(0.56, top + 0.15, 0.7);
    calc.rotation.x = -0.45;
    this.group.add(calc);
    this.tag("calculator", calc, 0.48, 0.38, 0.25, V(0.56, top + 0.15, 0.72));

    // paper + the writing pencil
    const paper = this.panel(0.52, 0.38, 520, 380, (g) => {
      g.fillStyle = "#fffdf6";
      g.fillRect(0, 0, 520, 380);
      g.strokeStyle = "rgba(90,130,190,0.35)";
      for (let y = 60; y < 380; y += 44) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(520, y);
        g.stroke();
      }
    });
    paper.mesh.rotation.x = -Math.PI / 2 + 0.5;
    paper.mesh.position.set(-0.12, top + 0.11, 0.55);
    this.paper = paper.mesh;
    this.paperCtx = paper.ctx;
    this.paperTex = paper.tex;
    this.group.add(paper.mesh);
    const wp = this.pencilMesh("#f2b134", 0.42);
    wp.rotation.z = Math.PI;
    this.pencil.add(wp);
    this.pencil.position.set(0.16, top + 0.04, 0.68);
    this.pencil.rotation.z = Math.PI / 2;
    this.group.add(this.pencil);
    this.tag("pencil", this.pencil, 0.55, 0.3, 0.34, V(-0.1, top + 0.14, 0.62));

    // pencil cup by the till — the butterfly's perch
    this.cyl(0.1, 0.19, "#e8798f", 1.02, top + 0.1, 0.32, undefined, 18);
    for (let i = 0; i < 6; i++) {
      const p = this.pencilMesh(pastel[i], 0.36);
      p.position.set(1.02 + Math.cos(i * 1.05) * 0.045, top + 0.3 + (i === 0 ? 0.08 : 0), 0.32 + Math.sin(i * 1.05) * 0.045);
      p.rotation.set(Math.sin(i * 1.05) * 0.14, 0, -Math.cos(i * 1.05) * 0.14);
      this.group.add(p);
    }
    this.perch.set(1.08, top + 0.66, 0.34).add(SHOP_ORIGIN);

    // desk lamp
    this.cyl(0.13, 0.04, "#c9a15b", -0.56, top + 0.02, 0.24, undefined, 20);
    this.cyl(0.016, 0.42, "#c9a15b", -0.56, top + 0.23, 0.24);
    this.cyl(0.17, 0.15, "#f3c6a5", -0.5, top + 0.48, 0.26, undefined, 20, 0.07).rotation.z = -0.3;
    const bulb = glow("#ffc978", 0.9, 0.55);
    bulb.position.set(-0.48, top + 0.4, 0.3);
    this.group.add(bulb);
    const lamp = new THREE.PointLight("#ffbd70", 1.1, 2.4);
    lamp.position.copy(bulb.position);
    this.group.add(lamp);

    // the handwritten notebook, front and centre on a little table
    this.box(1.15, 0.06, 0.66, "#8d5533", -1.18, 0.66, 1.08);
    for (const x of [-1.68, -0.68]) for (const z of [0.82, 1.34]) this.cyl(0.028, 0.65, "#6d3f28", x, 0.32, z);
    const nb = new THREE.Group();
    this.box(0.54, 0.035, 0.68, "#9d3552", 0, 0, 0, nb);
    const text = this.panel(0.5, 0.64, 500, 640, (g) => {
      g.fillStyle = "#fffaf0";
      g.fillRect(0, 0, 500, 640);
      g.fillStyle = "#3c2b5a";
      g.font = `500 41px ${HAND}`;
      loveLetter.shop.notebook.forEach((l, i) => g.fillText(l, 30, 100 + i * 82));
    });
    text.mesh.rotation.x = -Math.PI / 2;
    text.mesh.position.y = 0.022;
    nb.add(text.mesh);
    this.cover.position.set(-0.27, 0.05, 0);
    this.box(0.54, 0.02, 0.68, "#b34466", 0.27, 0, 0, this.cover);
    const label = this.panel(0.34, 0.16, 256, 120, (g) => {
      g.fillStyle = "#fbe9cf";
      g.fillRect(0, 0, 256, 120);
      g.fillStyle = "#6b2138";
      g.font = `600 52px ${HAND}`;
      g.textAlign = "center";
      g.fillText("A7lemna", 128, 76);
    });
    label.mesh.rotation.x = -Math.PI / 2;
    label.mesh.position.set(0.27, 0.012, -0.08);
    this.cover.add(label.mesh);
    nb.add(this.cover);
    for (let i = 0; i < 3; i++) {
      const page = new THREE.Group();
      page.position.set(-0.26, 0.026 + i * 0.004, 0);
      const sheet = this.add(new THREE.PlaneGeometry(0.5, 0.64, 10, 1), this.mat("#fdf6e8", 0.95, 0, { side: THREE.DoubleSide }), 0.25, 0, 0, page);
      sheet.rotation.x = -Math.PI / 2;
      page.visible = false;
      this.pages.push(page);
      nb.add(page);
    }
    nb.position.set(-1.18, 0.72, 1.08);
    nb.rotation.y = 0.08;
    nb.name = "notebook";
    this.group.add(nb);
    this.tag("notebook", nb, 0.7, 0.3, 0.75, V(-1.18, 0.78, 1.08));

    // coloured pencils and a drawing sheet on a second little table
    this.box(0.95, 0.06, 0.6, "#8d5533", 1.42, 0.5, 1.22);
    for (const x of [1.02, 1.82]) for (const z of [0.98, 1.46]) this.cyl(0.026, 0.48, "#6d3f28", x, 0.24, z);
    const draw = this.panel(0.5, 0.46, 500, 460, (g) => {
      g.fillStyle = "#fffdf6";
      g.fillRect(0, 0, 500, 460);
    });
    draw.mesh.rotation.x = -Math.PI / 2 + 0.55;
    draw.mesh.position.set(1.27, 0.67, 1.2);
    this.drawCtx = draw.ctx;
    this.drawTex = draw.tex;
    this.group.add(draw.mesh);
    ["#d83a5c", "#f2a33c", "#3a9c6c", "#3a6fd8", "#8b4fc4", "#e8679a"].forEach((c, i) => {
      const p = this.pencilMesh(c, 0.32);
      p.rotation.x = Math.PI / 2 - 0.15;
      p.position.set(1.6 + i * 0.055, 0.565, 1.22);
      this.colored.push(p);
      this.group.add(p);
    });
    this.tag("colors", draw.mesh, 0.95, 0.4, 0.6, V(1.45, 0.66, 1.22));

    // neighbourhood: potted jasmine and bougainvillea, a lantern
    for (const [x, c] of [[-2.45, "#ffffff"], [2.45, "#ff5fa0"]] as const) {
      this.cyl(0.17, 0.34, "#c0704a", x, 0.05, 1.85, undefined, 16, 0.23);
      for (let i = 0; i < 46; i++) {
        const a = this.r() * 7,
          h = this.r();
        const leaf = this.add(new THREE.SphereGeometry(0.07, 7, 5), this.mat(i % 3 ? "#4f8a4c" : c, 0.8), x + Math.cos(a) * 0.26 * this.r(), 0.3 + h * (c === "#ffffff" ? 0.8 : 2.2), 1.82 + Math.sin(a) * 0.2 * this.r());
        leaf.scale.y = 0.6;
      }
    }

    // rose petals that part like architectural curtains
    const petals = rosePetals(523, 30);
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const p = petals[22 + k * 2];
        const geo = new THREE.PlaneGeometry(2, 1, 18, 18);
        const pos = geo.attributes.position as THREE.BufferAttribute,
          uv = geo.attributes.uv as THREE.BufferAttribute;
        const col = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const u = uv.getX(i) * 2 - 1,
            v = uv.getY(i);
          const q = petalPoint(u, v, { a: [0, p.a[1], 1.3, 1], b: p.b }, 0.9);
          pos.setXYZ(i, -q[2] * 2.3, q[1] * 4.6 + v * 0.9 - 0.5, -q[0] * 0.6 + k * 0.1);
          const c = new THREE.Color("#8e2f3c").lerp(new THREE.Color("#f0a58c"), smooth(v, 0.1, 1));
          if (v > 0.96 || Math.abs(u) > 0.95) c.lerp(new THREE.Color("#ffe1ae"), 0.6);
          c.toArray(col, i * 3);
        }
        geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, emissive: "#3a0c16" }));
        m.position.set(side * (0.35 + k * 0.45), -0.3 + (k % 2) * 0.35, 2.3 + k * 0.05);
        m.rotation.z = -side * k * 0.09;
        g.add(m);
      }
      g.userData.side = side;
      this.curtains.push(g);
      this.group.add(g);
    }

    // notebook pages that become petals on the way out
    this.scraps = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.14, 0.18, 2, 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), low ? 70 : 160);
    for (let i = 0; i < this.scraps.count; i++) this.scraps.setColorAt(i, new THREE.Color("#fdf6e8"));
    this.scraps.visible = false;
    this.scraps.frustumCulled = false;
    this.group.add(this.scraps);

    this.mergeStatic();

    this.dust = sparkles(low ? 30 : 80, "#ffd9a0", V(5, 3.5, 3), 0.05, 0.2);
    this.dust.points.position.set(0, 1.8, 1);
    this.group.add(this.dust.points);
  }

  /** Hundreds of small props become one mesh per material: a phone draws dozens, not a thousand. */
  private mergeStatic() {
    const moving = new Set<THREE.Object3D>([this.door, this.pencil, this.cover, this.receipt, this.scraps, this.paper, ...this.pages, ...this.colored, ...this.curtains, ...this.targets]);
    const bell = this.group.getObjectByName("bell");
    if (bell) moving.add(bell);
    this.group.updateMatrixWorld(true);
    const inverse = this.group.matrixWorld.clone().invert();
    const batches = new Map<THREE.Material, THREE.Mesh[]>();
    const visit = (o: THREE.Object3D) => {
      if (moving.has(o)) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && !m.material.transparent) {
        const list = batches.get(m.material) ?? [];
        list.push(m);
        batches.set(m.material, list);
      }
      o.children.forEach(visit);
    };
    this.group.children.forEach(visit);
    for (const [material, meshes] of batches) {
      if (meshes.length < 2) continue;
      // a mesh that carries children (a marker's cap) stays as an empty carrier
      const parts = meshes.map((m) => (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(inverse.clone().multiply(m.matrixWorld)));
      const merged = mergeGeometries(parts, false);
      parts.forEach((g) => g.dispose());
      if (!merged) continue;
      const out = new THREE.Mesh(merged, material);
      out.castShadow = out.receiveShadow = true;
      this.group.add(out);
      for (const m of meshes) {
        m.geometry.dispose();
        if (m.children.length) m.geometry = new THREE.BufferGeometry();
        else m.removeFromParent();
      }
    }
  }

  private drawCalc(text: string) {
    const g = this.calcCtx;
    g.fillStyle = "#c9e4c6";
    g.fillRect(0, 0, 410, 100);
    g.fillStyle = "#1e3a2a";
    g.font = `600 52px ${HAND}`;
    g.textAlign = "right";
    g.textBaseline = "middle";
    g.fillText(text, 394, 54);
    this.calcTex.needsUpdate = true;
  }

  pick(ray: THREE.Raycaster): ShopItem | null {
    const hit = ray.intersectObjects(this.targets, false)[0];
    return (hit?.object.userData.item as ShopItem) ?? null;
  }

  use(id: ShopItem) {
    this.state[id] = 0;
    this.onSound?.(id === "door" ? "door" : id === "pencil" || id === "colors" ? "pencil" : id === "calculator" ? "click" : id === "notebook" ? "page" : "paper");
  }

  /** local positions used to frame each object */
  focusPoint(id: ShopItem): THREE.Vector3 {
    const p: Record<ShopItem, [number, number, number]> = {
      door: [-1.57, 1.4, 1.6],
      pencil: [-0.1, 1.05, 0.6],
      notebook: [-1.18, 0.72, 1.08],
      calculator: [0.56, 1.06, 0.7],
      colors: [1.3, 0.68, 1.2],
      counter: [1.5, 1.38, 0.6],
    };
    return V(...p[id]).add(SHOP_ORIGIN);
  }

  private drawPencilWriting(k: number) {
    const g = this.paperCtx;
    g.save();
    g.beginPath();
    g.rect(0, 0, 90 + k * 360, 380);
    g.clip();
    g.fillStyle = "#3c2b5a";
    g.font = `600 190px ${HAND}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(loveLetter.shop.writes, 260, 190);
    g.restore();
    this.paperTex.needsUpdate = true;
  }

  private drawArt(k: number) {
    const g = this.drawCtx;
    g.fillStyle = "#fffdf6";
    g.fillRect(0, 0, 500, 460);
    g.lineCap = "round";
    const stroke = (from: number, color: string, w: number, pts: (t: number) => [number, number]) => {
      const t1 = THREE.MathUtils.clamp((k - from) * 5, 0, 1);
      if (t1 <= 0) return;
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      for (let i = 0; i <= 60 * t1; i++) g[i ? "lineTo" : "moveTo"](...pts(i / 60));
      g.stroke();
    };
    stroke(0, "#3a9c6c", 9, (t) => [170 + Math.sin(t * 3) * 14, 420 - t * 210]);
    stroke(0.15, "#3a9c6c", 8, (t) => [170 + Math.sin(t * Math.PI) * 70, 340 - t * 40 - Math.sin(t * 2 * Math.PI) * 30]);
    stroke(0.3, "#d83a5c", 10, (t) => {
      const a = t * Math.PI * 7,
        r = 8 + t * 82;
      return [178 + Math.cos(a) * r, 160 + Math.sin(a) * r * 0.78];
    });
    for (const s of [-1, 1]) {
      stroke(0.55, "#3a6fd8", 8, (t) => {
        const a = t * Math.PI * 2;
        return [380 + s * (1 - Math.cos(a)) * 38, 120 - Math.sin(a) * 50];
      });
      stroke(0.7, "#f2a33c", 8, (t) => {
        const a = t * Math.PI * 2;
        return [380 + s * (1 - Math.cos(a)) * 26, 165 - Math.sin(a) * 28];
      });
    }
    stroke(0.8, "#4a2f4a", 9, (t) => [380, 90 + t * 110]);
    this.drawTex.needsUpdate = true;
  }

  update(dt: number, time: number) {
    const s = this.state;
    for (const k of Object.keys(s) as ShopItem[]) if (s[k] >= 0) s[k] += dt;
    this.curtain = damp(this.curtain, this.curtainTarget, 1.3, dt);
    for (const c of this.curtains) {
      const side = c.userData.side as number;
      const o = this.curtain;
      c.position.set(side * o * 3.8, o * o * 0.4, -o * 0.5);
      c.rotation.y = side * o * 1.1;
      c.visible = o < 0.985;
    }
    // door swings, rings, and settles ajar
    this.door.rotation.y = damp(this.door.rotation.y, s.door >= 0 ? -0.75 - Math.sin(s.door * 6) * Math.exp(-s.door * 1.8) * 0.2 : 0, 3, dt);
    const bell = this.group.getObjectByName("bell")!;
    bell.rotation.z = s.door >= 0 ? Math.sin(s.door * 18) * Math.exp(-s.door * 2) * 0.6 : 0;

    if (s.pencil >= 0) {
      const t = s.pencil;
      const lift = smooth(t, 0, 0.9);
      const write = smooth(t, 1.0, 3.6);
      const rest = V(0.16, 0.94, 0.68);
      const p = V(-0.3 + write * 0.36, 1.27 + Math.sin(write * 26) * 0.03 * (write < 1 ? 1 : 0), 0.6 + Math.sin(write * 40) * 0.015);
      this.pencil.position.lerpVectors(rest, p, lift);
      this.pencil.rotation.z = THREE.MathUtils.lerp(Math.PI / 2, -0.45, lift);
      this.pencil.rotation.x = lift * 0.35;
      if (t > 1 && t < 4) this.drawPencilWriting(write);
      this.paper.position.y = 1.01 + lift * 0.06;
    }
    if (s.notebook >= 0) {
      const t = s.notebook;
      const open = this.dissolving ? 1 - smooth(this.dissolve, 0, 0.3) : smooth(t, 0, 1.1);
      this.cover.rotation.z = open * Math.PI * 0.985;
      this.pages.forEach((page, i) => {
        const k = smooth(t, 0.7 + i * 0.35, 1.7 + i * 0.35);
        page.visible = k > 0 && k < 0.99;
        page.rotation.z = k * Math.PI;
        const geo = (page.children[0] as THREE.Mesh).geometry as THREE.PlaneGeometry;
        const pos = geo.attributes.position as THREE.BufferAttribute;
        for (let v = 0; v < pos.count; v++) pos.setZ(v, Math.sin((pos.getX(v) / 0.5 + 0.5) * Math.PI) * Math.sin(k * Math.PI) * 0.09);
        pos.needsUpdate = true;
      });
    }
    if (s.calculator >= 0) {
      const full = loveLetter.shop.calculator;
      const n = Math.floor(s.calculator * 9);
      if (n <= full.length + 1) this.drawCalc(full.slice(0, Math.max(1, n)));
    }
    if (s.colors >= 0) {
      this.drawArt(Math.min(1, s.colors / 4));
      this.colored.forEach((p, i) => {
        const k = smooth(s.colors - i * 0.5, 0, 0.5) * (1 - smooth(s.colors - i * 0.5, 0.7, 1.2));
        p.position.set(1.6 + i * 0.055 - k * (0.35 + i * 0.05), 0.565 + k * 0.35, 1.22);
        p.rotation.x = Math.PI / 2 - 0.15 + k * 1.4;
        p.rotation.z = k * 0.5;
      });
    }
    if (s.counter >= 0) {
      const k = smooth(s.counter, 0.1, 1.6);
      this.receipt.visible = true;
      this.receipt.scale.y = Math.max(0.001, k);
      this.receipt.position.set(1.5, 1.1 + k * 0.05, 0.66);
    }
    if (this.dissolving) {
      this.dissolve = Math.min(1, this.dissolve + dt / 4);
      this.scraps.visible = true;
      const m = new THREE.Object3D(),
        c = new THREE.Color(),
        paper = new THREE.Color("#fdf6e8"),
        rose = new THREE.Color("#ef8f86");
      for (let i = 0; i < this.scraps.count; i++) {
        const h = (i * 0.6180339) % 1,
          k = smooth(this.dissolve, h * 0.4, h * 0.4 + 0.6);
        const a = i * 2.4 + k * 5 + time * 0.4;
        m.position.set(-1.18 + Math.cos(a) * k * (0.5 + h * 2.6) + k * 1.1, 0.78 + k * (0.6 + h * 2.2) + Math.sin(a * 1.7) * 0.2 * k, 1.08 + Math.sin(a) * k * 1.6);
        m.rotation.set(a, a * 0.7, k * 6 + i);
        m.scale.setScalar(k > 0 ? 0.6 + h * 0.8 : 0.001);
        m.updateMatrix();
        this.scraps.setMatrixAt(i, m.matrix);
        this.scraps.setColorAt(i, c.copy(paper).lerp(rose, smooth(k, 0.3, 0.9)));
      }
      this.scraps.instanceMatrix.needsUpdate = true;
      this.scraps.instanceColor!.needsUpdate = true;
      this.curtainTarget = this.dissolve > 0.55 ? 0 : 1;
    }
    this.dust.uniforms.uTime.value = time;
  }

  dispose() {
    disposeTree(this.group);
  }
}
