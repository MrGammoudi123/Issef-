// npm run build && node scripts/record.mjs [out.mp4] [fps]   — a highlight film captured frame by frame
// from the working application (no sound). Needs ffmpeg: FFMPEG=/path or `npm i --no-save ffmpeg-static`.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

const out = process.argv[2] ?? "deliverables/issef-garden-v2-demo.mp4";
const fps = Number(process.argv[3] ?? 12);
let ffmpeg = process.env.FFMPEG;
if (!ffmpeg) ffmpeg = await import("ffmpeg-static").then((m) => m.default).catch(() => "ffmpeg");
fs.mkdirSync(path.dirname(out), { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto("file://" + path.resolve("dist/index.html") + "?manual&film&q=medium");
await p.waitForFunction(() => window.__garden, null, { timeout: 90000 });
await p.addStyleTag({ content: "*{animation:none!important}" });
const enc = spawn(ffmpeg, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-r", String(fps), "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
/** [scene, first beat, seconds] — the story plays itself in automatic mode inside each excerpt */
const excerpts = [[0, 0, 13], [1, 1, 9], [2, 2, 17], [3, 1, 11], [4, 3, 11], [5, 2, 17], [6, 1, 17], [7, 2, 9], [8, 1, 8], [9, 0, 17], ["letter", 0, 19]];
let n = 0;
for (const [scene, beat, seconds] of excerpts.filter((e) => !process.env.ONLY || String(e[0]) === process.env.ONLY)) {
  await p.evaluate(([s, bt]) => {
    const g = window.__garden;
    if (s === "letter") {
      g.started = true;
      g.auto = true;
      g.goto(9, 5);
      g.advance(2);
      return g.offerLetter();
    }
    g.auto = true;
    g.started = true;
    g.goto(s, bt);
  }, [scene, beat]);
  for (let i = 0; i < seconds * fps; i++) {
    await p.evaluate((dt) => (window.__garden.step(dt / 2, false), window.__garden.step(dt / 2, true), window.__garden.emit()), 1 / fps);
    const frame = await p.screenshot({ type: "jpeg", quality: 90, timeout: 90000 });
    if (!enc.stdin.write(frame)) await new Promise((r) => enc.stdin.once("drain", r));
    if (++n % 100 === 0) console.log("frames", n, "scene", scene);
  }
}
enc.stdin.end();
await new Promise((r) => enc.on("close", r));
await b.close();
console.log("wrote", out, n, "frames");
