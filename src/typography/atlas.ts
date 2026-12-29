/**
 * Signed-distance-field glyph atlas, generated at runtime from the bundled font.
 * Every character used anywhere in loveLetter.ts is included automatically.
 */
import * as THREE from "three";
import { loveLetter } from "../content/loveLetter";

export const CELL = 64;
export const FONT_PX = 42;
export const BASELINE = 44; // px from the top of a cell
export const COLS = 12;
export const FONT_FAMILY = "Cormorant Garamond";

export interface GlyphAtlas {
  texture: THREE.Texture;
  rows: number;
  index: (ch: string) => number;
  advance: (ch: string) => number; // in cell units
}

const INF = 1e20;

function edt1d(f: Float64Array, d: Float64Array, v: Int16Array, z: Float64Array, n: number) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

function edt2d(grid: Float64Array, n: number) {
  const f = new Float64Array(n),
    d = new Float64Array(n),
    v = new Int16Array(n),
    z = new Float64Array(n + 1);
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) f[y] = grid[y * n + x];
    edt1d(f, d, v, z, n);
    for (let y = 0; y < n; y++) grid[y * n + x] = d[y];
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) f[x] = grid[y * n + x];
    edt1d(f, d, v, z, n);
    for (let x = 0; x < n; x++) grid[y * n + x] = d[x];
  }
}

export function collectCharacters(): string[] {
  const set = new Set<string>();
  const walk = (o: unknown) => {
    if (typeof o === "string") for (const c of o) set.add(c);
    else if (o && typeof o === "object") Object.values(o).forEach(walk);
  };
  walk(loveLetter);
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,;:!?'’…·-()♡✦&".split("").forEach((c) => set.add(c));
  set.delete(" ");
  set.delete("\n");
  return [...set];
}

export function buildAtlas(): GlyphAtlas {
  const chars = collectCharacters();
  const rows = Math.ceil(chars.length / COLS);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = CELL;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const data = new Uint8Array(COLS * CELL * rows * CELL);
  const map = new Map<string, number>();
  const adv: number[] = [];
  const outer = new Float64Array(CELL * CELL),
    inner = new Float64Array(CELL * CELL);

  chars.forEach((ch, i) => {
    map.set(ch, i);
    ctx.clearRect(0, 0, CELL, CELL);
    ctx.font = `600 ${FONT_PX}px "${FONT_FAMILY}", Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#fff";
    ctx.fillText(ch, CELL / 2, BASELINE);
    adv.push(ctx.measureText(ch).width / CELL);
    const img = ctx.getImageData(0, 0, CELL, CELL).data;
    for (let p = 0; p < CELL * CELL; p++) {
      const a = img[p * 4 + 3] / 255;
      outer[p] = a === 1 ? 0 : a === 0 ? INF : Math.pow(Math.max(0, 0.5 - a), 2);
      inner[p] = a === 1 ? INF : a === 0 ? 0 : Math.pow(Math.max(0, a - 0.5), 2);
    }
    edt2d(outer, CELL);
    edt2d(inner, CELL);
    const ox = (i % COLS) * CELL,
      oy = Math.floor(i / COLS) * CELL;
    for (let y = 0; y < CELL; y++)
      for (let x = 0; x < CELL; x++) {
        const p = y * CELL + x;
        const dist = Math.sqrt(outer[p]) - Math.sqrt(inner[p]);
        // 0.75 = glyph edge; 8px spread
        data[(oy + y) * COLS * CELL + ox + x] = Math.max(0, Math.min(255, Math.round(255 * (0.75 - dist / 12))));
      }
  });

  const texture = new THREE.DataTexture(data, COLS * CELL, rows * CELL, THREE.RedFormat, THREE.UnsignedByteType);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  const fallbackIndex = map.get("·") ?? 0;
  return {
    texture,
    rows,
    index: (ch) => map.get(ch) ?? fallbackIndex,
    advance: (ch) => adv[map.get(ch) ?? fallbackIndex] ?? 0.3,
  };
}
