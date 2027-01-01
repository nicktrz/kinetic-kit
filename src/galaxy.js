import { galaxies } from './catalogue.js'
import { choreography, giftLocation } from './orbits.js'
import { galaxyRenderer } from './render.js'
import { clamp, ease } from './motion.js'

// Each instance owns a canvas. All coordinates are in backing-store pixels.
// Seeking backwards drops gestures from the previous pass.
export function createGalaxy(canvas, { collection, backend = 'auto', seed = 0, deep = true } = {}) {
  if (!['auto', 'webgl2', 'canvas'].includes(backend)) throw new RangeError('Unknown renderer')
  if (!collection?.worlds || !collection?.speeds) throw new TypeError('Supply a galaxy collection')
  const { worlds, speeds } = collection
  const renderer = galaxyRenderer(canvas, { collection, backend, seed, deep })
  let last,
    build,
    disposed = false
  function reset() {
    last = build = null
  }
  function draw(
    time,
    {
      kind = 'spiral',
      x = canvas.width / 2,
      y = canvas.height / 2,
      radius = Math.min(canvas.width, canvas.height) * 0.42,
      spin,
      tilt,
      roll,
      opacity = 1,
    } = {},
  ) {
    if (disposed) throw new Error('Renderer has been disposed')
    const index = galaxies.indexOf(kind)
    if (index < 0 || !Number.isFinite(time) || time < 0 || !(radius > 0))
      throw new RangeError('Invalid galaxy, time or radius')
    if (!last || index !== last.index || time < last.tm) build = choreography(index, collection)
    const [, , , , cosine, angle] = worlds[index]
    const turn = Math.acos(cosine)
    const automatic = index === 4 ? turn - (turn - 0.685) * ease(0.8, 8.5, time) : turn
    const speed = speeds[index]
    const pose = {
      index,
      gx: x,
      gy: y,
      galaxyRadius: radius,
      tm: time,
      motion: { t: time },
      w: canvas.width,
      h: canvas.height,
      dpr: 1,
      viewRoll: roll ?? angle,
      viewTilt: tilt ?? automatic,
      spin: spin ?? time * speed - (index === 4 ? 0.43 * (1 - ease(1.7, 8.35, time)) : 0),
      resolve: clamp(opacity),
    }
    pose.stream = build(time, pose.resolve, pose)
    renderer.draw(pose)
    last = pose
  }
  function pick(x, y) {
    if (!last || !last.resolve) return
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new TypeError('Expected canvas coordinates')
    const { index, tm, stream } = last
    return index === 0
      ? stream.journey.direct(tm, giftLocation(last, x, y), speeds[index])
      : stream.choices.choose(tm, last, x, y)
  }
  function dispose() {
    if (!disposed) {
      reset()
      renderer.dispose()
      disposed = true
    }
  }
  return { backend: renderer.backend, draw, pick, reset, dispose }
}
