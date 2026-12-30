// Lamps that the finished squares lack: masts in the gaps of lit streets (tools/night/lampfill.py: spacing, side and distance from the kerb as the masts of the same street have them), and which streets
// still burn sodium. One small file for the whole area. The rows go to the furniture of a square before things.js reads it: post, light, shadow and collision then come by themselves.
const B = import.meta.env.BASE_URL + 'photo/g5/'
export const SOD = { names: new Set(), on: false } // names of streets with sodium lamps
let all = null
export const lampRows = () =>
  (all ||= Promise.all([
    fetch(B + 'lamps.bin').then((r) => (r.ok ? r.arrayBuffer() : null)),
    fetch(B + 'sodium.json').then((r) => (r.ok ? r.json() : []))
  ])
    .then(([b, s]) => {
      SOD.names = new Set(s)
      SOD.on = s.length > 0
      const M = new Map()
      if (!b || new DataView(b).getUint32(0) !== 0x4c4d5031) return M // 'LMP1', u16 squares, u32 lamps; each: i16 ti, tj, u16 n, n x u16 x*128, z*128, turn
      const D = new DataView(b)
      for (let i = 0, o = 10, n = D.getUint16(4, true); i < n; i++) {
        const k = D.getInt16(o, true) + ',' + D.getInt16(o + 2, true),
          m = D.getUint16(o + 4, true)
        M.set(k, [o + 6, m])
        o += 6 + m * 6
      }
      M.D = D
      return M
    })
    .catch((e) => {
      console.warn('lamps', e.message)
      return new Map()
    }))
export class LampFill {
  name = 'lampfill'
  constructor() {
    lampRows()
  }
  async add(t) {
    const M = await lampRows(),
      e = M.get(t.k)
    if (!e || t.dead || !t.life) return
    const D = M.D,
      L = []
    for (let i = 0, o = e[0]; i < e[1]; i++, o += 6)
      L.push([
        t.x0 + D.getUint16(o, true) / 128,
        t.z0 + D.getUint16(o + 2, true) / 128,
        (D.getUint16(o + 4, true) / 65536) * Math.PI * 2
      ])
    const P = (t.life.props ||= {})
    P.lamp_street = [...(P.lamp_street || []), ...L]
  }
}
// the street a mast stands at
export function streetOf(t, x, z) {
  let b = 400,
    n = ''
  for (const r of t.life?.roads || []) {
    if (!r.n) continue
    const p = r.p
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i],
        dz = p[i + 3] - p[i + 1],
        l = dx * dx + dz * dz || 1,
        k = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / l)),
        d = (x - p[i] - dx * k) ** 2 + (z - p[i + 1] - dz * k) ** 2
      if (d < b) {
        b = d
        n = r.n
      }
    }
  }
  return n
}
