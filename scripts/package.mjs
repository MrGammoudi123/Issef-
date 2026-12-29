// Builds the downloads into deliverables/ :  npm run build && node scripts/package.mjs
import { execSync } from "node:child_process";
import { mkdirSync, rmSync, copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "deliverables");
mkdirSync(out, { recursive: true });
const run = (cmd, cwd = root) => execSync(cmd, { cwd, stdio: "inherit" });
for (const f of ["issef-garden-v2-source.zip", "issef-garden-v2-hosting.zip"]) rmSync(path.join(out, f), { force: true });
const items = ["src", "public", "tests", "scripts", "docs", "index.html", "package.json", "package-lock.json", "tsconfig.json", "vite.config.ts", "README.md", ".gitignore"].filter((f) => existsSync(path.join(root, f)));
run(`zip -qr deliverables/issef-garden-v2-source.zip ${items.join(" ")} -x "scripts/.*"`);
run("zip -qr ../deliverables/issef-garden-v2-hosting.zip .", path.join(root, "dist"));
copyFileSync(path.join(root, "dist/index.html"), path.join(out, "issef-garden-v2-offline.html"));
run("ls -la deliverables");
