import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { PACKED } from './src/packed.js'

let out
const packWorld = {
  name: 'pack-world',
  apply: 'build',
  configResolved: (c) => {
    out = path.resolve(c.root, c.build.outDir)
  },
  closeBundle() {
    for (const f of PACKED) {
      const file = path.join(out, f)
      if (!fs.existsSync(file)) continue
      fs.writeFileSync(file + '.pack', gzipSync(fs.readFileSync(file), { level: 9 }))
      fs.rmSync(file)
    }
  }
}

export default { base: './', plugins: [packWorld], build: { chunkSizeWarningLimit: 2000 } }
