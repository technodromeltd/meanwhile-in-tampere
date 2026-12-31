// Look for low, flat decks where a bank covers both ends of a long edge
// but falls into the water partway along it. A useful lead for inspection,
// not enough evidence to change the terrain, move a pier or delete a bridge.
import { readFileSync } from 'node:fs'
import { centreGround } from './centre-ground.mjs'

const {
  meta: { decks, x0, z0, nx, nz, cell },
  height
} = centreGround()
function array(name, Type) {
  const b = readFileSync('public/data/' + name + '.bin')
  return new Type(b.buffer, b.byteOffset, b.byteLength / Type.BYTES_PER_ELEMENT)
}
// Use the same lake rectangles and nearest grid point as W.water. Exclude
// river cells because the current and spillways have their own geometry.
const v = array('water_v', Float32Array),
  indices = array('water_i', Uint32Array),
  levels = new Float32Array(nx * nz).fill(-99)
for (let q = 0; q < indices.length; q += 6) {
  const a = indices[q] * 5,
    d = indices[q + 5] * 5
  if (v[a + 4] > 0.5) continue
  for (
    let j = Math.max(0, Math.floor((v[a + 2] - z0) / cell));
    j <= Math.min(nz - 1, Math.ceil((v[d + 2] - z0) / cell));
    j++
  )
    for (let i = Math.max(0, Math.floor((v[a] - x0) / cell)); i <= Math.min(nx - 1, Math.ceil((v[d] - x0) / cell)); i++)
      levels[i + j * nx] = Math.max(levels[i + j * nx], v[a + 1])
}

const review = []
let flatDecks = 0
for (const [id, p] of decks.entries()) {
  if (p[0] || p[1]) continue
  flatDecks++
  const y = p[2]
  let best
  for (let i = 3; i < p.length; i += 2) {
    const j = i + 2 < p.length ? i + 2 : 3,
      x = p[i],
      z = p[i + 1],
      dx = p[j] - x,
      dz = p[j + 1] - z,
      length = Math.hypot(dx, dz)
    if (length < 4) continue
    let buried = false,
      exposed
    for (let k = 0, n = Math.ceil(length / 0.5); k <= n; k++) {
      const X = x + (dx * k) / n,
        Z = z + (dz * k) / n,
        u = (X - x0) / cell,
        w = (Z - z0) / cell
      if (u < 0 || w < 0 || u >= nx - 1 || w >= nz - 1) {
        buried = false
        exposed = null
        continue
      }
      const h = height(X, Z),
        water = levels[Math.round(u) + nx * Math.round(w)]
      if (h > y + 0.05) {
        if (exposed && (!best || exposed.drop > best.drop)) best = exposed
        buried = true
        exposed = null
      } else if (buried && h < water && y > water && y - water < 1.2 && (!exposed || y - h > exposed.drop)) {
        exposed = { x: X, z: Z, drop: y - h }
      }
    }
  }
  if (best)
    review.push({ deck: id, x: +best.x.toFixed(2), z: +best.z.toFixed(2), deckY: y, clearanceM: +best.drop.toFixed(2) })
}
console.log(JSON.stringify({ decks: decks.length, flatDecks, review }, null, 2))
