# Kinetic Kit

Small, composable JavaScript modules for procedural animation. Draw a galaxy that responds to touch, reverse the growth of a crystal while its light keeps moving, or send sparks into the outline of a new word. The browser modules have no runtime dependencies.

These tools grew out of the [Generous Universe project](https://trzhascal.com/2027/). The original film and website remain independent. This repository contains the reusable code and new examples. The repository includes the rig, optical shaders and offline sound mixer. The original film, fonts, portraits, text and audio recordings remain in the source project.

## Two licenses

| What you use | Terms |
| --- | --- |
| [Engine](src/), tools, mixer, tests and example code | [MIT](LICENSE). Commercial use is allowed. Keep the copyright and permission notices with copies or substantial portions of the software. |
| [Artworks](artworks/), their creative design data and adaptations | [CC BY-NC 4.0](artworks/LICENSE). Credit Nicolay Trzhascal when sharing. For commercial use, [contact the author](COMMERCIAL.md) in advance. |

**Start with [the engine](src/index.js) for your own work.** It runs without the artwork directory. The [example collection](examples/collection.js) adds the original designs. A screen recording or a frame export can include an artwork even if it includes none of its source files. See [licensing and sample credits](LICENSING.md) and [third-party notices](THIRD_PARTY.md).

## Explore the twelve studies

Run `npm start` with Node.js 22 or later. Open [localhost:2030](http://127.0.0.1:2030/). Select a study and drag the timeline to inspect a frame. The first six studies respond to clicks and taps. The final three require WebGL 2 and are hidden on the Canvas 2D fallback. On pause, a tap jumps to the result of the gesture.

| Scene | What to try |
| --- | --- |
| `spiral` | Steer a star and watch the light spread. |
| `ring` | Release a group of stars from the ring. |
| `bar` | Redirect the star that leads a flock. |
| `pair` | Choose where two rotating galaxies exchange stars. |
| `lattice` | Trace a new constellation as the disk turns. |
| `bloom` | Add a bloom to the field. |
| `crystal` | Run an independent clock backward. |
| `morph` | Resample and align two closed paths. |
| `embers` | Assemble a word from an alpha mask. |
| `phoenix` | Follow the wing beat from the shoulder to the outer feathers. |
| `glass` | Inspect an animated contour through a hollow glass shell. |
| `flight` | Combine fire and glass with two independent renderers. |

Use [the pair study](http://127.0.0.1:2030/?scene=pair) as a starting point or [force Canvas 2D](http://127.0.0.1:2030/?backend=canvas). The fallback uses fewer stars and simpler shading.

## Use the engine on its own

The following example uses only the MIT engine and a simple custom branching pattern. Use this entry point for original commercial work. No build step or external assets are needed.

```js
import { createCrystal, drawCrystal } from './src/index.js'
const ctx = document.querySelector('canvas').getContext('2d')
const model = createCrystal({ seed: 56, depth: 2, tiers: [[90, 75, 4], [310, 60, 9]] })
drawCrystal(ctx, model, { time: 5, x: 200, y: 200, radius: 165 })
```

See [model inputs](MODELS.md) to provide your own profiles. The package file list includes engine sources only, plus documentation and notices. This project is distributed via GitHub. The npm publication guard stays enabled.

## Explore the original galaxy designs

For this noncommercial example, serve the repository over HTTP with a browser that supports JSON modules. Keep `src/`, `artworks/` and `examples/` next to the page. Follow the [credit instructions](LICENSING.md) when sharing the result.

```html
<canvas id="sky" width="1000" height="800" style="width:100%;background:#050c19"></canvas>
<script type="module">
  import { createGalaxy } from './examples/collection.js'

  const canvas = document.querySelector('#sky')
  const sky = createGalaxy(canvas, { seed: 42 })
  const start = performance.now()
  function frame(now) {
    sky.draw((now - start) / 1000, { kind: 'pair', radius: 310 })
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  canvas.addEventListener('pointerdown', event => {
    const rect = canvas.getBoundingClientRect()
    sky.pick((event.clientX - rect.left) * canvas.width / rect.width,
             (event.clientY - rect.top) * canvas.height / rect.height)
  })
</script>
```

One galaxy instance owns its canvas. Composite that canvas onto another layer to combine stars, typography and effects. The [studio](examples/studio.js) demonstrates this pattern. Stop scheduling frames before calling `sky.dispose()`.

- Times are in seconds, angles in radians and positions in canvas pixels. Pass `x`, `y`, `radius`, `tilt`, `roll`, `spin` and `opacity` to `draw` as needed. Spin is an absolute angle.
- `backend` accepts `auto`, `webgl2` or `canvas`. The default tries WebGL 2 first. The instance exposes the selected backend.
- A gesture acts on the last rendered frame. Switching scenes, seeking backward or calling `reset()` clears gestures. Record and replay input events separately if a film needs a particular performance.
- `starField(kind, { seed, lite, deep })` returns the packed float array and the stride for use with another renderer.

## Independent motion

```js
import { createCrystal, drawCrystal, reverseClock, glide } from './src/index.js'

const crystal = createCrystal({ seed: 72, depth: 4 })
const rewind = reverseClock(6, 10, 6, 0)
const radius = glide([[0, 100, 0], [4, 240, 20], [10, 320, 0]])

export function draw(ctx, t) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  drawCrystal(ctx, crystal, {
    x: width / 2, y: height / 2, radius: radius(t),
    time: t < 6 ? t : rewind(t), angle: t * 0.1
  })
}
```

Generate geometry once. The original snowflake in the example collection has 4,754 rods across six arms. The engine default uses a simpler three-tier pattern. The Canvas 2D drawing helper renders facets. The model also exposes jewels and motes for custom renderers.

| Module | Building blocks |
| --- | --- |
| [Motion](src/motion.js) | Hermite tracks keyed by [time, value, velocity], reverse clocks, seeded randomness, cycloids and a perspective projector. |
| [Contours](src/contours.js) | `morph(a, b, count)(progress)` aligns starting points and winding. Begin each path with [x,y], then use 2, 4 or 6 coordinates for line, quadratic or cubic segments. Paths close automatically. |
| [Embers](src/embers.js) | `createEmbers(imageData, { cell, seed, duration, source })` samples nonempty cells of an RGBA mask. `emberPoint(particle, t)` gives the current position. |
| [Light](src/light.js) | Gradients, cached glows, sparks and drawing primitives. Colors use comma-separated RGB components. |

## Phoenix and glass

This example also loads the CC BY-NC designs. Each renderer takes a separate transparent WebGL 2 canvas. Here the bird can fly on its own or serve as the source for refraction. Give the two canvases the same dimensions. The [live examples](examples/materials.js) add a glow with Canvas 2D and keep the backdrop separate.

```js
import { createPhoenix, createGlass } from './examples/collection.js'

const layer = document.createElement('canvas')
layer.width = layer.height = 900
const output = document.querySelector('#output') // 900 by 900
const bird = createPhoenix(layer)
const glass = createGlass(output)

function frame(t) {
  const { rig, project } = bird.draw(t, { rate: 0.8, spread: 0.9, scale: 0.68 })
  const tip = project(rig.wing(1, 0, 1, 0))
  glass.draw(t, { scene: layer, radius: 360, azimuth: 0.3 * Math.sin(t) })
  return tip
}
frame(2)
```

- **Phoenix** — Set `x` and `y` in pixels, `scale` in pixels per model unit, `distance` in model units (at least 600) and `angle` in radians. Use `spread` and `thrust` in [0,1]. Set `rate` in cycles per second or override `wingPhase` in radians. A separate `flameTime` drives the shader. In the collection adapter use `phoenixRig(t, options)` and `phoenixMesh(rig)` without a browser to sample a pose or export geometry. Each vertex holds position XYZ, UV, material and variant. Pass the previous mesh as the second argument to reuse its buffers.
- **Attachment points** — `rig.wing(side, index, along, across, layer)` uses side −1 or 1, index 0–15, root to tip 0–1, edge to edge −1 to 1 and layer 0–2. The projected tip is in the bird layer before refraction.
- **Glass** — `scene` is an interior image plane and `background` is the view through the far wall. Both fill the frame. Alpha in the interior reveals the backdrop. Supply an optional 2:1 equirectangular `environment` for reflections or use the procedural studio lights. The shell uses ray intersections with both walls, Fresnel reflection, wavelength-dependent displacement and a secondary internal reflection. Interior depth is approximated by a plane. The renderer does not reconstruct the 3D geometry of a supplied image.
- **Optical controls** — Set `radius`, `x` and `y` in output pixels. The shell has radius 14 in material units. Use `distance` ≥ 15, `thickness` 0.1–0.65, `ior` 1.2–2.5 and `relief` 0–2. Zero relief gives a smooth sphere. The signed `plane` offset is within ±13 and its `normal` points toward the viewer. `rotation`, `azimuth` and `swing` are angles in radians.
- Stop drawing before calling `bird.dispose()` and `glass.dispose()`. Browser rendering uses WebGL 2. The CPU pose and geometry functions require only JavaScript.

## Sound and motion

The [offline mixer](audio/README.md) arranges local recordings, automates levels and stereo width, stretches clips, adds room reflections and makes space for effects at specific frames. It writes a stereo master and aligned stems. Run `node tools/cues.js` to find the fastest downstrokes of the example bird directly from the rig. The [example mix](audio/example.json) uses two of those cues.

## Test and render

Run `npm ci` for the development tools. Browser tests and exports use an installed Google Chrome, or a Chromium executable specified by the `CHROMIUM` environment variable. MP4 encoding also needs FFmpeg with libx264.

```sh
npm test
npm run test:browser
npm run render -- pair 30 54 --video
npm run render -- pair 30 54 --resume
```

The example writes frames 30 through 53 at 30 fps under `out/`. The demo range is 0–359. Use `--backend canvas` to force the fallback. MP4 files are silent by default. Pass `--video --audio out/audio/mix.wav` to include a local mix. Partial exports start at the corresponding time in the full soundtrack. Resume skips existing nonempty PNGs, so omit it when changing the scene code or settings. Re-rendering the same range replaces the corresponding outputs.

For other projects import `renderFrames` from [tools/render.js](tools/render.js). Pass `{dir, first, end, fps, resume}` and an async function that returns PNG bytes for a given time and frame index. The end index is exclusive. This helper has no demo duration limit.
