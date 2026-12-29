# Test report

Environment: headless Chromium, software WebGL (SwiftShader, no GPU), Node 20.

| Command | Result |
|---|---|
| `npm ci` | ok |
| `npx tsc --noEmit` | ok, no errors |
| `npm run build` | ok, single file `dist/index.html` |
| `node --test tests/time.test.mjs` | 8 passed, 0 failed |
| `node tests/e2e.mjs chromium` | 37 passed, 0 failed (two consecutive full runs on the final code) |

Baseline before any change: 39/39 e2e, 8/8 time tests.

## Flakiness found while testing
The manual-play test sometimes timed out on a button click ("element is not stable") when run after the long
automatic playthrough. It passed on its own, and the original baseline test passed 3/3 against the new build.
The click timeout was raised from 8 s to 30 s.

## Visual comparison
Baseline and new builds were captured with the same seeded randomness, fixed clock and viewport
(390x844 for all scenes; 360x800 and 1366x768 for the changed ones) and compared by eye, not by pixel diff.
Differences seen: text, glyphs, constellation, crystal, and the shop's absence.
Sheets: `deliverables/screenshots/compare-*.png`.

## Not tested
Safari/WebKit, Firefox, real phones, real-GPU frame rate. Sound was not listened to.

## End-to-end results (last run)
| | Check | Note |
|---|---|---|
| PASS | opening starts in the dark with the three lines |  |
| PASS | touching the letter plants the seed and grows rose 1 |  |
| PASS | tapping the floating letter itself also starts the story and the sound |  |
| PASS | chapter 5 stays in the garden on the same fifth rose, through both messages and its secret |  |
| PASS | automatic mode plays the whole story to the declaration and the secret letter | 348s of story time, no input |
| PASS | secret letter: the three first letters spell HOB |  |
| PASS | interactive mode can be completed with the on-screen buttons alone | 27 button presses |
| PASS | butterfly is born from letters in rose 2 and stays for every later chapter |  |
| PASS | butterfly follows a slow mouse and lands near a resting finger | 15 px from fingertip |
| PASS | landing bends the petal |  |
| PASS | all seven story roses are reachable and each has a discoverable secret |  |
| PASS | press and hold on a rose opens its secret |  |
| PASS | typography streams form a heart; words can be touched |  |
| PASS | water answers a touch and the constellation completes |  |
| PASS | mirror opens by touch; all six fragments are touchable; name crystal appears |  |
| PASS | counter and memory lights follow the Africa/Tunis calendar | 120 lights |
| PASS | unwritten rose stays closed and the butterfly folds its wings on it |  |
| PASS | final bouquet holds all seven roses, the unwritten one and the ribbon |  |
| PASS | secret letter appears about 10 s after the declaration |  |
| PASS | free exploration: revisit roses and set pieces |  |
| PASS | real-time garden and personal letter flower |  |
| PASS | progress and mute preference survive a reload |  |
| PASS | photo mode exports real PNGs in portrait and landscape | 864x1152 1152x864 |
| PASS | sound starts on a gesture and replays never duplicate the engine | AudioContext running (not listened to) |
| PASS | repeated replays of the set pieces do not leak GPU resources | geometries 145→145, textures 9→9 |
| PASS | layout 1920x1080: text and buttons on screen without overlap |  |
| PASS | layout 1366x768: text and buttons on screen without overlap |  |
| PASS | layout 360x800: text and buttons on screen without overlap |  |
| PASS | layout 390x844: text and buttons on screen without overlap |  |
| PASS | layout 412x915: text and buttons on screen without overlap |  |
| PASS | layout 768x1024: text and buttons on screen without overlap |  |
| PASS | layout 844x390: text and buttons on screen without overlap |  |
| PASS | reduced motion: story is navigable |  |
| PASS | without WebGL the fallback tells the complete story |  |
| PASS | no old names, shop or placeholder text in source or compiled page |  |
| PASS | no external requests |  |
| PASS | no runtime or shader errors |  |
