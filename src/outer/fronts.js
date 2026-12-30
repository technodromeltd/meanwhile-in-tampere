// Shop windows in the walls of outer houses: every front is one more quad of the facade mesh, a hand's breadth before the wall, with a row of the facade table that draws a shop
// (front_ in facades3d.js: glass, door, a room with shelves or tables behind it). And houses that something else replaces are taken out of the file (open roofs of petrol stations).
const lin = (c) => {
  c /= 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
const cat = (a, b) => {
  const o = new a.constructor(a.length + b.length)
  o.set(a)
  o.set(b, a.length)
  return o
}
// L: [ax, az, bx, bz, height, bays, bays to a shop, seed, trade, trade 2, [r, g, b], large]; g(x, z) height of the ground
export function fronts(r, L, g) {
  const V = [],
    N = [],
    I = [],
    F = [],
    n0 = r.V.length / 7,
    r0 = r.F.length / 60
  for (const [ax, az, bx, bz, H, nb, per, sd, k1, k2, rgb, big] of L) {
    const l = Math.hypot(bx - ax, bz - az)
    if (l < 1.5) continue
    const tx = (bx - ax) / l,
      tz = (bz - az) / l,
      nx = -tz,
      nz = tx,
      e = big ? 0.2 : 0.09,
      y = Math.min(g(ax + nx * 1.2, az + nz * 1.2), g(bx + nx * 1.2, bz + nz * 1.2)),
      top = Math.max(g((ax + bx) / 2 + nx * 1.2, (az + bz) / 2 + nz * 1.2), y + 0.02),
      gb = top - y,
      E = gb + H,
      run = r0 + F.length / 60,
      o = n0 + V.length / 7
    for (const [x, z, h, s] of [
      [ax, az, -0.3, 0],
      [bx, bz, -0.3, l],
      [bx, bz, E, l],
      [ax, az, E, 0]
    ])
      V.push(x + nx * e - r.ox, y + h, z + nz * e - r.oz, 0, s, E, run)
    for (let i = 0; i < 4; i++) N.push(Math.round(nx * 127), 0, Math.round(nz * 127), 0)
    I.push(o, o + 1, o + 2, o, o + 2, o + 3)
    F.push(
      l,
      y,
      E,
      E,
      0,
      3,
      0.1,
      0,
      0,
      0,
      k2,
      k1,
      -1,
      0,
      1,
      0,
      -1,
      0,
      1,
      0,
      -1,
      0,
      1,
      0,
      ...rgb.map(lin),
      sd,
      0,
      0,
      -1,
      3,
      -1,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      gb,
      nb,
      per,
      Math.min(0.99, sd),
      70,
      4,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0
    )
  }
  if (!I.length) return r
  r.V = cat(r.V, V)
  r.VN = cat(r.VN, N)
  r.F = cat(r.F, F)
  const A = new Uint32Array(r.VI.length + I.length)
  A.set(r.VI)
  A.set(I, r.VI.length)
  r.VI = r.V.length / 7 < 65536 ? new Uint16Array(A) : A
  return r
}
// the same file without the houses with these numbers (section HOUS)
export function without(buf, ids) {
  const S = new Set(ids),
    d = new DataView(buf),
    nh = d.getUint16(8, true),
    no = d.getUint16(10, true),
    nv = d.getUint32(12, true),
    nt = d.getUint32(16, true),
    a = [],
    P = [24, 24 + nh * 48, 24 + nh * 48 + no * 8, 24 + nh * 48 + no * 8 + nv * 6]
  let o = P[1],
    v = P[2],
    t = P[3],
    c = [0, 0, 0, 0]
  const part = [[], [], [], []]
  for (let i = 0; i < nh; i++) {
    const h = 24 + i * 48,
      n = [48, d.getUint8(h + 8) * 8, d.getUint16(h + 4, true) * 6, d.getUint16(h + 6, true) * 6]
    if (!S.has(d.getUint32(h, true))) {
      ;[h, o, v, t].forEach((q, k) => part[k].push([q, n[k]]))
      c = c.map((q, k) => q + n[k])
    }
    o += n[1]
    v += n[2]
    t += n[3]
  }
  if (c[0] === nh * 48) return buf
  const R = new Uint8Array(24 + c[0] + c[1] + c[2] + c[3]),
    B = new Uint8Array(buf)
  R.set(B.subarray(0, 24))
  let q = 24
  for (const l of part)
    for (const [s, n] of l) {
      R.set(B.subarray(s, s + n), q)
      q += n
    }
  const D = new DataView(R.buffer)
  D.setUint16(8, c[0] / 48, true)
  D.setUint16(10, c[1] / 8, true)
  D.setUint32(12, c[2] / 6, true)
  D.setUint32(16, c[3] / 6, true)
  return R.buffer
}
