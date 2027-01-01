const { sin, cos, PI, exp, log, sqrt, pow, abs, min, max, hypot } = Math,
  TAU = 2 * PI
const clamp = (x) => max(0, min(1, x)),
  mix = (x, y, k) => x + (y - x) * k
function ease(a, b, x) {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export { TAU, clamp, ease, mix, rng }

export function glide(keys) {
  if (
    keys.length < 2 ||
    keys.some(([t, x, v], i) => ![t, x, v].every(Number.isFinite) || (i > 0 && keys[i - 1][0] >= t))
  )
    throw new RangeError('Expected increasing [seconds, value, velocity] keys')
  const points = keys.map((k) => [...k])
  return (t) => glideCurve(t, points)
}
function glideCurve(t, keys) {
  let j = 0
  while (j < keys.length - 2 && t > keys[j + 1][0]) j++
  const [a, x, dx] = keys[j],
    [b, y, dy] = keys[j + 1],
    s = clamp((t - a) / (b - a))
  return mix(x, y, s * s * (3 - 2 * s)) + (b - a) * s * (1 - s) * ((1 - s) * dx - s * dy)
}

// Reverse the scene clock on just one track. Integral of a smoothstep ramp
// at each endpoint, with a constant-speed middle section.
export function reverseClock(start, end, from, to, { ramp = 0.115, bias = 0.039 } = {}) {
  if (
    ![start, end, from, to, ramp, bias].every(Number.isFinite) ||
    end <= start ||
    ramp <= 0 ||
    ramp > 0.5 ||
    abs(bias) * TAU > 1
  )
    throw new RangeError('Invalid interval or non-monotone clock')
  const r = ramp,
    area = (x) => ((x * x * x) / (r * r)) * (1 - (0.5 * x) / r)
  return (time) => {
    const u = clamp((time - start) / (end - start))
    if (u === 0) return from
    if (u === 1) return to
    const s = u < r ? area(u) : u > 1 - r ? 1 - r - area(1 - u) : u - r * 0.5
    const q = s / (1 - r)
    return mix(from, to, q + bias * (1 - cos(TAU * q)))
  }
}

// Perspective for a camera orbiting the Y axis. Down is positive Y.
// Return null for points behind the near plane.
export function camera({ distance, focal, x = 0, y = 0, yaw = 0, shiftX = 0, shiftY = 0, near = 0.001 }) {
  if (!(distance > near && near > 0 && focal > 0)) throw new RangeError('Invalid lens')
  const c = cos(yaw),
    s = sin(yaw),
    scale = focal / distance
  return (X, Y, Z) => {
    const depth = distance - X * s - Z * c
    if (depth < near) return null
    const k = focal / depth
    return [x + k * (X * c - Z * s) + shiftX * (scale - k), y + k * Y + shiftY * (scale - k), k]
  }
}

export function cycloid(u, len, amp, cycles) {
  const phase = u * TAU * cycles
  const b = amp * (1 - u) ** 1.6
  return [u * len - b * sin(phase), -b * cos(phase) + amp * (1 - u) ** 4]
}
