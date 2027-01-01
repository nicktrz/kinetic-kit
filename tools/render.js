import { mkdir, rename, writeFile, stat } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { withScene } from './browser.js'

// getPNG(seconds, frame) may also render a completely different project.
export async function renderFrames({ dir, first, end, fps = 30, resume = false }, getPNG) {
  if (
    ![first, end].every(Number.isSafeInteger) ||
    first < 0 ||
    end <= first ||
    !Number.isFinite(fps) ||
    fps <= 0
  )
    throw new RangeError('Expected 0 <= first < end and positive fps')
  await mkdir(dir, { recursive: true })
  let written = 0
  for (let i = first; i < end; i++) {
    const path = join(dir, String(i).padStart(5, '0') + '.png')
    if (
      resume &&
      (
        await stat(path).catch((e) => {
          if (e.code !== 'ENOENT') throw e
        })
      )?.size
    )
      continue
    const png = await getPNG(i / fps, i)
    await writeFile(path + '.part', png)
    await rename(path + '.part', path)
    written++
  }
  return written
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      resume: { type: 'boolean' },
      video: { type: 'boolean' },
      audio: { type: 'string' },
      backend: { type: 'string', default: 'auto' },
    },
  })
  const [scene = 'pair', from = '0', to = '360'] = positionals
  const first = Number(from),
    end = Number(to),
    fps = 30
  if (positionals.length > 3 || end > 360) throw new RangeError('render [scene] [first] [end <= 360]')
  if (values.audio) {
    if (!values.video) throw Error('--audio requires --video')
    if (!(await stat(values.audio)).isFile()) throw Error('Expected a local soundtrack file')
  }
  await withScene({ backend: values.backend }, async (page) => {
    await page.evaluate((name) => window.studio.select(name), scene)
    const backend = await page.evaluate(() => window.studio.backend)
    const dir = join('out', scene + '-' + backend)
    const written = await renderFrames({ dir, first, end, fps, resume: values.resume }, async (time) => {
      const data = await page.evaluate((t) => {
        window.studio.draw(t)
        return window.studio.canvas.toDataURL('image/png').split(',')[1]
      }, time)
      return Buffer.from(data, 'base64')
    })
    console.log(dir, written, 'frames written')
    if (values.video) {
      const file = dir + '-' + first + '-' + end + '.mp4'
      if (values.audio && resolve(values.audio) === resolve(file))
        throw Error('Output would replace the input')
      const audio = values.audio
        ? [
            '-i',
            resolve(values.audio),
            '-map',
            '0:v:0',
            '-map',
            '1:a:0',
            '-af',
            'atrim=start=' + first / fps + ',asetpts=PTS-STARTPTS,apad',
            '-c:a',
            'aac',
            '-b:a',
            '256k',
          ]
        : []
      const result = spawnSync(
        'ffmpeg',
        [
          '-v',
          'error',
          '-y',
          '-framerate',
          String(fps),
          '-start_number',
          String(first),
          '-i',
          join(dir, '%05d.png'),
          ...audio,
          '-t',
          String((end - first) / fps),
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          file,
        ],
        { stdio: 'inherit' },
      )
      if (result.error) throw result.error
      if (result.status !== 0) throw Error('FFmpeg failed')
      console.log(file)
    }
  })
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main()
