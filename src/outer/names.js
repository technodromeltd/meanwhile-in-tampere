// The name of the street, the district and the water outside the centre (HUD of main.js).
export class Names {
  name = 'names'
  constructor(O) {
    this.O = O
    O.names = this
    O.W.place = (S) => this.place(S)
  }
  add(t) {
    const L = t.life,
      r = []
    for (const l of [L.roads, L.walk]) for (const q of l || []) if (q.n && !/alikulku/.test(q.n)) r.push(q)
    t.names = r
  }
  hide(t) {
    t.names = null
  }
  // the nearest named street within b metres of p: [name, distance]
  street(p, b, n) {
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        const t = this.O.at(p.x + i * 34, p.z + j * 34)
        if (!t?.names || (i && t === this.O.at(p.x, p.z + j * 34)) || (j && t === this.O.at(p.x + i * 34, p.z)))
          continue
        for (const r of t.names) {
          const q = r.p
          for (let k = 0; k + 3 < q.length; k += 2) {
            const dx = q[k + 2] - q[k],
              dz = q[k + 3] - q[k + 1],
              s = Math.max(0, Math.min(1, ((p.x - q[k]) * dx + (p.z - q[k + 1]) * dz) / (dx * dx + dz * dz || 1))),
              d = Math.hypot(p.x - q[k] - dx * s, p.z - q[k + 1] - dz * s)
            if (d < b) {
              b = d
              n = r.n
            }
          }
        }
      }
    return n
  }
  // what the sign in the corner says when no street is near, and the district for the line under it
  place(S) {
    const p = S.p,
      O = this.O
    if (O.W.core(p.x, p.z)) return null
    const of = (x, z) => {
        const t = O.at(x, z)
        return t ? t.life?.area || t.meta?.area || '' : ''
      },
      wet = (n) => /(järvi|selkä|lampi|joki|lahti|loppi)$/.test(n),
      a = of(p.x, p.z),
      m = O.at(p.x, p.z)?.meta || {}
    let land = a
    if (wet(a))
      for (const [i, j] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
      ]) {
        const b = of(p.x + i * 200, p.z + j * 200)
        if (b && !wet(b)) {
          land = b
          break
        }
      } // the tile is called after its lake, one stands on the shore
    return { area: land, lake: m.lake || (wet(a) ? a : p.z < -1400 && p.x > -9000 ? 'Näsijärvi' : 'Pyhäjärvi') }
  }
}
