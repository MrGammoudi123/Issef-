// npm run build && node scripts/screenshots.mjs [outDir]   — one still per major moment
import { chromium } from "playwright";
import path from "node:path";
import fs from "node:fs";

const out = process.argv[2] ?? "deliverables/screenshots";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
/** [name, scene, beat, seconds, extra script] */
const shots = [
  ["01-opening", 0, 0, 5.5], ["02-first-letter", 0, 1, 3.2], ["03-first-rose", 1, 3, 8], ["04-letter-petals", 1, 2, 7],
  ["05-butterfly-birth", 2, 2, 8.6], ["06-butterfly-on-petal", 2, 5, 7], ["07-typography-streams", 3, 1, 4], ["08-typography-heart", 3, 2, 8],
  ["09-moonlit-lake", 4, 3, 9], ["10-constellation", 4, 4, 9], ["11-stationery-shop", 5, 4, 3], ["12-shop-calculator", 5, 4, 2, "g.act('calculator');g.advance(3,20)"],
  ["13-magical-mirror", 6, 1, 6], ["14-crystal-fragments", 6, 2, 5, "g.advance(3,20);g.act('5')"], ["15-crystal-HOB", 6, 3, 9], ["16-memory-lights", 7, 3, 10],
  ["17-unwritten-rose", 8, 2, 9], ["18-final-bouquet", 9, 5, 5], ["19-secret-letter", 9, 5, 3, "g.offerLetter();g.advance(4,20);g.openLetter();g.advance(10,20)"],
];
for (const [w, h, prefix, pick] of [[390, 844, "", null], [1366, 768, "desktop-", ["03", "06", "09", "11", "16", "18"]]]) {
  const context = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: prefix ? 1 : 2 });
  const p = await context.newPage();
  await p.goto("file://" + path.resolve("dist/index.html") + "?manual&q=high");
  await p.waitForFunction(() => window.__garden, null, { timeout: 90000 });
  for (const [name, scene, beat, seconds, js] of shots) {
    if (pick && !pick.some((n) => name.startsWith(n))) continue;
    await p.evaluate(([s, bt, sec, js]) => {
      const g = window.__garden;
      g.started = s > 0;
      g.goto(s, bt);
      g.advance(sec, 20);
      if (js) eval(js);
    }, [scene, beat, seconds, js ?? ""]);
    await p.waitForTimeout(1600);
    await p.screenshot({ path: `${out}/${prefix}${name}.png`, timeout: 90000 });
    console.log(prefix + name);
  }
  await context.close();
}
await b.close();
