import { chromium } from 'playwright'
import { serve } from './server.js'

export async function withScene(params, fn) {
  const server = await serve()
  let browser
  try {
    browser = await chromium.launch({
      ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chrome' }),
      args: ['--enable-unsafe-swiftshader'],
    })
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(Error(r.url()))
    })
    await page.goto(server.url + '?render&' + new URLSearchParams(params))
    if (errors.length) throw errors[0]
    await page.waitForFunction(() => window.studio != null, undefined, { timeout: 10000 })
    await fn(page)
    if (errors.length) throw errors[0]
  } finally {
    server.close()
    await browser?.close()
  }
}
