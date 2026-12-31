// node tools/shopstreets.mjs > review.json
// List remaining generic signs for a photographic survey. A street is only
// a routing hint. Multiple boards can belong to a single shop.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Only these filler names were assigned to anonymous units by walls_out.py.
export const words = new Set(
  'KAHVILA|KUKKA|APTEEKKI|PARTURI|KIRJA|LOUNAS|KAMPAAMO|OPTIKKO|LEIPOMO|RAVINTOLA|PIZZERIA|SUUTARI|KELLO & KULTA|VAATE|KENGÄT|LEMMIKKI|PYÖRÄHUOLTO|VALOKUVA|KIOSKI|HAMMASLÄÄKÄRI|KIINTEISTÖT|TILITOIMISTO|MATKATOIMISTO|LELUT|URHEILU|SISUSTUS|KANGAS & LANKA|ANTIKVARIAATTI|KONDITORIA|GRILLI|HIERONTA|KAUNEUSHOITOLA|PANKKI|MUSIIKKI|HUONEKALU|KODINKONEET|RUOKAKAUPPA|JÄÄTELÖ|TEE & KAHVI|SUSHI|AUTOKOULU|LAHJATAVARA|PESULA|KIRPPUTORI|GALLERIA|PUHELINHUOLTO|VIINIBAARI|OLUTHUONE'.split(
    '|'
  )
)
export function inside(p, x, z) {
  let b = false
  for (let i = 1, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z != p[j + 1] > z && x < p[i] + ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1])) b = !b
  return b
}
// The outward ray must see the addressed street without crossing another building.
export function street({ roads, coll }, x, z, nx, nz, address) {
  let best = 19,
    name
  for (const { n, p } of roads) {
    if (!n) continue
    for (let i = 2; i < p.length; i += 2) {
      const dx = p[i] - p[i - 2],
        dz = p[i + 1] - p[i - 1],
        dot = dx * nz - dz * nx
      if (!dot) continue
      const t = ((x - p[i - 2]) * nz - (z - p[i - 1]) * nx) / dot
      if (t < 0 || t > 1) continue
      const d = (p[i - 2] + t * dx - x) * nx + (p[i - 1] + t * dz - z) * nz
      if (d > 0 && d < best) {
        best = d
        name = n
      }
    }
  }
  if (!name || (address && name.toLowerCase() !== address.toLowerCase())) return
  for (let i = 1; i < best; i++) if (coll.some((p) => inside(p, x + i * nx, z + i * nz))) return
  return name
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const read = (file) => JSON.parse(readFileSync('public/data/' + file + '.json'))
  const { signs, texts } = read('walls'),
    meta = read('meta'),
    replaced = new Set(read('storefronts').shops.map((s) => s.sign))
  const rows = []
  for (const [id, [x, y, z, nx, nz, , ti]] of signs.entries()) {
    if (replaced.has(id) || !words.has(texts[ti])) continue
    rows.push({ id, name: texts[ti], x, y, z, nx, nz, street: street(meta, x, z, nx, nz) ?? null })
  }
  console.log(JSON.stringify(rows))
}
