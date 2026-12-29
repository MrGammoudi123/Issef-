// npm run build && node tests/e2e.mjs [chromium|webkit]
// Drives the built single-file app from file:// with every network request blocked.
import * as pw from "playwright";
import path from "node:path";
import fs from "node:fs";

const name = process.argv[2] ?? "chromium";
const only = process.argv[3];
const url = "file://" + path.resolve("dist/index.html");
const args = name === "chromium" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] : [];
const browser = await pw[name].launch({ args });
const results = [];
const errors = [];
const external = [];
const perf = {};

async function open(w, h, query = "?manual&q=low", extra = {}) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, ...extra });
  await context.route("**/*", (r) => {
    const u = r.request().url();
    if (/^(file|data|blob):/.test(u)) return r.continue();
    external.push(u);
    return r.abort();
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${w}x${h}: ${e.message}`));
  page.on("console", (m) => (m.type() === "error" || /shader|WebGL: INVALID/i.test(m.text())) && errors.push(`${w}x${h} console: ${m.text().slice(0, 300)}`));
  await page.goto(url + query);
  if (!query.includes("fallback")) await page.waitForFunction(() => window.__garden, null, { timeout: 90000 });
  return { page, context };
}

async function check(title, fn) {
  if (only && !title.includes(only)) return;
  const t = Date.now();
  try {
    const note = await fn();
    results.push({ title, ok: true, note: note ?? "", ms: Date.now() - t });
    console.log("PASS", title, note ?? "");
  } catch (e) {
    results.push({ title, ok: false, note: String(e.message).slice(0, 400), ms: Date.now() - t });
    console.log("FAIL", title, String(e.message).slice(0, 400));
  }
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
const G = (page, fn, arg) => page.evaluate(fn, arg);
const advance = (page, s) => page.evaluate((s) => window.__garden.advance(s, 15), s);
const go = (page, scene, beat, s = 3) => page.evaluate(([a, b, s]) => (((window.__garden.started = a > 0), window.__garden.goto(a, b)), window.__garden.advance(s, 15)), [scene, beat, s]);
/** screen position of a world point given as an expression of `g` */
const screen = (page, expr) => page.evaluate((e) => { const g = window.__garden; const p = eval(e); return g.screenOf(p); }, expr);
const click = async (page, pos, seconds = 1) => {
  await page.mouse.click(pos.x, pos.y);
  await advance(page, seconds);
};

const { page } = await open(390, 844);

const CONTENT = [
  "01 Aout 2026…\nAwel 7kaya 3al 9raya.", "W men klem l klem,\n9rabna chwaya chwaya.", "W nhar 01 Septembre 2026,\nbdet 7keyet 7obna.",
  "N7eb n7kilek 3la nhari.", "W nasma3 nharek b tafasilou.", "M3ak el klem ma yetmallch.",
  "Enti t9olli Bibi…\nW ena n9ollek rou7i.", "Klemi w klemek ywaliw 9alb.", "Bibi w rou7i, dima m3a b3adhna.",
  "Ta7t nafs el gamra…", "Ki netwa7chek, nchouf fel sma.", "W net5aylek dima bjanbi.",
  "Mazelt fama barcha 7ajet n7eb n3ichhom m3ak.", "N7eb nebniw mosta9belna m3a b3adhna.",
  "Raja…\nT7eb ta3ref 3lech n7ebek?",
  "Kol dhaw tchouf fih…\nHowa nhar men 7obna.", "W mazelt barcha ayem nastannew fihom.",
  "N7ebek ya rou7i.", "— Issef ♡",
  "Bidayet 7keyetna", "M3ak a7la", "Bibi & rou7i", "Ta7t nafs el gamra", "A7lemna", "3lech n7ebek", "Kol nhar m3ak",
];
/** like advance(), but also notes every line that is on screen along the way; renders one frame */
const advanceRecording = (p, seconds) => p.evaluate((seconds) => {
  const g = window.__garden;
  const n = Math.round(seconds * 15);
  window.__seen ??= new Set();
  for (let k = 1; k <= n; k++) {
    g.step(1 / 15, k === n);
    if (k % 5 === 0) document.querySelectorAll(".line").forEach((l) => window.__seen.add(l.getAttribute("aria-label")));
  }
  g.emit();
}, seconds);
const missingLines = async () => {
  const seen = await G(page, () => [...(window.__seen ?? [])]);
  return CONTENT.filter((c) => !seen.includes(c));
};

await check("opening starts in the dark with the three lines", async () => {
  await advance(page, 5);
  const text = await G(page, () => [...document.querySelectorAll(".line")].map((l) => l.getAttribute("aria-label")));
  assert(text[0] === "Raja…" && text.length === 3, JSON.stringify(text));
});

await check("touching the letter plants the seed and grows rose 1", async () => {
  await advance(page, 4);
  await page.getByRole("button", { name: "Emess el 7arf" }).click();
  await advance(page, 6);
  const s = await G(page, () => ({ scene: window.__garden.sceneIndex, grow: window.__garden.roses[0].grow }));
  assert(s.scene === 1 && s.grow > 0.8, JSON.stringify(s));
});

await check("tapping the floating letter itself also starts the story and the sound", async () => {
  await G(page, () => {
    const g = window.__garden;
    g.replay();
    g.started = false;
    g.progress.sound = undefined;
    g.sound = false;
  });
  await advance(page, 11);
  await click(page, { x: 195, y: 300 }, 1);
  const r = await G(page, () => ({ beat: window.__garden.beatIndex, scene: window.__garden.sceneIndex, sound: window.__garden.sound }));
  assert((r.scene > 0 || r.beat === 2) && r.sound, JSON.stringify(r));
});

await check("chapter 5 stays in the garden on the same fifth rose, through both messages and its secret", async () => {
  await go(page, 5, 1, 3);
  await G(page, () => window.__garden.next());
  for (let i = 0; i < 24; i++) await advance(page, 0.25);
  const r = await G(page, () => ({ world: window.__garden.world, beat: window.__garden.beatIndex, spread: window.__garden.roses[4].spreadTarget, visible: window.__garden.roses[4].head.visible, bloom: window.__garden.roses[4].bloom, chips: window.__garden.chips.length }));
  assert(r.world === "garden" && r.beat === 3 && r.spread === 0 && r.visible && r.bloom > 0.7 && !r.chips, JSON.stringify(r));
  await G(page, () => window.__garden.openSecret());
  await advance(page, 4);
  await G(page, () => window.__garden.closeSecret());
  await advance(page, 3);
  await G(page, () => window.__garden.next());
  await advance(page, 4);
  const end = await G(page, () => ({ beat: window.__garden.beatIndex, cta: window.__garden.state().cta, world: window.__garden.world, lines: [...document.querySelectorAll(".zone:not(.closing) .line")].map((l) => l.getAttribute("aria-label")) }));
  assert(end.beat === 4 && end.cta === "El warda el jeya" && end.world === "garden" && end.lines.includes("N7eb nebniw mosta9belna m3a b3adhna."), JSON.stringify(end));
});

await check("automatic mode plays the whole story to the declaration and the secret letter", async () => {
  await G(page, () => {
    const g = window.__garden;
    g.replay();
    g.started = true;
    g.auto = true;
    window.__seen = new Set();
  });
  const seen = new Set();
  const worlds = new Set();
  let total = 0;
  let state;
  while (total < 700) {
    await advanceRecording(page, 4);
    total += 4;
    state = await G(page, () => ({ s: window.__garden.sceneIndex, w: window.__garden.world, l: window.__garden.letterState, found: window.__garden.mirror?.found, days: window.__garden.days.show }));
    seen.add(state.s);
    worlds.add(state.w);
    if (state.found === 6) seen.add("six-fragments");
    if (state.l === "open") break;
  }
  assert(state.l === "open", "letter not opened: " + JSON.stringify(state) + " after " + total);
  for (let i = 0; i <= 9; i++) assert(seen.has(i), "scene missed " + i);
  for (const w of ["heart", "lake", "mirror", "garden"]) assert(worlds.has(w), "world missed " + w);
  assert(seen.has("six-fragments"), "demo missing " + [...seen]);
  const missing = await missingLines();
  assert(!missing.length, "never shown: " + JSON.stringify(missing));
  return `${total}s of story time, no input`;
});

await check("secret letter: the three first letters spell HOB", async () => {
  const first = await G(page, () => window.__garden.letter.initials.map((i) => i.mesh.userData.ink).length);
  const lines = ["Hani m3ak, ya rou7i.", "Omri ma nensek.", "Bik nhari ywali a7la."];
  const stored = await G(page, () => window.__garden.progress.memories.find((m) => m.id === "letter")?.text);
  await G(page, () => (window.__garden.auto = false));
  assert(first === 3 && stored === lines.join("\n") && lines.map((l) => l[0]).join("").toUpperCase() === "HOB", stored);
});

await check("interactive mode can be completed with the on-screen buttons alone", async () => {
  await G(page, () => {
    const g = window.__garden;
    g.replay();
    g.started = false;
    window.__seen = new Set();
  });
  const pressed = [];
  for (let i = 0; i < 260; i++) {
    await advanceRecording(page, 3);
    const s = await G(page, () => window.__garden.state());
    if (s.atEnd) break;
    if (s.cta) {
      await page.locator(".bottom button.cta", { hasText: s.cta }).click({ timeout: 30000 }); // software GPU: the entry animation can lag
      pressed.push(s.cta);
    }
  }
  const end = await G(page, () => window.__garden.state());
  assert(end.atEnd && end.scene === 9, `stopped at scene ${end.scene} beat ${end.beat}`);
  const missing = await missingLines();
  assert(!missing.length, "never shown: " + JSON.stringify(missing));
  return `${pressed.length} button presses`;
});

await check("butterfly is born from letters in rose 2 and stays for every later chapter", async () => {
  await go(page, 2, 2, 5.5);
  const born = await G(page, () => !!window.__garden.birth);
  await advance(page, 9);
  assert(born, "no birth swarm");
  for (let s = 3; s <= 9; s++) {
    await go(page, s, 1, 1);
    assert(await G(page, () => window.__garden.butterfly.visible), "missing in scene " + s);
  }
  await go(page, 1, 1, 1);
  assert(!(await G(page, () => window.__garden.butterfly.visible)), "visible before it exists");
});

await check("butterfly follows a slow mouse and lands near a resting finger", async () => {
  await go(page, 2, 5, 3);
  const target = { x: 90, y: 260 };
  await page.mouse.move(60, 240);
  await page.mouse.move(target.x, target.y, { steps: 6 });
  await page.mouse.down();
  await advance(page, 5);
  const p = await screen(page, "g.butterfly.pos");
  const landed = await G(page, () => window.__garden.butterfly.landed);
  await page.mouse.up();
  const d = Math.hypot(p.x - target.x, p.y - target.y);
  assert(d < 75 && landed > 0.5, `distance ${d.toFixed(0)}px landed ${landed.toFixed(2)}`);
  return `${d.toFixed(0)} px from fingertip`;
});

await check("landing bends the petal", async () => {
  await go(page, 2, 5, 0.5);
  await G(page, () => {
    const b = window.__garden.butterfly;
    b.landed = 0;
    b.pos.x += 1.5;
    b.pos.y += 1;
  });
  let max = 0;
  for (let i = 0; i < 16; i++) {
    await advance(page, 0.3);
    max = Math.max(max, await G(page, () => window.__garden.roses[1].weight));
  }
  assert(max > 0.5, "weight " + max);
});

await check("all seven story roses are reachable and each has a discoverable secret", async () => {
  for (let i = 0; i < 7; i++) {
    await go(page, i + 1, i === 4 || i === 5 ? 3 : 1, 2);
    try {
      await page.getByRole("button", { name: /Famma sirr/ }).click({ timeout: 8000 });
    } catch {
      throw new Error("rose " + i + " " + JSON.stringify(await G(page, () => { const { chips, ...s } = window.__garden.state(); return s; })));
    }
    await advance(page, 4);
    assert(await G(page, (i) => window.__garden.secretFor === i, i), "secret " + i);
    await page.getByRole("button", { name: "Rajja3 el 7rouf" }).click();
  }
  const n = await G(page, () => window.__garden.progress.memories.filter((m) => m.id.startsWith("secret:")).length);
  assert(n === 7, "stored " + n);
});

await check("press and hold on a rose opens its secret", async () => {
  await go(page, 1, 4, 6);
  const pos = await screen(page, "g.roses[0].head.position");
  await page.mouse.move(pos.x, pos.y);
  await page.mouse.down();
  await advance(page, 1.4);
  await page.mouse.up();
  assert(await G(page, () => window.__garden.secretFor === 0), "hold did not open");
});

await check("typography streams form a heart; words can be touched", async () => {
  await go(page, 3, 1, 3);
  await page.getByRole("button", { name: "Bibi", exact: true }).click();
  await advance(page, 2);
  assert(await G(page, () => !!document.querySelector(".quote")), "no memory shown");
  await go(page, 3, 2, 8);
  const merge = await G(page, () => window.__garden.heart.merge);
  assert(merge > 0.99, "merge " + merge);
});

await check("water answers a touch and the constellation completes", async () => {
  await go(page, 4, 2, 5);
  const before = await G(page, () => window.__garden.lake.lastRipple.toArray().join());
  await click(page, { x: 110, y: 600 });
  const after = await G(page, () => window.__garden.lake.lastRipple.toArray().join());
  assert(before !== after, "no ripple");
  await go(page, 4, 4, 7);
  assert(await G(page, () => window.__garden.lake.constellation === 1), "not connected");
  const sky = await G(page, () => {
    const g = window.__garden.lake;
    return { segments: g.segments, drawn: g.lines.geometry.drawRange.count, stars: g.stars.geometry.attributes.position.count };
  });
  const src = fs.readFileSync("src/worlds/lake.ts", "utf8");
  for (const ch of "IssefRaja") assert(new RegExp(`^  ${ch}: \\[`, "m").test(src), "no stroke for " + ch);
  assert(sky.segments > 0 && sky.drawn >= sky.segments - 1, JSON.stringify(sky));
});

await check("mirror opens by touch; all six fragments are touchable; name crystal appears", async () => {
  await go(page, 6, 1, 3);
  await click(page, await screen(page, "g.mirror.surface.getWorldPosition(g.camera.position.clone())"), 5);
  assert(await G(page, () => window.__garden.beatIndex === 2 && window.__garden.mirror.split > 0.9), "did not split");
  for (let i = 0; i < 6; i++) await click(page, await screen(page, `g.mirror.shards[${i}].mesh.getWorldPosition(g.camera.position.clone())`), 0.6);
  const found = await G(page, () => window.__garden.mirror.found);
  assert(found === 6, "touched " + found);
  await advance(page, 13);
  assert(await G(page, () => window.__garden.mirror?.sculpture.visible), "no sculpture");
  const crystal = await G(page, () => window.__garden.mirror.sculpture.children.filter((c) => c.isMesh).map((m) => {
    m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox;
    return [+b.min.x.toFixed(2), +b.max.x.toFixed(2)];
  }));
  assert(crystal.length === 4, "letters " + crystal.length);
  assert(crystal[0][0] > -1.6 && crystal[3][1] < 1.8, "too wide " + JSON.stringify(crystal));
  for (let i = 1; i < 4; i++) assert(crystal[i][0] > crystal[i - 1][1] - 0.02, "letters collide " + JSON.stringify(crystal));
  await page.mouse.move(100, 400);
  await page.mouse.down();
  await page.mouse.move(220, 400, { steps: 5 });
  await page.mouse.up();
  assert(await G(page, () => window.__garden.mirror.rotation > 0.4), "cannot rotate");
});

await check("counter and memory lights follow the Africa/Tunis calendar", async () => {
  await go(page, 7, 3, 9);
  const r = await G(page, () => ({ lights: window.__garden.days.count, shown: document.querySelector(".counter-value b")?.textContent }));
  const days = Math.floor((Date.now() - Date.parse("2026-08-31T23:00:00Z")) / 86400000);
  const expected = days >= 0 ? days + 1 : 0;
  assert(r.lights === expected, `lights ${r.lights} expected ${expected}`);
  if (days >= 0) assert(Number(r.shown) === days, `counter ${r.shown} vs ${days}`);
  if (expected) {
    await G(page, () => window.__garden.pickDay(0));
    await advance(page, 2);
    assert(await G(page, () => [...document.querySelectorAll(".date")].some((e) => e.getAttribute("aria-label").includes("01 · 09 · 2026"))), "day 1 label");
  }
  return `${r.lights} lights`;
});

await check("unwritten rose stays closed and the butterfly folds its wings on it", async () => {
  await go(page, 8, 2, 8);
  const r = await G(page, () => ({ bloom: window.__garden.roses[7].bloom, folded: window.__garden.butterfly.folded, landed: window.__garden.butterfly.landed }));
  assert(r.bloom < 0.4 && r.folded && r.landed > 0.5, JSON.stringify(r));
});

await check("final bouquet holds all seven roses, the unwritten one and the ribbon", async () => {
  await go(page, 9, 5, 4);
  const r = await G(page, () => ({ visible: window.__garden.roses.filter((r) => r.head.visible).length, ribbon: window.__garden.ribbon.mesh.visible, lines: [...document.querySelectorAll(".line")].map((l) => l.getAttribute("aria-label")) }));
  assert(r.visible === 8 && r.ribbon && r.lines.includes("N7ebek ya rou7i.") && r.lines.includes("— Issef ♡"), JSON.stringify(r));
});

await check("secret letter appears about 10 s after the declaration", async () => {
  await go(page, 9, 5, 7);
  const early = await G(page, () => window.__garden.letterState);
  await advance(page, 5);
  const late = await G(page, () => window.__garden.letterState);
  assert(early === "none" && late === "offered", early + " " + late);
  await page.getByRole("button", { name: "Emess el warka" }).click();
  await advance(page, 1);
  assert(await G(page, () => window.__garden.letterState === "open"), "not open");
});

await check("free exploration: revisit roses and set pieces", async () => {
  await G(page, () => window.__garden.explore());
  await advance(page, 6);
  for (let i = 0; i < 8; i++) {
    await G(page, (i) => window.__garden.focusRose(i), i);
    await advance(page, 1);
  }
  await G(page, () => window.__garden.explore());
  for (const [w, world] of [["mirror", "mirror"], ["lake", "lake"], ["heart", "heart"], ["birth", "garden"]]) {
    await G(page, (w) => window.__garden.visit(w), w);
    await advance(page, 2);
    assert(await G(page, (world) => window.__garden.world === world, world), w);
  }
  await G(page, () => window.__garden.explore());
  await advance(page, 2);
  await page.getByRole("button", { name: /El jnina/ }).click();
  assert(!(await page.locator(".sheet").innerText()).includes("A7lemna ♡"), "shop entry");
  assert((await page.locator(".pills button", { hasText: /^A7lemna$/ }).count()) === 0, "shop menu entry still there");
  await page.getByRole("button", { name: "Edhekrayet" }).click();
  assert((await page.locator(".memories li").count()) > 5, "memory list empty");
  await page.getByRole("button", { name: /Sakker/ }).click();
});

await check("real-time garden and personal letter flower", async () => {
  await G(page, () => window.__garden.explore());
  await G(page, () => window.__garden.setRealtime(true));
  await advance(page, 3);
  await page.getByRole("button", { name: /El jnina/ }).click();
  await page.getByRole("button", { name: "Ekteb warda" }).click();
  await page.locator("textarea").fill("Ena zeda n7ebek");
  await page.getByRole("button", { name: "Sajjel" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Hbat el fichier" }).click()]);
  assert(download.suggestedFilename().endsWith(".txt"), "export");
  await page.getByRole("button", { name: /Sakker/ }).click();
});

await check("progress and mute preference survive a reload", async () => {
  await G(page, () => window.__garden.enableSound(false));
  await page.reload();
  await page.waitForFunction(() => window.__garden, null, { timeout: 90000 });
  const p = await G(page, () => window.__garden.progress);
  assert(p.flowers.length === 1 && p.memories.length > 5 && p.completed && p.sound === false, JSON.stringify({ ...p, memories: p.memories.length }));
});

await check("photo mode exports real PNGs in portrait and landscape", async () => {
  await G(page, () => window.__garden.explore());
  await advance(page, 4);
  await G(page, () => window.__garden.setPhoto(true));
  const sizes = [];
  for (const label of ["Portrait", "Paysage"]) {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: new RegExp(label) }).click()]);
    const buf = fs.readFileSync(await download.path());
    assert(buf.length > 30000 && buf.toString("ascii", 1, 4) === "PNG", "png " + buf.length);
    sizes.push(`${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`);
    if (label === "Portrait") fs.writeFileSync("deliverables/screenshots/photo-mode-export.png", buf);
    await page.getByRole("button", { name: "Sakker" }).click();
  }
  await G(page, () => window.__garden.setPhoto(false));
  return sizes.join(" ");
});

await check("sound starts on a gesture and replays never duplicate the engine", async () => {
  await G(page, () => window.__garden.replay());
  await advance(page, 8);
  await G(page, () => (window.__garden.progress.sound = undefined));
  await page.getByRole("button", { name: "Emess el 7arf" }).click();
  await advance(page, 2);
  const a = await G(page, () => ((window.__s = window.__garden.score), { on: window.__garden.sound, state: window.__garden.score?.ctx.state }));
  await G(page, () => window.__garden.replay());
  await G(page, () => window.__garden.enableSound(true));
  assert(a.on && (await G(page, () => window.__s === window.__garden.score)), JSON.stringify(a));
  return "AudioContext " + a.state + " (not listened to)";
});

await check("repeated replays of the set pieces do not leak GPU resources", async () => {
  const cycle = async () => {
    for (const [s, b] of [[3, 2], [4, 3], [5, 2], [6, 2], [2, 3], [9, 5]]) await go(page, s, b, 1.5);
    await G(page, () => window.__garden.offerLetter());
    await advance(page, 1);
    await go(page, 0, 0, 1);
    return G(page, () => ({ ...window.__garden.renderer.info.memory }));
  };
  await cycle();
  const a = await cycle();
  await cycle();
  const c = await cycle();
  assert(c.geometries <= a.geometries + 2 && c.textures <= a.textures + 2, JSON.stringify([a, c]));
  return `geometries ${a.geometries}→${c.geometries}, textures ${a.textures}→${c.textures}`;
});

const sizes = [[1920, 1080], [1366, 768], [360, 800], [390, 844], [412, 915], [768, 1024], [844, 390]];
for (const [w, h] of sizes) {
  await check(`layout ${w}x${h}: text and buttons on screen without overlap`, async () => {
    const { page, context } = await open(w, h);
    const bad = [];
    for (const [s, b] of [[0, 0], [1, 3], [2, 5], [3, 1], [4, 3], [5, 1], [5, 3], [5, 4], [6, 2], [7, 1], [7, 3], [8, 2], [9, 5]]) {
      await go(page, s, b, 7);
      await page.waitForTimeout(1500);
      const problems = await G(page, () => {
        const box = (el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return el.tagName === "BUTTON" ? el.getBoundingClientRect() : range.getBoundingClientRect();
        };
        const items = [...document.querySelectorAll(".zone:not(.closing) .line, .counter, .bottom button, .bottom .ui-hint, .top button")]
          .filter((e) => !e.classList.contains("sr") && !e.classList.contains("dots") && !e.closest(".dots"))
          .map((e) => ({ t: (e.getAttribute("aria-label") || e.textContent).slice(0, 24), r: box(e) }))
          .filter((i) => i.r.width > 0);
        const out = [];
        for (const i of items) if (i.r.left < -1 || i.r.right > innerWidth + 1 || i.r.top < -1 || i.r.bottom > innerHeight + 1) out.push("offscreen " + i.t);
        for (let a = 0; a < items.length; a++)
          for (let b = a + 1; b < items.length; b++) {
            const p = items[a].r, q = items[b].r;
            const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
            if (x > 6 && y > 7) out.push(`overlap "${items[a].t}" / "${items[b].t}" ${y.toFixed(0)}px`);
          }
        return out;
      });
      problems.forEach((p) => bad.push(`${s}.${b} ${p}`));
      if ([390, 1366].includes(w)) await page.screenshot({ path: `.audit/s/L${w}-${s}-${b}.png` });
    }
    perf[`${w}x${h}`] = await G(page, () => ({ ...window.__garden.renderer.info.render, ...window.__garden.renderer.info.memory }));
    await context.close();
    assert(!bad.length, bad.join(" | "));
  });
}

await check("reduced motion: story is navigable", async () => {
  const { page, context } = await open(390, 844, "?manual&q=low&reduced");
  for (const [s, b] of [[2, 3], [5, 4], [6, 3], [9, 5]]) await go(page, s, b, 3);
  await context.close();
});

await check("without WebGL the fallback tells the complete story", async () => {
  const { page, context } = await open(390, 844, "?fallback");
  let all = "";
  for (let i = 0; i < 11; i++) {
    all += await page.locator("main").innerText();
    await page.locator("button.cta").click();
  }
  await context.close();
  for (const s of ["Raja…", "Issef ♡ Raja", "RAJA", "H · O · B", "01 · 09 · 2026", "Dima m3ak, farachaa", "A7lemna", "Dho7ktek", "Mazelt ma ktebthech", "N7ebek ya rou7i", "Hani m3ak", "Kol nhar n7ebek akther", "Ta7t nafs el gamra", "— Issef ♡"]) assert(all.includes(s), "missing " + s);
});

await check("no old names, shop or placeholder text in source or compiled page", async () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  const old = [/\biheb\b/i, /\beya\b/i, /E · Y · A/, /\bmaktba/i, /stationery/i, /bookshop/i, /La calculatrice/, /El korrasa/, /El comptoir/, /I ♡ a/, /"AAA"/, /bigE\b/, /shopView|SHOP_ORIGIN/];
  const hits = [];
  for (const f of [...walk("src"), "index.html", "dist/index.html"]) {
    // the compiled page embeds fonts and library code, so only scan it without base64 blobs
    const text = fs.readFileSync(f, "utf8").replace(/base64,[A-Za-z0-9+/=]+/g, "");
    for (const re of old) if (re.test(text)) hits.push(`${f}: ${text.match(re)[0]}`);
  }
  assert(!hits.length, hits.join(" | "));
});

await check("no external requests", async () => assert(!external.length, external.join()));
await check("no runtime or shader errors", async () => assert(!errors.length, [...new Set(errors)].slice(0, 8).join(" | ")));

await browser.close();
fs.writeFileSync(`docs/results-${name}.json`, JSON.stringify({ browser: name, rendering: "software (headless, no GPU)", date: new Date().toISOString(), passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results, perf }, null, 1));
console.log(`${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`);
