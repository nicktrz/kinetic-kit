import { materials } from './materials.js'
import {
  createGalaxy,
  galaxies,
  createCrystal,
  drawCrystal,
  createEmbers,
  emberPoint,
  reverseClock,
  surface,
  glow,
  light,
  spark,
  morph,
  TAU,
  ease,
  gold,
  ice,
  rng,
} from '../src/index.js'

const params = new URLSearchParams(location.search)
const screen = document.querySelector('canvas'),
  g = screen.getContext('2d', { willReadFrequently: params.has('render') })
const layer = surface(900),
  field = document.createElement('canvas')
field.width = field.height = 900
const sky = createGalaxy(field, { backend: params.get('backend') || 'auto' })
const crystal = createCrystal()
const rewind = reverseClock(6.5, 12, 5.5, 0)
const random = rng(31)
const stars = Array.from({ length: 850 }, () => [
  900 * random(),
  900 * random(),
  random() ** 3,
  TAU * random(),
])
const shape = (n, r, ratio) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (TAU * i) / (2 * n) - Math.PI / 2,
      d = i % 2 ? r * ratio : r
    return [Math.cos(a) * d, Math.sin(a) * d]
  })
const curve = morph(shape(6, 295, 0.29), shape(36, 238, 0.996), 360)
layer.fillStyle = '#fff'
layer.font = 'italic 275px Georgia, serif'
layer.textAlign = 'center'
layer.fillText('Light', 450, 530)
const sparks = createEmbers(layer.getImageData(0, 0, 900, 900), {
  duration: 5,
  cell: 3,
  source: ({ side, random }) => [450 + side * (230 + random() * 84), 630 + random() * 72],
})
let renderMaterial
const extra = sky.backend === 'webgl2' ? ['phoenix', 'glass', 'flight'] : []
const scenes = [...galaxies, 'crystal', 'morph', 'embers', ...extra]
const labels = [
  'Spiral',
  'Ring',
  'Bar',
  'Encounter',
  'Lattice',
  'Bloom',
  'Crystal',
  'Contour',
  'Embers',
  'Phoenix',
  'Glass',
  'Flight',
]
const hints = [
  'Tap anywhere to steer the golden star. Watch its light spread to nearby stars.',
  'Tap the ring to send stars spinning out of orbit.',
  'Choose a star to lead the others on a new path.',
  'Tap where you want the two streams of stars to meet.',
  'Tap the stars to trace a constellation of your own.',
  'Tap the sky to make a new flower bloom.',
  'Watch the crystal grow in reverse as the light keeps moving forward.',
  'Follow the points as a six-pointed star takes the shape of a circle.',
  'Sparks settle into the shape of a word. Replace the text mask to draw any silhouette.',
  'Watch the shoulder lead the wing. Each feather bends along its own shaft.',
  'Follow the moving highlights across two layers of hand-blown glass.',
  'A transparent layer of living fire passes through the optics of an independent glass shell.',
]
const $ = (q) => document.querySelector(q)
const interactive = !params.has('render')
let playing = interactive && !matchMedia('(prefers-reduced-motion: reduce)').matches
let t = 0,
  last = 0,
  scene
function draw(time) {
  t = time
  g.fillStyle = '#050c19'
  g.fillRect(0, 0, 900, 900)
  glow(g, 450, 450, 450, '16,45,95', 0.42)
  for (const [x, y, a, p] of stars) {
    g.fillStyle = 'rgba(196,218,254,' + a * (0.54 + 0.34 * Math.sin(p + t)) + ')'
    g.fillRect(x, y, 1.35, 1.35)
  }
  if (galaxies.includes(scene)) {
    sky.draw(t, { kind: scene, radius: scene === 'ring' ? 312 : 358 })
    g.drawImage(field, 0, 0)
  } else if (scene === 'crystal') {
    drawCrystal(g, crystal, {
      time: t < 5.5 ? t : rewind(t),
      x: 450,
      y: 450,
      radius: 355,
      angle: -Math.PI / 2 + 0.1 * Math.sin(t * 0.58),
    })
    spark(g, 450, 450, 4 + 0.9 * Math.sin(t * 2), gold, t * 0.4)
  } else if (scene === 'morph') {
    g.save()
    g.translate(450, 450)
    for (let i = 0; i < 32; i++) {
      g.rotate(0.011)
      const u = (1 - Math.cos(((time - i * 0.044) * TAU) / 6)) * 0.5
      const points = curve(u)
      g.beginPath()
      for (const [x, y] of points) g.lineTo(x, y)
      g.closePath()
      g.strokeStyle = i === 31 ? '#ffe0a6' : 'rgba(115,183,255,.25)'
      g.stroke()
      const [x, y] = points[Math.floor(t * 40 + i * 18) % points.length]
      spark(g, x, y, i === 31 ? 2 : 0.49, i % 4 ? ice : gold, t)
    }
    g.restore()
  } else if (extra.includes(scene)) {
    renderMaterial ??= materials()
    renderMaterial(g, scene, t)
  } else {
    const clock = t < 6 ? t : 12 - t
    g.save()
    g.globalCompositeOperation = 'lighter'
    for (const p of sparks) {
      if (clock < p.t) continue
      const [x, y] = emberPoint(p, clock)
      const a = ease(p.t, p.t + 0.18, clock)
      light(g, x, y, 4 + 4 * p.size, gold, 0.82 * a)
      if (p.size > 0.973) spark(g, x, y, 1.2 + 0.65 * Math.sin(t * 3 + p.phase), gold, p.phase)
    }
    g.restore()
  }
  $('input').value = t
  $('output').value = t.toFixed(2) + ' s'
}
function select(name) {
  if (!scenes.includes(name)) throw Error('Unknown scene ' + name)
  scene = name
  sky.reset()
  $('input').max = 12
  const i = scenes.indexOf(name)
  $('#hint').textContent = hints[i]
  $('small').textContent = String(i + 1).padStart(2, '0') + ' / ' + String(scenes.length).padStart(2, '0')
  document
    .querySelectorAll('nav button')
    .forEach((el, j) => el.setAttribute('aria-pressed', String(j === i)))
  screen.style.cursor = galaxies.includes(name) ? 'crosshair' : 'default'
  draw(playing || !interactive ? 0 : 4)
}
for (const [i, name] of scenes.entries()) {
  const b = document.createElement('button')
  b.textContent = labels[i]
  b.onclick = () => select(name)
  $('nav').append(b)
}
function play(on) {
  playing = on
  $('#play').textContent = on ? 'Pause' : 'Play'
}
$('#play').onclick = () => play(!playing)
$('input').oninput = (e) => {
  play(false)
  draw(Number(e.target.value))
}
screen.onclick = (e) => {
  if (!galaxies.includes(scene)) return
  const r = screen.getBoundingClientRect()
  const arrival = sky.pick(((e.clientX - r.left) * 900) / r.width, ((e.clientY - r.top) * 900) / r.height)
  if (!Number.isFinite(arrival)) return
  $('input').max = Math.max(Number($('input').max), Math.ceil(arrival + 1))
  if (!playing) draw(arrival)
}
function step(now) {
  if (playing) {
    const next = t + Math.min(0.1, (now - last) / 1000)
    if (next >= Number($('input').max)) select(scene)
    else draw(next)
  }
  last = now
  requestAnimationFrame(step)
}
select(params.get('scene') || 'spiral')
play(playing)
window.studio = {
  draw,
  select,
  scenes,
  get time() {
    return t
  },
  get scene() {
    return scene
  },
  canvas: screen,
  backend: sky.backend,
}
if (interactive) requestAnimationFrame(step)
