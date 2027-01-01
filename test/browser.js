import { withScene } from '../tools/browser.js'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

for (const backend of ['canvas', 'webgl2']) {
  await withScene({ backend }, async (page) => {
    assert.equal(await page.evaluate(() => window.studio.backend), backend)
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
    const scenes = await page.evaluate(() => window.studio.scenes)
    assert.equal(scenes.length, backend === 'canvas' ? 9 : 12)
    await mkdir('out', { recursive: true })
    for (const [i, name] of scenes.entries()) {
      await page.locator('nav button').nth(i).click()
      const stats = await page.evaluate((interact) => {
        const { draw, canvas, select } = window.studio
        const pixels = () => canvas.getContext('2d').getImageData(0, 0, 900, 900).data
        draw(2)
        const image = pixels()
        let bright = 0
        for (let i = 0; i < image.length; i += 4) if (image[i] + image[i + 1] + image[i + 2] > 420) bright++
        let changed = 0
        if (interact) {
          // Compare a gesture and an untouched control at exactly the same time.
          const r = canvas.getBoundingClientRect()
          canvas.dispatchEvent(
            new MouseEvent('click', { clientX: r.x + 0.68 * r.width, clientY: r.y + 0.38 * r.height }),
          )
          const time = window.studio.time
          const touched = pixels()
          select(window.studio.scene)
          draw(time)
          const control = pixels()
          for (let j = 0; j < control.length; j += 4) if (Math.abs(touched[j] - control[j]) > 3) changed++
        }
        return { bright, changed }
      }, i < 6)
      if (i >= 9) {
        await page.screenshot({ path: 'out/' + name + '.jpg' })
        const changes = await page.evaluate(() => {
          const { canvas, draw } = window.studio
          const pixels = () => canvas.getContext('2d').getImageData(0, 0, 900, 900).data
          const a = pixels()
          draw(3.1)
          const b = pixels()
          draw(2)
          const c = pixels()
          let diff = 0,
            repeat = 0,
            max = 0
          for (let i = 0; i < a.length; i += 4) {
            if (Math.abs(a[i] - b[i]) > 15) diff++
            if (Math.abs(a[i] - c[i]) > 2) repeat++
            max = Math.max(max, Math.abs(a[i] - c[i]))
          }
          return { diff, repeat, max }
        })
        assert.ok(changes.diff > 1000 && changes.max === 0, JSON.stringify(changes))
      }
      console.log(backend, name, stats)
      assert.ok(stats.bright > 100, name + ' is empty')
      if (i < 6) assert.ok(stats.changed > 10, name + ' did not respond')
    }
    if (backend === 'webgl2') {
      const results = await page.evaluate(async () => {
        const { createGlass, createPhoenix } = await import('/examples/collection.js')
        const stats = []
        for (const start of [createGlass, createPhoenix]) {
          const c = document.createElement('canvas')
          c.width = 640
          c.height = 480
          const module = start(c),
            gl = c.getContext('webgl2')
          const read = (time, options = {}) => {
            module.draw(time, options)
            const data = new Uint8Array(640 * 480 * 4)
            gl.readPixels(0, 0, 640, 480, gl.RGBA, gl.UNSIGNED_BYTE, data)
            return data
          }
          const a = read(2),
            b = read(3),
            d = read(2)
          const edit =
            start === createGlass
              ? read(2, {
                  scene: window.studio.canvas,
                  environment: window.studio.canvas,
                  thickness: 0.38,
                  ior: 1.55,
                })
              : read(2, { spread: 0.4, flameTime: 3 })
          const diff = (data) => a.reduce((n, x, i) => n + (x !== data[i]), 0)
          module.dispose()
          stats.push([diff(b), diff(d), diff(edit), gl.getError()])
        }
        return stats
      })
      for (const [motion, repeat, edited, error] of results) {
        assert.ok(motion > 1000 && edited > 1000)
        assert.equal(repeat, 0)
        assert.equal(error, 0)
      }
    }
    await page.evaluate(() => {
      window.studio.select('pair')
      window.studio.draw(2)
    })
    await mkdir('out', { recursive: true })
    await page.screenshot({ path: 'out/' + backend + '.jpg' })
    await page.setViewportSize({ width: 390, height: 844 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  })
}
