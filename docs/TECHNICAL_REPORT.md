# Technical report

## Structure
```
content/loveLetter.ts   words, dates, colours (quotes separate from narration)
core/                   Experience (engine), cameraDirector, time, storage
story/script.ts         scenes → beats (enter, tick, skip, tap, act)
butterfly/              wings, body, flight, birth swarm
garden/                 petal surface (TS + GLSL), rose + dew, stem
worlds/                 lake, shop, mirror, heart, letter, extras, kit
typography/  shaders/  render/  audio/  ui/  fallback/
```
Only one set piece exists at a time (`setWorld`): it is created on entry and its geometries, materials, textures
and render targets are disposed on exit. Change of world is covered by a warm light "portal".

## Rendering techniques and what they actually do

| Technique | Implementation | Visible contribution | Limit |
|---|---|---|---|
| Procedural noise | value noise in sky, mist, water, caustics, petal grain, mirror | organic variation | — |
| Normal mapping | **procedural bump**, not texture maps: screen-space derivative of a vein/cell height field on petals; noise normals on water | veins and grain in close-up | no normal maps on leaves, wood or paper |
| Roughness variation | noise-driven specular exponent on petals; per-material roughness in shop | uneven satin sheen | no roughness textures |
| Ambient occlusion | **baked/analytic** darkening by petal depth and position | flower depth | no screen-space AO; shop objects rely on shadows and hemisphere light |
| Soft shadows | one 1024² PCF-soft directional light in the shop | contact in the diorama | shop only; off on low tier |
| Subsurface look | back-light and fresnel terms on petals and wings | translucency | approximation, not scattering |
| Planar reflections | three.js `Reflector` with custom shaders (lake, mirror), updated every 2nd/3rd frame, 256–840 px | moon, flower and mirror images | — |
| Caustics | animated ridged noise on the water | moving light net | on the water surface, not projected onto objects |
| Fresnel rim | petals, dew, crystal, wings, water | edges | — |
| "Volumetric" fog | layered additive noise planes and two shaft planes | mist and moonbeams | not ray-marched |
| Bloom | 4-target blur of bright pixels (V1, kept) | glow on light letters and particles | threshold-based, not per-object |
| ACES filmic | fitted curve in the composite, decode → exposure → encode | highlight roll-off | materials are authored in display space (V1 choice) |
| Depth of field | depth-texture circle of confusion over a half-res blur | shallow focus on name crystal | crystal only; off on low; no bokeh shapes |
| Crystal | per-channel refraction of an analytic environment + facet noise | dispersion and sparkle | does not refract the actual scene |
| Instancing / GPU animation | all letters, birth swarm, heart streams, fields, scraps | thousands of moving glyphs | — |
| SDF typography | runtime atlas | crisp letters at any distance | — |

Not used: texture compression (there are almost no image textures; all art is procedural).

## Butterfly
Four wing meshes from Bézier outlines with 512² generated textures (channels: lettering, veins, margin,
silhouette); lettering is mirrored per side so it reads correctly. Steering flight toward goals with random
corrections, arrival slowdown, banking, flap bursts and glides, hind-wing phase lag. Goals are expressed in
screen space, so it stays out of the text area. Modes: airborne, perched on a petal (with petal dip), perched on
an object, folded, investigating the pointer. Birth: up to 1300 glyph instances of "farachaa" travel from the
real DOM letter positions to sampled points on body, then wings.

## Performance management
Three tiers (letter density, particle counts, MSAA, shadows, reflection size) chosen from pointer type, cores and
memory; pixel-ratio budget; after 3 s of slow frames: lower resolution → fewer letters → no bloom/shadows.
Pause on hidden tab (audio suspended). WebGL context loss switches to the 2D version. `prefers-reduced-motion`
is honoured.
