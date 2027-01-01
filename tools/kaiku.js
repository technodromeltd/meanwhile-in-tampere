// Local auditions only. Keep the studio, source WAVs and unpublished voices out of public/ and builds.
import { readFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export function localDialogue(cache) {
  return async (req, res, next) => {
    const clip = /^\/photo\/(?:tramride|dialogue)\/sound\/((?:F[1-4]|M[1-5])_[a-z]+\d*)\.(mp3|ogg)$/.exec(
      req.url.split('?')[0]
    )
    if (
      !clip ||
      req.method !== 'GET' ||
      !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
      !/^(?:localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host) ||
      (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
    )
      return next()
    try {
      const active = JSON.parse(await readFile(path.join(cache, 'active.json'), 'utf8'))
      const id = active[clip[1]]
      if (!/^[a-f0-9]{24}$/.test(id)) return next()
      const data = await readFile(path.join(cache, 'takes', id, 'take.' + clip[2]))
      res.writeHead(200, {
        'Content-Type': clip[2] === 'ogg' ? 'audio/ogg' : 'audio/mpeg',
        'Cache-Control': 'private, no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Dialogue': 'Kaiku'
      })
      res.end(data)
    } catch {
      next() // Missing or incomplete take. Serve the original dialogue.
    }
  }
}

const serve = (server) => {
  server.middlewares.use(localDialogue(path.join(os.homedir(), '.cache', 'meanwhile-in-tampere', 'kaiku')))
}
export const kaiku = {
  name: 'local-kaiku-dialogue',
  apply: 'serve',
  configureServer: serve,
  configurePreviewServer: serve
}
