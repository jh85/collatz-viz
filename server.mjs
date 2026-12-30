import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

// Serve only app assets, even when the project contains a Git working tree.
const mime = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml',
  woff2: 'font/woff2', txt: 'text/plain; charset=utf-8'
}
const port = Number(process.env.PORT || 4173)
const host = process.env.HOST || '0.0.0.0'
createServer(async (req, res) => {
  let path = req.url.split('?')[0]
  if (path === '/') path = '/index.html'
  const type = mime[path.split('.').at(-1)]
  if (!['GET', 'HEAD'].includes(req.method) || !/^\/(?:fonts\/|js\/)?[a-z\d_-]+\.[a-z\d]+$/i.test(path) || typeof type !== 'string') {
    return res.writeHead(404).end()
  }
  try {
    const file = await readFile(new URL('./public' + path, import.meta.url))
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' })
    res.end(file)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, host, () => console.log('Collatz Bit Visualizer listening at http://' + host + ':' + port))
