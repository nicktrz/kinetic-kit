import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

test('the engine works without the artwork directory or examples', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'kinetic-engine-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  await cp(new URL('../src', import.meta.url), join(dir, 'src'), { recursive: true })
  await writeFile(join(dir, 'package.json'), '{"type":"module"}')
  const api = await import(pathToFileURL(join(dir, 'src/index.js')))
  const { glassFragment } = await import(pathToFileURL(join(dir, 'src/optics.js')))
  assert.ok(glassFragment().includes('void main()'))
  assert.equal(api.createCrystal({ tiers: [] }).arms[0].rods.length, 1)
  const collection = {
    worlds: [['spiral', [0, 0, 1], [0, 1, 0], 4, 0.9, 0]],
    seeds: { stars: 15, dust: 16 },
  }
  assert.ok(api.starField('spiral', { collection, lite: true }).data.every(Number.isFinite))
  const model = {
    body: [
      [90, -90, 12],
      [0, 0, 40],
      [-50, 50, 5],
    ],
    crest: [8, 9, 10, 11, 12, 13],
    near: [150, 50, 0, 10, 180, 120],
    far: [80, 30, 0, 10, 150, 80],
    fan: [250, 100, 10, 2],
    tail: [140, 40, 5],
    layerReach: [1, 0.8, 0.5],
    seeds: [10, 30],
    bill: [
      [115, 125, 133, 145],
      [111, 127, 129, 145],
      [-99, -95, -91, -80],
    ],
  }
  const mesh = api.phoenixMesh(api.phoenixRig(1, { model }))
  assert.ok(mesh.vertices.every(Number.isFinite))
  assert.throws(() => api.phoenixRig(1), /model/)
  assert.throws(() => api.starField('spiral'), /collection/)
})
