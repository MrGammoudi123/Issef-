# A Garden Written for You · V2 — Issef & Raja

An interactive 3D rose garden, a gift from Issef to Raja, written in Tunisian Arabizi.
Seven roses, an unwritten white rose, a final bouquet and a hidden letter.

## Development
```sh
npm ci
npm run dev
npx tsc --noEmit
npm run build
node --test tests/time.test.mjs
npx playwright install chromium   # once
node tests/e2e.mjs chromium       # run after the build
node scripts/package.mjs          # zips into deliverables/
```

Build output: `dist/index.html`, self-contained; works offline. No backend required.
Words and dates: `src/content/loveLetter.ts` (see [docs/PERSONALIZATION.md](docs/PERSONALIZATION.md)).
Third-party notices: [docs/THIRD_PARTY_LICENSES.md](docs/THIRD_PARTY_LICENSES.md).
