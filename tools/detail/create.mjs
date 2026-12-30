import fs from 'node:fs'
import path from 'node:path'
import { AREA, toLatLon, toMap } from '../../src/community/format.js'
import { FOLDER, NAME } from './check.mjs'

const round = (v) => +v.toFixed(2)
const inside = ({ x, z }) => x > AREA.x0 && x < AREA.x1 && z > AREA.z0 && z < AREA.z1

export function create(name, { at, xz }) {
  if (!NAME.test(name || '')) throw new Error('give a name of small letters, numbers and hyphens, 3 to 60 long')
  const folder = path.join(FOLDER, name)
  if (fs.existsSync(folder)) throw new Error(`community/${name} exists already`)
  const data = JSON.parse(fs.readFileSync(path.join(FOLDER, '_template/detail.json'), 'utf8'))
  if (at || xz) {
    const [a, b] = (at || xz).split(',').map(Number)
    const p = at ? toMap(a, b) : { x: a, z: b }
    if (!inside(p)) throw new Error('that place is outside the map')
    data.place = { x: round(p.x), z: round(p.z), turn: 0 }
    data.view = { ...data.view, x: round(p.x), z: round(p.z + 8) }
  }
  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, 'detail.json'), JSON.stringify(data, null, 2) + '\n')
  const { x, z } = data.place
  console.log(`Made community/${name}/detail.json
Look at the place:  npm run dev, then http://localhost:5199/?auto&edit&x=${x}&z=${round(z + 8)}
Next:               npm run detail -- check ${name}`)
}

export function where(lat, lon) {
  const p = toMap(Number(lat), Number(lon))
  if (!(Math.abs(p.x) < 1e6)) throw new Error('use: npm run detail -- where 61.4978 23.7610')
  const back = toLatLon(p.x, p.z)
  console.log(`x ${round(p.x)}, z ${round(p.z)}${inside(p) ? '' : '  (outside the map)'}`)
  console.log(
    `https://www.openstreetmap.org/?mlat=${back.lat.toFixed(6)}&mlon=${back.lon.toFixed(6)}#map=19/${back.lat.toFixed(6)}/${back.lon.toFixed(6)}`
  )
}
