# A Garden Written for You · V2
Independent V2 source snapshot for the personalization of Issef & Raja. No original relationship messages or history included.
See [personalization handoff](docs/PERSONALIZATION.md) for the remaining work.
The existing visual and animation engine is retained. The temporary shop scene and glyph placeholders will be updated in the next mission.

## Development
```sh
npm ci
npm run dev
npm run build
node --test tests/time.test.mjs
node tests/e2e.mjs chromium
```

Build output: dist/index.html, self-contained. No backend required. See third-party notices in docs/THIRD_PARTY_LICENSES.md.
