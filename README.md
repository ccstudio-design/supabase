# AURA ONE

An interactive product film for a headphone that does not exist.

One fixed viewport. The page never scrolls — scroll is an *input* that drives a
continuous cinematic timeline forwards and backwards, with inertia and damping.
Everything on screen is generated at runtime: 146 machined parts, every texture,
both lighting studios, 30,000 surface-sampled particles, all typography. No 3D
models. No images. No video.

```
python3 -m http.server 5174     # from this folder
open http://localhost:5174
```

Static site, ES modules, no build step.

`build-artifact.mjs` folds the whole thing into one self-contained HTML file
(modules concatenated into a single inline module, CSS and both typefaces
embedded, Three resolved through an import map) for hosting anywhere that takes
a single page:

```
node build-artifact.mjs           # dist/aura-one.html   — Three from jsdelivr
node build-artifact.mjs --local   # dist/aura-local.html — Three from vendor/
```

---

## The film

| # | Segment | p | What happens |
|---|---------|---|--------------|
| 01 | DARKNESS | 0.000 – 0.055 | A blade of light sweeps across an edge of titanium. `AURA / PRESENTS`. |
| 02 | REVEAL | 0.055 – 0.165 | Orbit onto the object. The studio fades from black to white. |
| 03 | MACRO | 0.165 – 0.330 | Eight stations across the surface, shot with real depth of field. |
| 04 | EXPLODED VIEW | 0.330 – 0.455 | 146 components separate along their assembly axes. |
| 05 | FLY THROUGH | 0.455 – 0.540 | The lens passes between the parts; the body turns to particles. |
| 06 | THE CORE | 0.540 – 0.620 | The right driver, alone. Pressure rings travel through the lens. |
| 07 | REASSEMBLY | 0.620 – 0.700 | Hard cut. The parts snap back together with overshoot. |
| 08 | ONE FORM | 0.700 – 0.830 | Titanium → black ceramic → transparent, wiped by clipping planes. |
| 09 | FROM NOTHING | 0.830 – 0.935 | The object dissolves into its own particles and rebuilds. |
| 10 | AURA ONE | 0.935 – 1.000 | Symmetrical hero on a mirrored floor. At `p ≥ 0.985` it becomes interactive. |

At the end, drag to spin the object (it always settles symmetrical), move the
mouse for parallax, and switch **TITANIUM / CERAMIC / TRANSPARENT** live — the
studio changes with the material.

**Controls** — wheel / trackpad, touch, `↑ ↓`, `Space`, `PageUp` `PageDown`,
`Home` `End`, or drag the rail on the right edge to scrub.

---

## Structure

```
index.html
css/style.css          chrome, typographic moments, cursor, loader
fonts/                 self-hosted Inter + Unbounded (woff2)
vendor/three/          three 0.169 + the addons used, vendored
src/
  timeline.js          THE FILM. a pure function: progress → complete state
  headphone-build.js   146 parts, machined procedurally + pose registry
  headphone.js         pose blending, material presets, clipping-plane wipes
  materials.js         canvas textures, shader injection, PMREM studios
  particles.js         30k points bound to parts through a matrix texture
  waves.js             THE CORE — pressure rings + resonance lattice
  atmosphere.js        backdrop shader, suspended dust, core glow
  text3d.js            monumental type as geometry in the scene
  overlay.js           DOM chrome, tracked technical labels, cursor
  postfx.js            bokeh, bloom, grain, vignette, ring flash
  scroll.js            virtual scroll, damping, rail scrub, end lock
  main.js              assembly + projection
  utils.js             easing, splines, damping, deterministic rng
```

`timeline.js` is the only place the film is described. It is pure and total —
every value for every moment is derived from `p` alone, so the whole thing is
reversible and scrubbable. Nothing else holds animation state.

---

## Debug hook

```js
AURA.seek(0.42)          // jump to any progress, render immediately
AURA.goto(0.42)          // animate there through the scroll damper
AURA.render()            // force one frame
AURA.preset('ceramic')   // live material wipe
AURA.state               // the complete evaluated state for this frame
AURA.partCount           // 146
AURA.particleCount
AURA.scene / .camera / .renderer / .hp / .mats
```

---

## Notes on the build

**Three.js and the fonts are vendored, not loaded from a CDN.** The brief asked
for a jsdelivr import map and a Google Fonts link; the environment this was built
in blocks `cdn.jsdelivr.net` at the egress proxy, so the film could not have been
run or verified that way. Both dependencies are byte-identical to the CDN copies
(three 0.169.0 from npm, the same woff2 files Google serves), and the site is now
fully offline. To go back to the CDN, swap the import map in `index.html` for:

```html
<script type="importmap">
{ "imports": {
  "three": "https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js",
  "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/"
} }
</script>
```

**Performance.** One `EffectComposer` on a half-float 4× MSAA target. Bokeh is
only enabled during the macro run and the material passes, where it earns its
cost. Device pixel ratio starts at 2 and steps down by 0.25 if the rolling frame
average passes 21 ms. Shadows are cast by six parts, not 146. The mirrored floor
renders at 0.75× viewport and only exists in the final segment. Materials are
shared per kind, not per part — 146 meshes, about two dozen material instances,
and every preset (plus its clipped wipe variant) is compiled during the loader
so the first material change never hitches.

**No motion blur, anywhere.** The only softening in the film is photographic
depth of field.

---

Type: Unbounded (display) and Inter (text), both SIL OFL 1.1. Three.js, MIT.
