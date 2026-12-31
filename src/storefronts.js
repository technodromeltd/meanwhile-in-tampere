import { fronts } from './outer/fronts.js'

// Pack measured words in the existing atlas. Fonts differ by platform.
// Compress only the texture coordinates, preserving each board's aspect ratio.
export function signScale(widths, rows) {
  let scale = 1
  while (true) {
    let x = 0,
      y = 0
    for (const w of widths) {
      const c = Math.ceil(w * scale)
      if (x + c > 2048) {
        y++
        x = 0
      }
      x += c
    }
    if (y < rows) return scale
    scale *= 0.94
    if (scale < 0.001) throw new RangeError('Too many shop signs for the atlas')
  }
}

// Use the same glass, interior and door as the outer tiles. Keep the underlying
// wall intact and append quads to its existing batch, with no new draw calls.
export function storefronts(shops, J, F, height) {
  const groups = new Map(),
    openings = new Map()
  for (const { id, name, kind, x, z, nx, nz, width, chunk, r, sign, y, along } of shops) {
    let ti = J.texts.indexOf(name)
    if (ti < 0) ti = J.texts.push(name) - 1
    const first =
      { restaurant: 3, cafe: 3, pub: 3, bar: 3, fast_food: 3, clothes: 1, beauty: 4, hairdresser: 4, optician: 6 }[
        kind
      ] || 2
    const second = { computer: 6, bicycle: 3, furniture: 4 }[kind] || 0
    let s
    if (sign >= 0) {
      s = J.signs[sign]
      s[6] = ti
    } else {
      const offset = r === undefined ? 0 : 0.09
      s = [
        x + nx * offset,
        y ?? height(x + nx * 1.2, z + nz * 1.2) + 3.27,
        z + nz * offset,
        nx,
        nz,
        width,
        ti,
        id % 1000
      ]
      J.signs.push(s)
    }
    s.trade = [first, second]
    if (r === undefined) continue
    const dx = (nz * width) / 2,
      dz = (-nx * width) / 2,
      bays = width >= 5 ? 2 : 1
    const rgb = F.slice(60 * r + 24, 60 * r + 27).map(
      (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
    )
    if (!groups.has(chunk)) groups.set(chunk, [])
    groups.get(chunk).push({
      r,
      along,
      width,
      front: [x - dx, z - dz, x + dx, z + dz, 3.8, bays, bays, (id % 997) / 997, first, second, rgb]
    })
  }
  let next = J.runs + J.modules.length
  for (const [k, list] of groups) {
    const data = fronts(
      { ox: 0, oz: 0, V: new Float32Array(), VN: new Int8Array(), VI: new Uint16Array(), F: new Float32Array() },
      list.map((s) => s.front),
      height
    )
    // Cut back the old projecting window trim and the matching climbing grips.
    for (const [i, { r, along, width }] of list.entries()) {
      if (!openings.has(r)) openings.set(r, [])
      openings.get(r).push({ left: along - width / 2, right: along + width / 2, top: data.V[i * 28 + 15] })
    }
    F.set(data.F, next * 60)
    for (let j = 6; j < data.V.length; j += 7) data.V[j] += next
    groups.set(k, data)
    next += list.length
  }
  return (chunks) => {
    const batches = chunks.map(([k]) => groups.get(k)).filter(Boolean)
    return {
      openings,
      count: batches.reduce((n, b) => n + b.VI.length / 6, 0),
      append(V, N, I, i) {
        for (const data of batches) {
          for (let j = 0; j < data.VI.length; j++) I[i * 6 + j] = i * 4 + data.VI[j]
          V.set(data.V, i * 28)
          N.set(data.VN, i * 16)
          i += data.VI.length / 6
        }
      }
    }
  }
}
