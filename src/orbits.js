import { worlds } from './catalogue.js'
import { createCrystal } from './crystal.js'
import { TAU, clamp, ease, mix, rng } from './motion.js'
const { cos, sin, PI, exp, log, sqrt, abs, min, max, hypot } = Math
// Inverse of the star camera in render.js. The sight line meets the disk
// where possible. Close to edge-on, aim into its volume instead of infinity.
export function giftLocation(view, x, y) {
  const u = (x - view.gx) / view.galaxyRadius,
    b = (y - view.gy) / view.galaxyRadius
  const cr = cos(view.viewRoll),
    sr = sin(view.viewRoll)
  const X = u * cr + b * sr,
    Y = b * cr - u * sr
  const st = sin(view.viewTilt),
    ct = cos(view.viewTilt)
  const divisor = ct + 0.24 * Y * st,
    depth = (st * Y * divisor) / (divisor * divisor + 0.046)
  const k = 1 - 0.24 * depth,
    a = X * k,
    h = Y * k * ct + st * depth,
    z = ct * depth - st * Y * k
  const c = cos(view.spin),
    s = sin(view.spin)
  const scale = 1 / max(1, hypot(a, h, z) / 1.07)
  return [(a * c + h * s) * scale, (h * c - a * s) * scale, z * scale]
}

// A moving source leaves its light in nearby stars. Each encounter starts
// two further generations. Events belong to the same rotating 3D disk.
function lightJourney({ seeds, star, mote, sun, pearl, amber, warm, lightInView }) {
  let routes = [],
    current = null,
    serial = 0,
    auto = 0,
    last = -1
  const memories = []
  const copper = [1, 0.39, 0.09],
    honey = [1, 0.69, 0.19]
  const stops = [
    [0.54, -1.28],
    [0.77, 0.44],
    [0.48, 2.1],
    [0.84, 3.54],
    [0.39, 4.76],
    [0.85, 6.52],
  ]
  function point(path, t) {
    const p = clamp((t - path.start) / path.duration)
    const u = p * (0.56 + 0.44 * p * (3 - 2 * p)),
      b = 1 - u
    const { a, c, d, e } = path
    const w = b * b * b,
      x = 3 * b * b * u,
      y = 3 * b * u * u,
      z = u * u * u
    return [
      w * a[0] + x * c[0] + y * d[0] + z * e[0],
      w * a[1] + x * c[1] + y * d[1] + z * e[1],
      w * a[2] + x * c[2] + y * d[2] + z * e[2],
    ]
  }
  function curve(a, e, start, duration, depth, bend, rise, random) {
    const dx = e[0] - a[0],
      dy = e[1] - a[1]
    const c = [a[0] + 0.28 * dx - dy * bend, a[1] + 0.28 * dy + dx * bend, a[2] + rise]
    const d = [e[0] - 0.27 * dx - 0.67 * dy * bend, e[1] - 0.27 * dy + 0.67 * dx * bend, e[2] + 0.64 * rise]
    return {
      a,
      e,
      c,
      d,
      start,
      duration,
      depth,
      arrive: start + duration,
      cut: Infinity,
      seed: Math.floor(2300 * random()),
    }
  }
  function branch(paths, a, angle, start, depth, random) {
    const length = (depth === 1 ? 0.32 : 0.21) * (0.76 + 0.6 * random())
    let x = a[0] + length * cos(angle),
      y = a[1] + length * sin(angle)
    const r = hypot(x, y)
    if (r > 1.04) {
      // Turn along the outer arm instead of lining stars up on a rim.
      angle += Math.sin(angle - Math.atan2(a[1], a[0])) < 0 ? -1.49 : 1.49
      x = a[0] + length * cos(angle)
      y = a[1] + length * sin(angle)
    }
    const e = [x, y, (random() - 0.5) * 0.39]
    const arc = curve(
      a,
      e,
      start,
      0.87 + 0.83 * random(),
      depth,
      (random() - 0.5) * 1.12,
      (random() - 0.5) * 0.29,
      random,
    )
    paths.push(arc)
    if (depth === 1) {
      for (const side of [-1, 1])
        branch(
          paths,
          e,
          angle + side * (0.66 + random() * 0.94),
          arc.arrive + 0.11 + 0.32 * random(),
          2,
          random,
        )
    }
  }
  function launch(time, goal, speed = 0) {
    const random = rng(4138 + 3511 * serial++)
    const a = current ? point(current, time) : [0, 0, 0]
    const chosen = !!goal
    if (!chosen) {
      const [r, base] = stops[auto % stops.length],
        angle = base + 0.83 * Math.floor(auto / stops.length)
      auto++
      goal = [r * cos(angle), r * sin(angle), 0.093 * sin(2 * angle)]
    }
    const length = hypot(goal[0] - a[0], goal[1] - a[1], goal[2] - a[2])
    const duration = chosen ? min(2.35, 0.49 + length * 1.25) : 2.46 + 0.58 * length
    // Compensate for the slow rotation between the tap and arrival.
    if (chosen) {
      const c = cos(speed * duration),
        s = sin(speed * duration)
      goal = [goal[0] * c + goal[1] * s, goal[1] * c - goal[0] * s, goal[2]]
    }
    const path = curve(a, goal, time, duration, 0, chosen ? 0.22 : -0.47, 0.15 + random() * 0.09, random)
    if (chosen && current && time < current.arrive) {
      // Carry momentum into the new path. Light already handed on remains.
      const prev = point(current, time - 0.052)
      for (let j = 0; j < 3; j++) path.c[j] = a[j] + (a[j] - prev[j]) * min(6, 5 * length)
      current.cut = time
      current.branches = current.branches.filter((link) => link.gift <= time)
    }
    path.chosen = chosen
    path.branches = []
    for (const [fraction, side] of [
      [0.41, -1],
      [0.72, 1],
      [1, -1],
      [1, 1],
    ]) {
      const gift = time + duration * fraction,
        source = point(path, gift),
        before = point(path, gift - 0.04)
      const direction = Math.atan2(source[1] - before[1], source[0] - before[0])
      const links = []
      branch(
        links,
        source,
        direction + side * (0.97 + 0.54 * random()),
        gift + 0.08 + 0.18 * random(),
        1,
        random,
      )
      for (const link of links) {
        link.gift = gift
        path.branches.push(link)
      }
    }
    routes.push(path)
    // Keep lit stars after their trails have disappeared. Limit storage
    // for a long visit, retiring the oldest points gradually into the sky.
    if (routes.length > 10) {
      const old = routes.shift()
      for (const f of [0.41, 0.72]) {
        const at = old.start + old.duration * f
        if (at <= old.cut) memories.push({ at, spot: point(old, at), gain: 1 })
      }
      for (const link of [old, ...old.branches]) {
        if (link.cut === Infinity)
          memories.push({ at: link.arrive, spot: link.e, gain: link.depth === 2 ? 0.65 : 0.9 })
      }
      if (memories.length > 320) memories.splice(0, memories.length - 320)
    }
    current = path
  }
  function reset() {
    routes = []
    current = null
    serial = auto = 0
    last = -1
    memories.length = 0
  }
  function direct(t, goal, speed) {
    if (!current || t < last) reset()
    if (!current) launch(t)
    launch(t, goal, speed)
    return current.arrive
  }
  function draw(t, view) {
    if (t < last) reset()
    if (!current) launch(0)
    while (t >= current.arrive + (current.chosen ? 1.55 : 0))
      launch(current.arrive + (current.chosen ? 1.55 : 0))
    last = t
    const light = lightInView(view)
    function illuminate(path) {
      const { start, duration, depth, arrive, cut, e, seed } = path
      const end = min(cut, arrive),
        p = clamp((min(t, end) - start) / duration)
      const leader = depth === 0,
        age = t - end
      const gain = leader ? 1 : depth === 1 ? 0.87 : 0.65
      const live = 1 - ease(1.2, 8.35, age)
      // Visible stars precede the arriving pulse and retain a warm glow.
      if (cut === Infinity && (!leader || path !== current)) {
        const lit = ease(-0.16, 0.13, t - arrive)
        const power =
          light(...e) *
          gain *
          (0.34 * ease(-0.62, 0, t - start) +
            lit * (0.87 + 0.16 * sin(seed + t * 1.4) + 1.36 * exp(-age * age * 4.3)))
        star(...e, lit > 0.1 ? sun : pearl, power, 12 + 12 * gain + 6 * lit)
      }
      if (t < start || !live || p === 0) return
      const count = leader ? 206 : 81
      for (let n = 0; n < count && n / count < p; n++) {
        const u = (n + 0.5) / count,
          q = seeds[seed + n]
        const lag = t - (start + duration * u)
        const [x, y, z] = point(path, start + duration * u)
        const trail = exp(-lag * (leader ? 2.45 : 3.74))
        const strength = gain * live * light(x, y, z)
        const dust = 0.009 + 0.033 * (1 - trail)
        mote(x, y, z, honey, strength * (0.27 + 0.72 * trail) * (0.41 + q.h), 1.89 + q.s * 1.65)
        mote(
          x + q.x * dust,
          y + q.y * dust,
          z + q.z * dust,
          q.h > 0.6 ? pearl : amber,
          strength * (0.39 + 0.65 * trail) * q.s,
          1.45 + 1.9 * q.p,
        )
        if (n % 5 === 0) mote(x, y, z, copper, strength * (0.037 + 0.113 * trail), 22 + 19 * q.h, 1)
      }
      if (t < end || path === current) {
        const [x, y, z] = point(path, t)
        const power = light(x, y, z) * gain
        if (leader) {
          mote(x, y, z, amber, 0.6 * power, 98, 1)
          star(x, y, z, sun, 2.8 * power, 56 + 5 * sin(3 * t))
          mote(x, y, z, pearl, 2.3 * power, 9)
        } else star(x, y, z, warm, power * 1.63, 11 + 14 * gain)
      }
    }
    for (let i = 0; i < memories.length; i++) {
      const { at, spot, gain } = memories[i]
      const w = ease(0, 60, 320 - memories.length + i) * ease(-0.12, 0.2, t - at) * gain * light(...spot)
      star(...spot, sun, w * (0.96 + 0.12 * sin(at + t)), 12 + 12 * gain)
    }
    for (const path of routes) {
      illuminate(path)
      for (const f of [0.41, 0.72]) {
        const time = path.start + path.duration * f
        if (time > path.cut) continue
        const spot = point(path, time)
        const lit = ease(-0.04, 0.35, t - time)
        const w =
          light(...spot) *
          (0.31 + lit * (0.78 + 0.18 * sin(t * 1.6 + time) + 0.65 * exp(-2 * (t - time) ** 2)))
        star(...spot, lit > 0.1 ? sun : pearl, w, 15 + 12 * lit)
      }
      for (const link of path.branches) illuminate(link)
    }
    if (current.chosen) {
      const age = t - current.start
      const power = light(...current.e) * exp(-age * 2.35)
      star(...current.e, pearl, power * 1.4, 23)
      mote(...current.e, amber, power * 0.3, 50 + age * 60, 1)
    }
  }
  return {
    draw,
    direct,
    reset,
    get target() {
      return current?.e
    },
    get arrival() {
      return current?.arrive
    },
    get position() {
      return current && point(current, last)
    },
  }
}
// Choices live in the disk's own coordinates. Picking uses the full forward
// projection to find the nearest visible arm even when seen from the side.
function viewerChoices(i, { star, mote, sun, warm, pearl, amber, cool, teal, lightInView, field }) {
  const events = []
  const limit = [0, 5, 1, 1, 12, 7][i]
  const blush = [1, 0.47, 0.58],
    lilac = [0.82, 0.64, 1],
    mint = [0.39, 1, 0.91]
  const state = {
    events,
    choose,
    paint,
    centre: null,
    reset() {
      events.length = 0
      state.centre = null
      serial = 0
    },
  }
  let serial = 0
  function nearest(view, x, y) {
    const c = cos(view.spin),
      s = sin(view.spin),
      cr = cos(view.viewRoll),
      sr = sin(view.viewRoll)
    const ct = cos(view.viewTilt),
      st = sin(view.viewTilt)
    let best = Infinity,
      chosen
    function test(u, b, h, point) {
      const U = c * u - s * b,
        H = s * u + c * b,
        V = H * ct - h * st
      const k = view.galaxyRadius / (1 - 0.24 * (H * st + h * ct))
      const d = (view.gx + k * (U * cr - V * sr) - x) ** 2 + (view.gy + k * (U * sr + V * cr) - y) ** 2
      if (d < best) {
        best = d
        chosen = point
      }
    }
    if (i === 4) {
      const a = fieldDrift(view.motion.t),
        ca = cos(a),
        sa = sin(a)
      for (const q of field) test(q.x * ca - q.y * sa, q.x * sa + q.y * ca, q.z, q)
      if (best > Math.max(14, 0.08 * view.galaxyRadius) ** 2) return null
    } else {
      for (let j = 0; j < 360; j++) {
        const r = i === 1 ? ringRadius((TAU * j) / 360) : 0.18 + (0.65 * (j % 180)) / 179
        const a = i === 1 ? (TAU * j) / 360 : 3.6 * log(max(0.38, r) + 0.1) + (j >= 180 ? PI : 0)
        test(r * cos(a), r * sin(a), 0, { r, a })
      }
    }
    return chosen
  }
  function ringRadius(a) {
    return 0.66 + 0.052 * cos(3 * a + 0.1) + 0.016 * sin(7 * a)
  }
  function choose(t, view, x, y) {
    const spot = giftLocation(view, x, y)
    const event = { t, spot, id: serial++ }
    const random = rng(79693 + 317 * event.id)
    if (i === 1 || i === 2) {
      const { r, a } = nearest(view, x, y)
      event.spot = [r * cos(a), r * sin(a), 0]
      event.a = a
      event.r = r
      if (i === 1) {
        event.rays = Array.from({ length: 24 }, (_, j) => ({
          angle: a + (random() - 0.5) * 0.29,
          delay: j ? random() * 0.47 : 0,
          speed: 2.25 + random() * 1.7,
          bend: (random() - 0.5) * 1.57,
          lift: (random() - 0.5) * 1.14,
          reach: 0.68 + random() * 0.86,
          hue: j % 4 === 0 ? pearl : j % 2 ? mint : cool,
          power: j ? random() * 0.6 + 0.51 : 1.55,
        }))
      }
    }
    if (i === 3) event.from = state.centre?.slice() || [0.11, -0.04, 0.105]
    if (i === 4) {
      const q = nearest(view, x, y)
      const drift = fieldDrift(view.motion.t)
      event.spot = q
        ? [q.x, q.y, q.z]
        : [
            spot[0] * cos(drift) + spot[1] * sin(drift),
            spot[1] * cos(drift) - spot[0] * sin(drift),
            spot[2],
          ]
      if (!events.length) {
        const origin = field.find((p) => p.kind === 3)
        events.push({ t: t - 1, spot: [origin.x, origin.y, origin.z] })
      }
    }
    if (i === 5) {
      event.petals = 5 + Math.floor(random() * 4)
      event.phase = random() * TAU
      event.hue = [sun, blush, lilac, pearl][event.id % 4]
      event.radius = 0.099 + 0.074 * random()
    }
    events.push(event)
    if (events.length > limit) events.shift()
    // In reduced motion, render a single completed gesture without autoplay.
    return t + [0, 1.48, 3.8, 8.35, 0.8, 2.1][i]
  }
  function fan(p, age, light) {
    for (const ray of p.rays) {
      const u = (age - ray.delay) / ray.speed
      if (u <= 0 || u >= 1) continue
      const gain = ray.power * (1 - ease(0.53, 1, u)) * ease(0, 0.045, u)
      for (let j = 0; j <= 28; j++) {
        const f = j / 28,
          v = u - f * 0.115
        if (v < 0) break
        const r = ringRadius(ray.angle) + ray.reach * v * (0.34 + 0.66 * v)
        const a = ray.angle + ray.bend * v * (1.68 - 0.68 * v)
        const x = r * cos(a),
          y = r * sin(a),
          z = ray.lift * v * (0.38 + 0.62 * v)
        const w = gain * light(x, y, z)
        if (!j) star(x, y, z, ray.hue, w, 13 + 14 * ray.power)
        else mote(x, y, z, ray.hue, w * 0.53 * (1 - f) ** 2, 2.85 - 1.42 * f)
      }
    }
    const pulse = exp(-age * 3.1)
    mote(...p.spot, teal, 0.68 * pulse, 68 + 75 * age, 1)
    star(...p.spot, mint, 2.3 * pulse, 39)
  }
  // Two luminous waves carry the colours of both galaxies to the chosen site.
  function encounter(p, age, left, right) {
    const u = ease(0, 1.85, age),
      flash = exp(-(((age - 1.85) / 0.32) ** 2))
    star(...p.spot, pearl, 1.6 * exp(-age * 2.7) + flash * 1.72, 31 + 22 * flash)
    for (const side of [1, -1]) {
      const [x0, y0] = side > 0 ? [-0.32 + left[0], 0.08 + left[1]] : [0.54 + right[0], -0.16 + right[1]]
      const [x1, y1, z1] = p.spot,
        colour = side > 0 ? warm : cool
      for (let j = 0; j <= 140; j++) {
        const f = j / 140,
          k = u - 0.49 * f
        if (k < 0) break
        const arc = 0.31 * side * sin(PI * k)
        const x = mix(x0, x1, k) - (y1 - y0) * arc,
          y = mix(y0, y1, k) + (x1 - x0) * arc
        const z = k * z1 + 0.13 * sin(PI * k)
        const w = (1 - f) ** 2 * (1 - ease(1.7, 2.53, age))
        if (!j) star(x, y, z, colour, 2 * w, 35)
        else mote(x, y, z, colour, w * 0.61, 3.3 - f)
      }
    }
  }
  function constellation(t) {
    const drift = fieldDrift(t),
      c = cos(drift),
      s = sin(drift)
    let prev = null
    for (const p of events) {
      const age = t - p.t,
        [a, b, z] = p.spot,
        x = a * c - b * s,
        y = b * c + a * s
      const u = ease(0, 0.55, age)
      if (prev) {
        const [X, Y, Z] = prev
        const count = 16 + Math.ceil(220 * hypot(x - X, y - Y, z - Z))
        for (let j = 0; j < count * u; j++) {
          const f = j / count
          mote(mix(X, x, f), mix(Y, y, f), mix(Z, z, f), sun, 0.52 + 0.2 * sin(23 * f - 2 * t), 2.12)
        }
        star(mix(X, x, u), mix(Y, y, u), mix(Z, z, u), pearl, 1.25 * (1 - u), 19)
      }
      star(x, y, z, sun, 1.46 + 0.76 * exp(-age * 3), 31 + 6 * cos(age * 2.5))
      mote(x, y, z, amber, 0.22, 56, 1)
      prev = [x, y, z]
    }
  }
  // Each flower has its own orientation, petal count and colour. The
  // curled rim rises out of the stellar plane, then folds outwards.
  function garden(p, age) {
    const [x, y, z] = p.spot,
      phase = p.phase + 0.12 * age
    const open = ease(0, 1.95, age)
    const bud = exp(-age * 2.3)
    star(x, y, z, pearl, 1.33 + bud, 27 + 17 * bud)
    mote(x, y, z, p.hue, 0.33 + 0.17 * bud, 68, 1)
    for (let j = 0; j < p.petals; j++) {
      const a = phase + (TAU * j) / p.petals
      const k = ease((0.28 * j) / p.petals, 1.72 + 0.24 * sin(j * 4), age)
      if (!k) continue
      const span = p.radius * k * (1 + 0.085 * sin(1.3 * age + j * 4.77))
      for (let n = 0; n < 122; n++) {
        const u = (PI * n) / 121,
          petal = max(0, sin(u)),
          d = span * petal ** 0.82
        const theta = a + (cos(u) * 3.11) / p.petals + 0.36 * petal
        const X = d * cos(theta),
          Y = d * sin(theta)
        const Z = d * (1.17 - 0.9 * open + 0.21 * cos(u * 2)) + 0.28 * Y
        const weight = k * petal ** 0.6
        mote(x + X, y + Y, z + Z, p.hue, weight * (0.36 + 0.19 * cos(2 * u + j)), 2.54)
        if (n % 4 === 0)
          mote(x + X * 0.82, y + Y * 0.82, z + Z * 0.85, p.hue, 0.057 * weight, 12 + 9 * open, 1)
        if (n === 60) star(x + X, y + Y, z + Z, pearl, 0.6 * weight, 12)
      }
    }
  }
  function paint(t, view, result) {
    if (!events.length || i === 2) return
    if (i === 4) return constellation(t)
    const light = i === 1 ? lightInView(view) : null
    for (const p of events) {
      const age = t - p.t
      if (age < 0) continue
      if (i === 1 && age < 4.6) fan(p, age, light)
      if (i === 3 && age < 2.6) encounter(p, age, result.left, result.right)
      if (i === 5) garden(p, age)
    }
  }
  return state
}
const discoveryTilt = 0.685,
  discoverySpin = 0.19
function fieldDrift(t) {
  const settled = max(0, t - discoverySpin / 0.023)
  return 0.083 * sin((0.023 * settled) / 0.083) - 0.023 * settled
}
export function choreography(i) {
  const lightInView = () => () => 1
  const random = rng(18283 + i * 393),
    fuzz = () => random() + random() + random() - 1.5
  const fract = (x) => x - Math.floor(x)
  const bell = (x) => exp(-x * x)
  const pulse = (p, a, b) => ease(0, a, p) * (1 - ease(b, 1, p))
  const pearl = [1, 0.94, 0.77],
    amber = [1, 0.55, 0.13],
    snow = [0.7, 0.9, 1],
    rose = [1, 0.35, 0.47]
  const warm = [1, 0.66, 0.32],
    cool = [0.42, 0.84, 1],
    teal = [0.19, 0.88, 1]
  const data = new Float32Array([32768, 12288, 8192, 10240, 20480, 65536][i] * 8)
  const result = { data, count: 0, shade: 0 }
  if (i === 3) {
    result.left = [0, 0, 0]
    result.right = [0, 0, 0]
  }
  let at = 0,
    amount = 0
  // Radius is a sprite diameter at a projected disk radius of 340 px.
  // kind 0 = grain, 1 = gas, 2 = resolved star with diffraction.
  function mote(x, y, z, c, energy, width, kind = 0) {
    if (energy < 0.001) return
    const w = energy * amount
    data[at++] = x
    data[at++] = y
    data[at++] = z
    data[at++] = c[0] * w
    data[at++] = c[1] * w
    data[at++] = c[2] * w
    data[at++] = width
    data[at++] = kind
  }
  function star(x, y, z, tint, power, diameter) {
    mote(x, y, z, tint, 0.19 * power, diameter * 2.7, 1)
    mote(x, y, z, tint, power, diameter, 2)
  }
  function spiral(r, arm) {
    return (arm * TAU) / worlds[i][3] + log(r + 0.13) * (i === 5 ? 1.6 : 2.86) + 0.093 * sin(27 * r)
  }
  const seeds = Array.from({ length: 3000 }, (_, j) => ({
    j,
    x: fuzz(),
    y: fuzz(),
    z: fuzz(),
    s: random(),
    p: random(),
    h: random(),
    a: TAU * random(),
  }))
  const knots = Array.from({ length: i === 1 ? 0 : 45 }, (_, j) => {
    const r = 0.2 + 0.73 * random(),
      a = spiral(r, j) + 0.13 * fuzz()
    return {
      r,
      a,
      x: r * cos(a),
      y: r * sin(a),
      z: fuzz() * 0.06,
      delay: random(),
      power: 0.43 + random() * 0.57,
    }
  })
  // Freedom. Start in the warped band of the catalogue, then gradually
  // trade angular speed for radial motion and leave the plane of the disk.
  const travellers =
    i === 1
      ? seeds.map((q) => ({
          period: 8.6 + 7.8 * random(),
          reach: 1.04 + 0.71 * random(),
          lift: 1.08 * (random() - 0.5),
          bend: (random() < 0.76 ? -1 : 1) * (0.24 + 0.99 * random()),
          curve: 0.28 * (random() - 0.5),
          delay: 0.06 + 0.21 * random(),
          twist: random() * TAU,
          bright: q.j < 58,
          colour: q.h < 0.14 ? pearl : q.h < 0.76 ? snow : teal,
        }))
      : null
  function release(t, view) {
    const availableLight = lightInView(view)
    for (const q of seeds) {
      const tr = travellers[q.j],
        clock = t / tr.period + q.p
      const p = fract(clock),
        source = q.a + Math.floor(clock) * tr.twist
      const r = 0.66 + 0.052 * cos(3 * source + 0.1) + 0.016 * sin(7 * source) + 0.048 * q.x
      const weight = pulse(p, 0.15, 0.73)
      if (weight < 0.003) continue
      const steps = tr.bright ? 24 : 0
      for (let j = 0; j <= steps; j++) {
        // A short exposure along this star's own past orbit, in seconds.
        const lag = j / 24,
          u = p - (lag * (0.16 + 0.2 * q.s)) / tr.period
        if (u <= 0) break
        const v = max(0, (u - tr.delay) / (1 - tr.delay))
        const travel = v * v * (1.69 - 0.69 * v)
        const a = source + tr.bend * u * (1.68 - 0.68 * u) + tr.curve * sin(TAU * u)
        const d = r + tr.reach * travel
        const x = d * cos(a),
          y = d * sin(a),
          z = 0.046 * q.y + tr.lift * travel + 0.13 * q.z * sin(PI * u)
        const power = weight * availableLight(x, y, z)
        if (!tr.bright) {
          mote(x, y, z, q.h > 0.84 ? pearl : teal, power * (0.14 + 0.79 * q.s ** 4), 1.45 + 1.6 * q.s)
        } else if (!j) {
          if (q.s > 0.46) star(x, y, z, tr.colour, power * (0.57 + 0.81 * q.s), 13 + 13 * q.s)
          else {
            mote(x, y, z, tr.colour, power * 0.13, 24 + 26 * q.s, 1)
            mote(x, y, z, tr.colour, power * 1.52, 4.6 + 3 * q.s)
          }
        } else {
          mote(x, y, z, tr.colour, power * (1 - lag) ** 2 * (0.11 + 0.22 * q.s), 2.45 - lag)
        }
      }
    }
  }
  // Courage. Each companion is already on the arm before the lead star
  // turns. Delay, starting radius, height, lateral drift and luminosity.
  const company =
    i === 2
      ? [
          [0, 0, 0, 0, 1],
          [1.24, -0.019, 0.028, -0.041, 0.96],
          [1.83, 0.009, -0.045, 0.076, 0.78],
          [2.1, -0.034, -0.012, -0.094, 0.6],
          [2.58, 0.027, 0.014, 0.028, 0.88],
          [2.92, -0.008, -0.064, 0.115, 0.56],
          [3.19, -0.041, 0.024, -0.045, 0.72],
          [3.63, 0.036, -0.018, 0.055, 0.65],
          [3.88, 0.011, 0.058, -0.12, 0.53],
        ]
      : null
  const sun = [1, 0.77, 0.33]
  function venture(t, view) {
    const pick = result.choices.events[0],
      age = pick ? t - pick.t : Infinity
    const strength = amount,
      blend = pick ? ease(0, 0.35, age) * (1 - ease(6.7, 7.85, age)) : 0
    if (blend < 1) {
      amount = strength * (1 - blend)
      flightGroup(t, view)
    }
    if (blend > 0) {
      amount = strength * blend
      flightGroup(age, view, pick)
    }
    amount = strength
  }
  function flightGroup(t, view, pick) {
    const availableLight = lightInView(view)
    const cycle = 10.6,
      n = Math.floor(t / cycle),
      sign = n % 2 ? -1 : 1,
      clock = t - n * cycle
    for (let j = 0; j < company.length; j++) {
      const [delay, offset, height, drift, lum] = company[j]
      const first = j === 0,
        age = clock - delay
      const turn = pick ? 0.42 : 2.06,
        span = (pick ? 3.96 : 5.03) - 0.15 * delay
      const end = turn + span + (first ? 1.39 : 0)
      const glow = (pick ? 1 : ease(0.03, 0.94, clock)) * (1 - ease(end - 1.08, end, age))
      if (glow < 0.002) continue
      const answer = ease(turn - 1.02, turn + 0.32, age)
      const energy = glow * lum * (first ? 1.83 + 0.77 * bell((age - turn) / 0.52) : 0.34 + 1.15 * answer)
      const tint = first ? sun : j % 3 === 0 ? warm : pearl
      // Join the logarithmic arm and the rising arc with matching velocity.
      // The short trails sample the actual path, including the turn.
      const root = 0.466 + offset,
        angle = 3.6 * log(root + 0.1)
      const ca = cos(angle),
        sa = sin(angle),
        slope = (3.6 * root) / (root + 0.1)
      const ax = root * ca,
        ay = root * sa,
        h = height + 0.023
      const rate = 0.036,
        handle = (rate * span) / 3
      const bx = ax + handle * (ca - sa * slope),
        by = ay + handle * (sa + ca * slope)
      const samples = first ? 84 : 26
      for (let k = 0; k <= samples; k++) {
        const tail = k / samples,
          dt = tail * (first ? 1.02 : 0.52),
          s = age - dt - turn
        let x, y, z
        if (pick) {
          const u = clamp(s / span),
            path = u * u * (2 - u),
            rise = sin(PI * u)
          const r = pick.r + offset + (0.99 - pick.r) * path + 0.07 * max(0, s - span)
          const a = pick.a + 0.12 * min(0, s + 0.42) + 0.74 * u + drift * rise + 0.16 * max(0, s - span)
          x = r * cos(a)
          y = r * sin(a)
          z = height + (0.27 + 0.6 * drift) * rise + 0.19 * path
        } else if (s < 0) {
          const r = root + rate * 1.9 * (exp(s / 1.9) - 1),
            a = 3.6 * log(r + 0.1)
          x = r * cos(a)
          y = r * sin(a)
          z = h
        } else {
          const u = min(s / span, 1),
            b = 1 - u,
            c0 = b * b * b,
            c1 = 3 * b * b * u,
            c2 = 3 * b * u * u,
            c3 = u * u * u
          x = ax * c0 + bx * c1 + (0.078 + drift) * c2 + (-0.46 + drift * 1.63) * c3
          y = ay * c0 + by * c1 + (-0.79 + height) * c2 + (-0.93 + height * 1.3) * c3
          z = h * (c0 + c1) + (0.51 - height) * c2 + (0.53 + drift * 0.7) * c3
          // The leader keeps its tangent beyond the curve as the others arrive.
          if (first && s > span) {
            const d = 3 * (s / span - 1)
            x -= 0.538 * d
            y -= 0.14 * d
            z += 0.02 * d
          }
        }
        x *= sign
        y *= sign
        z *= sign
        const power = energy * availableLight(x, y, z)
        if (!k) {
          if (first) {
            mote(x, y, z, amber, 0.22 * power, 117, 1)
            star(x, y, z, sun, power, 54 + 9 * bell((age - turn) / 0.55))
            mote(x, y, z, pearl, 1.9 * power, 9)
          } else {
            star(x, y, z, tint, power, 13 + 13 * lum)
            mote(x, y, z, tint, power, 4.1)
          }
        } else {
          const strength = power * (1 - tail) ** 2
          mote(x, y, z, tint, strength * (first ? 0.3 : 0.25 * answer), first ? 4.1 - 2 * tail : 3.2 - tail)
          if (first) {
            const q = seeds[k],
              w = 0.025 * tail
            mote(x + q.x * w, y + q.y * w, z + q.z * w, amber, strength * q.h * 0.37, 1.9 + q.s)
          }
        }
      }
    }
  }
  function coauthor(t) {
    const { left, right } = result
    const tide =
      amount * (0.95 * ease(0, 3.8, t) - 0.68 * ease(3.9, 8.4, t) + 0.17 * ease(7, 11, t) * sin(0.49 * t))
    const turn = amount * (0.44 * ease(0, 5.6, t) + 0.22 * sin(0.37 * t) * ease(4, 9, t))
    left[0] = 0.049 * tide
    left[1] = -0.028 * tide
    left[2] = turn
    right[0] = -0.076 * tide
    right[1] = 0.034 * tide
    right[2] = -1.32 * turn
    const lx = -0.32 + left[0],
      ly = 0.08 + left[1],
      rx = 0.54 + right[0],
      ry = -0.16 + right[1]
    const rise = ease(3.45, 7.85, t)
    let cx = 0.11 - 0.058 * rise,
      cy = -0.04 - 0.351 * rise,
      cz = 0.105 + 0.062 * rise
    const pick = result.choices.events[0]
    if (pick) {
      const u = ease(0.05, 1.85, t - pick.t)
      cx = mix(pick.from[0], pick.spot[0], u)
      cy = mix(pick.from[1], pick.spot[1], u)
      cz = mix(pick.from[2], pick.spot[2], u)
    }
    result.choices.centre = [cx, cy, cz]
    const lit = ease(2.84, 4.52, t),
      peak = bell((t - 3.98) / 0.5)
    const open = ease(3.85, 8.1, t)
    const flame = 0.35 + 0.55 * bell((t - 1.08) / 0.74) + 0.18 * bell((t - 5.22) / 1.07)
    mote(lx, ly, 0, warm, 0.36 * flame, 106, 1)
    mote(rx, ry, 0, cool, 0.46 * flame, 101, 1)
    // The bright tips travel with the first stars and meet at the same
    // point. Both lose their individual halos as the new centre ignites.
    for (const side of [1, -1]) {
      const u = ease(0.14, 3.18, t),
        head = ease(0.24, 1.08, t) * (1 - ease(2.84, 3.47, t))
      const x = mix(side > 0 ? lx : rx, cx, u)
      const y = mix(side > 0 ? ly : ry, cy, u) + side * 0.128 * sin(PI * u)
      const z = cz * u + 0.057 * side * sin(PI * u)
      const hue = side > 0 ? warm : cool
      star(x, y, z, hue, head * 1.65, 32)
      mote(x, y, z, hue, 0.21 * head, 73, 1)
    }
    // At first the streams run along the old bridge. They lift away from it
    // as a pair, reaching opposite sides of the new rotating spiral.
    for (const q of seeds) {
      const side = q.j % 2 ? 1 : -1,
        fromLeft = side === 1,
        colour = fromLeft ? warm : cool
      const r = q.p ** 0.88
      const start = 0.05 + 1.93 * r + 0.63 * q.h
      const trip = 2.69 + 0.41 * q.s
      const age = t - start
      if (age <= 0) continue
      const u = ease(0, trip, age),
        inFlight = 1 - u
      const spin =
        0.47 * t + 3.16 * log(0.14 + r) + 0.29 * q.x + 0.079 * sin(35 * r + side) + side * 0.19 * r
      const unfurl = ease(0, 1.98, age - trip + 0.22)
      const radius = 0.243 * r * unfurl
      const width = 0.041 - 0.014 * u - 0.01 * unfurl
      const bend = side * 0.128 * sin(PI * u)
      const x = mix(fromLeft ? lx : rx, cx, u) + side * radius * cos(spin) + width * q.x
      const y = mix(fromLeft ? ly : ry, cy, u) + bend + side * radius * sin(spin) + width * q.y
      const z = cz * u + 0.057 * side * sin(PI * u) + width * q.z + 0.014 * side * unfurl * sin(spin)
      const power = ease(0, 0.64, age) * (0.16 + 0.84 * q.s ** 3) * (1 - 0.93 * ease(0.76, 1, r))
      const gain = power * (0.22 + 0.61 * inFlight + 0.41 * unfurl)
      mote(x, y, z, q.h < 0.16 ? pearl : colour, gain, 1.3 + 1.35 * q.s)
      if (q.h > 0.986) star(x, y, z, colour, gain * 1.65, 10 + q.s * 11)
      if (q.j % 17 === 0) mote(x, y, z, colour, 0.123 * gain, 23 + 19 * q.s, 1)
      if (unfurl > 0) {
        // A faint scattered population and small clusters give the two
        // arms a shared envelope beyond their luminous ridges.
        const cloud = 0.045 + 0.054 * q.h
        const scatter = seeds[(q.j + 743) % seeds.length]
        mote(
          x + cloud * scatter.x,
          y + cloud * scatter.y,
          z + cloud * scatter.z,
          q.h < 0.39 ? pearl : colour,
          0.47 * unfurl * gain,
          1.25 + 1.5 * scatter.h,
        )
      }
    }
    // The nucleus stays lit. Later contributions from both disks feed
    // the same object without restarting its birth.
    if (lit > 0) {
      mote(cx, cy, cz, amber, 0.22 * lit + 0.25 * peak, 77 + 42 * open, 1)
      star(cx, cy, cz, pearl, lit * (1.55 + 0.18 * sin(2 * t)) + 0.94 * peak, 35 + 23 * peak)
      for (let j = 0; j < 954; j++) {
        const q = seeds[j],
          side = j % 2 ? 1 : -1
        const p = fract(q.p + t / (4.8 + 0.46 * side))
        const u = ease(0, 1, p),
          s = sin(PI * u)
        const x = mix(side > 0 ? lx : rx, cx, u) + side * 0.069 * s + 0.018 * q.x
        const y = mix(side > 0 ? ly : ry, cy, u) + side * 0.102 * s + 0.018 * q.y
        const z = cz * u + 0.086 * s + 0.021 * q.z
        const wave = 0.5 + 0.5 * cos(TAU * (p - t * 0.24 + side * 0.08))
        const w = open * pulse(p, 0.21, 0.76) * (0.17 + 0.71 * q.s ** 4) * (0.57 + 1.75 * wave ** 4)
        mote(x, y, z, side > 0 ? warm : cool, w, 1.4 + 1.6 * q.h)
        if (q.h > 0.966) star(x, y, z, side > 0 ? warm : cool, w * 0.77, 13)
      }
    }
  }
  // Discovery. Distribute the opening crystal along sight lines through
  // the disk. Solve the inverse of the camera projection once, including
  // perspective, so each star has a fixed position at its own depth.
  function crystalField() {
    const iceModel = createCrystal()
    const points = [],
      dice = rng(411907),
      noise = () => dice() + dice() + dice() - 1.5
    const ct = cos(discoveryTilt),
      st = sin(discoveryTilt),
      roll = worlds[4][5]
    const cs = cos(discoverySpin),
      sn = sin(discoverySpin)
    for (let arm = 0; arm < 6; arm++) {
      const angle = (arm * PI) / 3 - PI / 2 - roll,
        c = cos(angle),
        s = sin(angle)
      function place(x, y, kind, weight, size) {
        const X = (x * c - y * s) * 0.00106,
          Y = (x * s + y * c) * 0.00106
        const z = noise() * 0.143
        const depth = (z + st * Y) / (ct + 0.24 * st * Y)
        const u = X * (1 - 0.24 * depth),
          b = (Y * (1 - 0.24 * depth) + st * z) / ct
        points.push({ x: u * cs + b * sn, y: b * cs - u * sn, z, kind, weight, size, phase: dice() * TAU })
      }
      for (const rod of iceModel.arms[arm].rods) {
        const { x, y, l, a, order } = rod
        if (order > 2 || l < 17) continue
        const count = Math.floor(l * [0.68, 0.37, 0.075][order] + dice())
        const dx = cos(a),
          dy = sin(a)
        for (let j = 0; j < count; j++) {
          const d = ((j + dice()) * l) / count,
            scatter = 2.2 + 3.4 * dice()
          const brightness = (0.37 + 1.16 * dice() ** 3) * [1.5, 1.14, 0.74][order]
          place(
            x + d * dx + noise() * scatter,
            y + d * dy + noise() * scatter,
            dice() < 0.32 ? 1 : 0,
            brightness,
            1.75 + 1.95 * dice(),
          )
        }
        if (!order || (order === 1 && l > 97))
          place(x + l * dx, y + l * dy, 2, order ? 0.79 : 1.28, order ? 16 : 28)
      }
      if (arm === 4) place(226, 2.7, 3, 1.68, 36)
    }
    return points
  }
  const field = i === 4 ? crystalField() : null
  function uncover(t, view) {
    const face = cos(view.viewTilt)
    const clarity = ease(0.37, 0.765, abs(face))
    result.shade = amount * clarity
    for (const q of seeds) {
      const r = 0.14 + 0.72 * q.p + 0.022 * q.y
      const a = spiral(r, q.j) + 0.15 * q.x + (0.33 * t) / (0.92 + 2.5 * r)
      const z = 0.066 * sin(a * 2 + (q.j % 4)) + 0.034 * q.z
      const w =
        (0.28 + 0.72 * q.s) *
        (0.37 + 0.63 * ease(0.8, 6.6, t)) *
        (1 - ease(0.68, 0.87, r)) *
        (1 - 0.66 * clarity)
      const x = r * cos(a),
        y = r * sin(a)
      if (q.h > 0.988) star(x, y, z, pearl, w, 13 + 11 * q.s)
      else mote(x, y, z, snow, 0.52 * w, 1.15 + 1.38 * q.s)
    }
    const path = max(0, 1 / max(0.035, abs(face)) - 1 / cos(discoveryTilt))
    // The innermost stars settle into a slow libration while the disk
    // keeps turning. Manual changes of viewpoint still break the alignment.
    const drift = fieldDrift(t)
    const c = cos(drift),
      s = sin(drift)
    for (const q of field) {
      const transmission = exp(-path * (0.97 - 0.72 * q.z * Math.sign(face)))
      const power = q.weight * transmission * (0.86 + 0.14 * sin(q.phase + 1.31 * t))
      const x = q.x * c - q.y * s,
        y = q.x * s + q.y * c
      if (q.kind === 3) {
        star(x, y, q.z, sun, power * 1.35, 40)
        mote(x, y, q.z, amber, 0.35 * power, 69, 1)
      } else if (q.kind === 2) star(x, y, q.z, pearl, power, q.size)
      else mote(x, y, q.z, q.kind ? pearl : snow, power, q.size)
    }
  }
  // The five spiral ridges of the original disk open into the folds of
  // the outer corolla. Two younger whorls overlap it without replacing it.
  function flower() {
    const dice = rng(58433),
      noise = () => dice() + dice() + dice() - 1.5
    const silk = [1, 0.46, 0.39],
      berry = [1, 0.062, 0.186],
      orchid = [0.59, 0.094, 0.52]
    return Array.from({ length: 26 }, (_, j) => {
      const layer = j < 5 ? 0 : j < 13 ? 1 : 2
      const n = [5, 8, 13][layer],
        arm = j - [0, 5, 13][layer]
      const phase = TAU * dice(),
        reach = [0.795, 0.544, 0.331][layer] * (1 + 0.057 * noise())
      const angle = (TAU * arm) / n + [0, 0.72, 0.15][layer] + 0.076 * noise()
      const start = [-0.31, 2.1, 4.87][layer] + ((arm * 0.618034) % 1) * [1.77, 2.68, 3.8][layer]
      const width = [0.623, 0.435, 0.291][layer]
      const lipCount = [540, 305, 160][layer]
      const grains = Array.from({ length: [2480, 1170, 440][layer] + lipCount }, (_, k) => {
        // A rounded, rippled lip and diverging veins. A star keeps its
        // material coordinates even as the petal uncurls and tips back.
        const rim = k < lipCount,
          edge = rim || dice() < 0.21,
          vein = !edge && dice() < 0.42
        let v = sin(PI * ((rim ? k / lipCount : dice()) - 0.5))
        if (vein) v = Math.round(v * 7) / 7 + 0.022 * noise()
        const u = rim ? 1 : edge ? 1 - 0.072 * dice() ** 3 : 0.12 + 0.88 * sqrt(dice())
        const arc = 0.46 + 0.54 * sqrt(max(0, 1 - v * v))
        const lip = 0.014 * sin(10 * v + phase) + 0.008 * sin(23 * v - phase) + 0.004 * sin(37 * v)
        const r = u * (arc + lip * u * u + 0.058 * v) + noise() * (rim ? 0.003 : edge ? 0.009 : 0.019)
        const a =
          width * v * (0.4 + 0.61 * u) + 0.026 * sin(5 * u + phase + 3 * v) + (rim ? 0.006 : 0.02) * noise()
        const fold = 0.094 * v * v + 0.044 * sin(v * 4 + phase) * u + 0.03 * sin(14 * v + phase) * u * u
        const grain = dice(),
          h = dice(),
          size = 1.39 + 1.58 * dice()
        const hue = edge
          ? h > 0.7
            ? pearl
            : silk
          : vein
            ? h > 0.58
              ? warm
              : silk
            : h > 0.61
              ? orchid
              : berry
        const power = (edge ? 0.65 : vein ? 0.55 : 0.33) * (0.37 + 1.65 * grain ** 5) * (0.21 + 0.79 * u)
        const line = (0.7 + 0.3 * cos(v * 9 + phase)) * (0.45 + 1.12 * grain) * (0.65 + 0.35 * v)
        const curl = log(0.13 + reach * r)
        return {
          r,
          a,
          fold,
          curl,
          gilt: rim || (edge && h < 0.75),
          hue,
          power: rim ? line : power,
          size: rim ? 2.45 + grain * 1.6 : size,
          rim,
          gas: k % 2 === 0,
          bead: edge && h > 0.996,
        }
      })
      return { grains, reach, angle, layer, phase, start }
    })
  }
  const petals = i === 5 ? flower() : null
  function bloom(t) {
    const wave = ease(0.1, 5.5, t)
    result.shade = 0.84 * amount * wave
    mote(0, 0, 0, amber, 0.12, 80, 1)
    for (const petal of petals) {
      const { grains, reach, angle, layer, phase, start } = petal
      const age = t - start
      if (age <= 0) continue
      const unfurl = ease(0, 5.25 - 0.48 * layer, age)
      const appear = ease(0, 1.96, age)
      const breath = sin(t * 0.72 + phase + 0.3 * layer)
      const opening = unfurl * (0.98 + 0.02 * breath)
      const pitch = 0.88 * (1 - opening) + 0.146 * layer + 0.04 * breath
      const span = reach * (0.54 + 0.46 * opening)
      const bend = 1 - opening
      const base = angle + 0.055 * sin(t * 0.4 + phase) + 0.25 * bend - 0.23 * layer
      const memory = ease(3.9, 8.2, age)
      const rim = [1, 0.51 + 0.31 * memory, 0.72 - 0.31 * memory]
      const body = layer === 1 ? [1, 0.16, 0.32] : layer === 0 ? [0.94, 0.054, 0.35] : [1, 0.34, 0.14]
      const gain = appear * (0.046 + 0.954 * opening) * [1, 0.72, 0.45][layer]
      const pulse = fract(age / (7.8 + 0.46 * layer) + phase / TAU)
      for (const q of grains) {
        const { r, fold } = q
        const tilt = pitch + 0.36 * bend * r - 0.43 * opening * r * r + 0.24 * opening
        const radius = span * r * cos(tilt)
        const a = base + (1.6 - 1.33 * opening) * q.curl + q.a * (0.6 + 0.4 * opening) + 0.18 * bend * r
        const z = span * r * (sin(tilt) + fold + 0.06 * sin(4 * r + phase + t * 0.72))
        const x = radius * cos(a),
          y = radius * sin(a)
        const highlight = bell((pulse * 1.6 - 0.26 - r) / 0.115)
        const power = gain * q.power * (0.8 + 0.14 * breath + 0.62 * highlight)
        const colour = q.gilt ? rim : q.hue
        mote(x, y, z, colour, power, q.size)
        if (q.gas)
          mote(
            x,
            y,
            z,
            q.rim ? rim : body,
            gain * (q.rim ? 0.046 : 0.035) * r * (0.78 + 0.44 * highlight),
            q.rim ? 16 : 21 + 16 * r,
            1,
          )
        if (q.bead) star(x, y, z, pearl, power * (1.22 + highlight), 9 + 11 * r)
      }
    }
  }
  if (i === 0) result.journey = lightJourney({ seeds, star, mote, sun, pearl, amber, warm, lightInView })
  else
    result.choices = viewerChoices(i, {
      star,
      mote,
      sun,
      warm,
      pearl,
      amber,
      cool,
      teal,
      lightInView,
      field,
    })
  function generosity(t, view) {
    result.journey.draw(t, view)
  }
  const run = [generosity, release, venture, coauthor, uncover, bloom][i]
  return (time, weight, view) => {
    at = 0
    amount = weight
    result.shade = 0
    if (i === 3) {
      result.left.fill(0)
      result.right.fill(0)
    }
    if (weight > 0.001) run(time, view)
    if (weight > 0.001 && result.choices) result.choices.paint(time, view, result)
    result.count = at / 8
    return result
  }
}
