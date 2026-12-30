// Prints the title and the text of the pull request, with both pictures in it.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { toLatLon } from '../../src/community/format.js'
import { FOLDER, problemsOf } from './check.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

export function pullRequest(name) {
  const problems = problemsOf(name)
  if (problems.length) throw new Error(`community/${name} is not ready:\n    ${problems.join('\n    ')}`)
  const read = (f) => JSON.parse(fs.readFileSync(path.join(FOLDER, name, f), 'utf8'))
  const d = read('detail.json')
  const c = read('check.json')
  if (git('status', '--porcelain', '--', `community/${name}`))
    throw new Error('commit and push the folder first: the pictures in the text come from your branch')
  const commit = git('rev-parse', 'HEAD')
  const repository = git('remote', 'get-url', 'origin')
    .replace(/^git@github\.com:/, 'https://github.com/')
    .replace(/\.git$/, '')
  const picture = (f) => `${repository}/raw/${commit}/community/${name}/${f}.jpg`
  const { lat, lon } = toLatLon(d.place.x, d.place.z)
  const { x, z } = d.view
  console.log(`Add detail: ${d.name}

${d.about}

| Before | After |
| --- | --- |
| ![Before](${picture('before')}) | ![After](${picture('after')}) |

- **Place:** [on the map](https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=19/${lat.toFixed(6)}/${lon.toFixed(6)}), in the game \`?auto&x=${x}&z=${z}\`
- **Cost:** ${c.triangles} triangles, ${c.drawCalls} draw calls
- **Licence:** ${d.licence}
- **Sources:** ${d.sources.map((s) => `${s.what} (${s.licence}${s.url ? `, ${s.url}` : ''})`).join('; ')}

- [ ] I looked at both pictures. The detail is in the right place, and nothing else has changed.
- [ ] I may share everything in this folder under the licence above.`)
}
