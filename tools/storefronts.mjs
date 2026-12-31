// node tools/storefronts.mjs osm.json (the same OpenStreetMap Overpass JSON
// extract as walls.json). Only use nodes in one actual game footprint. Names,
// locations and trades are mapped, the window dimensions are procedural.
// The source extract is external. Each output id links to openstreetmap.org/node/<id>.
import { readFileSync, writeFileSync } from 'node:fs'
import { format, resolveConfig } from 'prettier'
import { applyHouses, houseAt } from '../src/housetable.js'
import { inside, street, words } from './shopstreets.mjs'
const read = (p) => JSON.parse(readFileSync(p))
const J = read('public/data/walls.json'),
  { coll, roads, x0, z0, nx: stride, cell } = read('public/data/meta.json'),
  wb = readFileSync('public/data/walls.bin').buffer,
  F = new Float32Array(wb, J.qbytes, J.runs * 60)
applyHouses(J, wb, F, J.nt)
const osm = read(process.argv[2])
const s16 = new Int16Array(wb),
  u16 = new Uint16Array(wb),
  u32 = new Uint32Array(wb)
const walls = []
for (const [chunk, ox, oz, q0, n] of J.chunks)
  for (let q = q0; q < q0 + n; q++) {
    const h = q * 14,
      r = u32[7 * q + 6],
      o = r * 60,
      ax = ox + s16[h] / 100,
      az = oz + s16[h + 1] / 100,
      bx = ox + s16[h + 2] / 100,
      bz = oz + s16[h + 3] / 100,
      l = Math.hypot(bx - ax, bz - az),
      nx = (az - bz) / l,
      nz = (bx - ax) / l
    if (l < 1 || F[o + 2] - F[o + 44] < 3.5) continue
    walls.push({ chunk, ax, az, l, nx, nz, r, o, s0: u16[h + 8] / 100 })
  }
const terrain = new Uint16Array(readFileSync('public/data/terrain.bin').buffer)
function height(x, z) {
  const u = (x - x0) / cell,
    v = (z - z0) / cell,
    k = Math.floor(v) * stride + Math.floor(u),
    a = u % 1,
    b = v % 1
  const A = terrain[k],
    B = terrain[k + 1],
    C = terrain[k + stride],
    D = terrain[k + stride + 1]
  return (a + b <= 1 ? A + (B - A) * a + (C - A) * b : D + (C - D) * (1 - a) + (B - D) * (1 - b)) / 100
}
const res = []
for (const { type, tags: t, id, lat, lon } of osm.elements) {
  if (
    type !== 'node' ||
    !t?.name ||
    t.indoor ||
    t.location === 'underground' ||
    [t.level, t.floor, t['addr:floor'], t.layer].some((v) => v !== undefined && v !== '0') ||
    /floor|kerros|krs|basement|underground/i.test([t.note, t.description, t['description:fi']].join(' ')) ||
    ['vacant', 'no', 'closed'].includes(t.shop) ||
    !(t.shop || ['cafe', 'bar', 'fast_food', 'restaurant', 'pub', 'pharmacy', 'bank', 'ice_cream'].includes(t.amenity))
  )
    continue
  const x = (lon - 23.7625) * 53258,
    z = (61.4985 - lat) * 111425,
    name = t.name
  if (J.signs.some((s) => J.texts[s[6]] === name && Math.hypot(s[0] - x, s[2] - z) < 35)) continue
  const buildings = coll.filter((p) => inside(p, x, z))
  if (buildings.length !== 1) continue
  const p = buildings[0],
    choices = []
  for (const w of walls) {
    const { ax, az, l, nx, nz } = w,
      dx = x - ax,
      dz = z - az,
      a = dx * nz - dz * nx,
      d = -dx * nx - dz * nz
    if (a < 0 || a > l || d < 0 || d > 8) continue
    const X = ax + a * nz,
      Z = az - a * nx
    if (
      !inside(p, X - nx * 0.5, Z - nz * 0.5) ||
      inside(p, X + nx * 0.5, Z + nz * 0.5) ||
      coll.some((b) => inside(b, X + nx * 1.5, Z + nz * 1.5))
    )
      continue
    choices.push({ ...w, a, d, X, Z })
  }
  choices.sort((a, b) => a.d - b.d)
  if (!choices.length || choices[1]?.d < choices[0].d + 1) continue
  const { chunk, r, o, l, a, nx, nz, X, Z, s0 } = choices[0],
    nb = F[o + 45],
    per = F[o + 46],
    L = F[o],
    gb = F[o + 44],
    gh = F[o + 3] - gb
  const house = houseAt(X - nx * 0.5, Z - nz * 0.5)
  // Respect curated buildings, scanned facades and fire walls.
  if (house || F[o + 32] > -0.5 || F[o + 28] > 0.5 || (!nb && l < 4)) continue
  let sx, sz, width
  if (nb) {
    // Same unit centre as the front_ shader.
    const bw = L / nb,
      b0 = Math.floor((s0 + a) / bw / per) * per,
      b1 = Math.min(b0 + per, nb),
      offset = ((b0 + b1) * bw) / 2 - a - s0
    if (Math.abs(offset) > 4 || gh < 3.1) continue
    sx = X + nz * offset
    sz = Z - nx * offset
    width = (b1 - b0) * bw
  } else {
    sx = X
    sz = Z
    // Leave room for the original entrance and keep the overlay inside this quad.
    const door = F[o + 30]
    width = Math.min(7, 2 * a - 0.4, 2 * (l - a) - 0.4, door > 0 ? 2 * Math.abs(s0 + a - door) - 3.4 : Infinity)
    if (width < 3.5) continue
  }
  const road = street({ roads, coll }, sx, sz, nx, nz, t['addr:street'])
  if (!road) continue
  if (!inside(p, sx - 0.6 * nx, sz - 0.6 * nz)) continue
  if (!nb) {
    const ground = [-0.5, 0, 0.5].map((k) => height(sx + k * width * nz + nx * 1.2, sz - k * width * nx + nz * 1.2))
    if (
      Math.max(...ground) - Math.min(...ground) > 0.38 ||
      Math.abs(ground[1] - F[o + 1] - gb) > 0.7 ||
      F[o + 2] - gb < 4.2
    )
      continue
  }

  const sign = J.signs.findIndex((s) => Math.hypot(s[0] - sx, s[2] - sz) < 1.2)
  if (sign >= 0 && !words.has(J.texts[J.signs[sign][6]])) continue
  if (!nb && J.signs.some((s) => Math.hypot(s[0] - sx, s[2] - sz) < (width + s[5]) / 2)) continue
  const round = (v) => +v.toFixed(3)
  res.push({
    id,
    name,
    road,
    kind: t.shop || t.amenity,
    x: round(sx),
    z: round(sz),
    nx: round(nx),
    nz: round(nz),
    width: round(width),
    ...(nb
      ? {
          sign,
          y: round(F[o + 1] + gb + Math.min(Math.max(gh - 1, 2.4), F[o + 47] & 2 ? 5.6 : gh > 5 ? 4.5 : 3.3) + 0.47)
        }
      : { chunk, r, along: round(s0 + a) })
  })
}
const shops = res
  .filter((a) => !res.some((b) => a !== b && Math.hypot(a.x - b.x, a.z - b.z) < (a.width + b.width) / 2))
  .sort((a, b) => a.id - b.id)
const filepath = 'public/data/storefronts.json'
writeFileSync(
  filepath,
  await format(
    JSON.stringify({
      source: '© OpenStreetMap contributors, ODbL 1.0',
      timestamp: osm.osm3s.timestamp_osm_base,
      shops
    }),
    { ...(await resolveConfig(filepath)), filepath }
  )
)
console.log({
  shops: shops.length,
  windows: shops.filter((s) => s.r !== undefined).length,
  replaced: shops.filter((s) => s.sign >= 0).length
})
