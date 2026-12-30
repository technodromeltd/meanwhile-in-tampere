// functions of the part 'people' that run in the workers of the outer world: await O.work('people.<name>', ...args). No imports from three.js or the page here.
// floor area of the houses of a tile in square metres (section HOUS): how many people live and work there
export function floors(buf) {
  const d = new DataView(buf),
    u = (o) => d.getUint16(o, true)
  if (d.getUint32(0, true) !== 0x31305348) return 0
  const n = u(8),
    no = u(10),
    nv = d.getUint32(12, true)
  let v = 24 + n * 48 + no * 8,
    t = v + nv * 6,
    sum = 0
  for (let h = 0; h < n; h++) {
    const o = 24 + h * 48,
      a = u(o + 4),
      m = u(o + 6),
      f = d.getUint8(o + 16),
      X = (i) => d.getInt16(v + i * 6, true) / 100,
      Z = (i) => d.getInt16(v + i * 6 + 2, true) / 100
    let s = 0
    for (let k = 0; k < m; k++, t += 6) {
      const i = u(t),
        j = u(t + 2),
        l = u(t + 4)
      s += Math.abs((X(j) - X(i)) * (Z(l) - Z(i)) - (X(l) - X(i)) * (Z(j) - Z(i))) / 2
    }
    if (s > 45) sum += s * f
    v += a * 6
  }
  return sum
}
