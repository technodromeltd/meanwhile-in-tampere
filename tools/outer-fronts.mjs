// node tools/outer-fronts.mjs [--write]
// Refit reviewed outer storefronts after a tile rebuild. A shop and its building
// can belong to different tiles. Require a single wall supporting the entire sign.
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { sections } from '../src/outer/tile.work.js'
import { houses } from '../src/outer/houses.work.js'

const cm = (x) => Math.round(x * 100) / 100
export function fitFront(data, name, { V, ox, oz }) {
  const signs = data.w.filter((w) => w[9] === name),
    hours = data.h.filter((h) => h[4] === name)
  if (signs.length !== 1 || hours.length !== 1) throw Error('Ambiguous sign or hours')
  const [w] = signs,
    [h] = hours,
    [x, z, nx, nz, width, top] = w
  const windows = data.f.filter(([a, b, c, d]) => Math.hypot((a + c) / 2 - x, (b + d) / 2 - z) < 0.03)
  if (windows.length !== 1 || w[10] !== 2) throw Error('Expected one shop below roof lettering')
  const [f] = windows,
    L = Math.hypot(f[2] - f[0], f[3] - f[1])
  const matches = []
  // houses.work.js emits four vertices per quad, seven floats per vertex.
  for (let i = 0; i < V.length; i += 28) {
    const ax = V[i] + ox,
      az = V[i + 2] + oz,
      dx = V[i + 7] + ox - ax,
      dz = V[i + 9] + oz - az,
      length = Math.hypot(dx, dz),
      tx = dx / length,
      tz = dz / length,
      s = (x - ax) * tx + (z - az) * tz,
      offset = (x - ax) * -tz + (z - az) * tx
    if (!length || Math.abs(nx * -tz + nz * tx) < 0.99 || Math.abs(offset) > 1.25) continue
    if (Math.min(s, length - s) < Math.max(width, L) / 2) continue
    if (Math.max(V[i + 1], V[i + 8]) > top - f[4] || Math.min(V[i + 15], V[i + 22]) < top) continue
    matches.push({ tx, tz, offset })
  }
  if (matches.length !== 1) throw Error('No unique supporting wall')
  const [{ tx, tz, offset }] = matches,
    reversed = nx * -tz + nz * tx < 0
  const cx = x + tz * offset,
    cz = z - tx * offset
  const point = (s) => [cm(cx + s * tx), cm(cz + s * tz)]
  const normal = [-tz, tx].map((v) => Math.round(v * 1e5) / 1e5 || 0)
  // Preserve the hours panel's position relative to the left jamb.
  const along = (h[0] - x) * nz - (h[1] - z) * nx
  if (Math.abs(along) > L / 2 || Math.abs((h[0] - x) * nx + (h[1] - z) * nz) > 0.03) throw Error('Detached hours')
  const endpoints = [...point(-L / 2), ...point(L / 2)]
  if (
    !reversed &&
    Math.abs(offset) < 0.01 &&
    endpoints.every((v, i) => Math.abs(f[i] - v) < 0.015) &&
    [h, w].every((row) => normal.every((v, i) => Math.abs(row[i + 2] - v) < 0.001))
  )
    return false
  f.splice(0, 4, ...endpoints)
  w.splice(0, 4, ...point(0), ...normal)
  h.splice(0, 4, ...point(along), ...normal)
  return true
}

export async function refit(write = false) {
  // Turtola. The original storefront faced into the shopping centre, with
  // its left edge crossing the wall. The roof sign is in the next tile north.
  const path = new URL('../public/photo/signs/22_15.json', import.meta.url),
    input = JSON.parse(await readFile(path, 'utf8')),
    bytes = await readFile(new URL('../public/outer/t/22_16.tile', import.meta.url)),
    { HOUS } = await sections(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const changed = fitFront(input, 'Sotka', houses(HOUS))
  if (changed && write) await writeFile(path, JSON.stringify(input))
  return changed
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const write = process.argv.includes('--write')
  console.log('Sotka', (await refit(write)) ? (write ? 'aligned' : 'needs alignment') : 'aligned')
}
