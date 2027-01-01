import { TAU, rng, clamp, mix, ease } from './motion.js'
const { sin, cos, PI } = Math

// Place one particle at the alpha-weighted centre of each occupied cell.
export function maskTargets({ width, height, data }, cell = 4) {
  if (!Number.isInteger(cell) || cell < 1 || data.length !== width * height * 4)
    throw new RangeError('Invalid RGBA mask or cell')
  const targets = []
  for (let y = 0; y < height; y += cell)
    for (let x = 0; x < width; x += cell) {
      let weight = 0,
        X = 0,
        Y = 0
      for (let j = y; j < Math.min(y + cell, height); j++)
        for (let i = x; i < Math.min(x + cell, width); i++) {
          const w = data[4 * (j * width + i) + 3]
          X += w * (i + 0.5)
          Y += w * (j + 0.5)
          weight += w
        }
      if (weight) targets.push([X / weight, Y / weight])
    }
  return targets
}

export function createEmbers(mask, { cell = 4, seed = 291227, duration = 2, source } = {}) {
  const { width, height } = mask,
    random = rng(seed)
  if (!(duration > 0)) throw new RangeError('duration must be positive')
  return maskTargets(mask, cell).map(([X, Y], i) => {
    const side = X < width / 2 ? 1 : -1
    const t = duration * 0.28 * random(),
      arrive = duration * (0.7 + (0.2 * X) / width + 0.1 * random())
    const [sx, sy] = source ? source({ i, t, X, Y, side, random }) : [width / 2, height * 0.85]
    return {
      width,
      height,
      X,
      Y,
      sx,
      sy,
      t,
      arrive,
      side,
      beat: t,
      phase: random() * TAU,
      bow: random(),
      speed: random(),
      size: random() ** 3,
    }
  })
}
export function emberPoint(s, t) {
  const { width, height } = s
  const u = clamp((t - s.t) / (s.arrive - s.t)),
    h = sin(PI * u)
  const ripple = s.phase + u * 7.7
  const drift = ease(0, 0.39, u)
  const sweep = ease(0.31 + 0.14 * s.speed, 1, u)
  const edge = width / 2 - ((s.side * width) / 1080) * (312 + 133 * s.bow + 49 * sin(6.6 * u + s.beat * 4))
  const x =
    mix(mix(s.sx, edge, drift), s.X, sweep) +
    ((h * width) / 1080) * (47 * sin(ripple) + 72 * cos(9 * u + s.beat * 6))
  const y =
    mix(s.sy, s.Y, u * (0.35 + 0.65 * u)) +
    ((h * height) / 1920) * (91 * cos(ripple) + 217 * (s.speed - 0.5))
  return [x, y]
}
