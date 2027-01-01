import { TAU, clamp, ease, mix, rng } from './motion.js'
const { cos, sin, PI, min, max, hypot, sqrt } = Math

// Pose in model units. X points right, Y down, Z towards the lens.
// wingPhase is in radians. A caller can drive it independently of flame time.
export function phoenixRig(
  time,
  { rate = 1, wingPhase = TAU * rate * time, spread = 1, thrust = 0, angle = -0.12 } = {},
) {
  if (
    ![time, rate, wingPhase, spread, thrust, angle].every(Number.isFinite) ||
    spread < 0 ||
    spread > 1 ||
    thrust < 0 ||
    thrust > 1
  )
    throw new RangeError('Expected finite controls and spread, thrust in [0,1]')
  const p = wingPhase,
    spreadPose = spread
  const chest = sin(p - 0.19),
    tilt = 0.065 * (1 - spread) - 0.041 * chest - 0.17 * thrust
  const pose = {
    chest,
    c: cos(tilt),
    s: sin(tilt),
    reach: 9 + spread * (10 + 4 * cos(p - 0.46) + 12 * thrust),
    nod: -6 + 4 * chest - 9 * thrust,
    turn: spread * 6 * sin(p - 0.3),
  }
  const ct = cos(angle),
    st = sin(angle),
    rock = 0.043 * chest - 0.065 * thrust
  const cr = cos(rock),
    sr = sin(rock)
  function mount(x, y, z, load = 1) {
    if (load) {
      const X = x - 22,
        Y = y - 9
      x += load * ((cr - 1) * X - sr * Y)
      y += load * (sr * X + (cr - 1) * Y - 4 * pose.chest)
    }
    if (spreadPose) {
      // A three-quarter view on the advancing arc. Carry more depth
      // in the tail so it follows the head towards the lens.
      const yaw = 0.35 * spreadPose,
        X = x * cos(yaw) - z * sin(yaw)
      z = x * sin(yaw) + z * cos(yaw)
      x = X
    }
    return [ct * x - st * y, st * x + ct * y, z]
  }
  // The head and all of its anatomy ride one joint. Only the mobile
  // cervical sections interpolate between the skull and the sternum.
  function head(x, y, z, weight = 1) {
    const dx = x - 104,
      dy = y + 91
    return mount(
      x + weight * (pose.reach + dx * (pose.c - 1) - dy * pose.s),
      y + weight * (pose.nod + dy * (pose.c - 1) + dx * pose.s),
      z + pose.turn * weight,
    )
  }
  // Loft of transverse body sections from the crown to the tail.
  const body = [
    [100, -117, 1],
    [102, -113, 19],
    [104, -105, 32],
    [106, -94, 37],
    [105, -80, 35],
    [95, -67, 30],
    [82, -48, 28],
    [72, -30, 36],
    [56, -10, 49],
    [35, 6, 59],
    [10, 21, 59],
    [-15, 36, 51],
    [-40, 51, 39],
    [-65, 66, 26],
    [-90, 81, 10],
  ]
  function spine(u, a, down = 0) {
    const l = clamp(u) * (body.length - 1),
      i = min(body.length - 2, Math.floor(l)),
      k = l - i
    const section = (j) =>
      mix(body[i][j], body[i + 1][j], k * k * (3 - 2 * k)) +
      0.5 *
        k *
        (1 - k) *
        ((1 - k) * (body[i + 1][j] - body[max(i - 1, 0)][j]) -
          k * (body[min(i + 2, body.length - 1)][j] - body[i][j]))
    const r = section(2),
      s = cos(a),
      slant = ease(0.17, 0.61, u)
    // Head tracking ends before the shoulder. The elliptical breast
    // expands on its ventral side without displacing the axial joints.
    const keelDepth = ease(0.36, 0.64, u) * ease(0.99, 0.74, u)
    const radius = r * (1 + keelDepth * (0.045 + 0.018 * pose.chest)) + down
    const belly = keelDepth * (0.09 + 0.09 * s)
    const lateral = radius * (s + belly)
    const angle = 0.155 + 0.856 * slant
    return head(
      section(0) + lateral * cos(angle),
      section(1) + lateral * sin(angle),
      radius * sin(a),
      ease(0.57, 0.28, u),
    )
  }
  function crest(i, u, v) {
    const k = i / 5,
      w = (7.1 - 2 * k) * sin(u * PI) ** 0.63 * v
    const length = [134, 108, 159, 118, 144, 99][i]
    const air = sin(u * 10 - time * 9 + i * 0.6) + 0.45 * sin(u * 19 - time * 12 - i * 0.48)
    return head(
      108 - length * u * (1.04 + 0.04 * air),
      -108 +
        17 * k -
        (124 - 69 * k) * u +
        sin(PI * u * 2 + 0.6 * k) * 13 +
        u * air * 9 +
        w * (1.97 - 0.31 * u),
      8 - 10 * k + u * 14 + v * 5,
    )
  }
  // Feather shafts fan around a flexing elbow. The wrist follows it,
  // then the tips twist into the return stroke.
  function wing(side, i, u, v, layer = 0) {
    const near = side === 1,
      a = i / 15
    const beat = cos(p - 0.76 * u - 0.34 * a + (near ? 0 : 0.46))
    const lift = 0.5 + 0.5 * beat
    const reach = layer === 0 ? 1 : layer === 1 ? 0.7 : 0.45
    const span = near ? 219 + 94 * sin(PI * (a + 0.06)) - 65 * a : 54 + 38 * sin(a * PI) - 26 * a
    const height = (near ? 253 : 337) - a * (near ? 288 : 225) - 31 * a ** 4 + 7 * sin(i * 1.9)
    const h = sin(PI * u),
      arc = sin(u * PI * 0.72)
    const spread = u * reach,
      camber = 1 - v * v
    const w = v * (layer === 0 ? 30 : 21) * h ** 0.69 * (1 + 0.1 * sin(2 * i + 1))
    const dx = (near ? -1 : 1) * span * spread + side * spread * (1 - lift) * 53
    const sweep = near ? 36 : 20
    const x = 23 + dx + side * (sweep * h * (1 - a) - 18 * u ** 3) * reach + (side * w * height) / 320
    const y =
      2 -
      (height * (0.49 + 0.51 * lift) + 26) * spread -
      (43 + 24 * lift) * h * reach +
      (near ? 289 : 214) * (1 - lift) * spread * (1 - a * 0.47) -
      w * (near ? span / 302 : 0.15) +
      layer * 7 -
      u ** 5 * (31 + 21 * cos(PI * a)) * reach
    const z =
      side * (20 + spread * (63 + 185 * (1 - lift)) + 19 * arc - 16 * a) + layer * 9 + camber * 5 + v * 5
    function attach(X, Y, Z) {
      const root = 1 - ease(0, 0.32, spread)
      // Let the short coverts overlap the breast instead of
      // converging to a bright, exposed point at the joint.
      return mount(
        mix(X, 32 - 9 * a, root),
        mix(Y, -6 + 30 * a, root),
        mix(Z, near ? 6 : -21, root),
        1 - ease(0.18, 0.69, spread),
      )
    }
    if (spreadPose) {
      const fold = spreadPose
      const theta =
        0.56 -
        0.99 * a +
        0.22 * cos(p - 0.63 * u) -
        0.42 * thrust +
        (near ? 0.2 : -0.25) +
        0.028 * sin(i * 1.67) +
        0.104 * sin(p - u * 1.3 - 0.52 * a) -
        0.18 * thrust -
        (near ? 0 : 0.098 * fold)
      const flare = reach * u ** 3 * (1 - 0.5 * a)
      const tongue = flare * (13 + 20 * sin(i * 2.12 + side * 0.57) + 9 * sin(6.7 * time - i * 0.5))
      const length =
        (350 - 185 * a + 32 * sin(PI * a) + 9 * sin(i * 2.7)) * spread * (1 + 0.37 * thrust) + 0.52 * tongue
      let xx = 13 - side * length * cos(theta) - side * h * 17 + side * w * sin(theta)
      let yy =
        8 -
        length * sin(theta) -
        (near ? 72 : 22) * h * reach +
        layer * 7 -
        w * cos(theta) -
        flare * (9 - 5 * a + 16 * sin(9 * u + 3.9 * time + a * 9)) -
        tongue -
        61 * u ** 4 * (1 - a) * reach +
        21 * spread * sin(PI * u * 2.2)
      let zz =
        side * 24 -
        73 * spread +
        layer * (14 + fold * 9) * ease(0, 0.37, u) +
        (v * 5 + 5 * camber) * (1 - 0.66 * fold) +
        fold * ease(0, 0.3, u) * a * 18
      // Elbow leads, then carpus, then the individual flexible primaries.
      const bend = spread * (1 - spread) * 4
      const lag = p - spread * 2.7 - a * 0.52
      const roll = sin(lag + side * 0.31)
      const wrist = sin(PI * min(1, spread * 1.52)) ** 2
      const hand = ease(0.45, 1, spread)
      const quiver =
        sin(10 * spread - 10 * time + i * 0.71) + 0.42 * cos(19 * spread - 14 * time - i * 0.25)
      const root = 1 - ease(0.04, 0.44, spread)
      xx += side * (bend * (10 + 16 * roll) + hand * (9 * quiver + 12 * a)) + root * 23
      yy +=
        wrist * (16 + 5 * pose.chest) -
        bend * (25 + 15 * roll) +
        hand * (10 * roll + (5 + 6 * a) * quiver + 10 * a + 14) +
        root * (7 - 9 * pose.chest) +
        a * bend * 11
      zz += side * (17 * bend + roll * hand * 26 + 9 * hand * quiver) + root * (near ? 10 : 0)
      zz -= near ? root * 23 : 0
      // Open the far fan through the bank, with a delayed wrist.
      return attach(
        mix(x, xx * cos(0.35) + zz * sin(0.35), spreadPose),
        mix(y, yy, spreadPose),
        mix(z, -xx * sin(0.35) + zz * cos(0.35), spreadPose),
      )
    }
    return attach(x, y, z)
  }
  function train(i, u, v) {
    const a = i / 10,
      curve = sin(PI * u)
    const w = v * (10 + 10 * sin(i * 1.7) ** 2) * curve ** 0.68
    const l = 1 - 0.19 * (i % 3 === 1) - 0.07 * cos(i * 2.7)
    // All shafts leave the pelvis tangent to the back. A travelling
    // bend starts downstream. Different lengths fan out with distance.
    const fan = a - 0.5,
      bend = u * u * (3 - 2 * u),
      db = 6 * u * (1 - u)
    const length = (300 - 107 * a + 51 * spreadPose) * l
    const phase = 5.6 * time - 5 * u + 0.73 * fan
    const sweep = sin(phase),
      turn = cos(phase)
    const drift = 40 * fan + u * (74 * fan + 23) + 43 * sweep + 13 * cos(2 * i) * u * u
    const slope = 74 * fan + 23 - 215 * turn + 26 * cos(2 * i) * u
    const dx = -length,
      dy = 0.6 * length + db * drift + bend * slope
    const normal = w / hypot(dx, dy)
    return mount(
      -52 + dx * u + normal * dy,
      58 + 0.6 * length * u + fan * 22 + bend * drift - normal * dx,
      19 * cos(a * PI) + bend * (26 * turn - 27 - 17 * spreadPose) + 5 * curve * (v + 1 - v * v),
    )
  }

  return { time, spread, thrust, thorax: mount, mount: head, spine, crest, wing, train }
}
// Indexed strips. UV carries barb coordinates and the parameter along
// each shaft. Positions are recomputed at each shutter sample.
export function phoenixMesh(rig, reuse) {
  const vertices = reuse?.vertices ?? [],
    indices = reuse?.indices ?? []
  let cursor = 0
  function surfaceAt(A, B, material, variant, at) {
    const base = cursor / 7
    for (let i = 0; i <= A; i++)
      for (let j = 0; j <= B; j++) {
        const u = i / A,
          v = j / B
        const [x, y, z] = at(u, v)
        vertices[cursor++] = x
        vertices[cursor++] = y
        vertices[cursor++] = z
        vertices[cursor++] = u
        vertices[cursor++] = v
        vertices[cursor++] = material
        vertices[cursor++] = variant
        if (!reuse && i * j) {
          const k = base + i * (B + 1) + j
          indices.push(k - B - 2, k - B - 1, k, k - B - 2, k, k - 1)
        }
      }
  }
  for (let i = 0; i < 6; i++) surfaceAt(42, 4, 2, i / 5, (u, v) => rig.crest(i, u, v * 2 - 1))

  fireFeathers(rig, surfaceAt)
  weaveBody(rig, surfaceAt)
  emberFace(rig, surfaceAt)
  if (reuse && cursor !== vertices.length) throw Error('Incorrect vertex layout')
  return reuse ?? { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) }
}

// Each feather keeps its own bent shaft. The outer fire follows a second
// set of curves, offset from the vane in depth and in phase.
function fireFeathers(rig, strip) {
  const rand = rng(32027)
  function feather(mat, order, at) {
    const train = mat === 6,
      steps = train ? 44 : 43
    strip(steps, 6, mat, order, (u, v) => at(u, 2 * v - 1))
    if (mat !== 3 && !train) return
    for (let i = 0; i < (train ? 4 : 2); i++) {
      const sign = i % 2 ? 1 : -1,
        start = 0.05 + 0.22 * rand(),
        phase = rand() * TAU
      const end = 0.93 + 0.068 * rand()
      const band = (train ? 0.12 : 0.16) * (0.65 + 0.65 * rand())
      const speed = (train ? 6.6 : 8.2) + 2 * rand()
      strip(34, 2, 14, phase, (u, v) => {
        const s = mix(start, end, u)
        const drift = sin(10 * u + phase - rig.time * speed) + 0.38 * sin(19 * u + phase - 11 * rig.time)
        const curl = sign * ((i < 2 ? 0.53 : 0.22) + 0.39 * drift + 0.24 * u)
        const width = band * sin(PI * u) ** 0.6
        const point = at(s, curl + width * (2 * v - 1))
        point[2] += 1.6 + 3 * sin(PI * u)
        return point
      })
    }
  }
  // Draw trailing vanes before their covering feathers. Use a fixed order
  // within the fan so the bank cannot make two neighbours swap abruptly.
  for (let i = 10; i >= 0; i--) feather(6, i / 10, (u, v) => rig.train(i, u, v))
  for (const side of [-1, 1])
    for (let layer = 0; layer < 3; layer++)
      for (let i = 0; i < 16; i++) feather(3 + layer, i / 15, (u, v) => rig.wing(side, i, u, v, layer))
}

// Each section is the actual moving ellipse of the rig. Rotate its two
// radial vectors into a transverse axis and an axis of increasing depth.
// The resulting sheets bend with the neck and remain ordered through a bank.
function weaveBody(rig, strip) {
  const sections = 112,
    layers = 13
  const frames = Array.from({ length: sections + 1 }, (_, i) => {
    const u = i / sections
    const a = rig.spine(u, 0),
      b = rig.spine(u, PI),
      p = rig.spine(u, PI / 2)
    const center = a.map((x, j) => (x + b[j]) * 0.5)
    const X = a.map((x, j) => x - center[j]),
      Z = p.map((z, j) => z - center[j])
    const r = hypot(X[2], Z[2]),
      h = Z[2] / r,
      k = X[2] / r
    const across = X.map((x, j) => h * x - k * Z[j]),
      depth = X.map((x, j) => k * x + h * Z[j])
    const inflate = 1 + 0.136 * ease(0.08, 0.26, u) * ease(1, 0.81, u) + 0.1 * ease(0.2, 0.08, u)
    const taper = ease(0.78, 1, u)
    const train = taper ? rig.train(5, 0.16, 0) : center
    return (v, w) =>
      center.map(
        (c, j) =>
          mix(c, train[j], 0.83 * taper) + inflate * (1 - 0.64 * taper) * (v * across[j] + w * depth[j]),
      )
  })
  for (let i = 0; i < layers; i++) {
    const z = ((i + 0.5) * 2) / layers - 1
    strip(sections, 2, 12, z, (u, v) => frames[Math.round(u * sections)]((2 * v - 1) * 1.17, z))
  }
  // Wisps follow the front and sides. The end of each tongue floats
  // free, out of phase with its neighbour, before rejoining the flow.
  const rand = rng(31081),
    t = rig.time
  for (let i = 0; i < 116; i++) {
    const side = i % 2 ? 1 : -1,
      start = 0.22 + 0.76 * rand()
    const phase = TAU * rand(),
      width = 0.024 + 0.067 * rand()
    const len = min(start - 0.04, 0.13 + 0.27 * rand())
    const edge = i < 26,
      base = edge ? 0.88 + 0.09 * rand() : 0.74 * rand()
    const depth = sqrt(1 - base * base)
    strip(30, 2, 13, phase, (u, v) => {
      const s = start - len * u
      const x = s * sections,
        j = Math.floor(x)
      const wave = sin(9 * u + phase - 7 * t) + 0.36 * sin(18 * u - 12 * t + phase)
      let axis = side * (base + (0.087 + 0.13 * u) * wave + 0.12 * u * u)
      const radius = width * sin(PI * u) ** 0.64 * (1.3 - 0.85 * u)
      axis += (2 * v - 1) * radius
      const front = (depth + 0.07) * (1 - 0.42 * ease(0.34, 0.24, s))
      const a = frames[j](axis, front),
        b = frames[j + 1](axis, front)
      return a.map((n, k) => mix(n, b[k], x - j))
    })
  }
}

// Beer-Lambert accumulation through 13 moving cross sections.
// Material coordinates run from the crown (0) to the tail (1).

// Sections along the cutting edge. Upper and lower mandibles share the
// commissure. The far end of the upper one overhangs the lower and hooks down.
function billPoint(mount, u, a, lower = false) {
  const q = lower ? u * 0.716 : u
  function cubic(a, b, c, d, s = q) {
    const k = 1 - s
    return k * k * k * a + 3 * k * k * s * b + 3 * k * s * s * c + s * s * s * d
  }
  // The hooked edges meet at a fine point. Keep the
  // cutting edge nearly horizontal until the end of the lower bill.
  const X = cubic(115, 142, 165, 168),
    Y = -81 - 2.7 * sin(q * PI) + 16 * q ** 9
  const H = 0.5 + 0.5 * cos(a)
  const x = lower ? X + H * (1 - u) * 5 : mix(X, cubic(114, 148, 182, 168), H)
  const y = lower
    ? Y + 0.52 * (1 - u) + H * (8 + 5 * sin(PI * u)) * (1 - u) ** 0.68
    : mix(Y - 0.18 * (1 - q), cubic(-96, -99, -111, -65), H)
  const blend = ease(0.17, 0.79, q)
  const taper = lower ? (1 - u) ** 0.53 : 1
  const z = mix(39.5 + 3 * sin(a) * taper, 14 * sin(a) * (1 - q) ** 0.51 * taper, blend)
  return mount(x, y, z)
}
function emberFace(rig, strip) {
  const t = rig.time
  for (const lower of [true, false]) {
    strip(52, 26, lower ? 16 : 15, 0, (u, v) => billPoint(rig.mount, u, v * TAU, lower))
  }
  // Orbital coverts sweep backwards into the small feathers of the nape.
  for (let i = 0; i < 10; i++) {
    const above = i < 5,
      j = i % 5
    strip(26, 4, 17, i, (u, v) => {
      const w = (2 * v - 1) * sin(PI * u) ** 0.65
      const x = 134 - 3 * j - u * (53 + 4 * cos(i * 4))
      const y =
        -89 -
        (above ? 1 : -1) * (2.2 + 1.6 * j + 4.4 * sin(PI * u)) -
        u * (12 + (above ? 3 : -4)) +
        w * (2.5 + 0.42 * j) +
        2.3 * u * sin(t * 7 + i - 7 * u)
      const z = 24 + 16 * sin(PI * u) - 4 * j - 10 * u ** 2
      return rig.mount(x, y, z)
    })
  }
  // Arched upper lid, fuller lower lid and a curved corneal surface.
  const squint = 0.23 * rig.thrust + 0.13 * (1 - rig.spread)
  for (const part of [18, 19, 20]) {
    strip(32, 10, part, 0, (u, v) => {
      const fan = sin(PI * u) ** 0.76,
        w = v * 2 - 1
      const canthus = -93 + 1.95 * (u - 0.5) + 0.57 * sin(PI * u)
      const upper = fan * (2.68 - squint * 3.1),
        lower = fan * 3.65
      const y =
        part === 18 ? mix(-upper, lower, v) : part === 19 ? -upper - 3.9 * v * fan : lower + 1.95 * v * fan
      return rig.mount(
        103.3 + 14.7 * u,
        canthus + y,
        39 + fan * (part === 18 ? 2.4 * (1 - w * w) : 0.18) - 0.95 * u,
      )
    })
  }
}
