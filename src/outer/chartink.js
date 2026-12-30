// How the map looks: colours, widths and the drawing of one sheet from the outlines of its cell. Used by the worker (chart.work.js), by the page where a worker cannot draw, and (INK) by tools/acquire/outer/map_sheets.py
export const AREA = { x0: -12096, z0: -5216, x1: 9152, z1: 8608, w: 21248, h: 13824 }
export const CELL = 1024,
  PX = 1024,
  U = 4 // outlines count in steps of .25 m
export const INK = {
  ground: '#2b3533',
  water: '#25506a',
  shore: '#4b86a3',
  stream: '#2f6482',
  house: '#7d8782',
  house2: '#a9b3ad',
  area: {
    1: '#454a33',
    2: '#3b4a37',
    3: '#33503b',
    4: '#2a4634',
    5: '#2f4744',
    6: '#3e6249',
    7: '#343e3c',
    8: '#575546',
    9: '#34504a',
    10: '#3b4543',
    11: '#4a5350',
    12: '#4d5553'
  },
  casing: '#1b2322',
  // class: [colour, width in metres, least width in pixels, from which metres a pixel on it is drawn]
  line: {
    14: ['#2f6482', 2.4, 0.8, 4],
    16: ['#8b8f86', 2, 0.8, 2],
    20: ['#8d9a83', 1.5, 0.75, 2],
    21: ['#a3ab92', 2.6, 0.9, 2],
    22: ['#b9a58a', 2.4, 1, 1.2],
    23: ['#7f8069', 2.6, 0.9, 4],
    24: ['#87908b', 3.6, 0.9, 4],
    25: ['#9a8580', 2.2, 1, 8],
    26: ['#b9bfb9', 6, 1.2, 8],
    27: ['#c9cbbf', 7.6, 1.6, 16],
    28: ['#e0dccb', 9.5, 2.1, 16],
    29: ['#d9c48a', 6.5, 1.5, 16],
    30: ['#e8cd84', 11, 2.4, 16],
    31: ['#8a8262', 9, 1.8, 16],
    32: ['#e0453f', 2.4, 1.3, 8]
  }
}
const gunzip = async (r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
const outline = (b) => {
  // -> [[class, areas?, Path2D]]
  const D = new DataView(b),
    out = []
  let o = 6
  for (let k = D.getUint16(4, true); k--;) {
    const cls = D.getUint8(o),
      area = D.getUint8(o + 1),
      P = D.getUint32(o + 2, true),
      N = D.getUint32(o + 6, true),
      path = new Path2D()
    o += 10
    const n = o,
      X = o + P * 2,
      Z = X + N * 2
    o = Z + N * 2
    let x = 0,
      z = 0,
      q = 0
    for (let i = 0; i < P; i++) {
      for (let e = D.getUint16(n + i * 2, true), j = 0; j < e; j++, q++) {
        x += D.getInt16(X + q * 2, true)
        z += D.getInt16(Z + q * 2, true)
        j ? path.lineTo(x, z) : path.moveTo(x, z)
      }
      if (area) path.closePath()
    }
    out.push([cls, area, path])
  }
  return out
}
// the cell i, j from its file
export const fetchCell = (base, i, j) =>
  fetch(`${base}v/${i}_${j}.bin`)
    .then((r) => {
      if (!r.ok) throw Error('cell ' + i + ' ' + j + ' ' + r.status)
      return gunzip(r)
    })
    .then((b) => ({ i, j, L: outline(b) }))
// keeps the last n cells
export const cells = (base, n = 16) => {
  const M = new Map()
  return (i, j) => {
    const k = i + ',' + j
    let p = M.get(k)
    if (p) M.delete(k)
    else {
      p = fetchCell(base, i, j)
      p.catch(() => M.delete(k))
    }
    M.set(k, p)
    if (M.size > n) M.delete(M.keys().next().value)
    return p
  }
}
// the outlines of cell c; x, z the sheet's corner in metres from the corner of the area, m metres a pixel
export function ink(g, c, shade, x, z, m) {
  const s = 1 / (m * U),
    T = () => g.setTransform(s, 0, 0, s, (c.i * CELL - x) / m, (c.j * CELL - z) / m),
    G = INK,
    px = m * U // px: one pixel in steps
  g.fillStyle = G.ground
  g.fillRect(0, 0, PX, PX)
  T()
  g.lineJoin = 'round'
  g.lineCap = 'round'
  for (const [k, a, p] of c.L)
    if (a && G.area[k]) {
      g.fillStyle = G.area[k]
      g.fill(p)
    }
  if (shade) {
    g.save()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'soft-light'
    g.imageSmoothingQuality = 'high'
    const q = shade.width / AREA.w
    g.drawImage(shade, x * q, z * q, m * PX * q, m * PX * q, 0, 0, PX, PX)
    g.restore()
  }
  for (const [k, a, p] of c.L)
    if (k === 13) {
      g.fillStyle = G.water
      g.fill(p)
    } else if (k === 15) {
      g.strokeStyle = G.shore
      g.lineWidth = Math.max(1.2 * px, 1.2 * U)
      g.stroke(p)
    }
  const W = (q) => Math.max(q[1] * U, q[2] * px),
    ln = (lo, hi, on) => {
      if (on)
        for (const [k, , p] of c.L) {
          const q = G.line[k]
          if (!q || k < lo || k > hi || k === 31 || m > q[3]) continue
          g.strokeStyle = G.casing
          g.lineWidth = W(q) + 1.7 * px
          g.stroke(p)
        }
      for (const [k, , p] of c.L) {
        const q = G.line[k]
        if (!q || k < lo || k > hi || m > q[3]) continue
        g.strokeStyle = q[0]
        g.lineWidth = W(q)
        if (k === 20 || k === 23) {
          g.lineCap = 'butt'
          g.setLineDash([Math.max(4 * U, 4.5 * px), Math.max(2 * U, 2.4 * px)])
        } else if (k === 31) g.setLineDash([Math.max(12 * U, 7 * px), Math.max(8 * U, 5 * px)])
        g.stroke(p)
        g.setLineDash([])
        g.lineCap = 'round'
      }
    }
  ln(14, 24, false)
  for (const [k, a, p] of c.L)
    if (a && k >= 40) {
      g.fillStyle = k === 41 ? G.house2 : G.house
      g.fill(p)
      if (m <= 0.5) {
        g.strokeStyle = '#1f2827'
        g.lineWidth = 0.8 * px
        g.stroke(p)
      }
    }
  ln(25, 25, false)
  ln(26, 27, true)
  ln(28, 31, true)
  ln(32, 32, false)
}
