import { withScene } from '../tools/browser.js'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

for (const backend of ['canvas', 'webgl2']) {
  await withScene({ backend }, async (page) => {
    assert.equal(await page.evaluate(() => window.studio.backend), backend)
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
    const scenes = await page.evaluate(() => window.studio.scenes)
    assert.equal(scenes.length, 9)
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
      console.log(backend, name, stats)
      assert.ok(stats.bright > 100, name + ' is empty')
      if (i < 6) assert.ok(stats.changed > 10, name + ' did not respond')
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
