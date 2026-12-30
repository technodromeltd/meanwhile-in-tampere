import { ARRIVE } from './arrive.js'
import { write } from './store.js'
// More sights of Tampere. Positions from OpenStreetMap, facts from the articles of the Finnish Wikipedia and the museums. The first 19 are in meta.json.
// name: [x, z, one line, how near counts as found]
export const MORE = [
  ['Eränkävijä', 37, 52.2, 'The Hunter, one of four bronze figures by Wäinö Aaltonen', 13],
  ['Kauppias', 78.1, 45.9, 'The Merchant, bronze figure by Wäinö Aaltonen', 13],
  ['Veronkantaja', 82.2, 74, 'The Tax Collector, bronze figure by Wäinö Aaltonen', 13],
  ['Suomen neito', 40.9, 80.3, 'The Maiden of Finland, bronze figure by Wäinö Aaltonen', 13],
  ['Aleksis Kivi', -53, -31.5, 'Poet and Muse, monument to the national writer by Wäinö Aaltonen', 18],
  ['Tampereen Teatteri', -2.7, 31.8, 'Theatre house by the bridge, opened in 1913', 32],
  ['Raatihuone', -163.1, 55.4, 'City hall of 1890 in the style of the Renaissance', 32],
  ['Frenckellin piippu', 1.1, -97.3, 'On the site of the first paper mill in Finland, founded in 1783', 32],
  ['Vapaudenpatsas', -555.1, 117.5, 'Liberty statue of 1921 by Viktor Jansson, father of Tove Jansson', 26],
  ['Minna Canth', -592.6, -59, 'Writer and playwright, born in Tampere in 1844', 18],
  ['Plevna', -222.1, -279.1, 'Weaving hall where the first electric lamps of the Nordic countries were lit, 1882', 42],
  ['Finlaysonin portti', -192.4, -254.3, 'Gate to the old factory area', 18],
  ['Werstas', -169.9, -333.3, 'Labour museum with the largest steam engine used in Finland', 34],
  ['Finlaysonin palatsi', -315.5, -483.8, 'Home of the factory owner Alexander von Nottbeck, 1899', 40],
  ['Tallipiha', -423.6, -541.9, 'Stable yard of the Nottbeck family, 19th century', 40],
  ['Näsilinna', -524.5, -626.6, 'Palace of Peter von Nottbeck, 1898, now the museum Milavida', 45],
  ['Tampella', -60, -560, 'Linen mill and engineering works, one company from 1861', 40],
  ['Särkänniemi', -905, -800, 'Amusement park by the lake, opened in 1975', 70],
  ['Sara Hildén', -1156.7, -741.6, 'Museum of modern art, opened in 1979', 45],
  ['Amurin museokortteli', -1007, -75, 'Homes of workers from 1882 to 1973', 45],
  ['Pyynikin kesäteatteri', -1281.1, 800.5, 'Outdoor theatre, its seats have turned round since 1959', 45],
  ['Laukonsilta', -100.1, 545.9, 'Footbridge of 150 m, opened in 2010', 45],
  ['Koskikeskus', 253.9, 296.1, 'Shopping centre beside the rapids, opened in 1988', 60],
  ['Ratina', 267.9, 617.4, 'Shopping centre, opened in 2018', 60],
  ['Tullikamari', 753.7, 14.5, 'Old customs house, now a house of culture', 45],
  ['Tammelantori', 860, -310, 'Market square of Tammela, in use since 1900', 50],
  ['Tampere-talo', 1057.9, 293.5, 'Largest concert and congress centre in the Nordic countries, 1990', 70],
  ['Muumimuseo', 1086.6, 270.3, 'Moomin museum with the originals of Tove Jansson', 26],
  ['Sorsapuisto', 1095.6, 142.6, 'Park with a duck pond, laid out in the 1930s', 60],
  ['Viinikan kirkko', 1220.5, 1336.6, 'Church by Yrjö Waskinen, 1932', 45]
]
const FAR = { Keskustori: 60, Laukontori: 60 } // drawing, list and travel: outer/map.js
// the height of a tram track once more (as in tramway.js), when bridge decks came after it was measured: without this the trams dive under the west end of Hämeensilta
const refit = (w, W) => {
  const { X, Z, i0, i1, n } = w,
    Y = new Float32Array(n)
  let y = W.height(X[i0], Z[i0]),
    gap = 0
  for (let i = i0; i <= i1; i++) {
    const h = W.ground(X[i], Z[i], y)
    if (Math.abs(h - y) > 1.2 && gap < 7) gap++
    else {
      y = h
      gap = 0
    }
    Y[i] = y
  }
  for (let i = i0 - 1; i >= 0; i--) Y[i] = w.Y[i]
  for (let i = i1 + 1; i < n; i++) Y[i] = w.Y[i]
  for (let k = 14; k > 0; k--) {
    let p = Y[0]
    for (let i = 1; i < n - 1; i++) {
      const c = Y[i]
      Y[i] = c + (p + Y[i + 1] - 2 * c) * 0.25
      p = c
    }
  }
  w.Y.set(Y)
}
export class Sights {
  // o: S, M (meta.json), found (names), toast, bell(), redraw() the big map
  constructor(o) {
    Object.assign(this, o)
    const M = this.M
    this.n0 = M.sights.length
    for (const [n, x, z, t, r] of MORE) if (!M.sights.some((s) => s[0] === n)) M.sights.push([n, x, z, t, r])
    this.q = []
    this.t = 0
    this.arrive = ARRIVE
    const W = this.W,
      add = W.addDeck
    this.dn = 0
    W.addDeck = (p) => {
      this.dn++
      add(p)
    }
  }

  mini(g, MS) {
    const S = this.S
    g.fillStyle = '#d8342f'
    this.M.sights.forEach((s, i) => {
      const x = (s[1] - S.p.x) * MS,
        y = (s[2] - S.p.z) * MS
      if (Math.abs(x) > 130 || Math.abs(y) > 130) return
      g.beginPath()
      g.arc(x, y, i < this.n0 ? 3.4 : s[4] < 20 ? 1.8 : 2.6, 0, 7)
      g.fill()
    })
  }
  // five times a second: what is found, one after the other so that every line can be read
  look(dt) {
    const S = this.S
    this.t -= dt
    if ((this.gt = (this.gt || 0) - dt) < 0) {
      this.gt = 3
      if (this.dn !== this.dn0) {
        this.dn0 = this.dn
        for (const w of new Set(this.ways?.() || [])) if (w?.Y) refit(w, this.W)
      }
      for (const c of this.still?.() || [])
        if (!c.terr && Math.abs(c.x - S.p.x) < 160 && Math.abs(c.z - S.p.z) < 160) {
          const y = this.W.ground(c.x, c.z) + (c.dy || 0)
          if (Math.abs(y - c.y) > 0.04) c.y = y
        }
    }
    /* the pavement of Hämeensilta comes after the people who stand on it */ if (S.mode !== 'fly')
      for (const s of this.M.sights) {
        const [n, x, z, , r] = s
        if (this.found.has(n)) continue
        const a = ARRIVE[n]
        if (
          Math.hypot(x - S.p.x, z - S.p.z) < (r || FAR[n] || 60) ||
          (a && Math.hypot(a[0] - S.p.x, a[1] - S.p.z) < 12)
        ) {
          this.q.push(s)
          this.found.add(n)
          write('tre-found', JSON.stringify([...this.found]))
        }
      }
    if (this.q.length && this.t <= 0 && !(S.told > performance.now()) && S.mode !== 'park') {
      this.q.sort((a, b) => Math.hypot(a[1] - S.p.x, a[2] - S.p.z) - Math.hypot(b[1] - S.p.x, b[2] - S.p.z))
      const s = this.q.shift()
      if (this.quiet?.(s[0]) || Math.hypot(s[1] - S.p.x, s[2] - S.p.z) > 160) return
      this.toast(s[0], s[3], 6500)
      this.bell()
      this.t = this.q.length ? 4.2 : 6
    }
  }
}
