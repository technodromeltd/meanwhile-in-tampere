// node tools/audit-kerbs.mjs
// Test 1.2 m strips on both edges of mapped streets, using the shipped terrain.
// These are probes at nominal road widths, not a census of rendered stones.
// The game uses a class contour and further excludes e.g. rails and buildings.
import { readFileSync, readdirSync } from 'node:fs'
import { centreGround } from './centre-ground.mjs'
import { fitKerb } from '../src/kerbfit.js'
import { high, lifeTile, sections } from '../src/outer/tile.work.js'
import { nodes } from '../src/outer/mend.js'

const stats = () => ({ probes: 0, beforeAbove15mm: 0, afterAbove15mm: 0, maxAfterMm: 0, triangles: 0 })
const centre = stats(),
  outer = stats()
function probe(W, report, x, z, u, v, r, s) {
  const g = { P: [], N: [], K: [], D: [], I: [0, 1, 2, 2, 1, 3] }
  for (const a of [0, 1])
    for (const b of [0, 1]) {
      const X = x + a * u + b * r,
        Z = z + a * v + b * s
      g.P.push(X, W.height(X, Z), Z)
      g.N.push(0, 1, 0)
      g.D.push(0)
      g.K.push(a, b)
    }
  fitKerb(W, g)
  const { P, K, I } = g
  let before = 0,
    after = 0
  for (let i = 0; i < I.length; i += 3) {
    const mean = (arr, n, k) => (arr[I[i] * n + k] + arr[I[i + 1] * n + k] + arr[I[i + 2] * n + k]) / 3,
      a = mean(K, 2, 0),
      b = mean(K, 2, 1),
      old =
        a + b <= 1 ? P[1] * (1 - a - b) + P[4] * b + P[7] * a : P[10] * (a + b - 1) + P[4] * (1 - a) + P[7] * (1 - b),
      target = W.height(mean(P, 3, 0), mean(P, 3, 2))
    before = Math.max(before, Math.abs(old - target))
    after = Math.max(after, Math.abs(mean(P, 3, 1) - target))
  }
  report.probes++
  report.triangles += I.length / 3
  if (before > 0.015) report.beforeAbove15mm++
  if (after > 0.015) report.afterAbove15mm++
  report.maxAfterMm = Math.max(report.maxAfterMm, after * 1000)
}
function roads(W, report, list) {
  const { x0, z0, nx, nz } = W.meta
  for (const { p, w, t, br } of list) {
    if (t || br || !w) continue
    for (let i = 2; i < p.length; i += 2) {
      const dx = p[i] - p[i - 2],
        dz = p[i + 1] - p[i - 1],
        len = Math.hypot(dx, dz),
        u = dx / len,
        v = dz / len
      for (let d = 0.6; d <= len - 0.6; d += 12)
        for (const side of [-1, 1]) {
          const x = p[i - 2] + d * u - (side * v * w) / 2,
            z = p[i - 1] + d * v + (side * u * w) / 2
          if (x < x0 + 3 || x > x0 + (nx - 1) * 4 - 3 || z < z0 + 3 || z > z0 + (nz - 1) * 4 - 3) continue
          for (const [offset, width] of [
            [-0.34, 0.34],
            [0.55, 0.6],
            [1.15, 0.55]
          ])
            probe(
              W,
              report,
              x - 0.6 * u - side * v * offset,
              z - 0.6 * v + side * u * offset,
              1.2 * u,
              1.2 * v,
              -side * v * width,
              side * u * width
            )
        }
    }
  }
}
const json = (f) => JSON.parse(readFileSync(f))
const W = centreGround(),
  { cell } = W.meta
roads(W, centre, W.meta.roads)
const fixes = json('public/outer/mend.json'),
  profiles = json('public/outer/road-profiles.json')
let tiles = 0
for (const f of readdirSync('public/outer/t').sort()) {
  if (!f.endsWith('.tile')) continue
  const b = readFileSync('public/outer/t/' + f),
    sec = await sections(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
  if (!sec.LIFE || !sec.GRND) continue
  const { x0, z0, ti, tj, roads: list } = lifeTile(sec.LIFE)
  if (!list?.length) continue
  const k = ti + ',' + tj,
    H = new Uint16Array(sec.GRND, 0, 4489)
  nodes(fixes[k] ?? { profile: profiles[k] }, H)
  roads({ meta: { x0, z0, cell, nx: 65, nz: 65 }, height: (x, z) => high(H, x - x0 - 128, z - z0 - 128) }, outer, list)
  tiles++
}
console.log(JSON.stringify({ centre, outer, tiles }, null, 2))
for (const r of [centre, outer]) if (!r.probes || !(r.afterAbove15mm < r.beforeAbove15mm)) process.exitCode = 1
