import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  glide,
  reverseClock,
  camera,
  createCrystal,
  morph,
  sample,
  maskTargets,
  createEmbers,
  emberPoint,
  galaxies,
  starField,
} from '../examples/collection.js'
import { renderFrames } from '../tools/render.js'
import { choreography } from '../examples/collection.js'

test('glide preserves tangents at a join with unequal intervals', () => {
  const f = glide([
    [1, 0, 0],
    [2, 4, 3],
    [6, 9, 0],
  ])
  assert.equal(f(0), 0)
  assert.equal(f(2), 4)
  assert.equal(f(10), 9)
  for (const dt of [-1e-6, 1e-6]) assert.ok(Math.abs((f(2 + dt) - 4) / dt - 3) < 0.0001)
  assert.throws(() =>
    glide([
      [1, 0, 0],
      [1, 1, 1],
    ]),
  )
})

test('camera time can reverse monotonically while global time increases', () => {
  const f = reverseClock(16, 19.68, 14.025, 191 / 30)
  assert.equal(f(16), 14.025)
  assert.equal(f(20), 191 / 30)
  for (let i = 1; i < 900; i++) assert.ok(f(i / 30) <= f((i - 1) / 30))
  assert.throws(() => reverseClock(1, 2, 1, 0, { bias: 0.5 }))
})

test('perspective projects and clips behind the near plane', () => {
  const view = camera({ distance: 10, focal: 5, x: 40, y: 20 })
  assert.deepEqual(view(2, 4, 5), [42, 24, 1])
  assert.equal(view(0, 0, 10), null)
})

test('crystal retains six branches and responds to depth and seed', () => {
  const lengths = (opts) => createCrystal(opts).arms.map((a) => a.rods.length)
  const reference = [768, 854, 805, 785, 763, 779]
  assert.deepEqual(lengths(), reference)
  assert.notDeepEqual(lengths({ seed: 2 }), reference)
  assert.ok(lengths({ depth: 1 }).every((n, i) => n < reference[i]))
})

test('contour alignment corrects winding and starting vertex', () => {
  const a = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]
  const b = [a[2], a[1], a[0], a[3]]
  assert.deepEqual(morph(a, b, 16)(0.5), sample(a, 16))
  assert.ok(
    sample([
      [0, 0],
      [1, 2, 0, 3],
      [1, 2, 3, 4, 5, 6],
    ])
      .flat()
      .every(Number.isFinite),
  )
})

test('an alpha mask includes partial edge cells and particles reach their targets', () => {
  const mask = { width: 3, height: 1, data: new Uint8Array(12) }
  mask.data[3] = 30
  mask.data[7] = 90
  mask.data[11] = 100
  assert.deepEqual(maskTargets(mask, 2), [
    [1.25, 0.5],
    [2.5, 0.5],
  ])
  const particles = createEmbers(mask, { cell: 2, source: () => [2, 1] })
  for (const p of particles) {
    assert.deepEqual(emberPoint(p, 0), [2, 1])
    const [x, y] = emberPoint(p, 2)
    assert.ok(Math.hypot(x - p.X, y - p.Y) < 1e-10)
  }
})

test('six finite star fields and frame-independent motion on a fresh timeline', () => {
  for (const [i, kind] of galaxies.entries()) {
    const { data, stride } = starField(kind)
    assert.equal(data.length % stride, 0)
    assert.ok(data.length > 1000000 && data.every(Number.isFinite))
    const view = (t) => ({
      gx: 450,
      gy: 450,
      viewTilt: 0.65,
      viewRoll: 0.16,
      spin: 0.2,
      galaxyRadius: 340,
      motion: { t },
    })
    const pose = choreography(i)
    for (const t of [0, 0.5, 2.4, 4, 6]) pose(t, 1, view(t))
    const frame = (f) => {
      const s = f(8, 1, view(8))
      assert.ok(s.count > 0 && s.count * 8 <= s.data.length)
      return s.data.slice(0, s.count * 8)
    }
    const a = frame(pose)
    assert.ok(a.every(Number.isFinite))
    assert.deepEqual(a, frame(choreography(i)))
  }
})

test('frame ranges are half-open and resume writes only missing frames', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'kinetic-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const seen = []
  const draw = async (seconds) => {
    seen.push(seconds)
    return Buffer.from('frame')
  }
  assert.equal(await renderFrames({ dir, first: 5, end: 7, fps: 10 }, draw), 2)
  assert.equal(await renderFrames({ dir, first: 5, end: 8, fps: 10, resume: true }, draw), 1)
  assert.deepEqual(seen, [0.5, 0.6, 0.7])
})

test('pose, material time and vertex reuse are independent of frame order', async () => {
  const { phoenixMesh, phoenixRig } = await import('../examples/collection.js')
  const original = phoenixRig(0.4, { spread: 0.75 })
  const posed = phoenixRig(0.4, { spread: 0.75, wingPhase: 1 })
  assert.notDeepEqual(original.wing(1, 2, 1, 0), posed.wing(1, 2, 1, 0))
  const a = phoenixMesh(original),
    snapshot = a.vertices.slice()
  assert.equal(a.vertices.length / 7, 66159)
  assert.equal(a.indices.length / 3, 101200)
  assert.ok(a.vertices.every(Number.isFinite))
  assert.ok(a.indices.every((i) => i < a.vertices.length / 7))
  assert.equal(phoenixMesh(posed, a), a)
  assert.notDeepEqual(a.vertices, snapshot)
  phoenixMesh(original, a)
  assert.deepEqual(a.vertices, snapshot)
  assert.throws(() => phoenixRig(1, { spread: 2 }))
})

test('example mix accents follow the wing rig', async () => {
  const { motionCues } = await import('../tools/cues.js')
  const { wingHeight } = await import('../examples/flight.js')
  const { readFile } = await import('node:fs/promises')
  const spec = JSON.parse(await readFile(new URL('../audio/example.json', import.meta.url)))
  const peaks = motionCues(wingHeight, {
    frames: spec.duration * spec.fps,
    fps: spec.fps,
    minSpeed: 120,
    minGap: 0.6,
  })
  const cues = spec.tracks[0].duck.map((d) => d.frame)
  assert.deepEqual(
    cues,
    spec.tracks[2].clips.map((c) => c.frame),
  )
  assert.ok(cues.every((f) => peaks.includes(f)))
})
