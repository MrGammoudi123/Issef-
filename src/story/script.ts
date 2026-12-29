/** The emotional journey: scenes made of beats. Words come from content/loveLetter.ts */
import * as THREE from "three";
import { GARDEN, ROSES, SCENE, UNWRITTEN, type Experience } from "../core/Experience";
import { loveLetter } from "../content/loveLetter";
import type { ShopItem } from "../worlds/shop";
import { MIRROR_ORIGIN } from "../worlds/mirror";

export interface Beat {
  /** seconds before the button appears */
  ready: number;
  /** seconds before moving on in automatic mode (or for flow beats) */
  auto: number;
  /** transition beat: always advances by itself */
  flow?: boolean;
  cta?: string;
  music: number;
  enter: (instant?: boolean) => void;
  tick?: (t: number, dt: number) => void;
  leave?: () => void;
  /** jump to the end state (auto advance, scene jumps) */
  skip?: () => void;
  act?: (id: string) => void;
  tap?: (ray: THREE.Raycaster) => boolean;
}

export interface Scene {
  id: string;
  chapter: number;
  enter?: () => void;
  beats: Beat[];
}

const L = loveLetter;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const read = (s: string, extra = 0) => Math.max(4.2, 2.4 + s.length * 0.075) + extra;

export function buildStory(x: Experience): Scene[] {
  const roses = x.roses;
  const [c0, c1, c2, c3, c4, c5, c6] = L.chapters;

  const title = (i: number, delay = 0.8) => x.text.add(x.text.page("top"), L.chapters[i].title, "title", null, delay, 1.8);
  const grow = (i: number, speed = 0.3, bloom = L.chapters[i].bloomStage) => {
    const r = roses[i];
    r.growTarget = 1;
    r.assembleSpeed = speed;
    r.assembleTarget = 1;
    r.bloomTarget = bloom;
  };
  const full = (i: number) => {
    grow(i);
    roses[i].settle();
  };
  const once = () => {
    const done = new Set<string>();
    return {
      clear: () => done.clear(),
      at: (t: number, when: number, id: string, fn: () => void) => {
        if (t >= when && !done.has(id)) {
          done.add(id);
          fn();
        }
      },
    };
  };

  /* ───────── opening: the first letter ───────── */
  const nameCenter = () => GARDEN[0].clone().add(V(0, 6, 0));
  const openShot = (mul: number) => x.view(nameCenter, 3.3 * mul, 2.9 * mul, 0, 0.02, 0.08, 0.05);
  const bigU = () => (x.bigE.material as THREE.ShaderMaterial).uniforms;
  const opening: Scene = {
    id: "opening",
    chapter: -1,
    enter: () => {
      x.bg.uniforms.uGlowPower.value = 0.3;
    },
    beats: [
      {
        ready: 5,
        auto: 6.6,
        flow: true,
        music: 0.22,
        enter: (instant) => {
          x.director.pose = { target: nameCenter(), az: 0, el: 0, dist: x.fit(3.3, 2.9) * 1.6, sx: 0, sy: 0.08 };
          x.director.go(openShot(1), instant ? 0 : 5);
          x.nameCloud.reset();
          x.nameCloud.formSpeed = 0.34;
          x.nameCloud.formTarget = 1;
          bigU().uFade.value = 0;
          const page = x.text.page("bottom");
          L.opening.lines.forEach((l, i) => x.text.add(page, l, i ? "message" : "message big", null, 0.2 + i * 1.5, 1.4));
        },
      },
      {
        ready: 0.8,
        auto: 3.2,
        cta: L.opening.touch,
        music: 0.28,
        enter: () => {
          x.nameCloud.formTarget = 0.22;
          x.cue("bell");
        },
        tick: (t) => {
          // one letter drifts towards her
          const k = THREE.MathUtils.smoothstep(t, 0, 3);
          const start = nameCenter().add(V(-1.4, 0.5, -2));
          const near = nameCenter().lerp(x.camera.position, 0.34).add(V(0, 0.05, 0));
          x.bigE.position.lerpVectors(start, near, k);
          x.bigE.position.y += Math.sin(x.time * 1.4) * 0.08;
          bigU().uFade.value = Math.min(1, t);
        },
        tap: () => {
          if (x.started) x.next();
          else x.begin();
          return true;
        },
      },
      {
        ready: 9,
        auto: 4.6,
        flow: true,
        music: 0.4,
        enter: () => {
          x.text.close();
          x.nameCloud.formTarget = 0;
          x.sfx("drop");
          x.seedTarget = 1;
          const from = x.bigE.position.clone();
          roses[0].head.updateMatrixWorld();
          x.director.go(() => ({ target: roses[0].stem.p3.clone().add(V(0, 1, 0)), az: 0.2, el: 0.14, dist: x.fit(2, 3), sx: 0, sy: 0.04 }), 2.4);
          x.bigE.userData.from = from;
        },
        tick: (t) => {
          const k = Math.min(1, t / 1.9);
          const from = x.bigE.userData.from as THREE.Vector3;
          x.bigE.position.lerpVectors(from, roses[0].stem.p3, k * k);
          x.bigE.scale.setScalar(1 - k * 0.8);
          bigU().uFade.value = k < 1 ? 1 : 0;
          if (t > 2.1 && roses[0].growTarget === 0) {
            roses[0].growTarget = 1;
            x.cue("rustle");
            const p = new THREE.Vector3();
            x.director.go(
              () => ({ target: roses[0].stem.point(Math.min(1, Math.max(0, 1 - roses[0].grow)), p).clone(), az: -0.2 + roses[0].grow * 0.35, el: 0.15 + roses[0].grow * 0.15, dist: x.fit(1.3, 1.9), sx: 0, sy: 0.04 }),
              1.2,
            );
          }
        },
        leave: () => {
          bigU().uFade.value = 0;
          x.bigE.scale.setScalar(1);
        },
      },
    ],
  };

  /* ───────── rose 1: the day we began ───────── */
  const layer = (text: string, bloom: number, shot?: () => void): Beat => ({
    ready: 2.4,
    auto: read(text, 0.8),
    cta: L.ui.next,
    music: 0.3 + bloom * 0.35,
    enter: () => {
      grow(0, 0.22, bloom);
      x.say(text, 0);
      x.cue("settle");
      shot?.();
    },
    skip: () => (roses[0].bloomTarget = bloom),
  });
  const beginning: Scene = {
    id: "beginning",
    chapter: 0,
    enter: () => {
      x.seedTarget = 0;
      x.warmthTarget = 0.35;
      x.bg.uniforms.uGlowPower.value = 0.75;
      roses[0].growTarget = 1;
    },
    beats: [
      {
        ready: 9,
        auto: 4.5,
        flow: true,
        music: 0.45,
        enter: (instant) => {
          title(0);
          grow(0, 0.2, 0.25);
          x.director.go(x.hero(0, 0.1, 0.55), instant ? 0 : 3.6);
          x.cue("rustle");
        },
      },
      layer(c0.narration[0], 0.45),
      layer(c0.narration[1], 0.66, () =>
        // macro: real letters along curved petals
        x.director.go(
          (t) => ({ target: roses[0].head.position.clone().add(V(0.25, 0.25, 0.42)), az: -0.55 + t * 0.07, el: 0.5 - t * 0.01, dist: x.fit(0.34, 0.5) * (1 + t * 0.04), sx: x.portrait ? 0 : 0.14, sy: x.portrait ? 0.08 : 0 }),
          3,
        ),
      ),
      layer(c0.narration[2], c0.bloomStage, () => x.director.go(x.hero(0, 0.12, 0.42), 4)),
      {
        ready: 3.5,
        auto: 7,
        cta: L.ui.nextRose,
        music: 0.65,
        enter: () => {
          grow(0);
          x.text.close("bottom");
          x.dateTarget = 1;
          x.cue("bell");
          x.director.go(x.hero(0, 0, 0.98, 0.72, 0.008), 4);
        },
        leave: () => (x.dateTarget = 0),
        skip: () => (x.dateTarget = 0),
      },
    ],
  };

  /* ───────── rose 2: the birth of the butterfly ───────── */
  let quoteEl: HTMLElement | null = null;
  const perch1 = () => x.send({ kind: "rose", i: 1 });
  const second: Scene = {
    id: "butterfly",
    chapter: 1,
    enter: () => {
      x.warmthTarget = 0.4;
      x.dateTarget = 0;
    },
    beats: [
      {
        ready: 9,
        auto: 4,
        flow: true,
        music: 0.4,
        enter: (instant) => {
          title(1);
          grow(1, 0.3);
          x.director.go(x.hero(1, -0.2, 0.38), instant ? 0 : 3.6, 2);
          x.cue("rustle");
        },
      },
      {
        ready: 2,
        auto: 3.8,
        cta: L.ui.next,
        music: 0.35,
        enter: () => {
          full(1);
          x.say(c1.narration[0], 1);
        },
      },
      {
        ready: 9,
        auto: 4.6,
        flow: true,
        music: 0.55,
        enter: (instant) => {
          if (instant) full(1);
          x.text.close();
          x.director.go(x.hero(1, -0.05, 0.3, 1.5), instant ? 0 : 3);
          quoteEl = x.quote("warda", "bottom", 0.3);
          x.sfx("heart");
        },
      },
      {
        ready: 9,
        auto: 8.6,
        flow: true,
        music: 0.8,
        enter: () => {
          x.butterfly.hide();
          x.birthProgress = 0;
          const word = Array.from(quoteEl?.querySelectorAll<HTMLElement>(".word") ?? []).find((w) => w.textContent === "farachaa") ?? null;
          x.startBirth(word);
        },
        tick: (t) => {
          x.birthProgress = t / 7.4;
          if (!x.birth) return;
          x.butterfly.setBirth(Math.min(1, THREE.MathUtils.smoothstep(x.birthProgress, 0.3, 0.95)));
          if (x.birthProgress >= 1) {
            x.endBirth();
            x.cue("bell");
          }
        },
        leave: () => x.endBirth(),
        skip: () => x.endBirth(),
      },
      {
        ready: 9,
        auto: 4.2,
        flow: true,
        music: 0.8,
        enter: () => {
          x.text.close();
          x.endBirth();
          x.butterfly.show(x.screenPoint(0, 0.1, 8));
          x.director.go(x.hero(1, 0.1, 0.36, 1.15), 3);
          // its first flight circles the rose
          x.send({ kind: "point", scale: 0.4, mood: "guide", at: () => roses[1].head.position.clone().add(V(Math.sin(x.beatTime * 1.5 + 0.4) * 1.3, 0.7 + Math.sin(x.beatTime * 2.3) * 0.3, Math.cos(x.beatTime * 1.5 + 0.4) * 1.3)) });
          x.sfx("wing");
        },
      },
      {
        ready: 2.5,
        auto: read(c1.narration[1], 3),
        cta: L.ui.next,
        music: 0.65,
        enter: (instant) => {
          full(1);
          if (instant) x.director.go(x.hero(1, 0.1, 0.36, 1.15), 0);
          x.butterfly.show();
          perch1();
          x.say(c1.narration[1], -1);
          x.hint = L.butterfly.playHint;
        },
      },
      {
        ready: 3,
        auto: read(c1.narration[2], 1.5),
        cta: L.ui.nextRose,
        music: 0.6,
        enter: () => {
          full(1);
          x.butterfly.show();
          perch1();
          x.say(c1.narration[2], 1);
          x.hint = L.butterfly.playHint;
        },
      },
    ],
  };

  /* ───────── rose 3: rou7i & Bibi ───────── */
  const heartShot = (mul = 1) => x.view(() => GARDEN[2].clone().add(V(0, 0.05, 0.9)), 1.75 * mul, 2.45 * mul, 0, 0.08, 0.08, 0.1);
  const tapWord = (hit: { word: string; quote: keyof typeof import("../content/loveLetter").quotes } | null) => {
    if (!hit) return false;
    x.sfx("drop");
    x.quote(hit.quote, "top", 0);
    x.after(4.5, () => x.text.close("top"));
    return true;
  };
  const wordChips = () => (x.chips = [0, 1, 3, 4].map((i) => ({ id: String(i), label: [L.streams.sender.words, L.streams.recipient.words][i < 3 ? 0 : 1][i % 3].w })));
  const streams = (beat: Partial<Beat> & Pick<Beat, "ready" | "auto" | "music">, merge: number, text: string | null): Beat => ({
    ...beat,
    enter: (instant) => {
      x.setWorld("heart");
      x.heart!.mergeTarget = merge;
      if (instant && merge) x.heart!.merge = 1;
      x.director.go(heartShot(), instant ? 0 : 2.6);
      if (text) x.say(text, -1);
      beat.enter?.(instant);
    },
    tap: (ray) => tapWord(x.heart?.pick(ray) ?? null),
    act: (id) => tapWord(x.heart?.wordAt(Number(id)) ?? null),
  });
  const through = () => x.send({ kind: "point", scale: 0.3, mood: "playful", at: () => GARDEN[2].clone().add(V(Math.sin(x.time * 0.9) * 1.2, Math.sin(x.time * 1.7) * 0.8, 0.9 + Math.cos(x.time * 0.9) * 0.9)) });
  const third: Scene = {
    id: "language",
    chapter: 2,
    enter: () => {
      x.warmthTarget = 0.6;
    },
    beats: [
      streams(
        {
          ready: 9,
          auto: 3.6,
          flow: true,
          music: 0.45,
          enter: () => {
            title(2);
            roses[2].growTarget = 1;
            x.send({ kind: "air" });
          },
        },
        0,
        null,
      ),
      streams(
        {
          ready: 2.5,
          auto: read(c2.narration[0], 4),
          cta: L.ui.next,
          music: 0.55,
          enter: () => {
            wordChips();
            x.hint = L.streams.hint;
            x.send({ kind: "air", spots: [[-0.7, 0.6], [0.7, 0.55], [0, 0.75]], span: 0.16 });
            if (x.auto) x.after(4, () => tapWord(x.heart?.wordAt(0) ?? null));
          },
        },
        0,
        c2.narration[0],
      ),
      streams({ ready: 4.5, auto: read(c2.narration[1], 3), cta: L.ui.next, music: 0.65, enter: () => (through(), x.cue("settle")) }, 1, c2.narration[1]),
      streams({ ready: 2, auto: read(c2.narration[2], 1.5), cta: L.ui.next, music: 0.75, enter: () => (x.sfx("heart"), x.send({ kind: "air", span: 0.17 })) }, 1, c2.narration[2]),
      {
        ready: 4,
        auto: 8,
        cta: L.ui.nextRose,
        music: 0.65,
        enter: (instant) => {
          x.setWorld("heart");
          x.text.close("bottom");
          x.heart!.mergeTarget = x.heart!.merge = 1;
          x.heart!.pourTarget = 1;
          grow(2, 0.28);
          x.director.go(x.hero(2, 0.2, 0.4), instant ? 0 : 3.6);
          x.send({ kind: "rose", i: 2 });
          x.cue("rustle");
        },
        leave: () => x.setWorld("garden"),
        skip: () => full(2),
      },
    ],
  };

  /* ───────── rose 4: the same moon ───────── */
  const moonAt = () => GARDEN[3].clone().add(V(0, 0.2, 0));
  const lakeWide = () => x.view(moonAt, 2.5, 4.1, 0, 0.1, 0.03, 0.06);
  const lakeLow = () => x.view(() => GARDEN[3].clone().add(V(0, -1.1, 1)), 2.3, 3.4, 0, 0.3, 0.08, 0.08);
  const script4 = once();
  const lake = (beat: Partial<Beat> & Pick<Beat, "ready" | "auto" | "music">, shot: () => ReturnType<typeof lakeWide>, run: () => void): Beat => ({
    ...beat,
    enter: (instant) => {
      x.setWorld("lake");
      full(3);
      x.director.go(shot(), instant ? 0 : 4);
      x.send({ kind: "air", spots: [[-0.55, 0.3], [0.5, 0.45], [0.55, -0.02], [-0.5, 0.05]], mood: "calm", span: 0.16 });
      script4.clear();
      run();
    },
    tick: (t) => {
      // ripples also wake by themselves, and the butterfly follows their reflections
      const k = Math.floor(t / 3.2);
      script4.at(t, k * 3.2 + 1.6, "r" + k, () => {
        x.lake?.rippleWord(k);
        x.sfx("drop");
      });
    },
    tap: (ray) => {
      const p = x.lake?.touch(ray.ray);
      if (!p) return false;
      x.sfx("drop");
      x.send({ kind: "point", scale: 0.3, mood: "curious", at: () => x.lake?.lastRipple ?? p });
      x.after(3.5, () => x.send({ kind: "air", mood: "calm", span: 0.16 }));
      return true;
    },
    act: (id) => {
      if (id === "water") {
        x.lake?.rippleWord(Math.floor(x.time));
        x.sfx("drop");
      }
    },
  });
  const waterChip = () => (x.chips = [{ id: "water", label: L.moon.hint }]);
  const fourth: Scene = {
    id: "moon",
    chapter: 3,
    enter: () => {
      x.warmthTarget = 0;
    },
    beats: [
      lake({ ready: 9, auto: 4.6, flow: true, music: 0.25 }, lakeWide, () => title(3, 1.4)),
      lake({ ready: 2.5, auto: 6, cta: L.ui.next, music: 0.3 }, lakeWide, () => {
        x.quote("gamra", "top", 0.2);
        x.say(c3.narration[0], -1);
        waterChip();
      }),
      lake({ ready: 2.5, auto: 8, cta: L.ui.next, music: 0.25 }, lakeLow, () => {
        x.say(c3.narration[1], -1);
        waterChip();
        x.hint = L.moon.hint;
      }),
      lake({ ready: 3, auto: read(c3.narration[2], 2), cta: L.moon.connect, music: 0.35 }, lakeWide, () => {
        x.quote("rouhGamra", "top", 0.2);
        x.say(c3.narration[2], -1);
      }),
      lake({ ready: 5, auto: 8, cta: L.ui.nextRose, music: 0.6 }, () => x.view(() => GARDEN[3].clone().add(V(0, 1.7, -3)), 2.4, 3.6, 0, 0.02, 0, 0.02), () => {
        x.text.close();
        x.lake!.connect();
        x.cue("settle");
        x.sfx("wave");
        x.send({ kind: "air", spots: [[-0.6, -0.4], [0.6, -0.45]], mood: "calm", span: 0.14 });
      }),
      {
        // the camera sinks into the moon's reflection, and its light carries us on
        ready: 9,
        auto: 4.4,
        flow: true,
        music: 0.5,
        enter: (instant) => {
          if (instant) return;
          x.setWorld("lake");
          full(3);
          x.text.close();
          // where the moon's mirror image lies on the water, clear of the flower
          const reflection = () => GARDEN[3].clone().add(V(2.7, -3.1, 2.9));
          x.director.go(() => ({ target: reflection(), az: 0.06, el: 0.5, dist: x.fit(1.15, 1.7), sx: 0, sy: 0 }), 3.4, 1.5);
          x.lake!.ripple(reflection());
          x.sfx("drop");
          x.after(2.3, () => x.portal(() => {
            x.setWorld("garden");
            x.director.go(x.hero(3, 0, 0.5, 1.2), 0);
          }, 2));
        },
        skip: () => x.setWorld("garden"),
      },
    ],
  };

  /* ───────── rose 5: A7lemna ───────── */
  const use = (id: string) => {
    if (!x.shop) return;
    if (id === "overview") return x.director.go(x.shopView(null), 2);
    const item = id as ShopItem;
    x.shop.use(item);
    x.director.go(x.shopView(item), 1.8);
    x.chips = x.chips.map((c) => (c.id === id ? { ...c, done: true } : c));
    if (item === "counter") x.remember("receipt", "secret", L.shop.receipt.join("\n"));
    if (item === "notebook") x.remember("notebook", "secret", L.shop.notebook.join(" "));
    if (item === "pencil") x.send({ kind: "air", spots: [[0.55, 0.55]], span: 0.14 });
  };
  const perchShop = () => x.send({ kind: "point", scale: 0.17, mood: "perched", at: () => x.shop?.perch ?? V(0, 0, 0) });
  const enterShop = (open: boolean) => {
    x.setWorld("shop");
    x.shop!.curtain = x.shop!.curtainTarget = open ? 1 : 0;
    x.director.go(x.shopView(null), 0);
    x.butterfly.show();
    perchShop();
    x.butterfly.warp();
  };
  const demo = once();
  const order: ShopItem[] = ["door", "pencil", "calculator", "colors", "counter", "notebook"];
  const fifth: Scene = {
    id: "maktba",
    chapter: 4,
    enter: () => {
      x.warmthTarget = 0.5;
      x.setWorld("garden");
    },
    beats: [
      {
        ready: 9,
        auto: 4.2,
        flow: true,
        music: 0.45,
        enter: (instant) => {
          title(4);
          grow(4, 0.34);
          x.director.go(x.hero(4, 0.15, 0.45), instant ? 0 : 3.6, 2);
          x.send({ kind: "rose", i: 4 });
        },
      },
      {
        ready: 5,
        auto: 9.5,
        cta: L.ui.next,
        music: 0.5,
        enter: () => {
          full(4);
          x.quote("maktba1", "bottom", 0.2);
          x.quote("maktba2", "bottom", 2, true);
          x.quote("maktba3", "bottom", 4, true);
          roses[4].warmTarget = 0.4;
          x.director.go(x.hero(4, 0, 0.9, 1.05), 7);
        },
      },
      {
        ready: 9,
        auto: 2.6,
        flow: true,
        music: 0.55,
        enter: (instant) => {
          x.text.close();
          if (instant) return enterShop(false);
          roses[4].spreadTarget = 1;
          x.director.go(x.hero(4, 0, 1.15, 0.22, 0), 1.6);
          x.cue("rustle");
          x.after(0.7, () => x.portal(() => enterShop(false)));
        },
        skip: () => x.world !== "shop" && enterShop(false),
      },
      {
        ready: 3,
        auto: 6,
        cta: L.ui.next,
        music: 0.5,
        enter: (instant) => {
          if (x.world !== "shop") enterShop(!!instant);
          x.shop!.curtainTarget = 1;
          if (instant) x.shop!.curtain = 1;
          x.say(c4.narration[0], -1, false, "message", "top");
          x.cue("bell");
        },
      },
      {
        ready: 4,
        auto: 31,
        cta: L.ui.next,
        music: 0.45,
        enter: () => {
          if (x.world !== "shop") enterShop(true);
          x.shop!.curtain = x.shop!.curtainTarget = 1;
          x.shop!.dissolving = false;
          x.director.go(x.shopView(null), 2);
          x.say(c4.narration[1], -1, false, "message", "top");
          x.after(5, () => x.world === "shop" && x.text.close("top"));
          x.chips = [...L.shop.objects.map((o) => ({ id: o.id, label: o.label })), { id: "overview", label: "⤢" }];
          demo.clear();
        },
        tick: (t) => {
          if (!x.auto) return;
          order.forEach((id, i) => demo.at(t, 1.5 + i * 4.4, id, () => use(id)));
          demo.at(t, 28.5, "overview", () => use("overview"));
        },
        tap: (ray) => {
          const item = x.shop?.pick(ray);
          if (!item) return false;
          use(item);
          return true;
        },
        act: use,
      },
      {
        ready: 9,
        auto: 6.4,
        flow: true,
        music: 0.6,
        enter: () => {
          if (x.world !== "shop") enterShop(true);
          x.text.close();
          if (x.shop!.state.notebook < 0) x.shop!.use("notebook");
          x.shop!.state.notebook = Math.max(2, x.shop!.state.notebook);
          x.shop!.dissolving = true;
          x.director.go(x.shopView(null), 2);
          x.sfx("page");
          x.send({ kind: "air", span: 0.16 });
          x.after(4.8, () =>
            x.portal(() => {
              x.setWorld("garden");
              full(4);
              roses[4].spreadTarget = 0;
              x.director.go(x.hero(4, 0, 0.6, 0.7), 0);
              x.director.go(x.hero(4, -0.2, 0.36), 2.4);
              x.send({ kind: "rose", i: 4 }, true);
            }),
          );
        },
        skip: () => x.setWorld("garden"),
      },
    ],
  };

  /* ───────── rose 6: how I see you ───────── */
  const frags = L.mirror.fragments;
  const reveal = (i: number) => {
    const m = x.mirror;
    if (!m || !frags[i] || m.assembleTarget) return;
    m.reveal(i);
    const p = x.text.page("top");
    x.text.add(p, frags[i].title, "title", null, 0, 0.8);
    x.text.add(p, frags[i].text, "message", null, 0.25, 1.6);
    x.remember(`crystal:${frags[i].id}`, "crystal", frags[i].text);
    x.chips = x.chips.map((c) => (c.id === String(i) ? { ...c, done: true } : c));
  };
  const mirrorHome = () => x.send({ kind: "point", scale: 0.24, mood: "curious", at: () => MIRROR_ORIGIN.clone().add(V(x.portrait ? 0.35 : 0.9, 1.05, 0.55)) });
  const enterMirror = () => {
    x.setWorld("mirror");
    x.mirror!.resetState();
    x.director.go(x.mirrorView(), 0);
    x.butterfly.show();
    mirrorHome();
    x.butterfly.warp();
  };
  const demo6 = once();
  const sixth: Scene = {
    id: "mirror",
    chapter: 5,
    enter: () => {
      x.warmthTarget = 0.45;
    },
    beats: [
      {
        ready: 9,
        auto: 4.6,
        flow: true,
        music: 0.45,
        enter: (instant) => {
          title(5);
          grow(5, 0.3);
          x.director.go(x.hero(5, -0.2, 0.42), instant ? 0 : 3.4, 2);
          x.send({ kind: "rose", i: 5 });
          if (!instant) x.after(3, () => x.portal(enterMirror));
        },
        skip: () => x.world !== "mirror" && enterMirror(),
      },
      {
        ready: 1.5,
        auto: 5.5,
        cta: L.mirror.touch,
        music: 0.4,
        enter: () => {
          if (x.world !== "mirror") enterMirror();
          x.say(c5.narration[0], -1);
        },
        tap: (ray) => {
          if (x.mirror?.pick(ray) !== "mirror") return false;
          x.next();
          return true;
        },
      },
      {
        ready: 5,
        auto: 39,
        cta: L.ui.next,
        music: 0.55,
        enter: (instant) => {
          if (x.world !== "mirror") enterMirror();
          x.text.close();
          x.after(0.1, () => x.say(L.mirror.touch.replace("Emess el mraya", "Emess kol 9at3a"), -1, false, "hint", "top"));
          x.mirror!.touch();
          if (instant) x.mirror!.resetState(true);
          x.director.go(x.mirrorView(), instant ? 0 : 2);
          x.chips = frags.map((f, i) => ({ id: String(i), label: f.title }));
          x.send({ kind: "air", spots: [[-0.2, 0.3], [0.2, -0.05], [0, 0.55]], span: 0.13 });
          demo6.clear();
        },
        tick: (t) => {
          if (x.auto) frags.forEach((_, i) => demo6.at(t, 2.6 + i * 6, "f" + i, () => reveal(i)));
          else if (x.mirror && x.mirror.found === 6) demo6.at(t, 0, "all", () => x.after(5.5, () => x.sceneData.id === "mirror" && x.beatIndex === 2 && x.next()));
        },
        tap: (ray) => {
          const f = x.mirror?.pick(ray);
          if (typeof f !== "number") return false;
          reveal(f);
          return true;
        },
        act: (id) => reveal(Number(id)),
      },
      {
        ready: 5,
        auto: 10,
        cta: L.ui.nextRose,
        music: 0.8,
        enter: (instant) => {
          if (x.world !== "mirror") enterMirror();
          x.text.close();
          x.mirror!.splitTarget = x.mirror!.split = 1;
          x.mirror!.assembleTarget = 1;
          if (instant) x.mirror!.resetState(true, true);
          x.director.go(x.mirrorView(true), instant ? 0 : 4);
          x.after(instant ? 0 : 2.2, () => x.mirror && x.send({ kind: "point", scale: 0.2, mood: "perched", at: () => x.mirror?.perch ?? V(0, 0, 0) }));
          x.hint = L.mirror.inspect;
          x.sfx("crystal");
          x.cue("settle");
        },
      },
    ],
  };

  /* ───────── rose 7: more every day ───────── */
  const counter = () => {
    const p = x.text.page("top");
    x.text.add(p, L.counter.heading, "counter-heading", null, 0.2, 1.4);
    const el = document.createElement("div");
    el.className = "counter";
    el.innerHTML = `<div class="counter-value"></div>`;
    p.el.appendChild(el);
  };
  const lightsShot = () => x.view(() => V(GARDEN[6].x * 0.0, 0.4, 0), x.portrait ? 4.4 : 7, 6.6, 0, 0.16, 0, 0.14);
  const lights = () => {
    // the camera pulls away into a garden with one light per day
    x.days.target = 1;
    x.extras.fieldTarget = 1;
    roses.forEach((r, i) => i < ROSES && (r.fadeTarget = 0));
  };
  const seventh: Scene = {
    id: "akther",
    chapter: 6,
    enter: () => {
      x.warmthTarget = 1;
      x.setWorld("garden");
    },
    beats: [
      {
        ready: 9,
        auto: 4.6,
        flow: true,
        music: 0.6,
        enter: (instant) => {
          const go = () => {
            x.setWorld("garden");
            grow(6, 0.3);
            x.director.go(x.hero(6, 0.1, 0.4), instant ? 0 : 3);
            x.send({ kind: "rose", i: 6 }, true);
          };
          if (instant) go();
          else if (x.world === "mirror") x.portal(go);
          else go();
          title(6, 1.6);
          x.sfx("sunrise");
        },
      },
      {
        ready: 6,
        auto: 12,
        cta: L.ui.next,
        music: 0.6,
        enter: () => {
          full(6);
          x.quote("akther1", "bottom", 0.4);
          x.quote("akther2", "bottom", 2.8, true);
          x.director.go(x.hero(6, -0.12, 0.34, 1.2), 9);
        },
      },
      {
        ready: 4,
        auto: 10,
        cta: L.ui.next,
        music: 0.85,
        enter: (instant) => {
          full(6);
          x.send({ kind: "air", spots: [[0, 0.75], [-0.5, 0.62], [0.5, 0.68]], span: 0.14 });
          x.director.go(lightsShot(), instant ? 0 : 7);
          lights();
          x.say(c6.narration[0], -1);
          x.cue("settle");
          x.sfx("wave");
        },
        skip: () => lights(),
      },
      {
        ready: 4,
        auto: 11,
        cta: L.ui.next,
        music: 0.9,
        enter: () => {
          lights();
          x.director.go(lightsShot(), 2);
          counter();
          x.say(c6.narration[1], -1);
          x.hint = L.counter.tapHint;
          if (x.auto) x.after(5, () => x.pickDay(Math.max(0, x.days.count - 1)));
        },
      },
    ],
  };

  /* ───────── the unwritten rose ───────── */
  const bud = roses[UNWRITTEN];
  const budShot = (mul = 1) => x.view(() => bud.head.position.clone().add(V(0, 0.15, 0)), 1.35 * mul, 2 * mul, 0, 0.16, 0.07, 0.08);
  const enterBud = () => {
    x.days.target = 0;
    x.extras.fieldTarget = 0;
    x.budForwardTarget = 1;
    x.solo = true;
    roses.forEach((r, i) => i < ROSES && (r.fadeTarget = 0));
    bud.growTarget = bud.assembleTarget = 1;
    bud.assembleSpeed = 0.35;
    bud.bloomTarget = 0.2;
  };
  const budTop = () => bud.head.position.clone().add(V(0.06, 1.02, 0.2));
  const unwritten: Scene = {
    id: "unwritten",
    chapter: UNWRITTEN,
    enter: () => {
      x.warmthTarget = 0.1;
    },
    beats: [
      {
        ready: 9,
        auto: 5.5,
        flow: true,
        music: 0.3,
        enter: (instant) => {
          enterBud();
          if (instant) x.budForward = 1;
          x.director.go(budShot(), instant ? 0 : 3.6);
          x.send({ kind: "point", scale: 0.3, mood: "curious", at: () => bud.head.position.clone().add(V(Math.sin(x.time * 2.2) * 0.45, 0.8 + Math.sin(x.time * 3.7) * 0.18, 0.5 + Math.cos(x.time * 2.2) * 0.25)) });
        },
        // it tries to open her; she stays closed
        tick: (t) => (bud.bloomTarget = t > 2.5 && t < 3.8 ? 0.36 : 0.2),
      },
      {
        ready: 1.5,
        auto: 6,
        cta: L.unwritten.invite,
        music: 0.25,
        enter: () => {
          enterBud();
          x.say(L.unwritten.narration[0], -1);
          x.director.go(budShot(0.92), 2);
        },
        tap: (ray) => {
          if (ray.ray.distanceToPoint(bud.head.position) > 1.2) return false;
          bud.weight = 1;
          x.next();
          return true;
        },
      },
      {
        ready: 4,
        auto: read(L.unwritten.narration[1], 3.5),
        cta: L.ui.bouquet,
        music: 0.35,
        enter: (instant) => {
          enterBud();
          if (instant) x.budForward = 1;
          x.director.go(budShot(), instant ? 0 : 2.4);
          x.say(L.unwritten.narration[1], -1);
          x.send({ kind: "point", scale: 0.3, mood: "folded", at: budTop });
          x.extras.emptyTarget = 1;
          x.sfx("crystal");
        },
        leave: () => (x.extras.emptyTarget = 0),
        skip: () => (x.extras.emptyTarget = 0),
      },
    ],
  };

  /* ───────── bouquet & declaration ───────── */
  const bouquetShot = (mul = 1) => {
    const shot = x.wide(0, 0.1, mul, 0.14);
    return (t: number) => ({ ...shot(t), sy: x.portrait ? 0.075 : 0 });
  };
  const bouquetHeart = () => V(0.02, 1.2, 2.05);
  const line = (i: number, auto: number, cls = "message"): Beat => ({
    ready: 9,
    auto,
    flow: true,
    music: 0.75 + i * 0.07,
    enter: () => {
      x.say(L.finale.lines[i], -1, false, cls);
    },
  });
  const finale: Scene = {
    id: "finale",
    chapter: -1,
    enter: () => {
      x.warmthTarget = 0.8;
      x.budForwardTarget = 0;
      x.solo = false;
      x.bouquetTarget = 1;
      x.days.target = 0;
      x.extras.fieldTarget = 0;
      roses.forEach((r) => {
        r.growTarget = r.assembleTarget = 1;
        r.assembleSpeed = 0.55;
        r.bloomTarget = r.restBloom;
      });
    },
    beats: [
      {
        ready: 9,
        auto: 7.5,
        flow: true,
        music: 0.75,
        enter: (instant) => {
          x.text.close();
          x.director.go(bouquetShot(), instant ? 0 : 6);
          x.send({ kind: "point", scale: 0.34, mood: "guide", at: () => V(Math.sin(x.time * 0.8) * 2.4, 0.6 + Math.sin(x.time * 1.9) * 0.9, 1.6 + Math.cos(x.time * 0.8) * 1.2) });
          x.cue("rustle");
        },
      },
      line(0, 3.6, "message big"),
      line(1, 5),
      line(2, 5),
      {
        ready: 9,
        auto: 6,
        flow: true,
        music: 1,
        enter: () => {
          x.say(L.finale.lines[3], -1, false, "declaration");
          x.director.go(bouquetShot(0.9), 8);
          x.send({ kind: "point", scale: 0.34, mood: "perched", at: bouquetHeart });
          x.sfx("heart");
          x.cue("bell");
        },
      },
      {
        ready: 9,
        auto: 999,
        music: 0.8,
        enter: (instant) => {
          if (!x.text.current("bottom")) x.say(L.finale.lines[3], -1, false, "declaration");
          x.text.add(x.text.current("bottom")!, L.finale.signature, "script", null, instant ? 0 : 0.8, 2.6);
          if (instant) x.director.go(bouquetShot(0.9), 0);
          x.send({ kind: "point", scale: 0.34, mood: "perched", at: bouquetHeart });
        },
      },
    ],
  };

  const scenes = [opening, beginning, second, third, fourth, fifth, sixth, seventh, unwritten, finale];
  if (scenes.length !== SCENE.finale + 1) console.warn("Scene list and chapter count disagree");
  return scenes;
}
