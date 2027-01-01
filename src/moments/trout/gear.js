import * as T from 'three'
import { pieces, plain, material } from './kit.js'

const V = T.Vector3,
  { cos, sin } = Math,
  CYL = (a, b, h, n = 12) => new T.CylinderGeometry(a, b, h, n)
export const ROD = 2.55 // metres from the hand to the tip
/** the rod that bends: a tube with new points in every picture, and the grip and reel, which stay stiff */
export function makeRod() {
  const N = 20,
    R = 6,
    group = new T.Group(),
    geo = new T.BufferGeometry(),
    pos = new T.BufferAttribute(new Float32Array((N + 1) * R * 3), 3),
    nor = new T.BufferAttribute(new Float32Array((N + 1) * R * 3), 3),
    col = new Float32Array((N + 1) * R * 3),
    idx = [],
    dark = new T.Color('#1d2a24'),
    wrap = new T.Color('#7a2a1c'),
    c = new T.Color()
  for (let i = 0; i <= N; i++)
    for (let j = 0; j < R; j++) {
      c.copy(i % 4 === 0 && i ? wrap : dark)
      col.set([c.r, c.g, c.b], (i * R + j) * 3)
      if (i < N) {
        const a = i * R + j,
          b = i * R + ((j + 1) % R)
        idx.push(a, b, a + R, b, b + R, a + R)
      }
    }
  geo.setAttribute('position', pos)
  geo.setAttribute('normal', nor)
  geo.setAttribute('color', new T.BufferAttribute(col, 3))
  geo.setIndex(idx)
  const blank = new T.Mesh(geo, material({ vertexColors: true, roughness: 0.3 }, 0.16, 'rod'))
  blank.frustumCulled = false
  blank.castShadow = true
  // the handle lies along -z, its middle where the hand is
  const p = pieces(),
    cork = '#a9805a',
    steel = '#8d9499',
    black = '#16181a'
  p.put(CYL(0.0135, 0.015, 0.3), cork, 0, 0, 0.13, Math.PI / 2)
  p.put(CYL(0.0115, 0.0135, 0.13), cork, 0, 0, -0.155, Math.PI / 2)
  p.put(CYL(0.0145, 0.0145, 0.1), black, 0, 0, -0.055, Math.PI / 2)
  p.put(CYL(0.0165, 0.016, 0.025), black, 0, 0, 0.29, Math.PI / 2)
  p.put(new T.BoxGeometry(0.011, 0.012, 0.085), steel, 0, -0.018, -0.045) // foot of the reel
  p.put(new T.BoxGeometry(0.01, 0.062, 0.018), steel, 0, -0.05, -0.045, 0.14)
  p.put(new T.SphereGeometry(0.0235, 14, 10), '#2b3134', 0, -0.092, -0.04)
  p.put(CYL(0.024, 0.0215, 0.022, 20), '#2b3134', 0, -0.092, -0.066, Math.PI / 2)
  const body = p.done(),
    s = pieces()
  // spool and bail turn round the axis of the rod, seen best while reeling
  s.put(CYL(0.0205, 0.0205, 0.026, 20), '#b9c38a', 0, 0, -0.03, Math.PI / 2)
  s.put(CYL(0.0245, 0.0245, 0.004, 20), steel, 0, 0, -0.045, Math.PI / 2)
  s.put(CYL(0.0245, 0.0245, 0.004, 20), steel, 0, 0, -0.016, Math.PI / 2)
  s.put(new T.TorusGeometry(0.03, 0.0016, 5, 18, Math.PI), steel, 0, 0, -0.03, 0.5)
  const spool = s.done()
  spool.position.set(0, -0.092, -0.06)
  const k = pieces()
  k.put(CYL(0.0045, 0.0045, 0.04), steel, -0.02, 0, 0, 0, 0, Math.PI / 2)
  k.put(new T.BoxGeometry(0.006, 0.06, 0.009), steel, -0.041, 0.027, 0)
  k.put(CYL(0.0085, 0.0085, 0.032), black, -0.06, 0.055, 0, 0, 0, Math.PI / 2)
  const crank = k.done()
  crank.position.set(-0.016, -0.092, -0.04)
  const grip = new T.Group()
  grip.add(body, spool, crank)
  group.add(blank, grip)
  const P = Array.from({ length: N + 1 }, () => new V()),
    d = new V(),
    u = new V(),
    w = new V(),
    Q = new T.Quaternion()
  return {
    group,
    grip,
    crank,
    spool,
    tip: P[N],
    points: P,
    /** hand: where it is held, dir: where the handle points, bend: how far the tip is pulled away, metres */
    shape(hand, dir, bend) {
      const step = ROD / N
      P[0].copy(hand)
      for (let i = 1; i <= N; i++) {
        const t = i / N
        // the thin end gives way first, the thick end only under a heavy fish
        d.copy(dir)
          .addScaledVector(bend, (2.6 * t ** 1.7 + 0.15 * t) / ROD)
          .normalize()
        P[i].copy(P[i - 1]).addScaledVector(d, step)
      }
      for (let i = 0; i <= N; i++) {
        d.copy(P[Math.min(N, i + 1)])
          .sub(P[Math.max(0, i - 1)])
          .normalize()
        u.set(0, 1, 0).cross(d).normalize()
        if (u.lengthSq() < 0.5) u.set(1, 0, 0)
        w.copy(d).cross(u)
        const r = (0.0056 * (1 - i / N) ** 0.9 + 0.0014) * (i % 4 === 0 && i ? 1.35 : 1)
        for (let j = 0; j < R; j++) {
          const a = (j / R) * Math.PI * 2,
            x = u.x * Math.cos(a) + w.x * Math.sin(a),
            y = u.y * Math.cos(a) + w.y * Math.sin(a),
            z = u.z * Math.cos(a) + w.z * Math.sin(a)
          pos.setXYZ(i * R + j, P[i].x + x * r, P[i].y + y * r, P[i].z + z * r)
          nor.setXYZ(i * R + j, x, y, z)
        }
      }
      pos.needsUpdate = nor.needsUpdate = true
      grip.position.copy(hand)
      w.copy(dir).negate()
      u.set(0, 1, 0).cross(w).normalize()
      d.copy(w).cross(u)
      grip.quaternion.copy(Q.setFromRotationMatrix(new T.Matrix4().makeBasis(u, d, w)))
    }
  }
}
/** the line: a band that always shows its width to the eye, a little wider far away so that it does not break into dots */
export function makeLine() {
  const N = 26,
    geo = new T.BufferGeometry(),
    pos = new T.BufferAttribute(new Float32Array((N + 1) * 6), 3),
    idx = []
  for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  geo.setAttribute('position', pos)
  const n = new Float32Array((N + 1) * 6)
  for (let i = 1; i < n.length; i += 3) n[i] = 1
  geo.setAttribute('normal', new T.BufferAttribute(n, 3))
  geo.setIndex(idx)
  const mesh = new T.Mesh(
    geo,
    material({ color: '#e8ecd6', transparent: true, opacity: 0.8, side: T.DoubleSide, roughness: 0.4 }, 0.5)
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  const p = new V(),
    q = new V(),
    t = new V(),
    e = new V()
  return {
    mesh,
    shape(a, b, sag, floor, eye, zoom = 1, hum = 0) {
      const at = (k, o) => {
        o.copy(a).lerp(b, k)
        o.y -= sag * 4 * k * (1 - k)
        if (o.y < floor && k < 1) o.y = floor + Math.min(0.02, floor - o.y)
        if (hum) o.y += Math.sin(k * 47) * Math.sin(k * Math.PI) * hum * (Math.random() - 0.5)
        return o
      }
      for (let i = 0; i <= N; i++) {
        const k = i / N
        at(k, p)
        at(Math.min(1, k + 0.02), q)
        t.copy(q)
          .sub(at(Math.max(0, k - 0.02), e))
          .normalize()
        e.copy(eye).sub(p)
        const d = e.length()
        t.cross(e.normalize())
          .normalize()
          .multiplyScalar((0.0006 + 0.00065 * d) * zoom)
        pos.setXYZ(i * 2, p.x + t.x, p.y + t.y, p.z + t.z)
        pos.setXYZ(i * 2 + 1, p.x - t.x, p.y - t.y, p.z - t.z)
      }
      pos.needsUpdate = true
    }
  }
}
/** a casting float with a tuft of fly behind it */
export function makeFloat() {
  const p = pieces()
  p.put(new T.SphereGeometry(0.03, 14, 8, 0, 7, 0, Math.PI / 2), '#e2481c')
  p.put(new T.SphereGeometry(0.03, 14, 8, 0, 7, Math.PI / 2, Math.PI / 2), '#eceadf')
  p.put(CYL(0.0035, 0.0045, 0.055, 6), '#e2481c', 0, 0.048, 0)
  return p.done()
}
export function makeBoot() {
  const p = pieces(),
    rubber = '#2d4534',
    shaft = new T.LatheGeometry(
      [
        [0.052, 0],
        [0.05, 0.06],
        [0.058, 0.14],
        [0.068, 0.22],
        [0.07, 0.225],
        [0.063, 0.222],
        [0.05, 0.13],
        [0, 0.1]
      ].map(([a, b]) => new T.Vector2(a, b)),
      18
    )
  p.put(shaft, rubber, 0, 0.07, 0, 0, 0, -0.1)
  const foot = new T.SphereGeometry(1, 18, 12)
  foot.scale(0.125, 0.05, 0.047)
  p.put(foot, rubber, 0.085, 0.052, 0)
  const heel = new T.SphereGeometry(1, 14, 10)
  heel.scale(0.058, 0.07, 0.05)
  p.put(heel, rubber, 0, 0.065, 0)
  const sole = new T.CylinderGeometry(1, 1, 1, 20)
  sole.scale(0.13, 0.016, 0.048)
  p.put(sole, '#8d7b56', 0.075, 0.014, 0)
  p.put(new T.BoxGeometry(0.055, 0.03, 0.084), '#8d7b56', -0.022, 0.006, 0)
  // weed that the river has hung over it
  for (let i = 0; i < 6; i++) {
    const a = 0.5 + i * 0.5,
      k = 0.06 + 0.012 * (i % 3),
      c = new T.CatmullRomCurve3([
        new V(-0.05 * cos(a) * 0.8 - 0.01, 0.2 - 0.02 * (i % 2), 0.05 * sin(a)),
        new V(-0.022, 0.302 + 0.004 * i, 0.0665),
        new V(-0.014 + 0.012 * i - 0.03, 0.27, 0.076),
        new V(0.012 * i - 0.05, 0.22 - k, 0.064),
        new V(0.014 * i - 0.048, 0.16 - k, 0.066)
      ])
    p.put(new T.TubeGeometry(c, 14, 0.0022, 4), i % 2 ? '#4b5620' : '#39431b')
  }
  return p.done(material({ vertexColors: true, roughness: 0.34 }, 0.2))
}
export function makeBell() {
  const p = pieces()
  p.put(new T.SphereGeometry(0.034, 24, 10, 0, 7, 0, Math.PI / 2), '#b9bcb8', 0, 0.012, 0)
  p.put(CYL(0.0345, 0.0345, 0.005, 24), '#8f9391', 0, 0.011, 0)
  p.put(CYL(0.026, 0.02, 0.014, 16), '#2e3031', 0, 0.003, 0)
  p.put(new T.SphereGeometry(0.006, 10, 8), '#8f6b3c', 0, 0.047, 0)
  p.put(new T.BoxGeometry(0.03, 0.005, 0.01), '#8f9391', 0.043, 0.006, 0)
  p.put(new T.TorusGeometry(0.012, 0.003, 6, 14), '#70604a', 0, -0.016, 0)
  p.put(new T.SphereGeometry(0.012, 8, 6), '#7b5a34', -0.02, 0.028, 0.014) // rust
  return p.done(material({ vertexColors: true, roughness: 0.25, metalness: 0.55 }, 0.25))
}
/** tackle box, bucket and a folding stool, all in one mesh; y = 0 is the grass */
export function makeCamp() {
  const p = pieces(),
    box = '#3f5d4a',
    tin = '#8b9291'
  // box, its lid open, with trays and a few flies
  p.put(new T.BoxGeometry(0.4, 0.15, 0.22), box, 0, 0.075, 0)
  p.put(new T.BoxGeometry(0.37, 0.012, 0.19), '#1b211d', 0, 0.147, 0)
  p.put(new T.BoxGeometry(0.4, 0.2, 0.026), box, 0, 0.235, -0.15, -0.35)
  p.put(new T.BoxGeometry(0.36, 0.035, 0.085), '#c9c2a8', 0, 0.185, 0.015)
  for (let i = 1; i < 7; i++) p.put(new T.BoxGeometry(0.003, 0.032, 0.083), '#8f8871', -0.18 + i * 0.0515, 0.19, 0.015)
  for (let i = 0; i < 14; i++)
    p.put(
      new T.ConeGeometry(0.006, 0.02, 6),
      ['#c8452a', '#d9b23c', '#33513a', '#e7e0cb', '#24324f'][i % 5],
      -0.155 + (i % 7) * 0.0515,
      0.207,
      0.0 + (i > 6 ? 0.032 : 0),
      1.3,
      i
    )
  for (const x of [-0.11, 0.11]) p.put(new T.BoxGeometry(0.03, 0.035, 0.012), tin, x, 0.125, 0.113)
  // bucket
  const wall = new T.LatheGeometry(
    [
      [0, 0.006],
      [0.1, 0.006],
      [0.1, 0],
      [0.106, 0],
      [0.138, 0.27],
      [0.145, 0.276],
      [0.138, 0.282],
      [0.131, 0.272],
      [0.101, 0.012]
    ].map(([a, b]) => new T.Vector2(a, b)),
    26
  )
  p.put(wall, tin, 0.52, 0, 0.1)
  p.put(CYL(0.122, 0.11, 0.004, 24), '#232c2b', 0.52, 0.17, 0.1) // water in it
  p.put(new T.TorusGeometry(0.139, 0.0028, 5, 26, Math.PI), '#6f7675', 0.52, 0.262, 0.1, Math.PI / 2 - 0.25, 0.4)
  // forked stick that carries the waiting rod
  p.put(CYL(0.009, 0.011, 0.52, 7), '#5a4630', -0.52, 0.24, -0.3, 0.05)
  for (const k of [-1, 1])
    p.put(CYL(0.006, 0.008, 0.12, 6), '#5a4630', -0.52 + k * 0.03, 0.54, -0.285, 0.05, 0, -k * 0.5)
  const m = p.done(plain)
  return m
}
