# Changelog — personalization of V2 (baseline 099d130)

## Story and words (`src/content/loveLetter.ts`)
- Rose 1: narration now separates 07/08/2026 (first talks about studies) from 01/09/2026 (relationship). Secret message rewritten.
- Rose 2: three narration lines and the secret rewritten around sharing days and talking.
- Rose 3: second and third narration lines rewritten.
- Rose 4: second and third narration lines rewritten.
- Rose 5: quote ids `maktba1-3` → `a7lem1-3`; second floating line is now "Yed fi yed, ya rou7i"; chapter id `maktba` → `dreams`.
- Rose 6: "Soutik yrawwa7 3liya." → "Soutik yrayya7ni."
- Rose 7: first narration line and counter heading now refer to the start of the love story ("7obna").
- Hidden letter: first line "Hani m3ak, ya rou7i." (acrostic stays H·O·B).
- Constellation text "Issef ♡ Raja"; crystal "RAJA".
- Removed the whole `shop` content block.

## Fifth rose
- Deleted `src/worlds/shop.ts`, its camera framing (`shopView`), world state, menu button and fallback lines.
- Chapter 5 is now: title → three floating lines → the existing petal spread and light portal → two messages, all in the garden on the same rose.

## Glyph geometry
- Constellation: added `s f R j`; removed unused letters. Rows are now centred from the name length (the old fixed offsets only centred 4- and 3-letter names).
- Crystal: added `R` and `J` outlines (A unchanged); removed unused ones. Four letters are scaled evenly into the original 3.2-wide span; the butterfly perch follows the last A.
- The nine outline letters around the unwritten rose are now "IssefRaja".

## Small data and naming fixes
- Fallback: hardcoded date now comes from `startDate`; wrong hardcoded acrostic now comes from the letter's lines.
- Memory list label "mel 7kayetna" → "mel jnina", so narration is not presented as something that was said.
- `index.html`: title "A Garden Written for You — Issef & Raja", description and author.
- Internal name of the opening initial → `bigInitial`.

## Tests and docs
- `tests/e2e.mjs`: four shop tests replaced by a chapter-5 test; added all-lines-shown checks for automatic and manual play,
  constellation and crystal geometry checks, and a residual-text check. Manual-play click timeout raised from 8 s to 30 s.
- `scripts/screenshots.mjs`: shop shots replaced. README, personalization and technical notes updated.

## Not changed
Shaders, rendering pipeline, camera director, butterfly, rose/petal/stem geometry, atmosphere and particles,
typography, audio, CSS, UI components' layout, storage key (`issef-garden-v2`), dependencies and build config.
The word "farachaa" stays: the butterfly is built from its letters.
The shop's sound effects remain defined but unused in the audio module.
