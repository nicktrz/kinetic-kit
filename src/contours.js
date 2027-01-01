import { clamp, mix } from './motion.js'
const { hypot } = Math
// Sample an outline at equal distances, including its closing edge.
export function sample(contour, count = 192) {
  if (!Number.isInteger(count) || count < 3 || count > 4096) throw new RangeError('Sample count: 3..4096')
  if (
    !contour.length ||
    contour[0].length !== 2 ||
    contour.some((s) => ![2, 4, 6].includes(s.length) || !s.every(Number.isFinite))
  )
    throw new TypeError('Expected a closed contour of line or Bézier segments')
  const points = [contour[0]],
    lengths = [0]
  for (const segment of [...contour.slice(1), contour[0]]) {
    const start = points.at(-1),
      n = segment.length === 2 ? 1 : 14
    for (let j = 1; j <= n; j++) {
      const s = j / n,
        h = 1 - s
      const p = start.map((v, i) =>
        segment.length === 2
          ? segment[i]
          : segment.length === 4
            ? h * h * v + 2 * h * s * segment[i] + s * s * segment[i + 2]
            : h ** 3 * v +
              3 * h * h * s * segment[i] +
              3 * h * s * s * segment[i + 2] +
              s ** 3 * segment[i + 4],
      )
      const last = points.at(-1)
      lengths.push(lengths.at(-1) + hypot(p[0] - last[0], p[1] - last[1]))
      points.push(p)
    }
  }
  let j = 1
  return Array.from({ length: count }, (_, i) => {
    const d = (lengths.at(-1) * i) / count
    while (lengths[j] < d) j++
    const k = (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1)
    return points[j].map((x, h) => mix(points[j - 1][h], x, k))
  })
}
// Match closed contours by least displacement along their perimeter.
export function morph(a, b, count = 192) {
  const A = sample(a, count),
    B = sample(b, count)
  let best = Infinity,
    offset = 0,
    direction = 1
  for (const dir of [1, -1])
    for (let i = 0; i < count; i++) {
      let loss = 0
      for (let j = 0; j < count; j++) {
        const v = A[j],
          w = B[(count + i + dir * j) % count]
        loss += (v[0] - w[0]) ** 2 + (v[1] - w[1]) ** 2
        if (loss >= best) break
      }
      if (loss < best) {
        best = loss
        offset = i
        direction = dir
      }
    }
  const aligned = A.map((_, j) => B[(count + offset + direction * j) % count])
  return (progress) =>
    A.map(([x, y], j) => {
      const w = aligned[j],
        u = clamp(progress)
      return [mix(x, w[0], u), mix(y, w[1], u)]
    })
}
