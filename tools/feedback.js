import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, readdir, mkdir, writeFile, rename, rm } from 'node:fs/promises'
import path from 'node:path'

const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
const limit = 12 * 1024 * 1024
const position = (p) => p && ['x', 'y', 'z', 'lat', 'lon'].every((k) => Number.isFinite(p[k]))

export function feedbackQueue(root) {
  return async (req, res) => {
    const end = (status, message = '') => {
      res.writeHead(status, { 'Content-Type': 'text/plain' })
      res.end(message)
    }
    if (req.method !== 'POST') return end(405)
    const { host, origin } = req.headers
    if (
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
      !local.test(host) ||
      origin !== 'http://' + host ||
      req.headers['content-type'] !== 'application/json'
    )
      return end(403)
    let tmp
    try {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > limit) return end(413)
        chunks.push(chunk)
      }
      const { image, note, player, camera, mode, link, mark } = JSON.parse(Buffer.concat(chunks).toString())
      if (
        typeof image !== 'string' ||
        !image.startsWith('/9j/') ||
        typeof note !== 'string' ||
        note.length > 2000 ||
        !position(player) ||
        !position(camera) ||
        typeof mode !== 'string' ||
        mode.length > 40 ||
        typeof link !== 'string' ||
        !link.startsWith(origin + '/?') ||
        link.length > 1500 ||
        (mark !== null &&
          (!mark ||
            ![mark.u, mark.v].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
            (mark.target !== null && !position(mark.target))))
      )
        return end(400)
      const id = new Date().toISOString().replaceAll(':', '-') + '-' + randomUUID().slice(0, 8)
      const inbox = path.join(root, '.feedback', 'inbox')
      await mkdir(inbox, { recursive: true })
      tmp = path.join(inbox, '.' + id)
      await mkdir(tmp)
      const report = { id, note, player, camera, mode, link, mark }
      await writeFile(path.join(tmp, 'screenshot.jpg'), Buffer.from(image, 'base64'))
      await writeFile(path.join(tmp, 'report.json'), JSON.stringify(report, null, 2) + '\n')
      await rename(tmp, path.join(inbox, id))
      end(201, id)
    } catch (e) {
      if (tmp) await rm(tmp, { recursive: true, force: true }).catch(() => {})
      end(e instanceof SyntaxError || e instanceof TypeError ? 400 : 500)
    }
  }
}

const head = (root) => {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  } catch {
    return ''
  }
}
async function status(root, req, res) {
  if (
    req.method !== 'GET' ||
    !local.test(req.headers.host) ||
    req.headers['sec-fetch-site'] !== 'same-origin' ||
    req.headers['x-feedback'] !== 'status' ||
    !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
  ) {
    res.writeHead(403).end()
    return
  }
  const queue = path.join(root, '.feedback')
  const json = async (file) => {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch {
      return null
    }
  }
  if (req.headers['x-feedback-focus'] === '1' && existsSync(path.join(queue, 'auto-sync')))
    await writeFile(path.join(queue, 'focused'), '').catch(() => {})
  const sync = await json(path.join(queue, 'sync.json'))
  const reports = []
  for (const state of ['done', 'blocked']) {
    const dir = path.join(queue, state)
    const ids = await readdir(dir, { withFileTypes: true }).catch(() => [])
    for (const id of ids
      .filter((e) => e.isDirectory() && /^[\dTZ.a-f-]+$/.test(e.name))
      .map((e) => e.name)
      .sort()
      .slice(-5)) {
      const folder = path.join(dir, id)
      const report = await json(path.join(folder, 'report.json'))
      if (!report) continue
      const merged = (await json(path.join(folder, 'merge.json')))?.merged
      const result = await readFile(path.join(folder, 'resolution.md'), 'utf8').catch(() => '')
      const summary = result
        .replace(/^(?:VERIFIED|RESOLVED|REVIEW|MERGED)[\s:—-]*/i, '')
        .split('\n')[0]
        .replaceAll('*', '')
        .trim()
      reports.push({ id, state, merged: !!merged, label: (report.note || summary || 'Game report').slice(0, 100) })
    }
  }
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({ head: head(root), reason: sync?.reason || '', reports }))
}

export const feedback = {
  name: 'local-feedback',
  apply: 'serve',
  config: (config) => ({
    server: {
      // An opted-in checkout is updated by the sync job while the player is moving.
      ...(existsSync(path.resolve(config.root || '.', '.feedback/auto-sync')) ? { hmr: false } : {}),
      watch: { ignored: ['**/.feedback/**'] },
      // Vite replaces the default deny list when this option is supplied.
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem,key,p12,pfx,cer,der}',
          '.npmrc',
          '.yarnrc.yml',
          '**/.git/**',
          '**/.feedback/**'
        ]
      }
    }
  }),
  transformIndexHtml(html, ctx) {
    if (ctx.server && new URL(ctx.originalUrl || ctx.path, 'http://localhost').searchParams.has('feedback')) {
      return [
        {
          tag: 'meta',
          attrs: { name: 'feedback-revision', content: head(ctx.server.config.root) },
          injectTo: 'head-prepend'
        }
      ]
    }
    return html
  },
  configureServer(server) {
    server.middlewares.use('/__feedback/status', (req, res, next) => status(server.config.root, req, res).catch(next))
    server.middlewares.use('/__feedback', feedbackQueue(server.config.root))
  }
}
