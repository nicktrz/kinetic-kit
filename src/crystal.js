import { TAU, rng, ease } from './motion.js'
import { tint, poly, line, ice, white } from './light.js'
const { cos, sin, min, max, PI } = Math
// Six related dendrites. The dominant side shoots follow the same growth
// pulses. Local availability of water changes lengths, forks and terraces.
export function createCrystal({ seed = 1234, depth = 4 } = {}) {
  if (!Number.isInteger(depth) || depth < 1 || depth > 4) throw new RangeError('depth: 1..4')
  const arms = []
  const inverse = (u) => 0.5 - Math.sin(Math.asin(1 - 2 * u) / 3)
  for (let k = 0; k < 6; k++) {
    const rods = [],
      jewels = [],
      motes = [],
      random = rng(seed + k * 8953),
      dust = rng(seed - 303 + k * 371)
    const jitter = (amount) => 1 + amount * (2 * random() - 1)
    function branch(x, y, a, l, w, start, duration, order, parent = -1, at = 0) {
      const c = cos(a),
        s = sin(a),
        id = rods.length
      rods.push({ x, y, a, l, w, start, duration, order, parent, at })
      const r = [3.9, 1.88, 0.85, 0.57, 0.45][order]
      jewels.push([x + c * l, y + s * l, r, start + duration, dust()])
      for (let i = 0; i < l * (order < 2 ? 0.205 : 0.053); i++) {
        const u = dust(),
          v = (dust() - 0.5) * (w + 5 + 19 * dust())
        motes.push([
          x + c * u * l - s * v,
          y + s * u * l + c * v,
          dust(),
          dust() * TAU,
          start + inverse(u) * duration,
        ])
      }
      if (!order || order === depth || l < 13.2) return id
      // Basal facets produce irregular runs of paired, 60 degree shoots.
      const count = order === 1 ? Math.floor(l / 21) + 1 : order === 2 ? Math.ceil(l / 18) : 1
      for (let n = 0; n < count; n++) {
        const f = 0.18 + (0.7 * (n + 0.43 * random())) / count
        for (const side of [-1, 1]) {
          const u = f + (random() - 0.5) * 0.045
          const length = (1 - u) * l * (order === 1 ? 0.49 : 0.57) * jitter(0.21)
          if (length < 5.2 || random() < (order === 1 ? 0.04 : 0.13)) continue
          const birth = start + inverse(u) * duration + 0.032 + 0.081 * random()
          branch(
            x + c * u * l,
            y + s * u * l,
            a + (side * PI) / 3 + (random() - 0.5) * 0.018,
            length,
            max(0.94, w * (order === 1 ? 0.43 : 0.52) * jitter(0.11)),
            birth,
            (0.177 + length * 0.0064) * jitter(0.14),
            order + 1,
            id,
            u,
          )
        }
      }
      return id
    }
    const length = 459 * jitter(0.012)
    const root = branch(0, 0, 0, length, 23, 0.58, 2.7, 0)
    // Air gaps between the tiers are as important as the branches.
    for (const [x, l, w] of [
      [48, 42, 7],
      [78, 71, 12],
      [103, 64, 6],
      [129, 43, 4],
      [161, 136, 13],
      [189, 102, 8],
      [214, 73, 6],
      [234, 55, 5],
      [251, 30, 3],
      [278, 119, 10],
      [300, 91, 7],
      [324, 65, 6],
      [344, 41, 4],
      [365, 26, 3],
      [390, 58, 8],
      [408, 35, 4],
      [425, 17, 3],
    ]) {
      const base = x + (random() - 0.5) * 4
      for (const side of [-1, 1]) {
        const u = base + (random() - 0.5) * 3
        const L = l * jitter(0.084)
        const arrival = 0.58 + 2.7 * inverse(u / length)
        const birth = max(arrival, 1.83 + u * 0.00767) + 0.067 * random()
        branch(
          u,
          0,
          side * (PI / 3 + 0.008 * (random() - 0.5)),
          L,
          w * jitter(0.085),
          birth,
          0.34 + L * 0.00665,
          1,
          root,
          u / length,
        )
      }
    }
    arms.push({ rods, jewels, motes, length })
  }
  return { arms }
}
function facet(g, b, t, shine, z) {
  const u = ease(b.start, b.start + b.duration, t)
  if (!u) return
  const l = u * b.l,
    w = min(l * 0.32, b.w * 0.5),
    end = min(w * 2, l * 0.35)
  g.save()
  g.translate(b.x, b.y)
  g.rotate(b.a)
  const edge = max(0.12, (1 / z) * 0.78)
  const v = 0.5 + 0.5 * sin(shine + b.x * 0.055 + b.a + 0.02 * l)
  poly(
    g,
    [0, 0, end, -w, l - end, -w * 0.82, l, 0, l - end, w * 0.82, end, w],
    tint('34,109,165', 0.7),
    tint(ice, 0.77),
    edge,
  )
  poly(
    g,
    [0, 0, end, -w, l - end, -w * 0.82, l, 0, l * 0.72, -w * 0.28],
    tint('204,245,255', 0.24 + v * 0.63),
  )
  poly(g, [0, 0, l, 0, l - end, w * 0.82, end, w], tint('83,170,213', 0.13 + 0.44 * (1 - v)))
  line(g, 0, 0, l, 0, edge, tint(white, 0.72))
  if (w > 2.2) {
    line(g, end, w, l - end, w * 0.82, edge * 1.35, tint('244,255,255', 0.9))
    line(g, l - end, -w * 0.82, l, 0, edge * 2, tint(white, 0.86))
    line(g, l * 0.4, -w * 0.9, l - end, w * 0.82, 0.64, tint(ice, 0.62))
    line(g, end, w, l * 0.17, -w, 0.65, tint(white, 0.8))
  }
  if (!b.order) {
    for (let i = 1; i < 72; i++) {
      const x = 6.45 * i
      if (x >= l - 17) break
      const k = sin(i * 4.74 + t)
      for (const sign of [-1, 1]) {
        line(g, x, 0, x + 6, sign * 8, 0.6, tint(ice, 0.42 + 0.3 * k))
        if (i % 3) line(g, x, sign * 12, x + 4, sign * 12, 1, tint(white, 0.73))
      }
    }
    line(g, 0, 0, l, 0, 2.1, '#ce9e54')
    line(g, 0, -0.6, l, -0.6, 0.98, '#fff6ca')
  }
  g.restore()
}

// Geometry is generated once. Time, orientation and output size stay independent.
export function drawCrystal(g, model, { time = 6, x = 0, y = 0, radius = 459, angle = -PI / 2 } = {}) {
  if (!(radius > 0)) return
  const scale = radius / 459
  g.save()
  g.translate(x, y)
  g.rotate(angle)
  g.scale(scale, scale)
  for (const [i, arm] of model.arms.entries()) {
    for (const rod of arm.rods) facet(g, rod, time, i * 1.1 + time * 1.7, scale)
    g.rotate(TAU / 6)
  }
  g.restore()
}
