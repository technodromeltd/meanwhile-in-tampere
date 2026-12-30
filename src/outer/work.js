// The worker of the outer world. O.work('part.name', ...args) (pool.js) runs the function `name` that <part>.work.js exports.
import '../steady.js'
import * as tile from './tile.work.js'
import * as houses from './houses.work.js'
import * as trees from './trees.work.js'
import * as things from './things.work.js'
import * as lights from './lights.work.js'
import * as nets from './nets.work.js'
import * as people from './people.work.js'
import * as cars from './cars.work.js'
import * as names from './names.work.js'
import * as landmarks from './landmarks.work.js'
import * as signs from './signs.work.js'
const F = { tile, houses, trees, things, lights, nets, people, cars, names, signs, landmarks }
const bufs = (o, S = new Set(), n = 0) => {
  if (o instanceof ArrayBuffer) S.add(o)
  else if (ArrayBuffer.isView(o)) S.add(o.buffer)
  else if (o && typeof o === 'object' && n < 6 && !(Array.isArray(o) && typeof o[0] === 'number'))
    for (const k in o) if (typeof o[k] === 'object') bufs(o[k], S, n + 1)
  return S
}
onmessage = async ({ data: { id, f, a } }) => {
  try {
    const [p, k] = f.split('.'),
      r = await F[p][k](...a)
    postMessage({ id, r }, [...bufs(r)])
  } catch (e) {
    postMessage({ id, e: String(e?.stack || e) })
  }
}
