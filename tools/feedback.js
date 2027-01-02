import { randomUUID } from 'node:crypto'
import { mkdir, writeFile, rename, rm } from 'node:fs/promises'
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

export const feedback = {
  name: 'local-feedback',
  apply: 'serve',
  config: () => ({
    server: {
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
  configureServer(server) {
    server.middlewares.use('/__feedback', feedbackQueue(server.config.root))
  }
}
