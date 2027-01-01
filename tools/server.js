import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

export async function serve(port = 0) {
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0]
    const file = path === '/' ? '/examples/index.html' : path
    if (
      !/^\/artworks\/[a-z-]+\.json$/.test(file) &&
      !/^\/(src|examples)\/[a-z0-9-]+\.(js|html|css)$/.test(file)
    ) {
      res.writeHead(404).end()
      return
    }
    try {
      const data = await readFile(new URL('..' + file, import.meta.url))
      const type = { json: 'application/json', js: 'text/javascript', html: 'text/html', css: 'text/css' }[
        file.split('.').at(-1)
      ]
      res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(data)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok))
  return { url: 'http://127.0.0.1:' + server.address().port + '/', close: () => server.close() }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  console.log((await serve(Number(process.env.PORT || 2030))).url)
}
