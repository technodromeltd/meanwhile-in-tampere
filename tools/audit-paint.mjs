// node tools/audit-paint.mjs
// Compare the previous six-triangle quad with the terrain-cut geometry at
// identical sample points, before the small drawing bias. This is a geometry
// check over the centre, independent of the camera's live buffer budget.
import { readFileSync } from 'node:fs'
import { tameDeck } from '../src/lids.js'
import { fitPaint } from '../src/markfit.js'

const meta = JSON.parse(readFileSync('public/data/meta.json')),
  { x0, z0, nx, nz, cell } = meta,
  bytes = readFileSync('public/data/terrain.bin'),
  H = Float32Array.from(new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2), (h) => h / 100),
  marks = readFileSync('public/photo/streets/marks.bin')

// Include elevated surfaces in eligibility just as W.ground does.
const decks = new Map(),
  bucket = (x) => Math.floor(x / 16)
for (const raw of meta.decks) {
  const p = tameDeck(raw),
    xs = [],
    zs = []
  for (let i = 3; i < p.length; i += 2) {
    xs.push(bucket(p[i]))
    zs.push(bucket(p[i + 1]))
  }
  for (let i = Math.min(...xs); i <= Math.max(...xs); i++)
    for (let j = Math.min(...zs); j <= Math.max(...zs); j++) {
      const key = i * 4096 + j
      if (!decks.has(key)) decks.set(key, [])
      decks.get(key).push(p)
    }
}
function height(x, z) {
  const u = Math.max(0, Math.min(nx - 1.001, (x - x0) / cell)),
    v = Math.max(0, Math.min(nz - 1.001, (z - z0) / cell))
  const i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j,
    o = j * nx + i
  return a + b <= 1
    ? H[o] * (1 - a - b) + H[o + 1] * a + H[o + nx] * b
    : H[o + nx + 1] * (a + b - 1) + H[o + 1] * (1 - b) + H[o + nx] * (1 - a)
}
function ground(x, z, ref = Infinity) {
  let y = height(x, z)
  for (const p of decks.get(bucket(x) * 4096 + bucket(z)) || []) {
    const h = p[0] * x + p[1] * z + p[2]
    if (h <= y || h > ref + 1.7) continue
    let inside = false
    for (let i = 3, j = p.length - 2; i < p.length; j = i, i += 2)
      if (p[i + 1] > z !== p[j + 1] > z && x < p[i] + ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]))
        inside = !inside
    if (inside) y = h
  }
  return y
}
const W = {
  meta,
  height,
  ground,
  core: (x, z) => x >= x0 && x <= x0 + (nx - 1) * cell && z >= z0 && z <= z0 + (nz - 1) * cell,
  out: { has: () => false }
}

// The former shader used four centre-line heights for lines and corner
// heights for symbols. Interpolate the actual two triangles in each third.
function original([x, z, a, kind, l, w]) {
  const c = Math.cos(a),
    s = Math.sin(a),
    y = ground(x, z)
  const at = (u, v) => {
    const h = ground(x + c * u * l - s * v * w, z + s * u * l + c * v * w, y - 1.2)
    return Math.abs(y - h) > 0.8 ? y : h
  }
  const left = at(-0.5, -0.5),
    right = at(0.5, -0.5),
    bottom = at(-0.5, 0.5),
    end = at(0.5, 0.5)
  const row = Array.from({ length: 4 }, (_, i) => {
    const t = i / 3
    if (!kind) {
      const h = at(t - 0.5, 0)
      return [h, h]
    }
    return [left * (1 - t) + right * t, bottom * (1 - t) + end * t]
  })
  return (u, v) => {
    const f = 3 * (u / (l + 0.03) + 0.5),
      i = Math.max(0, Math.min(2, Math.floor(f))),
      t = f - i,
      b = v / (w + 0.03) + 0.5
    return t + b <= 1
      ? row[i][0] * (1 - t - b) + row[i][1] * b + row[i + 1][0] * t
      : row[i + 1][1] * (t + b - 1) + row[i][1] * (1 - t) + row[i + 1][0] * (1 - b)
  }
}

const stats = {
  total: marks.length / 16,
  fitted: 0,
  fallback: 0,
  triangles: 0,
  beforeAbove15mm: 0,
  afterAbove15mm: 0,
  maxAfterMm: 0
}
for (let i = 0; i < marks.length; i += 16) {
  const row = Float32Array.of(
    marks.readFloatLE(i),
    marks.readFloatLE(i + 4),
    marks.readInt16LE(i + 8) / 1e4,
    marks.readUInt16LE(i + 14),
    marks.readUInt16LE(i + 10) / 100,
    marks.readUInt16LE(i + 12) / 100
  )
  const data = fitPaint(W, row, 0)
  if (!data) {
    stats.fallback++
    continue
  }
  stats.fitted++
  const old = original(row)
  let before = 0,
    after = 0
  for (let j = 0; j < data.length; j += 30) {
    const mean = (k) => (data[j + k] + data[j + 10 + k] + data[j + 20 + k]) / 3
    const y = height(mean(0), mean(2))
    before = Math.max(before, Math.abs(y - old(mean(3), mean(4))))
    after = Math.max(after, Math.abs(y - mean(1)))
    stats.triangles++
  }
  if (before > 0.015) stats.beforeAbove15mm++
  if (after > 0.015) stats.afterAbove15mm++
  stats.maxAfterMm = Math.max(stats.maxAfterMm, after * 1000)
}
console.log(JSON.stringify(stats, null, 2))
if (!stats.fitted || !(stats.maxAfterMm < 0.25)) process.exitCode = 1
