import { TAU, clamp, ease, mix, rng } from './motion.js'
const { cos, sin, PI, exp, log, sqrt, abs, min, max, hypot } = Math
export const worlds = [
  ['spiral', [0.14, 0.47, 1], [0.57, 0.82, 1], 2, 0.75, -0.39],
  ['ring', [0.045, 0.72, 0.72], [0.29, 0.94, 0.88], 0, 0.88, 0.25],
  ['bar', [1, 0.16, 0.09], [1, 0.52, 0.13], 2, 0.56, 0.47],
  ['pair', [0.44, 0.15, 1], [0.94, 0.37, 0.77], 3, 0.84, -0.38],
  ['lattice', [0.18, 0.34, 1], [0.35, 0.8, 1], 4, 0.23, -0.27],
  ['bloom', [0.9, 0.04, 0.22], [1, 0.45, 0.58], 5, 0.93, 0.1],
]
export const galaxies = Object.freeze(worlds.map((w) => w[0]))

export function starField(kind = 'spiral', { lite = false, deep = true, seed = 0 } = {}) {
  const i = galaxies.indexOf(kind)
  if (i < 0) throw new RangeError('Unknown galaxy: ' + kind)
  return { data: catalogue(i, lite, deep, seed), stride: i === 3 ? 9 : 8 }
}

export function catalogue(i, lite, deep = true, seed = 0) {
  const rand = rng(seed + 881 + i * 9101),
    gauss = () => rand() + rand() + rand() - 1.5
  const [, cold, warm, arms] = worlds[i],
    stars = []
  // Only the interacting pair needs a ninth field. The tidal bridge (0)
  // stays between the two independently rotating stellar populations.
  let member = 0
  function add(x, y, z, color, energy, size) {
    stars.push(x, y, z, ...color.map((v) => v * energy), size, rand() * TAU)
    if (i === 3) stars.push(member)
  }
  // clusters of young stars with local height, arm spurs and gaps.
  const cream = [1, 0.72, 0.4],
    pale = [1, 0.95, 0.8]
  const n = lite ? 3900 : 6600
  for (let j = 0; j < n; j++) {
    const ring = i === 1,
      pair = i === 3,
      bar = i === 2
    const radius = rand() ** (ring ? 1 : 1.28)
    let r = ring ? 0.66 + 0.087 * gauss() + 0.052 * sin(j * 4) : radius
    const halo = rand() < 0.22
    if (halo) r = rand() ** 0.88 * 1.12
    const small = pair && rand() < 0.38,
      sign = small ? -1 : 1
    member = sign
    let a =
      halo || ring
        ? rand() * TAU
        : (TAU * (j % arms)) / arms +
          sign * log(r + 0.13) * (i === 5 ? 1.6 : 2.86) +
          0.38 * gauss() +
          0.093 * sin(27 * r) +
          0.033 * sin(47 * r) +
          (j % 9 === 1 ? 0.49 : 0)
    if (bar && !halo) a = PI * (j % 2) + 3.6 * log(max(0.38, r) + 0.1) + 0.26 * gauss()
    if (ring && !halo) r += 0.052 * cos(3 * a + 0.1) + 0.016 * sin(7 * a)
    const s = small ? 0.43 : pair ? 0.67 : 1
    const ox = pair ? (small ? 0.54 : -0.32) : 0,
      oy = pair ? (small ? -0.16 : 0.08) : 0
    const X = ox + s * r * cos(a),
      Y = oy + s * r * sin(a),
      Z = gauss() * (halo ? 0.32 : 0.044) + 0.025 * sin(3 * a + 5 * r)
    const width = s * (0.005 + 0.095 * rand() ** 2),
      tint = rand()
    let c = tint < 0.12 ? [1, 0.26, 0.41] : tint < 0.19 ? cream : tint < 0.5 ? warm : cold
    if (deep) {
      const blend = 0.68 * ease(0.08, 0.64, r)
      const goldTone = i === 5 ? [1, 0.62, 0.18] : i === 2 ? [1, 0.72, 0.28] : [1, 0.74, 0.43]
      const tintOuter =
        i === 5 ? [0.81, 0.06, 0.23] : i === 1 ? [0.1, 0.48, 1] : i === 3 ? [0.32, 0.42, 1] : cold
      const hue = c.map((v, k) => mix(v, tintOuter[k], 0.49 * ease(0.52, 0.96, r)))
      c = hue.map((v, k) => mix(goldTone[k], v, 0.18 + blend))
    }
    const power =
      (0.3 + rand() * 0.7) *
      (1 - ease(0.6, 1.18, r)) *
      (0.36 + 0.64 * ease(0.08, 0.31, r)) *
      (halo ? 0.55 : 1)
    if (!lite) add(X, Y, Z, c, (deep ? 0.009 : 0.019) * power, 0.045 + width * 2.7)
    for (let k = 0; k < (lite ? 5 : 15); k++) {
      const v = rand() ** 6
      add(
        X + width * gauss(),
        Y + width * gauss(),
        Z + gauss() * 0.029,
        k % 3 === 0 ? pale : c,
        (0.09 + 0.79 * v) * power,
        1 + v * 1.14,
      )
    }
  }
  const centers =
    i === 3
      ? [
          [-0.32, 0.08, 0.82],
          [0.54, -0.16, 0.52],
        ]
      : [[0, 0, i === 1 ? 0.49 : 1]]
  for (const [x, y, s] of centers) {
    member = x < 0 ? 1 : -1
    for (let j = 0; j < (lite ? 1900 : 15400); j++) {
      const r = rand() ** 2 * 0.42 * s,
        a = rand() * TAU
      add(
        x + r * cos(a),
        y + r * sin(a),
        gauss() * 0.12 * s,
        j % 3 === 0 ? pale : cream,
        (deep ? 0.065 : 0.158) * (1 - r / (0.42 * s)) ** 2,
        1.3,
      )
    }
    for (let k = 1; k < 24; k++) add(x, y, 0, k < 4 ? pale : cream, (deep ? 0.79 : 1.55) / k, k * 0.032 * s)
  }
  if (deep) {
    // Thread fine star-forming filaments through the underlying disk in its
    // own frame. Keep clusters and their beacons attached through rotations.
    const dice = rng(seed + 4131 + 37 * i),
      bell = () => dice() + dice() + dice() - 1.5
    const strata = lite ? 65 : 256
    for (let k = 0; k < strata; k++) {
      const small = i === 3 && dice() < 0.37,
        scale = small ? 0.43 : i === 3 ? 0.67 : 1
      const x0 = i === 3 ? (small ? 0.54 : -0.32) : 0,
        y0 = i === 3 ? (small ? -0.16 : 0.08) : 0
      const seed = 0.115 + 0.92 * dice(),
        theta = dice() * TAU
      const arm = (TAU * (k % Math.max(1, arms))) / Math.max(1, arms)
      const offset = bell() * 0.22,
        phase = dice() * TAU
      const ruby = dice() < 0.16,
        brightness = 0.3 + 0.7 * dice()
      const pigment = ruby ? [1, 0.29, 0.26] : dice() < 0.43 ? [0.67, 0.82, 1] : warm
      for (let j = 0; j < (lite ? 7 : 57); j++) {
        let r = seed + 0.105 * bell(),
          a = arm + (small ? -1 : 1) * log(r + 0.13) * (i === 5 ? 1.6 : 2.86)
        if (i === 2) a = arm + 3.6 * log(max(0.38, r) + 0.1)
        a += 0.093 * sin(27 * r) + offset + 0.026 * bell() + 0.018 * sin(52 * r + phase)
        if (i === 1) {
          a = theta + 0.19 * bell()
          r =
            0.66 +
            0.052 * cos(3 * a + 0.1) +
            0.016 * sin(7 * a) +
            0.026 * sin(19 * a + 0.3) +
            0.45 * offset +
            0.016 * bell()
        }
        let x = x0 + scale * r * cos(a),
          y = y0 + scale * r * sin(a)
        let z = 0.034 * bell() + 0.021 * sin(a * 3 + phase)
        const bridge = i === 3 && k % 6 === 1
        member = bridge ? 0 : small ? -1 : 1
        if (bridge) {
          const u = clamp(seed + 0.13 * bell())
          x = mix(-0.29, 0.54, u)
          y = 0.065 - 0.22 * u + 0.13 * sin(TAU * u) + bell() * 0.027
          z = 0.035 * bell() + 0.105 * sin(u * PI)
        }
        const shine = brightness * (bridge ? 1.32 : 1 - ease(0.75, 1.08, r))
        add(
          x,
          y,
          z,
          bridge ? [0.85, 0.64, 1] : pigment,
          shine * (0.16 + 0.95 * dice() ** 4),
          1.2 + dice() * 0.76,
        )
        if (!lite && j === 0) {
          add(x, y, z, pigment, 0.128 * shine, 0.029 + 0.038 * dice())
          if (k % 3 === 0) add(x, y, z, ruby ? cream : pale, shine * 1.14, 3.2 + dice() * 2.9)
        }
      }
    }
  }
  return new Float32Array(stars)
}
