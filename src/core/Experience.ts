/**
 * The engine: scene graph, clock, garden layout, worlds, the butterfly's behaviour,
 * interaction and UI state. The story lives in story/script.ts, the words in content/.
 */
import * as THREE from "three";
import { loveLetter, quotes, type QuoteId } from "../content/loveLetter";
import { buildAtlas, FONT_FAMILY, type GlyphAtlas } from "../typography/atlas";
import { Rose, type Uniforms } from "../garden/rose";
import { staticGlyphMesh } from "../garden/stem";
import { shapeGeometry, WordCloud } from "../typography/wordCloud";
import { TextStage, type Zone } from "../typography/textStage";
import { background, DayLights, DriftingPetals, dust, farLetters, goldenThread, ribbon } from "../scene/atmosphere";
import { Post } from "../render/post";
import { CameraDirector, type Shot } from "./cameraDirector";
import { Score, type Sfx } from "../audio/score";
import { elapsedSince, storyDayLabel, tunisHour, dayNumberOf, zonedInstant } from "./time";
import { buildStory, type Scene } from "../story/script";
import { BirthSwarm, Butterfly, type Mood } from "../butterfly/Butterfly";
import { Lake } from "../worlds/lake";
import { Shop, SHOP_ORIGIN, type ShopItem } from "../worlds/shop";
import { Mirror, MIRROR_ORIGIN } from "../worlds/mirror";
import { HeartStreams, heartCenter } from "../worlds/heart";
import { SecretLetter } from "../worlds/letter";
import { GardenExtras } from "../worlds/extras";
import { clearProgress, loadProgress, saveProgress, type Memory, type Progress } from "./storage";

export type Tier = "low" | "medium" | "high";
export type WorldName = "garden" | "heart" | "lake" | "shop" | "mirror";

export interface Chip {
  id: string;
  label: string;
  done?: boolean;
}

export interface UIState {
  scene: number;
  beat: number;
  chapter: number;
  cta: string | null;
  canBack: boolean;
  sound: boolean;
  auto: boolean;
  paused: boolean;
  secret: "none" | "available" | "open";
  free: boolean;
  focused: number;
  visited: number;
  reduced: boolean;
  atEnd: boolean;
  started: boolean;
  chips: Chip[];
  hint: string | null;
  world: WorldName;
  letter: "none" | "offered" | "open";
  photo: boolean;
  realtime: boolean;
  completed: boolean;
}

export interface Options {
  film?: boolean;
  manual?: boolean;
  tier?: Tier;
  reduced?: boolean;
}

/** what the butterfly is doing when nobody is calling it */
export type Home =
  | { kind: "none" }
  | { kind: "air"; spots?: [number, number][]; mood?: Mood; span?: number }
  | { kind: "rose"; i: number }
  | { kind: "point"; at: () => THREE.Vector3; scale: number; mood: Mood };

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const ROSES = loveLetter.chapters.length;
export const UNWRITTEN = ROSES;
export const SCENE = { opening: 0, unwritten: ROSES + 1, finale: ROSES + 2 };
export const GARDEN = [V(-12.6, 0, -3.4), V(-8.4, 0.5, -1.4), V(-4.2, -0.2, 0), V(0, 0.3, -0.4), V(4.2, -0.1, -0.4), V(8.4, 0.4, -1.8), V(12.6, 0, -3.6), V(0.05, -1.25, 1.45)];
const BOUQUET = [V(0, 0.3, 0.85), V(0.05, 2.15, -0.6), V(-1.5, 1.42, -0.2), V(1.52, 1.45, -0.28), V(-1.6, -0.12, 0.3), V(1.62, -0.05, 0.25), V(-0.82, -1.22, 0.85), V(0.95, -1.28, 1.5)];
const BQ_SCALE = [0.95, 0.8, 0.82, 0.82, 0.8, 0.82, 0.74, 0.62];
export const TIE = V(0, -3.25, 0);
const BUD_STAGE = V(0.05, -0.35, 4.3);

export function detectTier(): Tier {
  const q = new URLSearchParams(location.search).get("q");
  if (q === "low" || q === "medium" || q === "high") return q;
  const touch = matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
  if (mem <= 2 || (cores <= 4 && mem <= 3)) return "low";
  return touch || cores <= 4 ? "medium" : "high";
}

export class Experience {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(35, 1, 0.1, 160);
  director = new CameraDirector();
  atlas!: GlyphAtlas;
  text!: TextStage;
  post: Post;
  roses: Rose[] = [];
  shared: Uniforms;
  butterfly!: Butterfly;
  home: Home = { kind: "none" };
  birth: BirthSwarm | null = null;
  lake: Lake | null = null;
  shop: Shop | null = null;
  mirror: Mirror | null = null;
  heart: HeartStreams | null = null;
  letter: SecretLetter | null = null;
  extras!: GardenExtras;
  world: WorldName = "garden";
  bg!: ReturnType<typeof background>;
  gold!: ReturnType<typeof dust>;
  bokeh!: ReturnType<typeof dust>;
  far!: THREE.Object3D;
  petals!: DriftingPetals;
  ribbon!: ReturnType<typeof ribbon>;
  thread!: ReturnType<typeof goldenThread>;
  days!: DayLights;
  nameCloud!: WordCloud;
  bigE!: THREE.Mesh;
  seed!: THREE.Sprite;
  seedTarget = 0;
  dateMark!: THREE.Mesh;
  dateTarget = 0;
  score: Score | null = null;
  progress: Progress = loadProgress();

  story: Scene[] = [];
  sceneIndex = 0;
  beatIndex = 0;
  beatTime = 0;
  time = 0;
  bouquet = 0;
  bouquetTarget = 0;
  budForward = 0;
  budForwardTarget = 0;
  warmth = 0;
  warmthTarget = 0;
  visited = new Set<number>();
  free = false;
  focused = -1;
  secretFor = -1;
  auto = false;
  paused = false;
  sound = false;
  started = false;
  reduced = false;
  photo = false;
  realtime = false;
  chips: Chip[] = [];
  hint: string | null = null;
  letterState: "none" | "offered" | "open" = "none";
  private letterTime = 0;
  private letterHinted = false;
  private portalState: { t: number; dur: number; mid: (() => void) | null } | null = null;

  res = new THREE.Vector2(1, 1);
  private listeners = new Set<(s: UIState) => void>();
  private lastState = "";
  private raf = 0;
  private lastFrame = 0;
  private disposed = false;
  private observer: ResizeObserver;
  readonly tier: Tier;
  private pixelScale = 1;
  private slowFor = 0;
  private lodBase = 1;
  private ring: HTMLDivElement;
  private counterText = "";
  private press: { x: number; y: number; t: number; moved: number; rose: number; fired: boolean; id: number } | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private finger = { x: 0, y: 0, moved: -99, still: 0, down: false };
  private airSpot = 0;
  private airClock = 0;
  private extraTimers: { t: number; fn: () => void }[] = [];
  /** frames-per-second samples of real animation frames, for honest measurement */
  fps = 0;

  static async create(canvas: HTMLCanvasElement, textRoot: HTMLElement, opts: Options = {}) {
    await Promise.all([
      document.fonts.load(`600 42px "${FONT_FAMILY}"`),
      document.fonts.load(`italic 600 42px "${FONT_FAMILY}"`),
      document.fonts.load(`500 20px "${FONT_FAMILY}"`),
      document.fonts.load(`italic 500 20px "${FONT_FAMILY}"`),
      document.fonts.load(`500 30px "Caveat"`),
      document.fonts.load(`600 30px "Caveat"`),
    ]).catch(() => undefined);
    return new Experience(canvas, textRoot, opts);
  }

  private constructor(
    private canvas: HTMLCanvasElement,
    private textRoot: HTMLElement,
    private opts: Options,
  ) {
    this.tier = opts.tier ?? detectTier();
    this.reduced = opts.reduced ?? false;
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", alpha: false });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.enabled = this.tier !== "low";
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.post = new Post(this.renderer, this.tier === "high" ? 4 : this.tier === "medium" ? 2 : 0, this.tier !== "low");
    this.atlas = buildAtlas();
    this.shared = {
      uTime: { value: 0 },
      uAtlas: { value: this.atlas.texture },
      uRows: { value: this.atlas.rows },
      uPointer: { value: new THREE.Vector2(9, 9) },
      uPointerStr: { value: 0 },
      uWave: { value: new THREE.Vector3(0, 0, 99) },
      uAspect: { value: 1 },
      uFocus: { value: 10 },
      uMotion: { value: this.reduced ? 0.12 : 1 },
      uPix: { value: 500 },
      uDpr: { value: 1 },
    };
    this.director.reduced = this.reduced;
    this.text = new TextStage(textRoot, this.scene, this.atlas, this.shared, this.res);
    this.text.reduced = this.reduced;
    this.ring = document.createElement("div");
    this.ring.className = "hold-ring";
    textRoot.parentElement!.appendChild(this.ring);
    this.build();
    this.story = buildStory(this);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas.parentElement!);
    this.resize();
    this.bind();
    this.director.pose = { target: GARDEN[0].clone().add(V(0, 6, 0)), az: 0, el: 0.02, dist: 30, sx: 0, sy: 0 };
    if (opts.film) {
      this.auto = true;
      this.started = true;
    }
    this.goto(0, 0);
    this.step(0);
    if (!opts.manual) this.raf = requestAnimationFrame(this.loop);
  }

  /* ───────────────────────── construction ───────────────────────── */

  private build() {
    const L = loveLetter;
    const low = this.tier === "low";
    const density = this.tier === "high" ? 1 : this.tier === "medium" ? 0.66 : 0.4;
    const allText = L.chapters.map((c) => c.narration.join(" ")).join(" ").replace(/\n/g, " ");
    this.bg = background(this.shared);
    this.scene.add(this.bg.mesh);
    this.far = farLetters(this.shared, this.atlas, allText, low ? 220 : 520);
    this.scene.add(this.far);
    this.gold = dust(this.shared, low ? 260 : 700, 11, 0.06, 0.75, V(44, 14, 16), 0);
    this.bokeh = dust(this.shared, low ? 18 : 44, 23, 0.75, 0.075, V(50, 16, 10), 1);
    this.bokeh.points.position.z = -9;
    this.scene.add(this.gold.points, this.bokeh.points);

    // each rose is written from its own chapter's words
    const chapterWords = [
      [quotes.sbah.text],
      [quotes.warda.text, "Farachaa"],
      ["Bibi rou7i M3ak Dima Far7a N7ebek"],
      [quotes.gamra.text, quotes.rouhGamra.text],
      [quotes.maktba1.text, quotes.maktba3.text],
      [quotes.hnin.text, "3inaya"],
      [quotes.akther1.text, quotes.akther2.text],
    ];
    L.chapters.forEach((ch, i) => {
      const text = [...ch.narration, ...(chapterWords[i] ?? []), ch.title].join(" ").replace(/\n/g, " ");
      this.roses.push(new Rose(this.atlas, this.shared, { seed: ch.seed, palette: ch.palette, bloom: ch.bloomStage, text, density }));
    });
    const u = L.unwritten;
    // only empty shapes: the unwritten rose carries no sentences
    this.roses.push(new Rose(this.atlas, this.shared, { seed: u.seed, palette: u.palette, bloom: 0.2, text: "· ° · ˚ · ", density: density * 0.5, petals: 22, unfinished: 0.05, ghost: true }));
    this.roses.forEach((r) => this.scene.add(r.head, r.stem.group));

    const c = GARDEN[0].clone().add(V(0, 6, 0));
    const spacing = low ? 7.6 : 6.2;
    this.nameCloud = new WordCloud(this.shared, shapeGeometry(this.atlas, L.recipient, L.opening.lines.join(" "), 5.2, c, spacing * 0.62, 3), "#ffd8e8", "#f3b9a0", 0.16 * (spacing / 6.2));
    this.scene.add(this.nameCloud.mesh);

    // the very first letter
    const bigU = { ...this.shared, uGrow: { value: 1 }, uFade: { value: 0 }, uSize: { value: 2 }, uColorA: { value: new THREE.Color("#ffd27a") }, uColorB: { value: new THREE.Color("#fff0d0") } };
    this.bigE = staticGlyphMesh([{ p: V(0, 0, 0), t: V(1, 0, 0), n: V(0, 0, 1), cell: this.atlas.index(L.recipient[0]), size: 1, tone: 0.5, delay: 0 }], bigU);
    this.scene.add(this.bigE);

    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,244,214,1)");
    grad.addColorStop(0.18, "rgba(233,191,131,0.75)");
    grad.addColorStop(1, "rgba(233,150,120,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    this.seed = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    this.scene.add(this.seed);

    // the date, lying in the heart of the first rose
    const dc = document.createElement("canvas");
    dc.width = 512;
    dc.height = 128;
    const d = dc.getContext("2d")!;
    d.font = `600 68px "${FONT_FAMILY}"`;
    d.textAlign = "center";
    d.textBaseline = "middle";
    d.shadowColor = "#3a0010";
    d.shadowBlur = 16;
    d.fillStyle = "#ffe6b0";
    const date = L.startDate.split("-").reverse().join(" · ");
    for (let k = 0; k < 3; k++) d.fillText(date, 256, 66);
    this.dateMark = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.27), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
    this.dateMark.renderOrder = 6;
    this.scene.add(this.dateMark);

    this.petals = new DriftingPetals(low ? 9 : 16);
    this.scene.add(this.petals.mesh);
    this.ribbon = ribbon(this.shared, this.atlas, L.finale.ribbon, TIE);
    this.scene.add(this.ribbon.mesh);
    const thread = GARDEN.slice(0, ROSES).flatMap((g0, i) => {
      const p = g0.clone().add(V(0, -2.1, 0.5));
      return i < ROSES - 1 ? [p, p.clone().lerp(GARDEN[i + 1].clone().add(V(0, -2.1, 0.5)), 0.5).add(V(0, -0.8, 0.6))] : [p];
    });
    this.thread = goldenThread(this.shared, this.atlas, thread, allText);
    this.scene.add(this.thread.mesh);

    this.days = new DayLights(this.shared, this.dayCount(), V(0, 0.7, 0));
    this.scene.add(this.days.points);

    this.butterfly = new Butterfly();
    this.butterfly.onLand = () => {
      if (this.home.kind === "rose") this.roses[this.home.i].land();
    };
    this.butterfly.onWing = () => this.sfx("wing");
    this.scene.add(this.butterfly.group, this.butterfly.trail);

    this.extras = new GardenExtras(this.atlas, low);
    this.scene.add(this.extras.group);
    this.extras.restoreFlowers(this.progress.flowers);
    this.layout();
  }

  dayCount() {
    const L = loveLetter;
    const start = zonedInstant(L.startDate, L.startTime, L.timeZone);
    return start !== null && Date.now() >= start ? elapsedSince(start, Date.now()).days + 1 : 0;
  }

  /* ───────────────────────── worlds ───────────────────────── */

  /** Enter a world. Set pieces are built on first use and released when left. */
  setWorld(name: WorldName) {
    const low = this.tier === "low";
    if (name !== "lake" && this.lake) {
      this.lake.dispose();
      this.lake = null;
    }
    if (name !== "shop" && this.shop) {
      this.shop.dispose();
      this.shop = null;
    }
    if (name !== "mirror" && this.mirror) {
      this.mirror.dispose();
      this.mirror = null;
    }
    if (name !== "heart" && this.heart) {
      this.heart.dispose();
      this.heart = null;
    }
    this.world = name;
    if (name === "lake" && !this.lake) {
      this.lake = new Lake(GARDEN[3], low);
      this.scene.add(this.lake.group);
    } else if (name === "shop" && !this.shop) {
      this.shop = new Shop(low);
      this.shop.onSound = (s) => this.sfx(s);
      this.scene.add(this.shop.group);
    } else if (name === "mirror" && !this.mirror) {
      this.mirror = new Mirror(low);
      this.mirror.onSound = (s) => this.sfx(s);
      this.scene.add(this.mirror.group);
    } else if (name === "heart" && !this.heart) {
      this.heart = new HeartStreams(this.atlas, heartCenter(GARDEN[2]), low);
      this.scene.add(this.heart.group);
    }
    this.butterfly.silver = name === "lake" ? 1 : 0;
  }

  /** a wave of warm light that carries us from one world into another */
  portal(mid: () => void, dur = 1.7) {
    if (this.reduced) return mid();
    this.portalState = { t: 0, dur, mid };
  }

  /* ───────────────────────── framing ───────────────────────── */

  get aspect() {
    return this.res.x / this.res.y;
  }
  get portrait() {
    return this.aspect < 0.9;
  }
  fit(hw: number, hh: number) {
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    return Math.max(hh / t, hw / (t * this.aspect));
  }
  hero(i: number, az = 0, el = 0.34, mul = 1, sweep = 0.028): Shot {
    return (t) => ({
      target: this.roses[i].head.position.clone().add(V(0, -0.12, 0)),
      az: az + Math.sin(t * 0.12) * sweep * 5,
      el,
      dist: this.fit(this.portrait ? 1.38 : 1.6, 1.75) * mul,
      sx: this.portrait ? 0 : 0.17,
      sy: this.portrait ? 0.11 : -0.02,
    });
  }
  wide(az = 0, el = 0.1, mul = 1, orbit = 0): Shot {
    return (t) => ({
      target: V(0, this.portrait ? 0.1 : -0.35, 0),
      az: az + Math.sin(t * 0.14) * orbit,
      el,
      dist: (this.portrait ? this.fit(3.1, 4.4) : this.fit(4.4, 3.9)) * mul,
      sx: this.portrait ? 0 : 0.16,
      sy: 0,
    });
  }
  view(target: () => THREE.Vector3, hw: number, hh: number, az = 0, el = 0.1, sy = 0.06, sway = 0.03): Shot {
    return (t) => ({ target: target(), az: az + Math.sin(t * 0.21) * sway, el, dist: this.fit(hw, hh), sx: this.portrait ? 0 : 0.14, sy: this.portrait ? sy : 0 });
  }
  shopView(item: ShopItem | null): Shot {
    if (!item) return this.view(() => SHOP_ORIGIN.clone().add(V(0, 1.55, 0.4)), this.portrait ? 2.35 : 3.4, this.portrait ? 2.7 : 3.45, 0.04, 0.17, 0.07, 0.07);
    const p = this.shop!.focusPoint(item);
    return this.view(() => p, item === "door" ? 1.1 : 0.72, item === "door" ? 1.6 : 0.8, item === "notebook" ? 0.05 : 0, item === "notebook" ? 0.95 : item === "door" ? 0.05 : 0.42, 0.08, 0.015);
  }
  mirrorView(close = false): Shot {
    return this.view(() => MIRROR_ORIGIN.clone().add(V(0, close ? 0.1 : 0, 0)), close ? 1.75 : 1.85, close ? 1.9 : 2.7, 0, close ? 0.06 : 0.03, close ? 0.08 : 0.04, close ? 0.02 : 0.05);
  }

  /* ───────────────────────── butterfly ───────────────────────── */

  /** world position of a point on screen (-1..1) at a distance from the camera */
  screenPoint(nx: number, ny: number, dist: number, out = new THREE.Vector3()) {
    out.set(nx, ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
    return out.multiplyScalar(dist).add(this.camera.position);
  }

  /** scale at which the wings span `frac` of the screen's shorter side */
  spanScale(frac: number, dist: number) {
    const h = 2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    return (frac * Math.min(h, h * this.aspect)) / 2.4;
  }

  private drive(dt: number) {
    const b = this.butterfly;
    const d = this.camera.position.distanceTo(this.director.pose.target);
    const touching = this.time - this.finger.moved < 2.2 || this.finger.down;
    this.finger.still += dt;
    const interactive = this.home.kind !== "none" && this.letterState === "none" && !this.photo;
    if (b.visible && interactive && touching && !this.birth) {
      // investigate slowly; if the finger rests, land on it
      const resting = this.finger.down && this.finger.still > 0.8;
      const r = this.canvas.getBoundingClientRect();
      const nx = ((this.finger.x - r.left) / r.width) * 2 - 1;
      const ny = 1 - ((this.finger.y - r.top) / r.height) * 2;
      b.targetScale = this.spanScale(0.19, d * 0.82);
      b.flyTo((o) => this.screenPoint(nx + (resting ? 0 : 0.12), ny + (resting ? 0.035 : 0.09), d * 0.82, o), resting ? "perched" : "curious");
      return;
    }
    const h = this.home;
    if (h.kind === "rose") {
      const r = this.roses[h.i];
      b.targetScale = Math.min(0.36, this.spanScale(0.24, d));
      b.flyTo((o) => r.perchPoint(o).add(V(0, b.scale * 0.12, 0.05)), "perched");
    } else if (h.kind === "point") {
      b.targetScale = h.scale;
      b.flyTo((o) => o.copy(h.at()), h.mood);
    } else if (h.kind === "air") {
      this.airClock -= dt;
      if (this.airClock <= 0) {
        this.airClock = 2 + Math.random() * 2.6;
        this.airSpot += 1 + Math.floor(Math.random() * 2);
      }
      const spots = h.spots ?? [[-0.56, 0.52], [0.55, 0.64], [0.64, 0.2], [-0.62, 0.22], [0.1, 0.72]];
      const [sx, sy] = spots[this.airSpot % spots.length];
      // in landscape the words sit on the left, so it keeps to the right
      const x = this.portrait ? sx : 0.34 + sx * 0.45;
      b.targetScale = this.spanScale(h.span ?? 0.19, d * 0.8);
      b.flyTo((o) => this.screenPoint(x, sy, d * 0.8, o), h.mood ?? "curious");
    }
  }

  /** choose what the butterfly does; `warp` places it instantly (scene jumps) */
  send(home: Home, warp = false) {
    this.home = home;
    if (home.kind === "none") return;
    this.butterfly.show(this.screenPoint(1.3, 0.5, 8));
    if (warp) {
      this.camera.updateMatrixWorld();
      this.drive(0);
      this.butterfly.warp();
    }
  }

  /** "farachaa" leaves the sentence and becomes the butterfly */
  startBirth(word: HTMLElement | null) {
    this.endBirth();
    const d = this.camera.position.distanceTo(this.director.pose.target) * 0.78;
    const r = this.canvas.getBoundingClientRect();
    const sources: THREE.Vector3[] = [];
    const spans = word ? Array.from(word.children) : [];
    for (const s of spans) {
      const b = s.getBoundingClientRect();
      sources.push(this.screenPoint(((b.left + b.width / 2 - r.left) / r.width) * 2 - 1, 1 - ((b.top + b.height / 2 - r.top) / r.height) * 2, d));
    }
    if (!sources.length) sources.push(this.screenPoint(0.2, -0.4, d));
    const b = this.butterfly;
    this.home = { kind: "none" };
    b.scale = b.targetScale = this.spanScale(0.62, d);
    const x = this.portrait ? 0 : 0.34;
    b.flyTo((o) => this.screenPoint(x, 0.14, d, o), "calm");
    b.warp();
    b.setBirth(0);
    this.birth = new BirthSwarm(this.atlas, b, sources, this.tier === "low" ? 420 : this.tier === "medium" ? 800 : 1300);
    this.scene.add(this.birth.mesh);
    if (word) word.style.opacity = "0";
    this.sfx("wave");
  }

  endBirth() {
    if (!this.birth) return;
    this.birth.dispose();
    this.birth = null;
    this.butterfly.show();
  }

  /* ───────────────────────── story control ───────────────────────── */

  get sceneData() {
    return this.story[this.sceneIndex];
  }
  get beatData() {
    return this.sceneData.beats[this.beatIndex];
  }

  /** Put the world in the state it has before a scene, so any scene can be entered directly. */
  private stageFor(scene: number) {
    this.text.clear();
    this.solo = false;
    this.endBirth();
    this.closeLetter();
    this.secretFor = -1;
    this.free = false;
    this.focused = -1;
    this.photo = false;
    this.setRealtime(false);
    this.director.resetUser();
    this.portalState = null;
    this.post.veil = 0;
    this.extraTimers = [];
    this.chips = [];
    this.hint = null;
    this.roses.forEach((r, i) => {
      const done = i < ROSES ? i + 1 < scene : scene >= SCENE.finale;
      r.assembleTarget = done ? 1 : 0;
      r.growTarget = done ? 1 : 0;
      r.bloomTarget = done ? r.restBloom : 0.04;
      r.fadeTarget = 1;
      r.spreadTarget = r.warmTarget = r.driftTarget = r.dimTarget = 0;
      r.pulse = r.weight = 0;
      r.settle();
    });
    this.bouquet = this.bouquetTarget = scene >= SCENE.finale ? 1 : 0;
    this.budForward = this.budForwardTarget = 0;
    this.ribbon.uniforms.uGrow.value = scene >= SCENE.finale ? 1 : 0;
    this.nameCloud.reset();
    (this.bigE.material as THREE.ShaderMaterial).uniforms.uFade.value = 0;
    this.seedTarget = this.dateTarget = this.warmthTarget = 0;
    this.days.target = this.days.show = 0;
    this.days.pick(-1);
    this.extras.clearTransient();
    this.setWorld("garden");
    // the butterfly exists from Rose 2 onward
    if (scene > 2) this.butterfly.show(V(GARDEN[Math.min(ROSES - 1, scene - 1)].x + 1, 2, 2));
    else this.butterfly.hide();
    this.home = scene > 2 ? { kind: "air" } : { kind: "none" };
  }

  goto(scene: number, beat: number, restage = true) {
    scene = THREE.MathUtils.clamp(scene, 0, this.story.length - 1);
    if (restage) this.stageFor(scene);
    this.sceneIndex = scene;
    const s = this.story[scene];
    if (restage) s.enter?.();
    beat = THREE.MathUtils.clamp(beat, 0, s.beats.length - 1);
    // replay earlier beats instantly so that the world matches
    for (let i = 0; i < beat; i++) {
      this.beatIndex = i;
      s.beats[i].enter(true);
      s.beats[i].skip?.();
    }
    this.extraTimers = []; // nothing scheduled by a skipped moment may fire later
    this.enterBeat(beat, restage && beat > 0);
  }

  private enterBeat(beat: number, instant = false) {
    this.beatIndex = beat;
    this.beatTime = 0;
    this.chips = [];
    this.hint = null;
    const s = this.sceneData;
    s.beats[beat].enter(instant);
    if (instant && this.butterfly.visible && this.home.kind !== "none") this.send(this.home, true);
    if (s.chapter >= 0 && s.chapter < ROSES) this.visited.add(s.chapter);
    this.emit();
  }

  next() {
    if (this.free || this.portalState?.mid) return;
    if (this.secretFor >= 0) return this.closeSecret();
    const s = this.sceneData;
    s.beats[this.beatIndex].leave?.();
    if (this.beatIndex < s.beats.length - 1) this.enterBeat(this.beatIndex + 1);
    else if (this.sceneIndex < this.story.length - 1) {
      this.text.close();
      this.sceneIndex++;
      this.beatIndex = 0;
      this.sceneData.enter?.();
      this.enterBeat(0);
    }
  }

  back() {
    if (this.free) return this.returnToGarden();
    if (this.secretFor >= 0) return this.closeSecret();
    this.goto(this.beatIndex > 1 ? this.sceneIndex : Math.max(0, this.sceneIndex - 1), 0);
  }

  begin() {
    this.started = true;
    if (this.progress.sound !== false) this.enableSound(true, false);
    this.next();
  }

  replay() {
    this.auto = false;
    this.paused = false;
    this.visited.clear();
    this.goto(0, 0);
  }

  goChapter(i: number) {
    this.started = true;
    this.goto(i + 1, 0);
  }

  toggleAuto() {
    this.auto = !this.auto;
    this.paused = false;
    this.emit();
  }
  togglePause() {
    this.paused = !this.paused;
    this.emit();
  }
  setReduced(r: boolean) {
    this.reduced = this.director.reduced = this.text.reduced = r;
    this.shared.uMotion.value = r ? 0.12 : 1;
    this.emit();
  }

  /** run something after a delay on the story clock */
  after(seconds: number, fn: () => void) {
    this.extraTimers.push({ t: seconds, fn });
  }

  /* ───────────────────────── text helpers ───────────────────────── */

  /** one quiet message at the bottom; `keep` stacks it under the previous one */
  say(text: string, rose = -1, keep = false, cls = "message", zone: Zone = "bottom") {
    const page = (keep && this.text.current(zone)) || this.text.page(zone);
    const source = rose >= 0 ? (ch: string, k: number, out: THREE.Vector3) => this.roses[rose].sourceFor(ch, (k * 0.618 + 0.13) % 1, out) : null;
    return this.text.add(page, text, cls, source, keep ? 0.15 : 0.35);
  }

  /** an authentic quotation, visibly set apart from narration */
  quote(id: QuoteId, zone: Zone = "center", delay = 0.3, keep = false) {
    const q = quotes[id] as { text: string; date?: string; by?: string };
    const page = (keep && this.text.current(zone)) || this.text.page(zone, "quoted");
    const el = this.text.add(page, q.text, "quote", null, delay, 2);
    if (q.date) this.text.add(page, `${q.by ? q.by + " · " : ""}${q.date.split("-").reverse().join("/")}`, "quote-date", null, delay + 1, 1.2);
    this.remember(`quote:${id}`, "quote", q.text, q.date);
    return el;
  }

  remember(id: string, kind: Memory["kind"], text: string, date?: string) {
    if (this.progress.memories.some((m) => m.id === id)) return;
    this.progress.memories.push({ id, kind, text, date });
    saveProgress(this.progress);
  }

  /* ───────────────────────── secrets ───────────────────────── */

  private secretRose(): number {
    const i = this.free ? this.focused : this.sceneData.chapter;
    if (i < 0 || i >= ROSES || !loveLetter.chapters[i]?.secretMessage) return -1;
    if (!this.free && this.beatIndex === 0) return -1;
    return i;
  }

  openSecret() {
    const i = this.secretRose();
    if (i < 0 || this.secretFor >= 0) return;
    this.secretFor = i;
    const r = this.roses[i];
    const msg = loveLetter.chapters[i].secretMessage;
    const inGarden = r.head.visible && this.world !== "shop" && this.world !== "mirror";
    if (inGarden) {
      r.spreadTarget = 1;
      r.warmTarget = 0.6;
      r.dimTarget = 0.38;
      if (!this.free && this.world === "garden") this.director.go(this.hero(i, 0, 0.5, 1.28), 3);
    }
    this.text.close();
    const page = this.text.page("bottom", "secret");
    this.text.add(page, msg, "message secret-text", inGarden ? (ch, k, out) => r.sourceFor(ch, (k * 0.37) % 1, out) : null, 0.5, 3.4);
    this.remember(`secret:${i}`, "secret", msg);
    this.score?.rustle();
    this.score?.bell(81);
    this.sfx("heart");
    this.emit();
  }

  closeSecret() {
    const i = this.secretFor;
    if (i < 0) return;
    this.secretFor = -1;
    this.roses[i].spreadTarget = 0;
    this.roses[i].warmTarget = 0.15;
    this.roses[i].dimTarget = 0;
    this.text.close();
    if (this.free) this.focusRose(i);
    else this.enterBeat(this.beatIndex); // re-show this moment without rebuilding the set
  }

  /* ───────────────────────── free exploration ───────────────────────── */

  explore() {
    this.text.clear();
    this.closeLetter();
    this.setWorld("garden");
    this.free = true;
    this.focused = -1;
    this.chips = [];
    this.hint = loveLetter.counter.tapHint;
    this.roses.forEach((r) => {
      r.dimTarget = 0;
      r.fadeTarget = 1;
      r.assembleTarget = r.growTarget = 1;
      r.bloomTarget = r.restBloom;
    });
    this.bouquetTarget = 1;
    this.budForwardTarget = 0;
    this.director.resetUser();
    this.director.go(this.wide(0, 0.1, 1, 0.12), 3);
    this.days.target = 1;
    this.send({ kind: "air" });
    this.emit();
  }

  focusRose(i: number) {
    if (this.world !== "garden") this.setWorld("garden");
    this.focused = i;
    this.hint = null;
    this.chips = [];
    this.text.close();
    this.director.resetUser();
    const r = this.roses[i];
    const n = V(0, 1, 0).applyQuaternion(r.head.quaternion);
    this.roses.forEach((o, k) => {
      o.dimTarget = 0;
      o.fadeTarget = k === i ? 1 : 0;
    });
    this.ribbon.uniforms.uFade.value = 0.15;
    this.director.go(this.hero(i, Math.atan2(n.x, n.z), Math.max(0.1, Math.asin(n.y) - 0.12), i === UNWRITTEN ? 0.75 : 0.95, 0.01), 2.6, 1.5);
    const data = loveLetter.chapters[i];
    if (data) this.text.add(this.text.page("top"), data.title, "title", null, 0.3);
    const page = this.text.page("bottom");
    (data ? data.narration : loveLetter.unwritten.narration).forEach((m, k) =>
      this.text.add(page, m, "message small", (ch, j, out) => r.sourceFor(ch, (j * 0.618) % 1, out), 1 + k * 0.7),
    );
    this.send(i === 0 ? { kind: "air" } : { kind: "rose", i });
    this.score?.bell(78);
    this.emit();
  }

  returnToGarden() {
    if (this.secretFor >= 0) this.closeSecret();
    if (this.photo) return this.setPhoto(false);
    this.explore();
  }

  /** revisit a set piece from free exploration */
  visit(where: "shop" | "mirror" | "lake" | "heart" | "birth") {
    const scene = { birth: 2, heart: 3, lake: 4, shop: 5, mirror: 6 }[where];
    const beat = { birth: 2, heart: 1, lake: 2, shop: 4, mirror: 2 }[where];
    this.goto(scene, beat);
    this.started = true;
    this.emit();
  }

  setRealtime(on: boolean) {
    this.realtime = on;
    const u = this.bg.uniforms;
    if (on) {
      const mood = this.extras.setTime(tunisHour(Date.now(), loveLetter.timeZone));
      u.uSkyTop.value.set(mood.top);
      u.uSkyLow.value.set(mood.low);
      this.sfx(mood.name === "morning" ? "sunrise" : mood.name === "night" ? "cricket" : "crystal");
      this.whisper(mood.label);
    } else this.extras?.setTime(null);
    this.emit();
  }

  /* ───────────────────────── photo mode ───────────────────────── */

  setPhoto(on: boolean) {
    this.photo = on;
    this.textRoot.style.visibility = on ? "hidden" : "";
    if (!on) this.director.resetUser();
    this.emit();
  }

  angle(az: number, el: number) {
    this.director.user.az = az;
    this.director.user.el = el;
  }

  /** render the current view at high resolution and return a PNG */
  capture(orientation: "portrait" | "landscape"): string {
    const [w, h] = orientation === "portrait" ? [1440, 1920] : [1920, 1440];
    const size = this.res.clone();
    const dpr = this.renderer.getPixelRatio();
    const k = this.tier === "low" ? 0.6 : 1;
    this.renderer.setPixelRatio(1);
    this.res.set(w * k, h * k);
    this.renderer.setSize(w * k, h * k, false);
    this.post.setSize(w * k, h * k);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.shared.uAspect.value = w / h;
    this.shared.uPix.value = (h * k) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.director.update(0, 0, this.camera, this.time, w * k, h * k);
    this.post.render(this.scene, this.camera, this.time, 1);
    const url = this.canvas.toDataURL("image/png");
    this.res.copy(size);
    this.renderer.setPixelRatio(dpr);
    this.resize();
    return url;
  }

  /* ───────────────────────── personal letter ───────────────────────── */

  plantLetter(text: string) {
    const flower = { text: text.slice(0, 600), at: Date.now() };
    this.progress.flowers = [...this.progress.flowers, flower].slice(-12);
    saveProgress(this.progress);
    this.extras.restoreFlowers(this.progress.flowers);
    this.sfx("wave");
  }

  forget() {
    clearProgress();
    this.progress = loadProgress();
    this.extras.restoreFlowers([]);
    this.emit();
  }

  /* ───────────────────────── post-credits letter ───────────────────────── */

  offerLetter() {
    if (this.letterState !== "none") return;
    this.text.close();
    this.letter = new SecretLetter();
    this.scene.add(this.letter.group);
    this.letterState = "offered";
    this.letterTime = 0;
    this.letterHinted = false;
    this.placeLetter();
    this.roses.forEach((r) => (r.dimTarget = 0.84));
    const p = this.text.page("top");
    this.text.add(p, loveLetter.secretLetter.opening.join("\n"), "message", null, 0.8, 1.6);
    this.butterfly.show();
    this.home = {
      kind: "point",
      at: () => (this.letter ? this.letter.group.localToWorld(V(this.letter.opened ? 1.05 : 0.45, this.letter.opened ? -1.25 : 0.42, 0.25)) : V(0, 0, 0)),
      scale: 0.16,
      mood: "guide",
    };
    this.sfx("wing");
    this.emit();
  }

  openLetter() {
    if (!this.letter || !this.letter.open()) return;
    this.letterState = "open";
    this.letterTime = 0;
    this.text.close();
    this.sfx("paper");
    this.remember("letter", "secret", loveLetter.secretLetter.lines.join("\n"));
    this.emit();
  }

  closeLetter() {
    if (!this.letter) return;
    this.letter.dispose();
    this.letter = null;
    this.letterState = "none";
    this.roses.forEach((r) => (r.dimTarget = 0));
  }

  private placeLetter() {
    const L = this.letter;
    if (!L) return;
    const d = this.fit(1.45, 2.5);
    // scale the whole stage down so the paper sits just in front of the lens
    const k = 3 / d;
    const stage = L.group.position;
    stage.copy(this.camera.position).add(V(0, 0, -1).applyQuaternion(this.camera.quaternion).multiplyScalar(3));
    stage.add(V(0, -0.12, 0).applyQuaternion(this.camera.quaternion));
    L.group.quaternion.copy(this.camera.quaternion);
    L.group.scale.multiplyScalar(k);
  }

  /* ───────────────────────── sound ───────────────────────── */

  enableSound(on: boolean, persist = true) {
    this.sound = on;
    if (persist) {
      this.progress.sound = on;
      saveProgress(this.progress);
    }
    try {
      if (on && !this.score) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.score = new Score(new Ctx());
      }
      const ctx = this.score?.ctx as AudioContext | undefined;
      if (on) {
        ctx?.resume();
        this.score?.fade(1, 1.5);
      } else this.score?.fade(0, 0.5);
    } catch {
      this.sound = false;
    }
    this.emit();
  }

  sfx(kind: Sfx) {
    if (this.score && this.sound) this.score.sfx(kind);
  }

  cue(kind: "bell" | "settle" | "rustle") {
    if (!this.score || !this.sound) return;
    if (kind === "bell") this.score.bell(86);
    else if (kind === "settle") this.score.settle();
    else this.score.rustle(undefined, 2.2);
  }

  whisper(word: string) {
    this.text.add(this.text.page("center"), word, "whisper", null, 0, 0.8);
    this.after(2.6, () => this.text.close("center"));
    this.score?.bell(85, this.score.ctx.currentTime, 0.6);
  }

  /* ───────────────────────── frame ───────────────────────── */

  private loop = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = this.lastFrame ? (now - this.lastFrame) / 1000 : 1 / 60;
    this.lastFrame = now;
    if (document.hidden) return;
    if (raw < 0.5 && raw > 0) this.fps = this.fps ? this.fps * 0.95 + 0.05 / raw : 1 / raw;
    this.adapt(raw);
    this.step(Math.min(raw, 0.1));
  };

  private adapt(dt: number) {
    if (this.opts.film || dt > 0.5) return;
    this.slowFor = dt > 1 / 33 ? this.slowFor + dt : Math.max(0, this.slowFor - dt * 0.5);
    if (this.slowFor > 3) {
      this.slowFor = 0;
      if (this.pixelScale > 0.66) {
        this.pixelScale -= 0.17;
        this.resize();
      } else if (this.lodBase > 0.56) this.lodBase -= 0.2;
      else {
        this.post.bloom = false;
        this.renderer.shadowMap.enabled = false;
      }
    }
  }

  /** Deterministically advance the engine, drawing only the final frame (tests & film). */
  advance(seconds: number, fps = 20) {
    const n = Math.max(1, Math.round(seconds * fps));
    for (let i = 0; i < n; i++) this.step(1 / fps, i === n - 1);
    this.emit();
  }

  step(dt: number, render = true) {
    const story = this.paused || this.photo ? 0 : dt;
    this.time += dt;
    this.shared.uTime.value = this.time;

    if (this.secretFor < 0 && !this.free) {
      this.beatTime += story;
      const b = this.beatData;
      b.tick?.(this.beatTime, story);
      const last = this.sceneIndex === this.story.length - 1 && this.beatIndex === this.sceneData.beats.length - 1;
      if (!last && (this.auto ? true : b.flow) && this.beatTime >= b.auto) {
        b.skip?.();
        this.next();
      } else if (last) {
        if (this.beatTime > 3 && !this.progress.completed) {
          this.progress.completed = true;
          saveProgress(this.progress);
        }
        if (this.letterState === "none" && this.beatTime > loveLetter.secretLetter.delay) this.offerLetter();
      }
    }
    for (let i = this.extraTimers.length - 1; i >= 0; i--) {
      const t = this.extraTimers[i];
      if ((t.t -= story) <= 0) {
        this.extraTimers.splice(i, 1);
        t.fn();
      }
    }

    if (this.portalState) {
      const p = this.portalState;
      p.t += story;
      this.post.veil = Math.pow(Math.sin(Math.min(1, p.t / p.dur) * Math.PI), 1.5) * 0.93;
      if (p.mid && p.t >= p.dur / 2) {
        const mid = p.mid;
        p.mid = null;
        mid();
      }
      if (p.t >= p.dur && this.portalState === p) this.portalState = null;
    }

    this.bouquet = this.bouquetTarget > this.bouquet ? Math.min(this.bouquetTarget, this.bouquet + story * (this.reduced ? 0.6 : 0.16)) : this.bouquetTarget;
    this.budForward += THREE.MathUtils.clamp(this.budForwardTarget - this.budForward, -story * 0.45, story * 0.3);
    this.layout();

    const secret = this.secretRose();
    this.roses.forEach((r, i) => (r.pulse = i === secret && this.secretFor < 0 ? Math.pow(Math.max(0, Math.sin(this.time * 2.1)), 3) : 0));

    const d = this.director.update(dt, story, this.camera, this.time, this.res.x, this.res.y);
    this.shared.uFocus.value = d;
    this.shared.uPointerStr.value *= Math.exp(-dt * 2.2);
    (this.shared.uWave.value as THREE.Vector3).z += dt;

    const chapter = this.free ? this.focused : this.sceneData.chapter;
    const indoors = this.world === "shop" || this.world === "mirror";
    if (!this.free && this.secretFor < 0) {
      const solo = this.solo || this.world !== "garden" || this.letter;
      this.roses.forEach((r, i) => {
        // once the lights appear the whole garden is lit again
        if (chapter >= 0 && !this.days.target) {
          r.dimTarget = i === chapter ? 0 : 0.86;
          r.fadeTarget = solo && i !== chapter ? 0 : 1;
        } else {
          r.dimTarget = this.letter ? 0.84 : 0;
          r.fadeTarget = 1;
        }
      });
    }
    this.roses.forEach((r, i) => {
      const base = chapter < 0 || i === chapter ? 1 : 0.34;
      const together = this.tier === "high" ? 0.82 : this.tier === "medium" ? 0.6 : 0.42;
      r.lod = (chapter < 0 && this.bouquet > 0.5 ? together : base) * this.lodBase;
      r.update(story);
      const far = r.head.position.distanceTo(this.camera.position) > d + 16;
      if (indoors || far) r.head.visible = r.stem.group.visible = false;
      else if (r.fade < 0.02) r.stem.group.visible = false;
    });

    this.nameCloud.update(story);
    this.days.update(story);
    this.days.points.visible = !indoors && this.days.show > 0.001;
    const rib = this.ribbon.uniforms;
    if (this.bouquet > 0.72) rib.uGrow.value = Math.min(1, rib.uGrow.value + story * 0.25);
    else rib.uGrow.value = 0;
    if (this.focused < 0) rib.uFade.value = this.letter ? 0.2 : 1;
    this.ribbon.mesh.visible = rib.uGrow.value > 0 && !indoors && this.world === "garden";
    const thread = this.thread.uniforms;
    const threadGoal = chapter >= 1 && chapter < ROSES && this.bouquet < 0.05 && this.world === "garden" ? chapter / (ROSES - 1) : 0;
    thread.uGrow.value += THREE.MathUtils.clamp(threadGoal - thread.uGrow.value, -story * 0.5, story * 0.12);
    this.thread.mesh.visible = thread.uGrow.value > 0.001 && this.world === "garden";

    const seedMat = this.seed.material;
    seedMat.opacity += (this.seedTarget - seedMat.opacity) * (1 - Math.exp(-dt * 1.5));
    this.seed.position.copy(this.roses[0].stem.p3);
    this.seed.scale.setScalar(0.9 + Math.sin(this.time * 2.4) * 0.12);

    const dm = this.dateMark.material as THREE.MeshBasicMaterial;
    dm.opacity += (this.dateTarget - dm.opacity) * (1 - Math.exp(-story * 1.2));
    this.dateMark.visible = dm.opacity > 0.01 && this.roses[0].head.visible;
    this.roses[0].head.updateWorldMatrix(true, false);
    this.dateMark.position.set(0, 0.82, 0).applyMatrix4(this.roses[0].head.matrixWorld);
    this.dateMark.quaternion.copy(this.camera.quaternion);

    this.warmth += (this.warmthTarget - this.warmth) * (1 - Math.exp(-story));
    const u = this.bg.uniforms;
    u.uWarmth.value = this.warmth;
    u.uSkyMix.value += ((this.realtime ? 1 : 0) - u.uSkyMix.value) * (1 - Math.exp(-dt * 1.5));
    this.gold.uniforms.uBoost.value = this.warmth * 0.7;
    this.petals.center.copy(this.director.pose.target);
    this.petals.mesh.visible = this.sceneIndex > 0 && this.world === "garden" && !this.letter;
    this.petals.update(this.time * (this.reduced ? 0.25 : 1));
    this.gold.points.visible = this.bokeh.points.visible = this.far.visible = !indoors;
    this.gold.points.position.x = this.bouquet > 0.5 ? 0 : this.director.pose.target.x * 0.5;

    this.lake?.update(story, this.time);
    this.shop?.update(story, this.time);
    this.mirror?.update(story, this.time, this.camera);
    this.heart?.update(story, this.time);
    this.extras.update(story, this.time, this.camera, this);
    this.drive(story);
    this.butterfly.update(dt * (this.paused ? 0 : 1), this.camera, this.reduced);
    if (this.birth) this.birth.update(Math.min(1, this.birthProgress), this.time, this.butterfly);

    if (this.letter) {
      this.letterTime += story;
      this.letter.update(story, this.time);
      this.placeLetter();
      if (this.letterState === "open") {
        if (this.letterTime > 4.8 && !this.letterHinted) {
          this.letterHinted = true;
          this.text.add(this.text.page("top"), loveLetter.secretLetter.hint, "message", null, 0, 2);
        }
        if (this.letterTime > 14 && this.text.current("top")) this.text.close("top");
      } else if (this.auto && this.letterTime > 5) this.openLetter();
    }

    this.text.update(dt * (this.paused ? 0 : 1));
    this.updateCounter();
    this.updateHold();
    if (this.sound && this.score) {
      this.score.intensity = this.free ? 0.5 : this.beatData.music;
      this.score.tick();
      if ((this.world === "lake" || (this.realtime && this.extras.night)) && Math.random() < dt * 0.35) this.sfx("cricket");
    }
    if (!render) return;
    // shallow focus on the crystal name (medium and high quality)
    const gem = this.mirror && this.mirror.assemble > 0.5 && this.tier !== "low" ? this.mirror : null;
    this.post.dof = gem ? (gem.assemble - 0.5) * 2 : 0;
    if (gem) this.post.focus = this.camera.position.distanceTo(gem.perch);
    this.renderer.info.reset();
    this.post.render(this.scene, this.camera, this.time, this.director.dim);
  }

  birthProgress = 0;
  /** the current moment wants only its own flower */
  solo = false;

  private updateCounter() {
    const el = this.textRoot.querySelector<HTMLElement>(".counter-value");
    if (!el) return;
    const L = loveLetter;
    const start = zonedInstant(L.startDate, L.startTime, L.timeZone);
    if (start === null) return;
    const e = elapsedSince(start, Date.now());
    const p = (n: number) => String(n).padStart(2, "0");
    const unit = (n: string | number, l: string) => `<span><b>${n}</b><i>${l}</i></span>`;
    const l = L.counter.labels;
    const html = e.future ? `<i>mazel ${e.days} ${l.days}</i>` : unit(e.days, l.days) + unit(p(e.hours), l.hours) + unit(p(e.minutes), l.minutes) + unit(p(e.seconds), l.seconds);
    if (html !== this.counterText || !el.firstChild) el.innerHTML = this.counterText = html;
  }

  /** a light per completed day, plus today's */
  pickDay(index: number) {
    if (index < 0 || index >= this.days.count) return;
    this.days.pick(index);
    const L = loveLetter;
    const real = Object.entries(quotes as Record<string, { text: string; date?: string }>).filter(([, q]) => q.date && dayNumberOf(L.startDate, q.date) === index + 1);
    const page = this.text.page("bottom");
    this.text.add(page, `${L.counter.dayLabel} ${index + 1} · ${storyDayLabel(L.startDate, index + 1)}`, "date", null, 0, 1);
    if (real.length)
      real.forEach(([id, q], k) => {
        this.text.add(page, q.text, "quote small-quote", null, 0.4 + k * 0.5, 1.4);
        this.remember(`quote:${id}`, "quote", q.text, q.date);
      });
    else this.text.add(page, L.counter.plainDay[index % L.counter.plainDay.length], "hint", null, 0.4, 1.2);
    this.score?.bell(83);
    this.emit();
  }

  /** actions offered as accessible buttons under the scene */
  act(id: string) {
    this.beatData.act?.(id);
    this.emit();
  }

  /* ───────────────────────── interaction ───────────────────────── */

  private ndc(x: number, y: number) {
    const r = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
  }

  private ray(x: number, y: number) {
    const ray = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    ray.setFromCamera(this.ndc(x, y), this.camera);
    return ray;
  }

  private pickRose(x: number, y: number): number {
    const ray = this.ray(x, y);
    let best = -1,
      dist = Infinity;
    this.roses.forEach((r, i) => {
      if (!r.head.visible || (i !== UNWRITTEN && r.assemble < 0.3) || r.fade < 0.5) return;
      const s = new THREE.Sphere(r.head.position, 1.05 * r.head.scale.x);
      if (ray.ray.intersectsSphere(s)) {
        const d = ray.ray.distanceSqToPoint(r.head.position);
        if (d < dist) {
          dist = d;
          best = i;
        }
      }
    });
    return best;
  }

  screenOf(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  tap(x: number, y: number) {
    if (this.photo) return;
    const n = this.ndc(x, y);
    const ray = this.ray(x, y);
    (this.shared.uWave.value as THREE.Vector3).set(n.x, n.y, 0);
    if (this.letter) {
      if (this.letter.pick(ray)) this.openLetter();
      return;
    }
    if (this.extras.tap(ray, this)) return;
    if (this.beatData.tap?.(ray) && !this.free) return this.emit();

    const flower = this.roses.findIndex((r, i) => i < ROSES && r.pickDew(ray) >= 0);
    if (flower >= 0) {
      const w = loveLetter.dewWords[(flower + Math.floor(this.time)) % loveLetter.dewWords.length];
      this.sfx("drop");
      return this.whisper(w);
    }
    if (this.petals.mesh.visible) {
      const hit = ray.intersectObject(this.petals.mesh)[0];
      if (hit && hit.instanceId !== undefined) return this.whisper(loveLetter.petalWords[hit.instanceId % loveLetter.petalWords.length]);
    }
    if (this.free && this.focused < 0 && this.pickRose(x, y) >= 0) return this.focusRose(this.pickRose(x, y));
    if (this.days.show > 0.5 && this.focused < 0) {
      let best = -1,
        bd = 22 * 22;
      this.days.positions.forEach((p, i) => {
        const s = this.screenOf(p);
        const d = (s.x - x) ** 2 + (s.y - y) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best >= 0) this.pickDay(best);
    }
  }

  private bind() {
    const el = this.canvas;
    const move = (e: PointerEvent) => {
      const n = this.ndc(e.clientX, e.clientY);
      (this.shared.uPointer.value as THREE.Vector2).copy(n);
      this.shared.uPointerStr.value = 1;
      const jump = Math.hypot(e.clientX - this.finger.x, e.clientY - this.finger.y);
      if (jump > 6) this.finger.still = 0;
      // quick swipes scare it less than slow gestures attract it
      if (jump < 60) this.finger.moved = this.time;
      this.finger.x = e.clientX;
      this.finger.y = e.clientY;
    };
    el.onpointerdown = (e) => {
      el.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.finger = { x: e.clientX, y: e.clientY, moved: this.time, still: 0, down: true };
      move(e);
      if (this.pointers.size === 1) {
        const rose = this.pickRose(e.clientX, e.clientY);
        this.press = { x: e.clientX, y: e.clientY, t: this.time, moved: 0, rose: rose >= 0 && rose === this.secretRose() && (this.world === "garden" || this.world === "lake") ? rose : -1, fired: false, id: e.pointerId };
      } else this.press = null;
    };
    el.onpointermove = (e) => {
      move(e);
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x,
        dy = e.clientY - prev.y;
      prev.x = e.clientX;
      prev.y = e.clientY;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (this.pinch) this.director.user.zoom = THREE.MathUtils.clamp(this.director.user.zoom * (this.pinch / dist), 0.55, 1.5);
        this.pinch = dist;
        return;
      }
      if (this.press) this.press.moved += Math.abs(dx) + Math.abs(dy);
      if (this.press && this.press.moved > 12) {
        if (this.mirror && this.mirror.assemble > 0.5) this.mirror.rotation = THREE.MathUtils.clamp(this.mirror.rotation + dx * 0.008, -1.4, 1.4);
        else {
          const range = this.photo ? 2 : 0.75;
          this.director.user.az = THREE.MathUtils.clamp(this.director.user.az - dx * 0.0045, -range, range);
          this.director.user.el = THREE.MathUtils.clamp(this.director.user.el + dy * 0.0035, -0.35, this.photo ? 0.8 : 0.5);
        }
      }
    };
    const up = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      this.pinch = 0;
      this.finger.down = this.pointers.size > 0;
      const p = this.press;
      if (p && p.id === e.pointerId) {
        this.press = null;
        if (!p.fired && p.moved < 12 && this.time - p.t < 0.55 && e.type === "pointerup") this.tap(e.clientX, e.clientY);
      }
    };
    el.onpointerup = up;
    el.onpointercancel = up;
    el.onwheel = (e) => {
      this.director.user.zoom = THREE.MathUtils.clamp(this.director.user.zoom * Math.exp(e.deltaY * 0.001), 0.55, 1.5);
    };
    el.oncontextmenu = (e) => e.preventDefault();
    document.addEventListener("visibilitychange", this.onVisibility);
  }

  private onVisibility = () => {
    this.lastFrame = 0;
    const ctx = this.score?.ctx as AudioContext | undefined;
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else if (this.sound) void ctx.resume();
  };

  private updateHold() {
    const p = this.press;
    if (!p || p.rose < 0 || p.fired || p.moved > 12 || this.secretFor >= 0) {
      this.ring.style.opacity = "0";
      return;
    }
    const k = THREE.MathUtils.clamp((this.time - p.t - 0.18) / 0.72, 0, 1);
    const r = this.canvas.getBoundingClientRect();
    this.ring.style.opacity = k > 0 ? "1" : "0";
    this.ring.style.transform = `translate(${p.x - r.left - 40}px, ${p.y - r.top - 40}px) scale(${1 + k * 0.15})`;
    this.ring.style.background = `conic-gradient(var(--gold) ${k * 360}deg, rgba(233,191,131,0.15) 0)`;
    if (k >= 1) {
      p.fired = true;
      this.openSecret();
    }
  }

  /* ───────────────────────── layout & state ───────────────────────── */

  private layout() {
    const up = V(0, 1, 0);
    const q1 = new THREE.Quaternion(),
      spin = new THREE.Quaternion();
    this.roses.forEach((r, i) => {
      const bud = i === UNWRITTEN;
      let k = THREE.MathUtils.clamp(this.bouquet * 1.42 - i * 0.055, 0, 1);
      k = k * k * (3 - 2 * k);
      if (bud) k = 1;
      const g = GARDEN[i],
        b = BOUQUET[i];
      r.head.position.lerpVectors(g, b, k);
      r.head.position.y += Math.sin(Math.PI * k) * 1.1;
      r.head.position.y += Math.sin(this.time * 0.55 + i * 1.7) * 0.035 * (this.reduced ? 0 : 1);
      r.head.position.x += Math.sin(this.time * 0.37 + i) * 0.02 * (this.reduced ? 0 : 1);
      let scale = THREE.MathUtils.lerp(1, BQ_SCALE[i], k);
      if (bud) {
        const f = this.budForward * this.budForward * (3 - 2 * this.budForward);
        r.head.position.lerp(BUD_STAGE, f);
        scale = THREE.MathUtils.lerp(scale, 0.9, f);
        r.head.scale.set(scale * 0.86, scale * 1.25, scale * 0.86);
      } else r.head.scale.setScalar(scale);
      const nG = V(0, 0.74, 0.67);
      const nB = b.clone().sub(V(0, -2.2, -1.8)).normalize().multiplyScalar(0.55).add(V(0, 0.18, 0.75)).normalize();
      const n = nG.lerp(nB, k).normalize();
      q1.setFromUnitVectors(up, n);
      spin.setFromAxisAngle(up, i * 1.3);
      r.head.quaternion.copy(q1).multiply(spin);

      const s = r.stem;
      s.p0.set(0, -0.13 * scale, 0).applyQuaternion(r.head.quaternion).add(r.head.position);
      s.p3.set(g.x + Math.sin(i * 2.3) * 0.5, -5.6, g.z - 0.6).lerp(V((i % 4) * 0.2 - 0.3, -4.9, 0.1), k);
      s.p1.copy(s.p0).add(V(0, -1.3, -0.45));
      s.p2.lerpVectors(V(g.x + Math.sin(i * 3.1) * 0.6, -3.4, g.z - 0.3), V((i - 3.5) * 0.05, TIE.y + 0.15, TIE.z - 0.1), k);
    });
  }

  private resize() {
    const parent = this.canvas.parentElement!;
    const w = Math.max(1, parent.clientWidth),
      h = Math.max(1, parent.clientHeight);
    const cap = this.tier === "low" ? 1.25 : this.tier === "medium" ? 1.6 : 2;
    const budget = this.tier === "high" ? 3.6e6 : this.tier === "medium" ? 1.7e6 : 9e5;
    let dpr = Math.min(window.devicePixelRatio || 1, cap);
    dpr = Math.min(dpr, Math.sqrt(budget / (w * h))) * this.pixelScale;
    this.res.set(w, h);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.post.setSize(Math.floor(w * dpr), Math.floor(h * dpr));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.shared.uAspect.value = w / h;
    this.shared.uDpr.value = dpr;
    this.shared.uPix.value = (h * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.text.relayout();
  }

  subscribe(fn: (s: UIState) => void) {
    this.listeners.add(fn);
    fn(this.state());
    return () => void this.listeners.delete(fn);
  }

  state(): UIState {
    const s = this.sceneData;
    const b = this.beatData;
    let secret: UIState["secret"] = "none";
    if (this.secretFor >= 0) secret = "open";
    else if (this.secretRose() >= 0 && !this.letter) secret = "available";
    return {
      scene: this.sceneIndex,
      beat: this.beatIndex,
      chapter: s.chapter,
      cta: this.free || secret === "open" || !b.cta || this.beatTime < b.ready || (this.auto && this.sceneIndex > 0) ? null : b.cta,
      canBack: this.started && this.sceneIndex > 0,
      sound: this.sound,
      auto: this.auto,
      paused: this.paused,
      secret,
      free: this.free,
      focused: this.focused,
      visited: [...this.visited].reduce((a, i) => a | (1 << i), 0),
      reduced: this.reduced,
      atEnd: !this.free && this.sceneIndex === this.story.length - 1 && this.beatIndex === s.beats.length - 1 && this.beatTime > 4,
      started: this.started,
      chips: this.free || secret === "open" ? [] : this.chips,
      hint: this.hint,
      world: this.world,
      letter: this.letterState,
      photo: this.photo,
      realtime: this.realtime,
      completed: this.progress.completed,
    };
  }

  emit() {
    const s = this.state();
    const key = JSON.stringify(s);
    if (key === this.lastState) return;
    this.lastState = key;
    this.listeners.forEach((f) => f(s));
  }

  /** called a few times a second to reveal buttons when a beat becomes ready */
  refresh() {
    this.emit();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.closeLetter();
    this.endBirth();
    this.setWorld("garden");
    this.roses.forEach((r) => r.dispose());
    this.post.dispose();
    this.renderer.dispose();
    this.ring.remove();
    void (this.score?.ctx as AudioContext | undefined)?.close?.();
    this.listeners.clear();
  }
}
