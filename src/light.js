import { clamp, TAU } from './motion.js'
const { PI } = Math
export { surface, tint, disc, glow, light, spark, line, poly, ramp, gold, white, ice, lilac, mint }

function surface(w, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')
}
function tint(col, a) {
  return 'rgba(' + col + ',' + clamp(a) + ')'
}
const gold = '255,181,70',
  white = '255,247,213',
  ice = '147,220,255',
  lilac = '148,100,255',
  mint = '32,244,204'
function ramp(g, stops) {
  stops.forEach(([p, c]) => g.addColorStop(p, c))
  return g
}
function disc(g, x, y, r, fill) {
  g.fillStyle = fill
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}
function glow(g, x, y, r, col, a) {
  if (r <= 0 || a <= 0) return
  const p = g.createRadialGradient(x, y, 0, x, y, r)
  for (const [d, f] of [
    [0, 1],
    [0.08, 0.81],
    [0.22, 0.49],
    [0.44, 0.2],
    [0.7, 0.054],
    [1, 0],
  ])
    p.addColorStop(d, tint(col, a * f))
  g.fillStyle = p
  g.fillRect(x - r, y - r, r * 2, r * 2)
}
function line(g, x, y, X, Y, w, c) {
  g.strokeStyle = c
  g.lineWidth = w
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(X, Y)
  g.stroke()
}
function poly(g, pts, fill, edge, w = 1) {
  g.beginPath()
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
  g.closePath()
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (edge) {
    g.strokeStyle = edge
    g.lineWidth = w
    g.stroke()
  }
}
const lights = new Map()
function light(g, x, y, r, col, a = 1) {
  if (r <= 0 || a <= 0) return
  if (!lights.has(col)) {
    const p = surface(128)
    glow(p, 64, 64, 64, col, 1)
    if (lights.size >= 64) lights.delete(lights.keys().next().value)
    lights.set(col, p.canvas)
  }
  const prev = g.globalAlpha
  g.globalAlpha = prev * clamp(a)
  g.drawImage(lights.get(col), x - r, y - r, 2 * r, 2 * r)
  g.globalAlpha = prev
}
function spark(g, x, y, r, col = gold, ang = 0) {
  if (r < 0.1) return
  light(g, x, y, r * 14, col, 0.26)
  light(g, x, y, r * 4, col, 0.9)
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  for (let i = 0; i < 3; i++) {
    const l = r * (i === 0 ? 10 : 5.5),
      w = r * 0.22
    const grad = ramp(g.createLinearGradient(-l, 0, l, 0), [
      [0, tint(col, 0)],
      [0.48, tint(white, 0.93)],
      [0.52, tint(white, 0.93)],
      [1, tint(col, 0)],
    ])
    poly(g, [-l, 0, 0, -w, l, 0, 0, w], grad)
    g.rotate(PI / 3)
  }
  disc(g, 0, 0, r * 0.63, '#fffbe6')
  g.restore()
}
