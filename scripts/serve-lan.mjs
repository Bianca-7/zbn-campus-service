import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'node:http'
import { pipeline } from 'node:stream'
import { createGzip } from 'node:zlib'

const projectDir = fileURLToPath(new URL('../', import.meta.url))
const rootDir = resolve(projectDir, 'dist')
const port = Number(process.env.PORT || process.argv[2] || 4173)
const host = process.env.CAMPUS_HOST || '0.0.0.0'
const types = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}
const ipv4Urls = Object.values(networkInterfaces()).flatMap(items => items ?? [])
  .filter(info => info.family === 'IPv4' && !info.internal && /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(info.address))
  .map(info => `http://${info.address}:${port}/`)

async function getFile(pathname, acceptsHtml) {
  let decoded
  try { decoded = decodeURIComponent(pathname) } catch { return null }
  const relative = decoded.replace(/^[/\\]+/, '')
  let path = resolve(rootDir, relative || 'index.html')
  if (path !== rootDir && !path.startsWith(rootDir + sep)) return null
  let metadata
  try { metadata = await stat(path) } catch { metadata = null }
  if (metadata?.isDirectory()) {
    path = resolve(path, 'index.html')
    try { metadata = await stat(path) } catch { metadata = null }
  }
  if (metadata?.isFile()) return { path, metadata }
  if (!extname(decoded) && acceptsHtml) {
    try {
      const index = resolve(rootDir, 'index.html')
      return { path: index, metadata: await stat(index) }
    } catch { return null }
  }
  return null
}

async function serve(request, response) {
  let url
  try { url = new URL(request.url || '/', 'http://localhost') } catch { response.writeHead(400).end(); return }
  const method = request.method || 'GET'
  if (method !== 'GET' && method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }
  let file
  try {
    file = await getFile(url.pathname, String(request.headers.accept || '').includes('text/html'))
  } catch { file = null }
  if (!file) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }).end('Not found')
    return
  }
  const extension = extname(file.path).toLowerCase()
  const compressible = ['.css', '.html', '.js', '.json', '.svg'].includes(extension)
  const acceptsGzip = String(request.headers['accept-encoding'] || '').split(',').some(encoding => {
    const [name, ...options] = encoding.trim().toLowerCase().split(';')
    return name.trim() === 'gzip' && !options.some(option => /^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(option))
  })
  const gzip = method === 'GET' && compressible && acceptsGzip
  response.writeHead(200, {
    ...(gzip ? { 'Content-Encoding': 'gzip' } : { 'Content-Length': file.metadata.size }),
    ...(compressible ? { Vary: 'Accept-Encoding' } : {}),
    'Content-Type': types[extension] || 'application/octet-stream',
    'Cache-Control': extension === '.html' ? 'no-cache' : 'public, max-age=300',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Content-Type-Options': 'nosniff',
  })
  if (method === 'HEAD') {
    response.end()
    return
  }
  const fileStream = createReadStream(file.path)
  const onComplete = error => { if (error) response.destroy(error) }
  if (gzip) pipeline(fileStream, createGzip(), response, onComplete)
  else pipeline(fileStream, response, onComplete)
}

const server = createServer((request, response) => { void serve(request, response) })

server.on('error', error => {
  console.error(`掌上校园网页服务无法启动：${error.message}`)
  if (error.code === 'EADDRINUSE') console.error(`端口 ${port} 已被占用，请关闭旧服务，或运行：npm.cmd run serve:lan -- 4174`)
  process.exitCode = 1
})

server.listen(port, host, () => {
  console.log('\n掌上校园网页服务已启动。请保持此窗口打开：')
  console.log(`  本机：  http://127.0.0.1:${port}/`)
  if (host === '0.0.0.0') for (const url of ipv4Urls) console.log(`  局域网：${url}`)
  console.log('\n手机需连接同一 Wi-Fi。在手机浏览器地址栏输入上方「局域网」网址。')
  console.log('关闭此窗口或按 Ctrl+C 可停止。\n')
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
