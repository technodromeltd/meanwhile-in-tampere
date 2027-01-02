import { kaiku } from './tools/kaiku.js'
import { feedback } from './tools/feedback.js'
import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { PACKED, PARTS, TABLES, isModel } from './src/packed.js'
import { layout } from './tools/squeeze.js'

let out
const packWorld = {
  name: 'pack-world',
  apply: 'build',
  configResolved: (c) => {
    out = path.resolve(c.root, c.build.outDir)
  },
  closeBundle() {
    const at = (f) => path.join(out, f),
      read = (f) => (PARTS[f] ? Buffer.concat(PARTS[f].map((p) => fs.readFileSync(at(p)))) : fs.readFileSync(at(f))),
      write = (f, b) => fs.writeFileSync(at(f + '.pack'), gzipSync(b, { level: 9 })),
      photos = fs.readdirSync(at('photo'), { recursive: true }).map((f) => 'photo/' + f.replaceAll('\\', '/'))
    for (const f of [...PACKED, ...photos.filter(isModel)]) {
      write(f, read(f))
      fs.rmSync(at(f))
    }
    // the layouts look into each other's files: remove them last
    for (const f of TABLES) write(f, layout(f, read))
    for (const f of TABLES) for (const p of PARTS[f] || [f]) fs.rmSync(at(p))
  }
}

export default {
  base: './',
  plugins: [kaiku, packWorld, feedback],
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 2000 }
}
