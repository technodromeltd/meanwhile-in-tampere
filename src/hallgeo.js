// The Tampere market hall (Kauppahalli, 1901) as plain numbers: no three.js here, because the same code also gives Blender the walls for the light
// (tools/hall/dump.mjs, bake.py). Local metres: x to the east, y up, z from Hämeenkatu (0) to Hallituskatu (LEN). Measured from photographs of the hall and the city map.
export const BAY = 2.175,
  NB = 26,
  LEN = BAY * NB,
  FX = 2.35,
  AW = 13.9 // width of a stall, stalls a side, half the aisle between the posts, half the hall
export const LX = 3.75,
  LB = 9.55,
  LT = 10.95,
  RIDGE = 12.1 // the glazed lantern on the roof
export const LM = 4096,
  LMH = 2048 // size of the light map
const MINT = [0.315, 0.405, 0.415],
  TEAL = [0.03, 0.056, 0.074],
  GREEN = [0.03, 0.046, 0.046],
  BROWN = [0.06, 0.036, 0.026],
  IRON = [0.054, 0.052, 0.054],
  WHITE = [0.66, 0.65, 0.62],
  AQUA = [0.42, 0.51, 0.51],
  CREAM = [0.7, 0.62, 0.46],
  STEEL = [0.42, 0.42, 0.43],
  SHUT = [0.2, 0.245, 0.275],
  WOOD = [0.34, 0.17, 0.075],
  OAK = [0.5, 0.3, 0.145],
  DARK = [0.03, 0.03, 0.032]
// how the surface is drawn (hall.js): 0 paint, 1 grooved boards, 2 roller shutter, 3 ceiling boards, 4 metal, 5 varnished wood, 6 plaster, 7 basket, 8 round things lit from what they lie on, 9 floor tiles, 10 plain cloth
export const K = {
  PAINT: 0,
  GROOVE: 1,
  SHUTTER: 2,
  BOARD: 3,
  METAL: 4,
  WOOD: 5,
  PLASTER: 6,
  BASKET: 7,
  ROUND: 8,
  TILE: 9,
  CLOTH: 10,
  GLOSS: 11
}
const CARDS = { musta: 3, meat: 6, fish: 6, cheese: 6, veg: 12, bread: 6, choc: 4 }
const rng = (s) => () => {
  s = (s * 1664525 + 1013904223) >>> 0
  return s / 4294967296
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len = (a) => Math.hypot(...a),
  norm = (a) => {
    const l = len(a) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  }
export const roofY = (x) => {
  const a = Math.abs(x)
  return a < LX ? RIDGE - (a / LX) * (RIDGE - LT) : LB + 0.12 - ((a - LX) / (AW - LX)) * 3.55
}
export const chordY = (x) => 9.38 - 0.0215 * x * x

class Mesh {
  constructor() {
    this.p = []
    this.n = []
    this.t = []
    this.q = []
    this.c = []
    this.i = []
    this.nv = 0
  }
}
// in pieces: `rest` is waited for between the parts of the room
export const build = async (AT, rest, opt) => {
  const g = steps(AT, opt)
  let q
  while (!(q = g.next()).done) await rest()
  return q.value
}
function* steps(AT, opt = {}) {
  const M = { paint: new Mesh(), photo: new Mesh(), glass: new Mesh(), glow: new Mesh() },
    rects = [],
    walls = [],
    spots = [],
    lights = [],
    folk = [],
    R = rng(1901)
  // a rectangle of the light map; texels a metre
  const patch = (w, h, d) => {
    const r = {
      w: Math.max(2, Math.min(1400, Math.round(w * d) + 1)),
      h: Math.max(2, Math.min(1400, Math.round(h * d) + 1))
    }
    rects.push(r)
    return r
  }
  // corner o, edges u and v (seen from outside: u to the right, v up)
  const quad = (m, o, u, v, c, k = 0, { d = 26, uv = null, ref = null, n = null, part = null } = {}) => {
    const g = M[m],
      N = n || norm(cross(u, v)),
      lu = len(u),
      lv = len(v),
      r = ref ? null : part ? part.r : m === 'glass' || m === 'glow' ? null : patch(lu, lv, d),
      a = g.nv,
      P = [o, add(o, u), add(add(o, u), v), add(o, v)],
      off = uv ? null : [((o[0] + o[2]) * 1.37) % 7, (o[1] * 1.13 + o[0]) % 5]
    const T = uv
      ? [
          [uv[0], uv[3]],
          [uv[2], uv[3]],
          [uv[2], uv[1]],
          [uv[0], uv[1]]
        ]
      : [
          [off[0], off[1]],
          [off[0] + lu, off[1]],
          [off[0] + lu, off[1] + lv],
          [off[0], off[1] + lv]
        ]
    for (let i = 0; i < 4; i++) {
      g.p.push(...P[i])
      g.n.push(...N)
      g.t.push(...T[i])
      g.q.push(
        ref
          ? { r: ref, s: 0.5, t: 0.5 }
          : part
            ? { r, s: (P[i][0] - part.x) / part.w, t: (P[i][1] - part.y) / part.h }
            : { r, s: i === 1 || i === 2 ? 1 : 0, t: i > 1 ? 1 : 0 }
      )
      g.c.push(c[0], c[1], c[2], k)
    }
    g.i.push(a, a + 1, a + 2, a, a + 2, a + 3)
    g.nv += 4
    return r
  }
  // skip: faces nobody sees, of x X y Y z Z (small letter: the lower side)
  const box = (x0, y0, z0, x1, y1, z1, c, k = 0, skip = '', o = {}) => {
    if (x0 > x1) {
      const t = x0
      x0 = x1
      x1 = t
    }
    if (z0 > z1) {
      const t = z0
      z0 = z1
      z1 = t
    }
    const X = x1 - x0,
      Y = y1 - y0,
      Z = z1 - z0,
      h = (f) => !skip.includes(f)
    let r = null
    if (h('x')) r = quad('paint', [x0, y0, z0], [0, 0, Z], [0, Y, 0], c, k, o)
    if (h('X')) r = quad('paint', [x1, y0, z1], [0, 0, -Z], [0, Y, 0], c, k, o) || r
    if (h('z')) quad('paint', [x1, y0, z0], [-X, 0, 0], [0, Y, 0], c, k, o)
    if (h('Z')) quad('paint', [x0, y0, z1], [X, 0, 0], [0, Y, 0], c, k, o)
    if (h('Y')) r = quad('paint', [x0, y1, z1], [X, 0, 0], [0, 0, -Z], c, k, o) || r
    if (h('y')) quad('paint', [x0, y0, z0], [X, 0, 0], [0, 0, Z], c, k, o)
    return r
  }
  // a bar between two points, w wide and t thick
  const bar = (a, b, w, t, c, k = 0, up = [0, 0, 1], o = { d: 7 }) => {
    const D = sub(b, a),
      e = norm(D),
      s = norm(cross(e, up)),
      q = norm(cross(s, e)),
      S = (i, j) => add(add(a, s, (i * w) / 2), q, (j * t) / 2),
      f = (i0, j0, i1, j1) => quad('paint', S(i0, j0), D, sub(S(i1, j1), S(i0, j0)), c, k, o)
    f(1, -1, 1, 1)
    f(-1, 1, -1, -1)
    f(-1, -1, 1, -1)
    f(1, 1, -1, 1)
  }
  // round things; ref: the light of the place they lie on. axis: up
  const ball = (
    x,
    y,
    z,
    rx,
    ry,
    rz,
    c,
    ref,
    { nu = 8, nv = 5, a = 0, k = K.ROUND, low = -0.35, m = 'paint', bump = 0 } = {}
  ) => {
    const g = M[m],
      b = g.nv,
      C = Math.cos(a),
      S = Math.sin(a)
    for (let j = 0; j <= nv; j++) {
      const t = Math.PI / 2 - (j / nv) * (Math.PI / 2 - Math.asin(Math.max(-1, low))),
        cy = Math.sin(t),
        cr = Math.cos(t)
      for (let i = 0; i <= nu; i++) {
        const p = (i / nu) * Math.PI * 2,
          f = bump
            ? 1 +
              bump *
                (Math.sin((i % nu) * 5.1 + j * 7.7 + a * 9) * 0.6 + Math.sin((i % nu) * 11.3 - j * 3.1 + a * 5) * 0.4)
            : 1,
          X = Math.cos(p) * cr,
          Z = Math.sin(p) * cr,
          n = norm([X / rx, cy / ry, Z / rz]),
          px = X * rx,
          pz = Z * rz
        g.p.push(x + (px * C + pz * S) * f, y + cy * ry * f, z + (pz * C - px * S) * f)
        g.n.push(n[0] * C + n[2] * S, n[1], -n[0] * S + n[2] * C)
        g.t.push((i / nu) * 0.6 + x, cy * 0.3 + z)
        g.q.push({ r: ref, s: 0.5, t: 0.5 })
        g.c.push(c[0], c[1], c[2], k)
      }
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const q = b + j * (nu + 1) + i
        g.i.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1)
      }
    g.nv += (nu + 1) * (nv + 1)
  }
  // turned shape round a vertical axis: [radius, height] from below
  const lathe = (x, y, z, pr, c, ref, { nu = 12, k = K.ROUND, m = 'paint', uv = null } = {}) => {
    const g = M[m],
      b = g.nv
    for (let j = 0; j < pr.length; j++) {
      const p0 = pr[Math.max(0, j - 1)],
        p1 = pr[Math.min(pr.length - 1, j + 1)],
        s = norm([p1[1] - p0[1], -(p1[0] - p0[0]), 0])
      for (let i = 0; i <= nu; i++) {
        const a = (i / nu) * Math.PI * 2
        g.p.push(x + Math.cos(a) * pr[j][0], y + pr[j][1], z + Math.sin(a) * pr[j][0])
        g.n.push(Math.cos(a) * s[0], s[1], Math.sin(a) * s[0])
        uv
          ? g.t.push(uv[0] + (uv[2] - uv[0]) * (i / nu), uv[3] + (uv[1] - uv[3]) * (j / (pr.length - 1)))
          : g.t.push(i / nu, pr[j][1])
        g.q.push({ r: ref, s: 0.5, t: 0.5 })
        g.c.push(c[0], c[1], c[2], k)
      }
    }
    for (let j = 0; j < pr.length - 1; j++)
      for (let i = 0; i < nu; i++) {
        const q = b + j * (nu + 1) + i
        g.i.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2)
      }
    g.nv += (nu + 1) * pr.length
  }
  // a bent sausage, a banana: points and one thickness
  const tube = (P, r, c, ref, { nu = 7, k = K.ROUND, end = 0.55 } = {}) => {
    const g = M.paint,
      b = g.nv
    P.forEach((p, j) => {
      const e = norm(sub(P[Math.min(P.length - 1, j + 1)], P[Math.max(0, j - 1)])),
        s = norm(cross(e, [0, 1, 0])),
        q = cross(s, e),
        w = j === 0 || j === P.length - 1 ? r * end : r
      for (let i = 0; i <= nu; i++) {
        const a = (i / nu) * Math.PI * 2,
          n = add(add([0, 0, 0], s, Math.cos(a)), q, Math.sin(a))
        g.p.push(...add(p, n, w))
        g.n.push(...n)
        g.t.push(j * 0.05, (i / nu) * 0.1)
        g.q.push({ r: ref, s: 0.5, t: 0.5 })
        g.c.push(c[0], c[1], c[2], k)
      }
    })
    for (let j = 0; j < P.length - 1; j++)
      for (let i = 0; i < nu; i++) {
        const q = b + j * (nu + 1) + i
        g.i.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1)
      }
    g.nv += (nu + 1) * P.length
  }
  const A = (n) => AT[n]?.r || [0, 0, 0.01, 0.01],
    AC = (n) => AT[n]?.c || [0.4, 0.4, 0.4],
    cut = (r, a, b, c = 0, d = 1) => [
      r[0] + (r[2] - r[0]) * a,
      r[1] + (r[3] - r[1]) * c,
      r[0] + (r[2] - r[0]) * b,
      r[1] + (r[3] - r[1]) * d
    ]
  // ---- on one side of the aisle: z along it, v into the stall from the posts, y up. s = -1 west, 1 east
  const SPLIT = { veg1: [2, 2], veg2: [2, 2], veg3: [2, 2], meat2: [2, 2], salmon: [2, 2] },
    WIN = { veg1: [0.02, 0.12, 0.98, 0.97], veg2: [0.02, 0.18, 0.8, 0.88], veg3: [0.02, 0.05, 0.78, 0.66] } // boxes across and up; the good part of a picture
  const side = (s) => {
    const X = (v) => s * (FX + v),
      F = s > 0 ? 'x' : 'X',
      Bk = s > 0 ? 'X' : 'x',
      sk = (t) => t.replace('F', F).replace('B', Bk)
    const bx = (z0, z1, v0, v1, y0, y1, c, k = 0, skip = '', o) => box(X(v0), y0, z0, X(v1), y1, z1, c, k, sk(skip), o)
    // a picture that faces the aisle, upright or leaning back
    const pic = (z0, z1, y0, y1, v0, n, { v1 = v0, uv = A(n), m = 'photo', c = AC(n), k = 0, d = 26, ref } = {}) =>
      s > 0
        ? quad(m, [X(v0), y0, z0], [0, 0, z1 - z0], [X(v1) - X(v0), y1 - y0, 0], c, k, { uv, d, ref })
        : quad(m, [X(v0), y0, z1], [0, 0, z0 - z1], [X(v1) - X(v0), y1 - y0, 0], c, k, { uv, d, ref })
    // on the wall between two rooms, dir: the way it looks along the hall
    const flank = (z, dir, v0, v1, y0, y1, n, uv = A(n)) => {
      const l = s * dir > 0 ? [X(v0), X(v1)] : [X(v1), X(v0)],
        a = dir > 0 ? Math.min(...l) : Math.max(...l),
        b = dir > 0 ? Math.max(...l) : Math.min(...l)
      return quad('photo', [a, y0, z], [b - a, 0, 0], [0, y1 - y0, 0], AC(n), 0, { uv, d: 14 })
    }
    // the same as a heap: the height comes from the picture (atlas.json)
    const heap = (z0, z1, v0, y0, v1, y1, n, { up = 0.07, uv, nu = 26, nv = 12, d = 22, sag = 0 } = {}) => {
      const g = M.photo,
        r = patch(z1 - z0, Math.hypot(v1 - v0, y1 - y0), d),
        c = AC(n),
        e = norm([-s * (y1 - y0), v1 - v0, 0]),
        S = uv ? [1, 1] : SPLIT[n] || [1, 1],
        many = S[0] * S[1] > 1
      if (many) {
        nu = Math.ceil(nu * 0.62)
        nv = Math.ceil(nv * 0.62)
        up *= 0.62
      }
      // a large bed is made of several boxes, so that the goods keep their real size; all of them share one patch of the light map
      for (let b = 0; b < S[1]; b++)
        for (let l = 0; l < S[0]; l++) {
          const nm =
              many && n.startsWith('veg') ? 'veg' + (('123'.indexOf(n[3]) * 2 + l * 2 + b + ((l * b) % 2)) % 3) : n,
            name = nm === 'veg0' ? 'veg3' : nm,
            W0 = WIN[name] || [0, 0, 1, 1],
            W = many && (l + b) % 2 ? [W0[2], W0[1], W0[0], W0[3]] : W0,
            T = uv || A(name),
            H = AT[name]?.h,
            a = g.nv,
            P = []
          const px = (i) => W[0] + (W[2] - W[0]) * (i / nu),
            py = (j) => W[3] + (W[1] - W[3]) * (j / nv),
            hh = (i, j) => {
              if (!H) return 0
              const u = px(i) * (H.w - 1),
                w = py(j) * (H.h - 1)
              return H.d.charCodeAt(Math.round(w) * H.w + Math.round(u)) / 90 - 0.4
            }
          for (let j = 0; j <= nv; j++)
            for (let i = 0; i <= nu; i++) {
              const f = (l + i / nu) / S[0],
                t = (b + j / nv) / S[1],
                z = s > 0 ? z0 + (z1 - z0) * f : z1 + (z0 - z1) * f,
                fi = i / nu,
                tj = j / nv,
                edge = Math.min(1, Math.min(fi, 1 - fi, tj, 1 - tj) * 9),
                h = hh(i, j) * up * edge - sag * Math.sin(t * Math.PI)
              P.push([X(v0 + (v1 - v0) * t) + e[0] * h, y0 + (y1 - y0) * t + e[1] * h, z])
              g.q.push({ r, s: f, t })
            }
          for (let j = 0; j <= nv; j++)
            for (let i = 0; i <= nu; i++) {
              const at = (a, b) => P[Math.max(0, Math.min(nv, b)) * (nu + 1) + Math.max(0, Math.min(nu, a))],
                N = norm(cross(sub(at(i + 1, j), at(i - 1, j)), sub(at(i, j + 1), at(i, j - 1))))
              g.p.push(...at(i, j))
              g.n.push(...N)
              g.t.push(T[0] + (T[2] - T[0]) * px(i), T[1] + (T[3] - T[1]) * py(j))
              g.c.push(...c, 0)
            }
          for (let j = 0; j < nv; j++)
            for (let i = 0; i < nu; i++) {
              const q = a + j * (nu + 1) + i
              g.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1)
            }
          g.nv += (nu + 1) * (nv + 1)
        }
      return r
    }
    const glass = (z0, z1, v0, y0, v1, y1, k = 0) =>
      quad(
        'glass',
        s > 0 ? [X(v0), y0, z0] : [X(v0), y0, z1],
        [0, 0, s > 0 ? z1 - z0 : z0 - z1],
        [X(v1) - X(v0), y1 - y0, 0],
        [1, 1, 1],
        k
      )
    // clear panes at the end of a case
    const cheek = (z, pts) => {
      const g = M.glass,
        a = g.nv
      for (const [v, y] of pts) {
        g.p.push(X(v), y, z)
        g.n.push(0, 0, 1)
        g.t.push(v, y)
        g.q.push(null)
        g.c.push(1, 1, 1, 1)
      }
      for (let i = 1; i < pts.length - 1; i++) g.i.push(a, a + i, a + i + 1)
      g.nv += pts.length
    }
    // a small thing on a counter: a box with a label
    const pack = (z, v, y, w, h, t, c, n) => {
      bx(z - w / 2, z + w / 2, v, v + t, y, y + h, c, K.CLOTH, 'yB', { d: 9 })
      if (n) pic(z - w / 2, z + w / 2, y, y + h, v - 0.003, n, { d: 9 })
    }
    const tag = (z, v, y, i, w = 0.12, kind = 'veg') => {
      const h = w * 0.68,
        r = pic(z - w / 2, z + w / 2, y, y + h, v, 't_' + kind + (i % CARDS[kind]), { v1: v + 0.035, d: 12 })
      return r
    }
    return { flank, s, X, bx, pic, heap, glass, cheek, pack, tag }
  }
  const E = side(1),
    WW = side(-1)

  // ---- the front of one stall: base, panel, posts, shutter, frieze with a gable and its number
  const front = (q, i, num, sign, { panel = true, top = 0.42, shut = 0.3, lit = 1, closed = false } = {}) => {
    const { bx, pic, s, X } = q,
      z0 = i * BAY,
      z1 = z0 + BAY,
      zc = z0 + BAY / 2,
      post = (z) => {
        bx(z - 0.085, z + 0.085, -0.075, 0.095, 0.15, 2.36, TEAL, 0, 'yYB')
        for (let k = 0; k < 4; k++)
          (bx(z - 0.068, z + 0.068, -0.058, 0.08, 2.36 + k * 0.075, 2.36 + k * 0.075 + 0.03, TEAL, 0, 'yYB', { d: 16 }),
            bx(z - 0.09, z + 0.09, -0.08, 0.1, 2.39 + k * 0.075, 2.435 + k * 0.075, TEAL, 0, 'B', { d: 16 }))
        bx(z - 0.085, z + 0.085, -0.075, 0.095, 2.66, 3.08, TEAL, 0, 'yYB')
        bx(z - 0.1, z + 0.1, -0.09, 0.11, 3.08, 3.13, TEAL, 0, 'B', { d: 16 })
        bx(z - 0.075, z + 0.075, -0.065, 0.085, 3.13, 3.27, TEAL, 0, 'yB', { d: 16 })
        bx(z - 0.1, z + 0.1, -0.09, 0.11, 3.27, 3.31, TEAL, 0, 'B', { d: 16 })
      }
    post(z0)
    if (i === NB - 1) post(z1)
    bx(z0, z1, -0.3, 0, 0, 0.075, BROWN, K.WOOD, 'yzZB')
    bx(z0, z1, -0.17, 0, 0.075, 0.15, BROWN, K.WOOD, 'yzZB')
    for (const [a, b] of [
      [z0 + 0.085, z0 + 0.2],
      [z1 - 0.2, z1 - 0.085]
    ]) {
      bx(a, b, -0.045, 0.075, panel ? 0.94 : 0.15, 2.42, MINT, 0, 'yYB')
      bx(a - 0.015, b + 0.015, -0.06, 0.09, 2.3, 2.34, MINT, 0, 'B', { d: 16 })
    }
    if (panel) {
      // counter front: dark frame, pale grooved panels, thick dark top on brackets
      bx(z0 + 0.085, z1 - 0.085, 0.0, 0.05, 0.15, 0.27, TEAL, 0, 'yzZB')
      bx(z0 + 0.085, z1 - 0.085, 0.0, 0.05, 0.8, 0.9, TEAL, 0, 'yzZB')
      for (const z of [z0 + 0.085, zc - 0.05, z1 - 0.185]) bx(z, z + 0.1, 0, 0.05, 0.27, 0.8, TEAL, 0, 'yYB')
      for (const [a, b] of [
        [z0 + 0.185, zc - 0.05],
        [zc + 0.05, z1 - 0.185]
      ])
        bx(a, b, 0.03, 0.05, 0.27, 0.8, MINT, K.GROOVE, 'yYzZB')
      if (top) {
        bx(z0 + 0.0, z1 - 0.0, -top, 0.16, 0.9, 0.95, GREEN, K.PAINT, i ? 'zZ' : 'Z', { d: 34 })
        for (const z of [z0 + 0.12, z1 - 0.18]) {
          bx(z, z + 0.06, -top + 0.12, 0, 0.82, 0.9, TEAL, 0, 'YB', { d: 16 })
          bx(z, z + 0.06, -top * 0.5, 0, 0.7, 0.82, TEAL, 0, 'YB', { d: 16 })
          bx(z, z + 0.06, -0.09, 0, 0.55, 0.7, TEAL, 0, 'YB', { d: 16 })
        }
      }
    }
    const y0 = closed ? 0.95 : 2.72 - shut
    bx(z0 + 0.2, z1 - 0.2, 0.01, 0.05, y0, 2.74, SHUT, K.SHUTTER, 'YzZ')
    bx(z0 + 0.2, z1 - 0.2, -0.005, 0.06, y0 - 0.05, y0, closed ? SHUT : [0.5, 0.5, 0.52], K.METAL, 'zZ')
    // beam with small teeth
    bx(z0, z1, -0.075, 0.09, 2.74, 2.855, MINT, 0, 'zZ')
    for (let k = 0; k < 15; k++) {
      const z = z0 + 0.12 + k * 0.1335
      if (Math.abs(z + 0.03 - zc) > 0.09) bx(z, z + 0.06, -0.07, 0.0, 2.705, 2.74, MINT, 0, 'YB', { d: 12 })
    }
    // pierced boards
    const w = 0.082,
      g = 0.052
    for (const d of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const c = zc + d * (0.56 + k * (w + g))
        bx(c - w / 2, c + w / 2, -0.045, -0.005, 2.855, 3.13, MINT, 0, 'yY', { d: 18 })
        bx(c - w / 2 - g * 0.32, c + w / 2 + g * 0.32, -0.04, -0.005, 3.085, 3.13, MINT, 0, 'YB', { d: 14 })
      }
    bx(zc - 0.5, zc + 0.5, -0.05, 0.0, 2.855, 3.13, MINT, 0, 'yYB')
    if (sign) pic(zc - 0.465, zc + 0.465, 2.87, 3.115, -0.056, sign, { d: 26 })
    bx(z0, z1, -0.085, 0.09, 3.13, 3.205, MINT, 0, 'zZ')
    bx(z0, z1, -0.1, 0.105, 3.205, 3.235, MINT, 0, 'zZ')
    // gable: steps, shoulders and a small roof
    for (const [h, a, b, v] of [
      [0.62, 3.235, 3.3, -0.05],
      [0.5, 3.3, 3.36, -0.05],
      [0.4, 3.36, 3.43, -0.05],
      [0.31, 3.43, 3.53, -0.05],
      [0.235, 3.53, 3.63, -0.05],
      [0.17, 3.63, 3.74, -0.05]
    ])
      bx(zc - h / 1.35, zc + h / 1.35, v, 0.03, a, b, MINT, 0, 'y', { d: 20 })
    bx(zc - 0.105, zc + 0.105, -0.085, 0.06, 3.74, 3.79, MINT, 0, '')
    bx(zc - 0.075, zc + 0.075, -0.07, 0.05, 3.79, 3.86, MINT, 0, 'y')
    pic(zc - 0.165, zc + 0.165, 3.215, 3.545, -0.056, 'n' + num, { d: 22 })
    // black cable with bulbs
    for (const [z, on] of [
      [z0 + 0.04, 1],
      [zc + 0.62, 1]
    ]) {
      bx(z - 0.022, z + 0.022, -0.17, -0.09, 3.24, 3.285, DARK, 0, 'B', { d: 12 })
      ball(X(-0.215), 3.262, z, 0.036, 0.036, 0.036, on ? [1.0, 0.72, 0.42] : [0.2, 0.2, 0.2], null, {
        m: 'glow',
        k: 2,
        nu: 7,
        nv: 5,
        low: -1
      })
    }
    bx(z0, z1, -0.105, -0.092, 3.225, 3.24, DARK, 0, 'zZB', { d: 6 })
    void lit
    void s
  }
  // ---- the room behind it. wall, floor and ceiling colours; col, pw: the light under the ceiling
  const room = (
    q,
    i,
    n,
    {
      side = null,
      wall = CREAM,
      k = K.PLASTER,
      ceil = WHITE,
      depth = 2.5,
      back = true,
      col = [1, 0.8, 0.56],
      pw = 1,
      ends = true,
      tubes = false
    } = {}
  ) => {
    const { bx, s, X } = q,
      z0 = i * BAY,
      z1 = z0 + n * BAY
    if (back) bx(z0, z1, depth, depth + 0.06, 0, 2.72, wall, k, 'yYzZB', { d: 22 })
    if (ends) {
      bx(z0 + 0.0, z0 + 0.04, 0.09, depth, 0, 2.72, wall, k, 'yYFBz', { d: 22 })
      bx(z1 - 0.04, z1, 0.09, depth, 0, 2.72, wall, k, 'yYFBZ', { d: 22 })
    }
    quad(
      'paint',
      s > 0 ? [X(0.06), 2.7, z0] : [X(depth), 2.7, z0],
      [Math.abs(depth - 0.06), 0, 0],
      [0, 0, z1 - z0],
      ceil,
      K.BOARD,
      { d: 12 }
    )
    quad(
      'paint',
      s > 0 ? [X(0), 0.15, z1] : [X(depth), 0.15, z1],
      [depth, 0, 0],
      [0, 0, -(z1 - z0)],
      [0.16, 0.15, 0.14],
      K.PLASTER,
      { d: 12 }
    )
    bx(z0, z1, 0.06, depth, 2.72, 2.76, [0.3, 0.29, 0.27], K.PAINT, 'yzZF', { d: 6 })
    if (side)
      for (const [z, dir] of [
        [z0 + 0.04, 1],
        [z1 - 0.04, -1]
      ])
        for (let j = 0; j < 4; j++) {
          const y = 0.95 + j * 0.42
          bx(
            z,
            z + dir * 0.2,
            1.0,
            2.4,
            y - 0.025,
            y,
            side === 1 ? [0.6, 0.57, 0.48] : OAK,
            K.WOOD,
            dir > 0 ? 'z' : 'Z',
            { d: 12 }
          )
          const nm = side === 1 ? ['sh_vit', 'sh_vit2', 'sh_vit3', 'sh_tins'][j] : side[j % side.length],
            m = Math.max(1, Math.round(1.36 / (0.34 * (AT[nm]?.a || 3))))
          for (let u = 0; u < m; u++)
            q.flank(z + dir * 0.13, dir, 1.02 + (u * 1.36) / m, 1.02 + ((u + 1) * 1.36) / m, y, y + 0.34, nm)
        }
    for (let j = 0; j < n; j++) {
      const z = z0 + (j + 0.5) * BAY
      if (tubes) {
        quad('glow', s > 0 ? [X(0.62), 2.685, z - 0.65] : [X(0.72), 2.685, z - 0.65], [0.1, 0, 0], [0, 0, 1.3], col, 3)
        lights.push({ t: 'rect', p: [X(0.67), 2.66, z], n: [0, -1, 0], w: 0.12, h: 1.3, e: pw * 34, c: col })
      } else
        for (const d of [-0.5, 0.5]) {
          const zz = z + d
          bx(zz - 0.035, zz + 0.035, 0.42, 0.49, 2.52, 2.7, DARK, 0, 'Y', { d: 9 })
          lathe(
            X(0.455),
            2.4,
            zz,
            [
              [0.075, 0],
              [0.06, 0.06],
              [0.032, 0.13]
            ],
            DARK,
            null,
            { nu: 8, k: 0, m: 'paint' }
          )
          ball(X(0.455), 2.41, zz, 0.055, 0.02, 0.055, col, null, { m: 'glow', k: 3, nu: 8, nv: 3, low: -1 })
          lights.push({ t: 'spot', p: [X(0.455), 2.38, zz], n: [s * 0.12, -1, 0], e: pw * 26, c: col })
        }
    }
  }
  const wall = (q, z0, z1, v0, v1 = 3) => walls.push([Math.min(q.X(v0), q.X(v1)), z0, Math.max(q.X(v0), q.X(v1)), z1])
  const shelves = (q, z0, z1, v, y0, y1, n, names, c = WOOD) => {
    const { bx, pic } = q
    for (let j = 0; j <= n; j++) {
      const y = y0 + ((y1 - y0) * j) / n
      bx(z0, z1, v - 0.3, v, y - 0.025, y, c, K.WOOD, 'zZB', { d: 18 })
      if (j < n) {
        const h = ((y1 - y0) / n) * 0.84,
          m = Math.max(1, Math.round((z1 - z0) / (h * (AT[names[j % names.length]]?.a || 3)))),
          w = (z1 - z0 - 0.04) / m
        for (let k = 0; k < m; k++) {
          const nm = names[(j + k) % names.length],
            a = A(nm)
          pic(z0 + 0.02 + k * w, z0 + 0.02 + (k + 1) * w, y, y + h, v - 0.14 - 0.02 * (k % 2), nm, {
            d: 12,
            uv: (j + k) % 3 === 1 ? [a[2], a[1], a[0], a[3]] : a
          })
        }
      }
    }
    for (const z of [z0, z1 - 0.03]) bx(z, z + 0.03, v - 0.3, v, y0 - 0.4, y1, c, K.WOOD, 'yB', { d: 14 })
  }
  // a refrigerated glass case, w bays; beds: pictures of what lies in it
  const casing = (
    q,
    i,
    n,
    beds,
    {
      c = STEEL,
      inn = [0.36, 0.36, 0.37],
      up = 0.05,
      lamp = [1, 0.9, 0.8],
      pw = 1,
      tags = 5,
      shelf = null,
      bench = true,
      front = 'metal',
      kind = 'meat'
    } = {}
  ) => {
    const { bx, heap, glass, cheek, s, X, tag, pic } = q,
      z0 = i * BAY + 0.1,
      z1 = (i + n) * BAY - 0.1
    bx(z0, z1, 0.02, 0.98, 0.15, 0.74, front === 'metal' ? c : TEAL, front === 'metal' ? K.METAL : K.GROOVE, 'yB')
    bx(z0, z1, -0.035, 0.05, 0.7, 0.79, [0.12, 0.12, 0.13], K.METAL, 'B')
    bx(z0, z1, -0.05, 0.0, 0.735, 0.755, STEEL, K.METAL, 'B')
    const w = (z1 - z0) / beds.length
    beds.forEach((b, j) => {
      const a = z0 + j * w,
        r = heap(a + 0.01, a + w - 0.01, 0.06, 0.8, 0.9, 1.0, b, { up })
      for (let k = 0; k < tags; k++) {
        const v = 0.12 + (k % 3) * 0.26,
          z = a + (0.12 + 0.76 * ((k * 0.382 + j * 0.17) % 1)) * w
        tag(
          z,
          v,
          0.835 + v * 0.235 + 0.02,
          kind === 'fish' ? (b === 'salmon' ? [0, 5] : [1, 4])[(k + j) % 2] : k * 5 + j * 7 + i,
          0.115,
          kind
        )
      }
      void r
    })
    bx(z0, z1, 0.9, 0.98, 0.74, 1.32, inn, K.METAL, 'yB')
    bx(z0, z1, 0.3, 0.98, 1.315, 1.335, [0.34, 0.35, 0.36], K.METAL, 'B', { d: 30 })
    if (shelf) pic(z0 + 0.03, z1 - 0.03, 1.07, 1.26, 0.86, shelf, { d: 20 })
    glass(z0, z1, 0.0, 0.79, 0.14, 1.17)
    glass(z0, z1, 0.14, 1.17, 0.32, 1.32)
    cheek(z0, [
      [0, 0.79],
      [0.95, 0.79],
      [0.95, 1.32],
      [0.32, 1.32],
      [0.14, 1.17]
    ])
    cheek(z1, [
      [0, 0.79],
      [0.95, 0.79],
      [0.95, 1.32],
      [0.32, 1.32],
      [0.14, 1.17]
    ])
    for (let j = 1; j < beds.length * 2; j++) {
      const z = z0 + ((z1 - z0) * j) / (beds.length * 2)
      bx(z - 0.006, z + 0.006, 0.128, 0.14, 0.8, 1.17, [0.5, 0.5, 0.5], K.METAL, 'yYB', { d: 8 })
    }
    quad(
      'glow',
      s > 0 ? [X(0.34), 1.306, z0 + 0.05] : [X(0.39), 1.306, z0 + 0.05],
      [0.05, 0, 0],
      [0, 0, z1 - z0 - 0.1],
      lamp,
      3
    )
    lights.push({
      t: 'rect',
      p: [X(0.365), 1.3, (z0 + z1) / 2],
      n: [s * 0.25, -1, 0],
      w: 0.05,
      h: z1 - z0 - 0.1,
      e: 11 * n * pw,
      c: lamp
    })
    for (let j = 0; j < n; j++) {
      const a = z0 + j * BAY
      bx(a + 0.22, a + 0.52, 0.46, 0.8, 1.336, 1.4, STEEL, K.METAL, 'y', { d: 18 })
      bx(a + 0.24, a + 0.5, 0.44, 0.47, 1.4, 1.6, [0.08, 0.08, 0.085], K.METAL, 'y', { d: 12 })
      for (let k = 0; k < 4; k++)
        q.pack(
          a + 0.78 + k * 0.17 + R() * 0.05,
          0.42 + R() * 0.16,
          1.336,
          0.13,
          0.12 + R() * 0.12,
          0.1,
          [
            [0.6, 0.56, 0.48],
            [0.5, 0.12, 0.08],
            [0.13, 0.2, 0.14],
            [0.62, 0.5, 0.2]
          ][(k + j) % 4],
          'pk' + ((k * 3 + j + i) % 8)
        )
      if (j % 2 === 0) basket(q, a + 1.66, 0.44, 1.336, 0.34, 0.24, 0.12)
    }
    if (bench) {
      bx(z0 - 0.1, z1 + 0.1, -0.4, -0.02, 0.5, 0.54, TEAL, 0, 'B', { d: 34 })
      for (let z = z0 + 0.2; z < z1; z += 0.9) bx(z, z + 0.05, -0.34, -0.02, 0.38, 0.5, TEAL, 0, 'YB', { d: 12 })
      wall(q, z0 - 0.1, z1 + 0.1, -0.42)
    }
  }
  const basket = (q, z, v, y, w, d, h, c = [0.36, 0.2, 0.09]) => {
    const { bx } = q,
      t = 0.018
    bx(z - w / 2, z + w / 2, v, v + t, y, y + h, c, K.BASKET, 'y', { d: 20 })
    bx(z - w / 2, z + w / 2, v + d - t, v + d, y, y + h, c, K.BASKET, 'y', { d: 20 })
    bx(z - w / 2, z - w / 2 + t, v + t, v + d - t, y, y + h, c, K.BASKET, 'yFB', { d: 20 })
    bx(z + w / 2 - t, z + w / 2, v + t, v + d - t, y, y + h, c, K.BASKET, 'yFB', { d: 20 })
    return bx(
      z - w / 2 + t,
      z + w / 2 - t,
      v + t,
      v + d - t,
      y,
      y + h * 0.45,
      [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5],
      K.BASKET,
      'xXyzZ',
      { d: 14 }
    )
  }
  // fruit: kind of heap in a basket
  const FRUIT = {
    orange: [[0.78, 0.25, 0.02], 0.042, 1],
    apple: [[0.42, 0.035, 0.022], 0.04, 0.92],
    green: [[0.32, 0.45, 0.06], 0.04, 0.92],
    lemon: [[0.8, 0.56, 0.035], 0.034, 1.25],
    tomato: [[0.62, 0.04, 0.02], 0.036, 0.85],
    potato: [[0.42, 0.27, 0.13], 0.034, 1.3],
    onion: [[0.5, 0.22, 0.07], 0.036, 0.9],
    cabbage: [[0.42, 0.52, 0.25], 0.085, 0.95],
    broccoli: [[0.05, 0.12, 0.03], 0.062, 0.85],
    beet: [[0.13, 0.02, 0.035], 0.042, 1],
    plum: [[0.055, 0.02, 0.06], 0.026, 1.2],
    cauli: [[0.7, 0.66, 0.5], 0.085, 0.8],
    pepper: [[0.6, 0.05, 0.015], 0.046, 1.1],
    yellow: [[0.8, 0.42, 0.02], 0.046, 1.1]
  }
  const fill = (q, z, v, y, w, d, name, ref, tilt = 0) => {
    const [c, r, e] = FRUIT[name],
      st = r * 1.86,
      nz = Math.max(1, Math.floor((w - 0.03) / st)),
      nv = Math.max(1, Math.floor((d - 0.03) / st))
    for (let l = 0; l < 2; l++)
      for (let a = 0; a < nz - l; a++)
        for (let b = 0; b < nv - l; b++) {
          const j = () => (R() - 0.5) * r * 0.5,
            t = 0.8 + R() * 0.4,
            zz = z + (a - (nz - 1 - l) / 2) * st + j(),
            vv = v + d / 2 + (b - (nv - 1 - l) / 2) * st + j()
          ball(
            q.X(vv),
            y + r * 0.7 + l * r * 1.35 + tilt * (vv - v) + j() * 0.4,
            zz,
            r * (e > 1.15 ? e : 1),
            r * (e < 1 ? e : 1) * (0.93 + R() * 0.12),
            r,
            [c[0] * t, c[1] * (t * 0.8 + 0.2 * R() + 0.1), c[2] * t],
            ref,
            {
              nu: r > 0.05 ? 14 : 10,
              nv: r > 0.05 ? 8 : 5,
              a: R() * 6,
              low: -0.4,
              bump:
                name === 'broccoli'
                  ? 0.2
                  : name === 'cauli'
                    ? 0.15
                    : name === 'cabbage'
                      ? 0.05
                      : name === 'pepper' || name === 'yellow'
                        ? 0.08
                        : name === 'potato'
                          ? 0.06
                          : 0
            }
          )
        }
  }
  // stool, chair, table
  const stool = (x, z, c, h = 0.72) => {
    lathe(
      x,
      h - 0.035,
      z,
      [
        [0.0, 0],
        [0.165, 0],
        [0.17, 0.02],
        [0.16, 0.035],
        [0, 0.036]
      ],
      c,
      null,
      { nu: 12, k: K.WOOD }
    )
    for (let i = 0; i < 4; i++) {
      const a = 0.785 + i * 1.571,
        C = Math.cos(a),
        S = Math.sin(a)
      bar([x + C * 0.21, 0, z + S * 0.21], [x + C * 0.11, h - 0.03, z + S * 0.11], 0.032, 0.032, c, K.WOOD, [C, 0, S], {
        d: 10
      })
    }
    for (const y of [0.25, 0.42])
      for (let i = 0; i < 4; i++) {
        const a = 0.785 + i * 1.571,
          b = a + 1.571,
          r = 0.21 - y * 0.13
        bar(
          [x + Math.cos(a) * r, y, z + Math.sin(a) * r],
          [x + Math.cos(b) * r, y, z + Math.sin(b) * r],
          0.022,
          0.022,
          c,
          K.WOOD,
          [0, 1, 0],
          { d: 8 }
        )
      }
  }
  const table = (x, z, c = OAK, w = 0.62) => {
    box(x - w / 2, 0.715, z - w / 2, x + w / 2, 0.745, z + w / 2, c, K.WOOD, '', { d: 34 })
    box(x - 0.03, 0.03, z - 0.03, x + 0.03, 0.715, z + 0.03, DARK, K.METAL, 'yY', { d: 10 })
    box(x - 0.22, 0, z - 0.03, x + 0.22, 0.03, z + 0.03, DARK, K.METAL, 'y', { d: 10 })
    box(x - 0.03, 0, z - 0.22, x + 0.03, 0.03, z + 0.22, DARK, K.METAL, 'y', { d: 10 })
    walls.push([x - w / 2, z - w / 2, x + w / 2, z + w / 2])
  }
  const chair = (x, z, a, c = [0.3, 0.055, 0.035]) => {
    const C = Math.cos(a),
      S = Math.sin(a),
      P = (u, y, v) => [x + u * C + v * S, y, z - u * S + v * C],
      o = { d: 14 }
    for (const u of [-0.18, 0.18]) {
      bar(P(u, 0, -0.18), P(u, 0.88, -0.22), 0.026, 0.026, DARK, K.METAL, [C, 0, -S], o)
      bar(P(u, 0, 0.2), P(u, 0.45, 0.17), 0.026, 0.026, DARK, K.METAL, [C, 0, -S], o)
    }
    const q0 = P(-0.2, 0.455, 0.2),
      q1 = P(0.2, 0.455, 0.2),
      q3 = P(-0.2, 0.455, -0.2)
    quad('paint', q0, sub(q1, q0), sub(q3, q0), c, K.WOOD, { d: 24 })
    bar(P(-0.2, 0.44, 0), P(0.2, 0.44, 0), 0.02, 0.4, c, K.WOOD, [0, 1, 0], o)
    for (const y of [0.62, 0.72, 0.82])
      bar(P(-0.18, y, -0.205), P(0.18, y, -0.205), 0.055, 0.016, c, K.WOOD, [C * 0 + S, 0, C], o)
  }
  // round or square sign on a scrolled iron arm, across the aisle's edge
  const hang = (q, z, n, { w = 0.62, h = 0.62, y = 2.55, round = true, lit = 0 } = {}) => {
    const { s, X } = q,
      x1 = X(-0.12),
      x0 = X(-0.12 - w - 0.1),
      yt = y + h / 2 + 0.12
    bar([x1 + s * 0.05, yt, z], [x0, yt, z], 0.02, 0.02, DARK, K.METAL, [0, 1, 0], { d: 10 })
    bar([x1, yt + 0.28, z], [x0 - s * -0.2, yt + 0.02, z], 0.014, 0.014, DARK, K.METAL, [0, 0, 1], { d: 8 })
    const xc = X(-0.17 - w / 2)
    for (const d of [-0.7, 0.7])
      bar([xc + (d * w) / 3, yt, z], [xc + (d * w) / 3, yt - 0.14, z], 0.008, 0.008, DARK, K.METAL, [0, 0, 1], { d: 6 })
    const uv = A(n),
      m = lit ? 'glow' : 'photo',
      ring = 28
    for (const f of [-1, 1])
      if (round) {
        const g = M[m],
          a = g.nv,
          r = m === 'photo' ? patch(w, h, 20) : null
        g.p.push(xc, y, z + f * 0.02)
        g.n.push(0, 0, f)
        g.t.push((uv[0] + uv[2]) / 2, (uv[1] + uv[3]) / 2)
        g.q.push({ r, s: 0.5, t: 0.5 })
        g.c.push(...AC(n), lit ? 4 : 0)
        for (let i = 0; i <= ring; i++) {
          const t = (i / ring) * Math.PI * 2,
            C = Math.cos(t),
            S = Math.sin(t)
          g.p.push(xc + ((C * w) / 2) * f, y + (S * h) / 2, z + f * 0.02)
          g.n.push(0, 0, f)
          g.t.push(uv[0] + (uv[2] - uv[0]) * (0.5 + C * 0.49), uv[1] + (uv[3] - uv[1]) * (0.5 - S * 0.49))
          g.q.push({ r, s: 0.5 + C / 2, t: 0.5 + S / 2 })
          g.c.push(...AC(n), lit ? 4 : 0)
        }
        for (let i = 1; i <= ring; i++) g.i.push(a, a + i, a + i + 1)
        g.nv += ring + 2
      } else
        quad(m, [xc - (f * w) / 2, y - h / 2, z + f * 0.02], [f * w, 0, 0], [0, h, 0], AC(n), lit ? 4 : 0, {
          uv,
          d: 20
        })
    if (round)
      for (let i = 0; i < ring; i++) {
        const t = (i / ring) * Math.PI * 2,
          u = ((i + 1) / ring) * Math.PI * 2,
          P = (t, zz) => [xc + (Math.cos(t) * w) / 2, y + (Math.sin(t) * h) / 2, zz]
        quad(
          'paint',
          P(t, z + 0.02),
          sub(P(t, z - 0.02), P(t, z + 0.02)),
          sub(P(u, z + 0.02), P(t, z + 0.02)),
          lit ? [0.5, 0.5, 0.5] : DARK,
          0,
          { d: 5 }
        )
      }
    else box(xc - w / 2, y - h / 2, z - 0.019, xc + w / 2, y + h / 2, z + 0.019, DARK, 0, 'zZ', { d: 8 })
  }

  // the stuffed head of an elk that hangs above the meat counter in the real hall
  const elk = (q, z) => {
    const { X, s } = q,
      F = [0.115, 0.068, 0.042],
      D = [0.055, 0.034, 0.023],
      H = [0.34, 0.25, 0.15],
      b = (v, y, dz, a, h, w, c, o = {}) =>
        ball(X(v), y, z + dz, a, h, w, c, null, { nu: 14, nv: 9, low: -1, k: K.CLOTH, bump: 0.02, ...o })
    quad(
      'paint',
      s > 0 ? [X(-0.125), 2.72, z - 0.19] : [X(-0.125), 2.72, z + 0.19],
      [0, 0, s > 0 ? 0.38 : -0.38],
      [0, 0.52, 0],
      WOOD,
      K.WOOD,
      { d: 16 }
    )
    b(-0.2, 2.94, 0, 0.17, 0.24, 0.15, D)
    b(-0.36, 3.02, 0, 0.17, 0.17, 0.125, F)
    b(-0.52, 2.95, 0, 0.18, 0.125, 0.1, F)
    b(-0.68, 2.86, 0, 0.13, 0.115, 0.092, F)
    b(-0.77, 2.81, 0, 0.075, 0.085, 0.08, D)
    b(-0.36, 2.76, 0, 0.05, 0.11, 0.035, D)
    for (const d of [-1, 1]) {
      b(-0.8, 2.83, d * 0.045, 0.02, 0.022, 0.016, DARK)
      b(-0.45, 3.045, d * 0.098, 0.022, 0.022, 0.014, [0.01, 0.008, 0.006], { k: K.GLOSS, bump: 0 })
      b(-0.27, 3.12, d * 0.19, 0.05, 0.055, 0.11, F)
      tube(
        [
          [X(-0.32), 3.12, z + d * 0.07],
          [X(-0.33), 3.2, z + d * 0.18],
          [X(-0.34), 3.22, z + d * 0.34],
          [X(-0.33), 3.27, z + d * 0.46]
        ],
        0.03,
        H,
        null,
        { nu: 8, k: K.CLOTH, end: 0.9 }
      )
      b(-0.33, 3.34, d * 0.56, 0.13, 0.1, 0.15, H, { nu: 16, nv: 8, k: K.CLOTH, bump: 0.05 })
      for (const [dv, dy, dz] of [
        [-0.2, 0.16, 0.05],
        [-0.16, 0.2, 0.17],
        [-0.05, 0.25, 0.25],
        [0.07, 0.25, 0.24],
        [0.17, 0.2, 0.16],
        [-0.26, 0.05, -0.04]
      ])
        tube(
          [
            [X(-0.33 + dv * 0.35), 3.36, z + d * (0.56 + dz * 0.3)],
            [X(-0.33 + dv * 0.8), 3.36 + dy * 0.55, z + d * (0.56 + dz * 0.85)],
            [X(-0.33 + dv), 3.36 + dy, z + d * (0.56 + dz)]
          ],
          0.02,
          H,
          null,
          { nu: 7, k: K.CLOTH, end: 0.35 }
        )
    }
  }

  yield
  // ---- what is sold where. Each: side, first bay, number of bays
  let numW = 1,
    numE = 2
  const nums = (q) => {
    if (q.s > 0) {
      const n = numW
      numW += 2
      return n
    }
    const n = numE
    numE += 2
    return n
  }
  const fronts = (q, i, n, sign, o) => {
    for (let j = 0; j < n; j++) front(q, i + j, nums(q), Array.isArray(sign) ? sign[j % sign.length] : sign, o)
  }
  const seller = (q, z, v = 1.35, clip = 'wait') =>
      folk.push({ x: q.X(v), z, a: q.s > 0 ? 1 : -1, clip, y: 0.15, seller: 1 }),
    buyer = (q, z, clip = 'wait', v = -0.72) => folk.push({ x: q.X(v), z, a: q.s > 0 ? -1 : 1, clip, y: 0 }),
    spot = (q, z, id, v = -0.9) => spots.push({ x: q.X(v), z, id, s: q.s })
  const closedS = (q, i, n, sign) => {
    fronts(q, i, n, sign, { closed: true })
    wall(q, i * BAY, (i + n) * BAY, -0.42)
  }
  const S = {
    sausage(q, i, n) {
      // mustamakkara: hot steel trays behind a pane, jam, paper plates
      const z0 = i * BAY,
        zc = z0 + (n * BAY) / 2
      fronts(q, i, n, ['s_musta', 's_musta'], { panel: true })
      room(q, i, n, { wall: [0.5, 0.49, 0.46], k: K.TILE, col: [1, 0.78, 0.5], pw: 1.25, tubes: true })
      wall(q, z0, z0 + n * BAY, -0.42)
      for (const d of [-0.5, 0.5]) spot(q, zc + d * BAY, 'sausage')
      seller(q, zc + 0.5, 0.85)
      seller(q, zc - 1.2, 1.7, 'idle2')
      buyer(q, zc + 1.15)
      buyer(q, zc + 1.75, 'text', -0.95)
      const { bx, X, pic, glass, s } = q
      for (let t = 0; t < 3; t++) {
        const a = zc - 1.45 + t * 0.78
        bx(a, a + 0.72, 0.02, 0.62, 0.95, 1.03, STEEL, K.METAL, 'y', { d: 30 })
        const r = bx(a + 0.03, a + 0.69, 0.05, 0.59, 1.0, 1.035, [0.05, 0.03, 0.025], K.METAL, 'yzZFB', { d: 24 })
        for (let l = 0; l < 2; l++)
          for (let j = 0; j < 7 - l; j++) {
            const v = 0.1 + j * 0.073 + l * 0.036 + R() * 0.012,
              y = 1.055 + l * 0.055 + (v - 0.1) * 0.42,
              bend = (R() - 0.5) * 0.12,
              za = a + 0.06 + R() * 0.03,
              L = 0.56 + R() * 0.04,
              P = []
            for (let k = 0; k <= 7; k++) {
              const f = k / 7
              P.push([X(v + bend * Math.sin(f * Math.PI)), y + 0.004 * Math.sin(k * 2 + j), za + L * f])
            }
            const b = 0.8 + R() * 0.5
            tube(P, 0.034, [0.042 * b, 0.02 * b, 0.015 * b], r, { nu: 10, k: K.GLOSS })
          }
      }
      bx(zc - 1.5, zc + 0.9, -0.03, 0.0, 0.95, 0.98, STEEL, K.METAL, 'y')
      glass(zc - 1.5, zc + 0.9, -0.015, 0.98, 0.02, 1.42)
      bx(zc - 1.5, zc + 0.9, 0.0, 0.04, 1.42, 1.44, STEEL, K.METAL, '')
      for (const z of [zc - 1.5, zc + 0.88]) bx(z, z + 0.02, 0, 0.02, 0.95, 1.42, STEEL, K.METAL, 'yYB', { d: 10 })
      // lingonberry jam in a white bucket and in bowls
      const ref = bx(zc + 1.0, zc + 1.75, -0.36, -0.02, 0.951, 0.957, [0.62, 0.62, 0.6], K.PAINT, 'y', { d: 20 })
      for (const [z, v, r] of [
        [zc + 1.2, -0.2, 0.1],
        [zc + 1.52, -0.2, 0.1]
      ]) {
        lathe(
          X(v),
          0.957,
          z,
          [
            [r * 0.62, 0],
            [r * 0.95, 0.05],
            [r, 0.09],
            [r * 0.93, 0.09],
            [r * 0.9, 0.065]
          ],
          [0.78, 0.77, 0.74],
          ref,
          { nu: 16 }
        )
        lathe(
          X(v),
          1.018,
          z,
          [
            [r * 0.93, 0],
            [r * 0.5, 0.018],
            [0, 0.024]
          ],
          [0.33, 0.008, 0.018],
          ref,
          { nu: 16, k: K.GLOSS }
        )
        bar([X(v) + 0.03, 1.03, z], [X(v) + 0.1, 1.12, z + 0.1], 0.012, 0.012, STEEL, K.METAL, [0, 1, 0], { d: 6 })
      }
      quad(
        'photo',
        [X(-0.36 + (s > 0 ? 0 : 0.26)), 0.962, zc + 2.05],
        [s > 0 ? 0.26 : 0.26, 0, 0],
        [0, 0, -0.33],
        AC('plate'),
        0,
        { uv: A('plate'), d: 26 }
      )
      quad('photo', [X(s > 0 ? -0.36 : -0.1), 0.962, zc - 1.62], [0.26, 0, 0], [0, 0, -0.33], AC('plate'), 0, {
        uv: A('plate'),
        d: 26
      })
      pic(zc - 1.9, zc - 0.1, 1.72, 2.36, 2.485, 'b_musta', { d: 30 })
      pic(zc + 0.3, zc + 1.7, 1.75, 2.3, 2.485, 'b_menu1', { d: 30 })
      bx(z0 + 0.3, z0 + n * BAY - 0.3, 1.9, 2.48, 0.86, 0.9, STEEL, K.METAL, 'yB', { d: 22 })
      bx(z0 + 0.3, z0 + n * BAY - 0.3, 1.95, 2.48, 0.15, 0.86, [0.5, 0.5, 0.5], K.METAL, 'yYB')
      for (const z of [zc - 0.9, zc + 0.1])
        lathe(
          X(2.2),
          0.9,
          z,
          [
            [0.17, 0],
            [0.175, 0.24],
            [0.18, 0.25],
            [0.16, 0.255],
            [0, 0.29]
          ],
          STEEL,
          null,
          { nu: 16, k: K.METAL }
        )
      for (const [z, k] of [
        [zc - 1.05, 0],
        [zc - 0.25, 1],
        [zc + 0.55, 2]
      ])
        q.tag(z, -0.05, 1.02, k, 0.17, 'musta')
    },
    meat(q, i, n, sign = 's_liha') {
      const z0 = i * BAY
      fronts(q, i, n, sign, { panel: false })
      room(q, i, n, { wall: [0.46, 0.44, 0.43], k: K.TILE, col: [1, 0.7, 0.76], pw: 1.35, tubes: true })
      for (let j = 0; j < n; j++) {
        const a = z0 + j * BAY
        bar([q.X(2.0), 2.52, a + 0.2], [q.X(2.0), 2.52, a + BAY - 0.2], 0.025, 0.025, STEEL, K.METAL, [0, 1, 0], {
          d: 8
        })
        for (let k = 0; k < 11; k++) {
          const z = a + 0.32 + k * 0.152 + (R() - 0.5) * 0.03,
            L = 0.26 + R() * 0.22,
            x = q.X(2.0) + (R() - 0.5) * 0.03,
            b = 0.7 + R() * 0.6,
            w = 0.021 + R() * 0.013
          tube(
            [
              [x, 2.5, z],
              [x + 0.004, 2.47, z],
              [x + 0.008, 2.47 - L * 0.5, z + 0.006],
              [x, 2.47 - L, z]
            ],
            w,
            [0.15 * b, 0.035 * b, 0.022 * b],
            null,
            { nu: 8, k: K.GLOSS, end: 0.5 }
          )
        }
      }
      casing(
        q,
        i,
        n,
        Array.from({ length: n }, (_, j) => ['meat1', 'meat2', 'meat1'][j % 3]),
        { lamp: [1, 0.66, 0.72], pw: 1.3, up: 0.06 }
      )
      shelves(q, z0 + 0.4, z0 + n * BAY - 0.4, 2.48, 1.45, 2.35, 2, ['sh_jars', 'sh_vit2'], STEEL)
      seller(q, z0 + BAY * 0.8, 1.4)
      seller(q, z0 + BAY * (n - 0.6), 1.5, 'idle2')
      buyer(q, z0 + BAY * 0.7, 'wait', -0.75)
      if (n > 2) buyer(q, z0 + BAY * 2.1, 'idle2', -0.8)
      for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, 'meat')
      if (sign === 's_liha') elk(q, z0 + 2 * BAY)
    },
    fish(q, i, n, sign = 's_kala') {
      const z0 = i * BAY
      fronts(q, i, n, sign, { panel: false })
      room(q, i, n, { wall: [0.52, 0.6, 0.62], k: K.TILE, col: [0.95, 0.94, 0.9], pw: 1.1, tubes: true })
      casing(
        q,
        i,
        n,
        Array.from({ length: n }, (_, j) => ['salmon', 'fish1', 'salmon'][j % 3]),
        { kind: 'fish', lamp: [0.93, 0.98, 1], pw: 1.1, up: 0.05, tags: 6 }
      )
      q.pic(z0 + 0.6, z0 + 2.0, 1.5, 2.3, 2.485, 'b_kala', { d: 26 })
      shelves(q, z0 + 2.3, z0 + n * BAY - 0.4, 2.48, 1.45, 2.3, 2, ['sh_jars', 'sh_jars'], STEEL)
      seller(q, z0 + BAY * 1.2, 1.4)
      buyer(q, z0 + BAY * 1.4, 'wait', -0.75)
      for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, 'fish')
    },
    cheese(q, i, n, sign = 's_juusto') {
      const z0 = i * BAY
      fronts(q, i, n, sign, { panel: false })
      room(q, i, n, {
        side: ['sh_jars', 'sh_coffee'],
        wall: [0.3, 0.19, 0.1],
        k: K.WOOD,
        ceil: [0.45, 0.26, 0.12],
        col: [1, 0.8, 0.54],
        pw: 1.2
      })
      casing(
        q,
        i,
        n,
        Array.from({ length: n }, (_, j) => (j % 2 ? 'cheese2' : 'cheese1')),
        { kind: 'cheese', lamp: [1, 0.86, 0.62], up: 0.06, front: 'wood' }
      )
      shelves(q, z0 + 0.3, z0 + n * BAY - 0.3, 2.48, 1.15, 2.4, 3, ['sh_coffee', 'sh_jars', 'sh_vit2'], OAK)
      seller(q, z0 + BAY, 1.45)
      buyer(q, z0 + BAY * 0.7, 'idle2', -0.8)
      for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, 'cheese')
    },
    choc(q, i, n) {
      const z0 = i * BAY
      fronts(q, i, n, 's_choc', { panel: false })
      room(q, i, n, { side: ['sh_box', 'sh_coffee'], wall: [0.55, 0.52, 0.46], col: [1, 0.8, 0.54], pw: 1.2 })
      casing(
        q,
        i,
        n,
        Array.from({ length: n }, (_, j) => (j % 2 ? 'choc2' : 'choc1')),
        { kind: 'choc', lamp: [1, 0.85, 0.66], up: 0.02, front: 'wood', shelf: null }
      )
      shelves(q, z0 + 0.3, z0 + n * BAY - 0.3, 2.48, 1.0, 2.4, 3, ['sh_box', 'sh_coffee', 'sh_coffee'], OAK)
      for (let k = 0; k < 5; k++) q.pack(z0 + 0.5 + k * 0.75, 0.45, 1.336, 0.2, 0.2, 0.12, [0.3, 0.16, 0.07], 'sh_box1')
      hang(q, z0 + 0.02, 'h_choc', { w: 0.72, h: 0.72, y: 2.45 })
      seller(q, z0 + BAY * 1.2, 1.45)
      for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, 'choc')
      buyer(q, z0 + BAY * 1.3, 'chat', -0.8)
      buyer(q, z0 + BAY * 1.3 + 0.7, 'chat', -0.95)
    },
    veg(q, i, n, sign = 's_vihannes', v2 = 0) {
      const z0 = i * BAY,
        z1 = z0 + n * BAY,
        { bx, X, heap } = q
      fronts(q, i, n, sign, { panel: false, shut: 0.2 })
      room(q, i, n, { wall: [0.16, 0.13, 0.11], ceil: [0.4, 0.21, 0.09], col: [1, 0.76, 0.46], pw: 1.15 })
      wall(q, z0, z1, -0.85)
      for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, v2 ? 'berry' : 'veg', -1.15)
      if (!v2) hang(q, z0 + 0.02, 'h_vallius', { w: 0.8, h: 0.56, y: 2.55 })
      // sloping bed of boards with the heaps of the photographs, baskets with loose fruit in front of it
      bx(z0 + 0.1, z1 - 0.1, -0.05, 0.9, 0.15, 0.82, [0.13, 0.075, 0.04], K.WOOD, 'yB')
      const w = (z1 - z0 - 0.2) / n
      for (let j = 0; j < n; j++)
        heap(z0 + 0.1 + j * w, z0 + 0.1 + (j + 1) * w, 0.02, 0.84, 0.95, 1.36, ['veg1', 'veg2', 'veg3'][(j + v2) % 3], {
          up: 0.15,
          nu: 40,
          nv: 20,
          d: 24
        })
      for (let j = 0; j < n; j++)
        heap(z0 + 0.1 + j * w, z0 + 0.1 + (j + 1) * w, 0.95, 1.38, 1.55, 1.95, ['veg3', 'veg1', 'veg2'][(j + v2) % 3], {
          up: 0.1,
          nu: 30,
          nv: 14,
          d: 18
        })
      bx(z0 + 0.05, z1 - 0.05, -0.78, -0.02, 0.42, 0.46, [0.2, 0.12, 0.06], K.WOOD, 'yB', { d: 26 })
      for (let z = z0 + 0.12; z < z1 - 0.05; z += (z1 - z0 - 0.3) / 3)
        bx(z, z + 0.06, -0.72, -0.05, 0, 0.42, [0.16, 0.09, 0.05], K.WOOD, 'yYB', { d: 14 })
      const kinds = v2
          ? ['plum', 'apple', 'green', 'lemon', 'orange', 'plum', 'apple', 'lemon']
          : [
              'tomato',
              'orange',
              'cabbage',
              'potato',
              'broccoli',
              'lemon',
              'apple',
              'beet',
              'cauli',
              'onion',
              'yellow',
              'pepper'
            ],
        m = Math.floor((z1 - z0 - 0.1) / 0.52),
        CARD = {
          tomato: 0,
          orange: 1,
          cabbage: 2,
          potato: 3,
          broccoli: 4,
          lemon: 5,
          apple: 6,
          green: 6,
          beet: 7,
          cauli: 8,
          onion: 9,
          pepper: 10,
          yellow: 10,
          plum: 11
        }
      let t = 0
      for (const [v, y, tl] of [
        [-0.76, 0.46, 0.12],
        [-0.4, 0.56, 0.16]
      ])
        for (let a = 0; a < m; a++) {
          const z = z0 + 0.33 + a * ((z1 - z0 - 0.62) / Math.max(1, m - 1)),
            kd = kinds[t++ % kinds.length],
            r = basket(q, z, v, y, 0.47, 0.34, 0.13)
          fill(q, z, v, y + 0.05, 0.45, 0.32, kd, r, tl)
          if (a % 2 === (v < -0.5 ? 0 : 1)) q.tag(z, v + 0.02, y + 0.17, CARD[kd], 0.15)
        }
      for (let z = z0 + 0.5; z < z1 - 0.3; z += 0.62)
        basket(q, z, 2.05, 2.08 + ((R() * 2) | 0) * 0.03, 0.44, 0.34, 0.2, [0.42 - R() * 0.12, 0.25, 0.12])
      bx(z0 + 0.2, z1 - 0.2, 1.98, 2.48, 2.05, 2.08, [0.16, 0.09, 0.05], K.WOOD, 'yB', { d: 14 })
      // crates under the bed
      for (let z = z0 + 0.45; z < z1 - 0.4; z += 0.78) {
        bx(z - 0.3, z + 0.3, -0.62, -0.12, 0.02, 0.27, [0.035, 0.12, 0.05], K.BASKET, 'yB', { d: 18 })
      }
      seller(q, z0 + BAY * 0.9, 1.75, 'idle2')
      buyer(q, z0 + BAY * 1.6, 'look' in {} ? 'look' : 'idle2', -1.2)
    },
    bread(q, i, n, sign = 's_leipa') {
      const z0 = i * BAY,
        z1 = z0 + n * BAY
      fronts(q, i, n, sign, {})
      room(q, i, n, { side: ['bread1', 'bread2'], wall: [0.62, 0.52, 0.36], col: [1, 0.8, 0.52], pw: 1.35 })
      wall(q, z0, z1, -0.42)
      shelves(q, z0 + 0.2, z1 - 0.2, 2.48, 0.95, 2.45, 4, ['bread1', 'bread2', 'bread1', 'bread2'], OAK)
      for (let j = 0; j < n; j++) {
        const a = z0 + j * BAY
        q.heap(a + 0.25, a + BAY - 0.25, -0.02, 0.97, 0.62, 1.12, j % 2 ? 'pastry' : 'loaf', { up: 0.06 })
        q.glass(a + 0.22, a + BAY - 0.22, -0.04, 0.955, 0.03, 1.34)
        q.bx(a + 0.22, a + BAY - 0.22, 0.02, 0.45, 1.34, 1.355, [0.6, 0.6, 0.6], K.METAL, 'y', { d: 20 })
        for (let k = 0; k < 4; k++)
          q.tag(a + 0.4 + k * 0.45, 0.02 + (k % 2) * 0.2, 1.02 + (k % 2) * 0.05, k * 3 + j, 0.12, 'bread')
      }
      hang(q, z0 + 0.02, 'h_leipa', { w: 0.7, h: 0.62, y: 2.5, round: false })
      seller(q, z0 + BAY * 0.9, 1.2)
      buyer(q, z0 + BAY * 1.1, 'wait', -0.75)
      for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, 'bun')
    },
    cafe(q, i, n) {
      // counter with cakes in the first bay, tables in the open bays
      const z0 = i * BAY,
        { bx, X, pic, glass, s } = q
      front(q, i, nums(q), 's_linkosuo', {})
      for (let j = 1; j < n; j++) front(q, i + j, nums(q), 's_linkosuo', { panel: false, shut: 0.12 })
      room(q, i, n, { wall: [0.2, 0.27, 0.28], k: K.PAINT, col: [1, 0.76, 0.46], pw: 0.95 })
      wall(q, z0, z0 + BAY, -0.42)
      wall(q, z0 + BAY - 0.1, z0 + n * BAY, 1.9)
      for (let l = 0; l < 3; l++) {
        q.heap(z0 + 0.3, z0 + BAY - 0.3, 0.04, 0.99 + l * 0.22, 0.46, 1.0 + l * 0.22, l % 2 ? 'pastry' : 'cakes', {
          up: 0.07,
          uv: cut(A(l % 2 ? 'pastry' : 'cakes'), 0, 1, l * 0.1, 0.6 + l * 0.13)
        })
        glass(z0 + 0.3, z0 + BAY - 0.3, 0.02, 1.185 + l * 0.22, 0.48, 1.187 + l * 0.22, 2)
      }
      glass(z0 + 0.28, z0 + BAY - 0.28, 0.0, 0.95, 0.02, 1.62)
      q.cheek(z0 + 0.28, [
        [0, 0.95],
        [0.5, 0.95],
        [0.5, 1.62],
        [0.02, 1.62]
      ])
      q.cheek(z0 + BAY - 0.28, [
        [0, 0.95],
        [0.5, 0.95],
        [0.5, 1.62],
        [0.02, 1.62]
      ])
      bx(z0 + 0.27, z0 + BAY - 0.27, 0.0, 0.52, 1.62, 1.64, [0.5, 0.5, 0.5], K.METAL, '', { d: 14 })
      pic(z0 + 0.3, z0 + BAY - 0.2, 1.45, 2.3, 2.485, 'b_menu2', { d: 26 })
      for (let j = 1; j < n; j++)
        pic(z0 + j * BAY + 0.35, z0 + (j + 1) * BAY - 0.35, 1.25, 2.15, 2.485, 'pic' + (j % 3), { d: 22 })
      bx(z0 + BAY - 0.05, z0 + BAY + 0.03, -0.02, 1.75, 0.15, 1.05, TEAL, 0, 'yB')
      for (let j = 1; j < n; j++) {
        table(X(0.95), z0 + (j + 0.5) * BAY)
        for (const d of [-1, 1]) {
          chair(X(0.95), z0 + (j + 0.5) * BAY + d * 0.62, d > 0 ? Math.PI : 0)
        }
        folk.push({ x: X(0.95), z: z0 + (j + 0.5) * BAY + 0.6, a: 0, dir: Math.PI, clip: 'table', y: 0.15, sit: 1 })
        if (j % 2)
          folk.push({ x: X(0.95), z: z0 + (j + 0.5) * BAY - 0.6, a: 0, dir: 0, clip: 'table', y: 0.15, sit: 1 })
        const ref = box(
          X(0.95) - 0.14,
          0.746,
          z0 + (j + 0.5) * BAY - 0.05,
          X(0.95) + 0.02,
          0.75,
          z0 + (j + 0.5) * BAY + 0.09,
          [0.7, 0.7, 0.68],
          K.PAINT,
          'y',
          { d: 20 }
        )
        lathe(
          X(0.95) - 0.06,
          0.75,
          z0 + (j + 0.5) * BAY + 0.02,
          [
            [0.028, 0],
            [0.04, 0.05],
            [0.042, 0.08],
            [0.037, 0.08],
            [0.035, 0.07],
            [0, 0.07]
          ],
          [0.8, 0.8, 0.78],
          ref,
          { nu: 14 }
        )
      }
      for (let j = 1; j < n; j++) {
        const x = X(-1.05),
          z = z0 + (j + 0.5) * BAY
        void x
        void z
      }
      hang(q, z0 + 0.02, 'h_linkosuo', { w: 0.86, h: 0.56, y: 2.62, round: false, lit: 1 })
      seller(q, z0 + BAY * 0.55, 0.95)
      spot(q, z0 + BAY / 2, 'coffee')
      buyer(q, z0 + BAY * 0.3, 'wait', -0.8)
    },
    shop(
      q,
      i,
      n,
      sign,
      {
        names = ['sh_vit', 'sh_vit2', 'sh_vit3', 'sh_tins'],
        sp = null,
        wallc = [0.52, 0.49, 0.41],
        h = null,
        table: tb = true
      } = {}
    ) {
      const z0 = i * BAY,
        z1 = z0 + n * BAY
      fronts(q, i, n, sign, { shut: 0.15 })
      room(q, i, n, {
        side: names[0] === 'sh_vit' ? 1 : names,
        wall: wallc,
        ceil: [0.66, 0.62, 0.52],
        col: [1, 0.82, 0.55],
        pw: 1.6,
        tubes: true
      })
      wall(q, z0, z1, tb ? -0.42 : -0.42)
      shelves(q, z0 + 0.15, z1 - 0.15, 2.48, 0.6, 2.5, 5, names, [0.66, 0.62, 0.52])
      for (let j = 0; j < n; j++) {
        const a = z0 + j * BAY
        for (let k = 0; k < 9; k++) {
          const kind = k % 4
          if (kind < 2)
            q.pack(
              a + 0.32 + k * 0.19,
              -0.28 + (k % 3) * 0.12,
              0.95,
              0.15,
              0.1 + 0.05 * (k % 2),
              0.1,
              [
                [0.75, 0.62, 0.1],
                [0.7, 0.68, 0.64],
                [0.55, 0.16, 0.12],
                [0.16, 0.28, 0.2]
              ][(k + j) % 4],
              'pk' + ((k + j * 3) % 8)
            )
          else
            for (let u = 0; u < 3; u++)
              lathe(
                q.X(-0.24 + u * 0.09),
                0.95,
                a + 0.3 + k * 0.19,
                [
                  [0.03, 0],
                  [0.032, 0.005],
                  [0.032, 0.1],
                  [0.015, 0.13],
                  [0.015, 0.16],
                  [0, 0.16]
                ],
                [
                  [0.045, 0.02, 0.01],
                  [0.6, 0.58, 0.5],
                  [0.02, 0.05, 0.09]
                ][(k + u) % 3],
                null,
                { nu: 8 }
              )
        }
        q.pic(a + 0.3, a + BAY - 0.3, 0.96, 1.22, 0.05, names[0], { d: 18 })
      }
      if (h) hang(q, z0 + 0.02, h, { w: 0.62, h: 0.62, y: 2.5 })
      seller(q, z0 + BAY * 0.7, 1.3, 'text')
      if (sp) for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, sp)
    },
    flowers(q, i, n) {
      const z0 = i * BAY,
        z1 = z0 + n * BAY,
        { X, bx } = q
      fronts(q, i, n, 's_kukka', { panel: false, shut: 0.12 })
      room(q, i, n, { wall: [0.42, 0.5, 0.46], col: [1, 0.93, 0.82], pw: 1.5, tubes: true })
      wall(q, z0, z1, -0.62)
      for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, 'flower', -1.0)
      const w = (z1 - z0 - 0.2) / n
      for (let j = 0; j < n; j++) {
        q.pic(z0 + 0.1 + j * w, z0 + 0.1 + (j + 1) * w, 1.0, 2.35, 2.2, j % 2 ? 'flow1' : 'flow2', { v1: 2.44, d: 16 })
      }
      const STEP = [
          [-0.56, -0.22, 0.1],
          [-0.22, 0.16, 0.36],
          [0.16, 0.56, 0.62],
          [0.56, 0.98, 0.88],
          [0.98, 1.4, 1.12]
        ],
        HUE = [
          [0.62, 0.02, 0.03],
          [0.85, 0.8, 0.74],
          [0.72, 0.16, 0.3],
          [0.8, 0.42, 0.03],
          [0.42, 0.06, 0.34],
          [0.86, 0.62, 0.1],
          [0.78, 0.34, 0.3],
          [0.24, 0.12, 0.42]
        ],
        POT = [
          [0.05, 0.05, 0.055],
          [0.4, 0.17, 0.08],
          [0.45, 0.45, 0.46],
          [0.2, 0.25, 0.2]
        ]
      STEP.forEach(([v0, v1, y], l) => {
        const ref = bx(
          z0 + 0.08,
          z1 - 0.08,
          v0,
          v1,
          l ? STEP[l - 1][2] - 0.03 : 0,
          y,
          [0.1, 0.075, 0.055],
          K.WOOD,
          'yB',
          { d: 18 }
        )
        const m = Math.floor((z1 - z0 - 0.3) / 0.36)
        for (let a = 0; a < m; a++) {
          const z = z0 + 0.32 + a * ((z1 - z0 - 0.64) / (m - 1)) + (R() - 0.5) * 0.05,
            v = (v0 + v1) / 2 + (R() - 0.5) * 0.05,
            h = 0.17 + R() * 0.05,
            r0 = 0.085 + R() * 0.02,
            c = HUE[(a * 3 + l * 5 + ((R() * 2) | 0)) % 8],
            big = R() < 0.4,
            top = y + h + (l < 1 ? 0.1 : 0.16) + R() * 0.06
          lathe(
            X(v),
            y,
            z,
            [
              [r0 * 0.72, 0],
              [r0, h],
              [r0 * 1.06, h + 0.004],
              [r0 * 0.9, h],
              [0, h - 0.03]
            ],
            POT[(a + l * 2) % 4],
            ref,
            { nu: 12 }
          )
          for (let k = 0; k < 16; k++) {
            const t = R() * 6.283,
              u = 0.05 + R() * 0.13,
              L = 0.13 + R() * 0.1,
              bs = [X(v) + Math.cos(t) * u * 0.4, y + h - 0.02 + R() * 0.05, z + Math.sin(t) * u * 0.4],
              tip = [X(v) + Math.cos(t) * (u + 0.07), top - 0.07 + R() * 0.08, z + Math.sin(t) * (u + 0.07)],
              sd = [-Math.sin(t) * 0.028, 0.008, Math.cos(t) * 0.028],
              g = 0.7 + R() * 0.6,
              G = [0.035 * g, 0.11 * g, 0.022 * g],
              mid = add(add(bs, sub(tip, bs), 0.55), [0, 0.03, 0])
            for (const f of [1, -1]) {
              const S1 = [sd[0] * f, sd[1], sd[2] * f]
              quad('paint', bs, sub(add(mid, S1), bs), sub(add(mid, S1, -1), bs), G, K.ROUND, {
                ref,
                n: [Math.cos(t) * 0.4 * f, 0.7, Math.sin(t) * 0.4 * f]
              })
              quad(
                'paint',
                add(mid, S1, -1),
                sub(add(mid, S1), add(mid, S1, -1)),
                sub(tip, add(mid, S1, -1)),
                G,
                K.ROUND,
                { ref, n: [Math.cos(t) * 0.5 * f, 0.6, Math.sin(t) * 0.5 * f] }
              )
            }
            void L
          }
          const nf = big ? 5 : 11
          for (let k = 0; k < nf; k++) {
            const t = k * 2.4 + a,
              u = 0.135 * Math.sqrt((k + 0.4) / nf),
              f = 0.75 + R() * 0.4,
              rr = big ? 0.045 : 0.026
            ball(
              X(v) + Math.cos(t) * u,
              top + 0.035 - u * 0.35 + R() * 0.02,
              z + Math.sin(t) * u,
              rr,
              rr * 0.72,
              rr,
              [c[0] * f, c[1] * f, c[2] * f],
              ref,
              { nu: 9, nv: 4, a: t, low: -0.5, bump: 0.22 }
            )
          }
          if ((a + l) % 3 === 0) q.tag(z, v0 + 0.02, y + 0.03, a + l, 0.1, 'choc')
        }
      })
      seller(q, z0 + BAY * 1.5, 1.75, 'idle2')
    },
    grill(q, i, n, sign = 's_ohana') {
      const z0 = i * BAY,
        z1 = z0 + n * BAY
      fronts(q, i, n, sign, {})
      room(q, i, n, { wall: [0.36, 0.35, 0.33], k: K.TILE, col: [1, 0.8, 0.55], pw: 1.0 })
      wall(q, z0, z1, -0.42)
      q.pic(z0 + 0.4, z0 + 1.8, 1.5, 2.35, 2.485, 'b_menu2', { d: 26 })
      q.pic(z0 + 2.3, z0 + 3.6, 1.5, 2.3, 2.485, 'b_menu1', { d: 26 })
      q.bx(z0 + 0.3, z1 - 0.3, 1.85, 2.48, 0.15, 0.9, STEEL, K.METAL, 'yB', { d: 20 })
      q.bx(z0 + 0.6, z0 + 1.7, 1.8, 2.48, 1.9, 2.3, STEEL, K.METAL, 'B', { d: 16 })
      for (let k = 0; k < n * 3; k++) {
        const c = k % 3 === 0 ? DARK : [0.36, 0.15, 0.05]
        const x = q.X(-0.68),
          z = z0 + 0.45 + k * 0.7
        stool(x, z, c)
        walls.push([x - 0.2, z - 0.2, x + 0.2, z + 0.2])
      }
      folk.push({ x: q.X(-0.6), z: z0 + 0.45 + 0.7 * 2, a: q.s > 0 ? -1 : 1, clip: 'table', y: 0.26, sit: 1, bar: 1 })
      seller(q, z0 + BAY * 0.5, 1.2)
      for (let k = 0; k < n; k++) {
        basket(q, z0 + 0.7 + k * BAY, -0.32, 0.95, 0.34, 0.22, 0.13)
        q.pack(z0 + 1.15 + k * BAY, -0.2, 0.95, 0.07, 0.17, 0.07, [0.5, 0.03, 0.02])
      }
      for (let j = 0; j < n; j++) spot(q, z0 + (j + 0.5) * BAY, 'soup')
    }
  }
  // left when one comes from Hämeenkatu (east), then the right side
  {
    const q = E
    S.sausage(q, 0, 2)
    S.grill(q, 2, 2)
    S.cafe(q, 4, 4)
    closedS(q, 8, 1, 's_plain')
    S.veg(q, 9, 3, 's_vallius')
    S.shop(q, 12, 2, 's_vitanella', { sp: 'tea' })
    S.meat(q, 14, 3, 's_laatu')
    closedS(q, 17, 1, 's_minna')
    S.bread(q, 18, 2, 's_hakanen')
    S.flowers(q, 20, 2)
    S.shop(q, 22, 2, 's_kasityo', { names: ['sh_box', 'sh_coffee'], wallc: [0.5, 0.36, 0.22] })
    closedS(q, 24, 1, 's_plain')
    S.grill(q, 25, 1, 's_wilenius')
  }
  {
    const q = WW
    S.meat(q, 0, 3)
    S.bread(q, 3, 2, 's_aito')
    S.choc(q, 5, 2)
    S.fish(q, 7, 3)
    closedS(q, 10, 1, 's_plain')
    S.cheese(q, 11, 2)
    S.veg(q, 13, 2, 's_luomu', 1)
    S.cafe(q, 15, 3)
    S.shop(q, 18, 2, 's_mauste', { names: ['sh_jars', 'sh_coffee'], wallc: [0.42, 0.26, 0.14], sp: 'spice' })
    closedS(q, 20, 1, 's_plain')
    S.fish(q, 21, 2, 's_kala2')
    S.cheese(q, 23, 2, 's_herkku')
    closedS(q, 25, 1, 's_plain')
  }

  yield
  // ---- things that stand in the aisle: boards with today's food, barrels with baskets, crates, a fire extinguisher at each end
  const aboard = (x, z, n1, n2 = n1, w = 0.52, h = 0.86) => {
    for (const [f, n] of [
      [1, n1],
      [-1, n2]
    ]) {
      const o = [x - (f * w) / 2, 0.06, z + f * 0.24],
        u = [f * w, 0, 0],
        v = [0, h, -f * 0.21]
      quad('photo', o, u, v, AC(n), 0, { uv: A(n), d: 26 })
      const nn = norm(cross(u, v)),
        P = (i, j) => add(add(add(o, u, i), v, j), nn, 0.004)
      for (const i of [0.02, 0.98]) bar(P(i, -0.07), P(i, 1.03), 0.035, 0.03, OAK, K.WOOD, nn, { d: 14 })
      for (const j of [0.02, 1.0]) bar(P(0, j), P(1, j), 0.035, 0.028, OAK, K.WOOD, nn, { d: 14 })
    }
    walls.push([x - w / 2, z - 0.24, x + w / 2, z + 0.24])
  }
  aboard(1.58, 8.85, 'b_menu2', 'b_menu1')
  aboard(-1.6, 16.0, 'b_kala')
  aboard(-1.58, 33.4, 'b_menu2')
  aboard(1.6, 4.75, 'b_menu1', 'b_musta')
  const barrel = (x, z, h = 0.72) => {
    const g0 = quad('paint', [x - 0.32, 0.004, z + 0.32], [0.64, 0, 0], [0, 0, -0.64], [0.36, 0.27, 0.18], K.TILE, {
        d: 16,
        n: [0, 1, 0]
      }),
      pr = [
        [0.215, 0],
        [0.255, h * 0.25],
        [0.268, h * 0.5],
        [0.255, h * 0.75],
        [0.215, h],
        [0.2, h],
        [0, h - 0.02]
      ]
    lathe(x, 0, z, pr, [0.22, 0.105, 0.045], g0, { nu: 22, k: K.WOOD })
    for (const f of [0.08, 0.26, 0.74, 0.92]) {
      const r0 = 0.268 - 0.053 * (2 * f - 1) ** 2 + 0.004
      lathe(
        x,
        h * f - 0.018,
        z,
        [
          [r0 - 0.004, 0],
          [r0, 0.002],
          [r0, 0.034],
          [r0 - 0.004, 0.036]
        ],
        DARK,
        g0,
        { nu: 22, k: K.METAL }
      )
    }
    walls.push([x - 0.25, z - 0.25, x + 0.25, z + 0.25])
    return g0
  }
  const heapB = (x, z, y, name, n = 26) => {
    const [c, r0] = FRUIT[name],
      ref = box(x - 0.24, y, z - 0.24, x + 0.24, y + 0.02, z + 0.24, [0.25, 0.14, 0.06], K.BASKET, 'y', { d: 16 })
    lathe(
      x,
      y,
      z,
      [
        [0.2, 0],
        [0.29, 0.2],
        [0.305, 0.205],
        [0.29, 0.21],
        [0.24, 0.1]
      ],
      [0.4, 0.24, 0.11],
      ref,
      { nu: 24, k: K.BASKET, uv: [0, 0.2, 1.75, 0] }
    )
    for (let k = 0; k < n; k++) {
      const t = k * 2.4,
        u = 0.235 * Math.sqrt((k + 0.5) / n),
        f = 0.8 + R() * 0.4
      ball(
        x + Math.cos(t) * u,
        y + 0.19 + (1 - u / 0.235) * 0.1 + R() * 0.02,
        z + Math.sin(t) * u,
        r0,
        r0 * 0.93,
        r0,
        [c[0] * f, c[1] * f, c[2] * f],
        ref,
        { nu: 10, nv: 6, a: R() * 6, low: -0.6 }
      )
    }
  }
  for (const [x, z, n] of [
    [1.62, 19.2, 'orange'],
    [1.62, 26.6, 'apple'],
    [-1.62, 28.0, 'green'],
    [-1.62, 33.0, 'lemon']
  ]) {
    barrel(x, z)
    heapB(x, z, 0.72, n)
  }
  for (const [z, f] of [
    [0.35, -1],
    [LEN - 0.35, 1]
  ]) {
    const x = f * 2.05
    for (const [y, h, r0, c] of [
      [0.62, 0.46, 0.075, [0.52, 0.02, 0.015]],
      [1.08, 0.05, 0.05, [0.45, 0.02, 0.015]],
      [1.13, 0.05, 0.022, DARK]
    ])
      lathe(
        x,
        y,
        z,
        [
          [r0 * 0.8, 0],
          [r0, 0.02],
          [r0, h - 0.03],
          [r0 * 0.6, h],
          [0, h]
        ],
        c,
        null,
        { nu: 14, k: K.GLOSS }
      )
    tube(
      [
        [x + 0.03, 1.13, z],
        [x + 0.12, 1.0, z],
        [x + 0.1, 0.75, z]
      ],
      0.011,
      DARK,
      null,
      { nu: 6, k: K.CLOTH }
    )
  }

  yield
  // ---- the hall round the stalls
  quad('paint', [-FX - 0.02, 0, LEN + 0.6], [2 * FX + 0.04, 0, 0], [0, 0, -LEN - 1.2], [0.35, 0.275, 0.2], K.TILE, {
    d: 24,
    n: [0, 1, 0]
  })
  for (const s of [-1, 1]) {
    const q = side(s)
    quad(
      'paint',
      [s > 0 ? q.X(2.55) : -AW, 0, LEN + 0.6],
      [AW - FX - 2.55, 0, 0],
      [0, 0, -LEN - 1.2],
      [0.4, 0.32, 0.24],
      K.TILE,
      { d: 6 }
    )
    // outer walls with their arched windows; the stalls of the side aisles as one long dark block
    quad('paint', s > 0 ? [AW, 0, 0] : [-AW, 0, LEN], [0, 0, s > 0 ? LEN : -LEN], [0, roofY(AW), 0], AQUA, K.PLASTER, {
      d: 7
    })
    for (let k = 0; k < 12; k++) {
      const z = 4.35 * (k + 0.5) + 0.3
      quad(
        'glow',
        s > 0 ? [AW - 0.03, 3.6, z] : [-AW + 0.03, 3.6, z + 2.4],
        [0, 0, s > 0 ? 2.4 : -2.4],
        [0, 2.1, 0],
        [1, 1, 1],
        1,
        { uv: A('win_a') }
      )
    }
    box(s * (AW - 0.05), 0, 0, s * (AW - 3.0), 2.8, LEN, [0.2, 0.27, 0.28], K.GROOVE, s > 0 ? 'Xy' : 'xy', { d: 6 })
    // roof
    const a = [s * LX, roofY(LX + 0.001), 0],
      b = [s * AW, roofY(AW), 0],
      e = sub(b, a)
    s > 0
      ? quad('paint', add(a, [0, 0, 0]), e, [0, 0, LEN], WHITE, K.BOARD, { d: 7 })
      : quad('paint', add(b, [0, 0, 0]), sub(a, b), [0, 0, LEN], WHITE, K.BOARD, { d: 7 })
    const c = [0, RIDGE, 0],
      d = [s * LX, LT, 0]
    s > 0
      ? quad('paint', c, sub(d, c), [0, 0, LEN], WHITE, K.BOARD, { d: 7 })
      : quad('paint', d, sub(c, d), [0, 0, LEN], WHITE, K.BOARD, { d: 7 })
    // lantern: white sill, panes, bars
    box(s * (LX - 0.16), LB - 0.16, 0, s * (LX + 0.12), LB + 0.16, LEN, WHITE, 0, 'zZ', { d: 8 })
    box(s * (LX - 0.05), LT - 0.14, 0, s * (LX + 0.1), LT + 0.02, LEN, WHITE, 0, 'zZ', { d: 7 })
    quad(
      'glow',
      s > 0 ? [LX + 0.05, LB + 0.16, 0] : [-LX - 0.05, LB + 0.16, LEN],
      [0, 0, s > 0 ? LEN : -LEN],
      [0, LT - LB - 0.3, 0],
      [1, 1, 1],
      1,
      { uv: [0, 0, 0, 0] }
    )
    lights.push({
      t: 'day',
      p: [s * (LX - 0.02), (LB + LT) / 2, LEN / 2],
      n: [-s, -0.25, 0],
      w: LT - LB - 0.3,
      h: LEN - 0.4,
      e: 1,
      c: [1, 1, 1]
    })
    for (let z = 0; z <= LEN; z += 0.435)
      box(
        s * (LX - 0.02),
        LB + 0.16,
        z - 0.014,
        s * (LX + 0.05),
        LT - 0.14,
        z + 0.014,
        WHITE,
        0,
        s > 0 ? 'yYX' : 'yYx',
        { d: 4 }
      )
    for (const y of [LB + 0.5, LB + 0.86])
      box(s * (LX - 0.01), y - 0.012, 0, s * (LX + 0.05), y + 0.012, LEN, WHITE, 0, 'zZ', { d: 4 })
    // the girder along the side aisles
    for (let k = 0; k < 13; k++) {
      const x = s * 7.7,
        y = chordY(7.7),
        z = k * 4.35
      bar([x, y, z], [x, y, z + 4.35], 0.07, 0.08, IRON, K.METAL, [0, 1, 0])
      bar([x, y - 0.75, z], [x, y - 0.75, z + 4.35], 0.07, 0.08, IRON, K.METAL, [0, 1, 0])
      for (let j = 0; j < 4; j++) {
        const a = z + j * 1.0875
        bar([x, j % 2 ? y - 0.75 : y, a], [x, j % 2 ? y : y - 0.75, a + 1.0875], 0.04, 0.03, IRON, K.METAL, [1, 0, 0])
      }
    }
  }
  // trusses every second stall: a flat arch, the slope of the roof, posts and stays between them, and plates where they meet
  for (let k = 0; k <= 13; k++) {
    const z = Math.min(k * 4.35 + 0.0, LEN - 0.12) + (k ? 0 : 0.12),
      nx = [-AW, -11.6, -9.6, -7.7, -5.7, -LX, -1.9, 0, 1.9, LX, 5.7, 7.7, 9.6, 11.6, AW],
      up = (x) => (Math.abs(x) < LX - 0.01 ? roofY(x) - 0.12 : roofY(Math.abs(x) + 0.001) - 0.1),
      I = (a, b, w = 0.05, t = 0.05) => bar([a[0], a[1], z], [b[0], b[1], z], w, t, IRON, K.METAL, [0, 0, 1])
    for (let i = 0; i < nx.length - 1; i++) {
      const a = nx[i],
        b = nx[i + 1],
        ca = [a, chordY(a)],
        cb = [b, chordY(b)],
        ua = [a, up(a)],
        ub = [b, up(b)]
      I(ca, cb, 0.085, 0.1)
      if (Math.abs(a) <= LX && Math.abs(b) <= LX) I(ua, ub, 0.07, 0.08)
      else I(ua, ub, 0.075, 0.09)
      if (i) I(ca, ua, 0.05, 0.07)
      ;(a + b) / 2 < 0
        ? I(i % 2 ? ua : ca, i % 2 ? cb : ub, 0.032, 0.05)
        : I(i % 2 ? ca : ua, i % 2 ? ub : cb, 0.032, 0.05)
      if (i) {
        box(a - 0.17, chordY(a) - 0.02, z - 0.012, a + 0.17, chordY(a) + 0.2, z + 0.012, IRON, K.METAL, 'yY', { d: 5 })
        if (Math.abs(a) > LX)
          box(a - 0.14, up(a) - 0.17, z - 0.012, a + 0.14, up(a) + 0.02, z + 0.012, IRON, K.METAL, 'yY', { d: 5 })
      }
    }
    if (k > 0 && k < 13)
      for (const x of [-FX - 0.24, FX + 0.24, -7.7, 7.7]) {
        const y1 = chordY(x),
          y0 = Math.abs(x) < 4 ? 0.15 : 0,
          o = { d: 8 }
        box(x - 0.1, y0, z - 0.09, x + 0.1, y1, z - 0.075, IRON, K.METAL, 'yY', o)
        box(x - 0.1, y0, z + 0.075, x + 0.1, y1, z + 0.09, IRON, K.METAL, 'yY', o)
        box(x - 0.012, y0, z - 0.075, x + 0.012, y1, z + 0.075, IRON, K.METAL, 'yYzZ', o)
        box(x - 0.13, y1 - 0.12, z - 0.12, x + 0.13, y1 - 0.02, z + 0.12, IRON, K.METAL, '', { d: 6 })
      }
  }
  // hanging enamel lamps down the middle
  for (let k = 0; k < 7; k++) {
    const z = 3.3 + k * 8.3,
      y = 4.55
    box(-0.006, y + 0.62, z - 0.006, 0.006, chordY(0), z + 0.006, DARK, 0, 'yY', { d: 4 })
    lathe(
      0,
      y,
      z,
      [
        [0.255, 0],
        [0.235, 0.03],
        [0.15, 0.085],
        [0.085, 0.12],
        [0.075, 0.2],
        [0.095, 0.22],
        [0.08, 0.26],
        [0.085, 0.42],
        [0.1, 0.44],
        [0.05, 0.54],
        [0.015, 0.62]
      ],
      [0.045, 0.065, 0.055],
      null,
      { nu: 20, k: 0 }
    )
    lathe(
      0,
      y - 0.004,
      z,
      [
        [0.07, 0.1],
        [0.15, 0.075],
        [0.25, 0.0]
      ],
      [1, 0.82, 0.55],
      null,
      { nu: 20, k: 5, m: 'glow' }
    )
    ball(0, y - 0.02, z, 0.062, 0.095, 0.062, [1, 0.8, 0.52], null, { m: 'glow', k: 3, nu: 12, nv: 8, low: -1 })
    lights.push({ t: 'bulb', p: [0, y - 0.03, z], e: 150, c: [1, 0.76, 0.48] })
  }
  // light panels between the lamps as in the hall
  for (let k = 0; k < 6; k++) {
    const z = 7.4 + k * 8.3
    box(0.15, 5.55, z - 0.3, 0.95, 5.6, z + 0.3, WHITE, 0, '', { d: 10 })
    for (const x of [0.2, 0.9]) box(x - 0.003, 5.6, z, x + 0.003, chordY(0.5), z + 0.006, DARK, 0, 'yY', { d: 3 })
  }
  yield
  // ---- end walls: cells of a grid, open where the windows are, with stone trims round the arches
  const endWall = (z, f, south) => {
    const st = 0.25,
      seg = (x, y) => {
        const ax = Math.abs(x)
        if (y < 2.5 && ax < 1.72) return 1
        if (south) {
          if (ax < 1.42 && y > 3.72 && Math.hypot(x, y - 3.72) < 1.42) return 1
          if (ax < 1.5 && y > 5.3 && y < 8.15) return 1
          if (ax > 2.0 && ax < 3.35 && y > 4.55 && Math.hypot(ax, (y - 4.6) * 0.95) < 3.35) return 1
        } else {
          if (ax < 1.05 && y > 3.6 && y < 7.1) return 1
          if (ax > 1.45 && ax < 3.6 && y > 3.6 && Math.hypot(ax, y - 3.6) < 3.6) return 1
        }
        for (const c of [5.6, 8.1, 10.6])
          if (Math.abs(ax - c) < 0.95 && y > 3.6 && y < 5.5 + 0.35 * Math.cos((ax - c) * 1.6)) return 1
        return 0
      }
    const part = { r: patch(2 * AW, RIDGE + 0.4, 14), x: -AW, y: 0, w: 2 * AW, h: RIDGE + 0.4 }
    for (let j = 0; j * st < RIDGE; j++) {
      const y = j * st
      let run = null
      for (let i = 0, ni = Math.floor((2 * AW) / st); i <= ni; i++) {
        const x = -AW + i * st,
          ok = i < ni && !seg(x + st / 2, y + st / 2) && y + st / 2 < roofY(x + st / 2)
        if (ok && run === null) run = x
        if (!ok && run !== null) {
          const w = x - run
          f > 0
            ? quad('paint', [run, y, z], [w, 0, 0], [0, st, 0], AQUA, K.PLASTER, { part })
            : quad('paint', [run + w, y, z], [-w, 0, 0], [0, st, 0], AQUA, K.PLASTER, { part })
          run = null
        }
      }
    }
    const pane = (x0, x1, y0, y1, n, uv = A(n), dz = -0.1) =>
        f > 0
          ? quad('glow', [x0, y0, z + dz], [x1 - x0, 0, 0], [0, y1 - y0, 0], [1, 1, 1], 1, { uv })
          : quad('glow', [x1, y0, z - dz], [x0 - x1, 0, 0], [0, y1 - y0, 0], [1, 1, 1], 1, { uv }),
      trim = (P, w = 0.16, t = 0.12, c = [0.62, 0.72, 0.7]) => {
        for (let i = 0; i < P.length - 1; i++)
          bar([P[i][0], P[i][1], z + f * 0.03], [P[i + 1][0], P[i + 1][1], z + f * 0.03], w, t, c, K.PAINT, [0, 0, 1], {
            d: 10
          })
      },
      arc = (cx, cy, r, a0, a1, n, ky = 1) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = a0 + ((a1 - a0) * i) / n
          return [cx + Math.cos(a) * r, cy + Math.sin(a) * r * ky]
        })
    if (south) {
      pane(-1.8, 1.8, 5.2, 8.7, 'win_c')
      pane(-1.75, 1.75, 3.45, 5.2, 'win_f')
      pane(-3.8, -1.8, 4.2, 8.7, 'win_l')
      pane(1.8, 3.8, 4.2, 8.7, 'win_r')
      trim(arc(0, 3.72, 1.42, 0, Math.PI, 20), 0.2)
      trim(
        [
          [-1.5, 5.3],
          [1.5, 5.3],
          [1.5, 7.75],
          [0.8, 8.1],
          [0, 8.2],
          [-0.8, 8.1],
          [-1.5, 7.75],
          [-1.5, 5.3]
        ],
        0.14
      )
      for (const s of [-1, 1])
        trim(
          [
            [s * 2.0, 4.55],
            [s * 3.32, 4.55],
            ...arc(0, 4.6, 3.35, s > 0 ? 0 : Math.PI, s > 0 ? 0.93 : Math.PI - 0.93, 9, 1.05),
            [s * 2.0, 4.55]
          ],
          0.14
        )
      lights.push({ t: 'day', p: [0, 6.6, z + f * 0.05], n: [0, -0.1, f], w: 5.6, h: 3.2, e: 0.9, c: [1, 1, 1] })
    } else {
      pane(-1.3, 1.3, 3.3, 7.5, 'win_n')
      pane(-3.9, -1.3, 3.3, 7.4, 'win_n')
      pane(1.3, 3.9, 3.3, 7.4, 'win_n')
      trim(
        [
          [-1.05, 3.6],
          [1.05, 3.6],
          [1.05, 6.9],
          [0.55, 7.1],
          [-0.55, 7.1],
          [-1.05, 6.9],
          [-1.05, 3.6]
        ],
        0.14
      )
      for (const s of [-1, 1])
        trim(
          [
            [s * 1.45, 3.6],
            ...arc(0, 3.6, 3.6, s > 0 ? 0 : Math.PI, s > 0 ? 1.155 : Math.PI - 1.155, 12),
            [s * 1.45, 3.6]
          ],
          0.14
        )
      lights.push({ t: 'day', p: [0, 5.4, z + f * 0.05], n: [0, -0.1, f], w: 6.2, h: 3.0, e: 0.35, c: [1, 1, 1] })
    }
    for (const s of [-1, 1])
      for (const c of [5.6, 8.1, 10.6]) {
        pane(s * c - 1.05, s * c + 1.05, 3.5, 6.1, 'win_a')
        trim(
          [
            [s * c - 0.95, 3.6],
            [s * c + 0.95, 3.6],
            [s * c + 0.95, 5.5],
            ...arc(s * c, 5.42, 0.95, 0.1, Math.PI - 0.1, 8, 0.5),
            [s * c - 0.95, 5.5],
            [s * c - 0.95, 3.6]
          ],
          0.16
        )
      }
    // stone band and pilasters
    box(-AW, 2.95, z, AW, 3.12, z + f * 0.09, [0.6, 0.7, 0.68], K.PLASTER, f > 0 ? 'zxX' : 'ZxX', { d: 9 })
    for (const s of [-1, 1]) {
      box(s * 3.95, 0, z, s * 4.5, 9.4, z + f * 0.16, AQUA, K.PLASTER, f > 0 ? 'yz' : 'yZ', { d: 9 })
      box(s * 3.85, 8.2, z, s * 4.6, 8.34, z + f * 0.22, AQUA, K.PLASTER, f > 0 ? 'z' : 'Z', { d: 9 })
    }
    // the doors: dark wood, glass above, steel kick plates
    f > 0
      ? quad('photo', [-1.72, 0, z - 0.16], [3.44, 0, 0], [0, 2.62, 0], AC('door'), 0, { uv: A('door'), d: 26 })
      : quad('photo', [1.72, 0, z + 0.16], [-3.44, 0, 0], [0, 2.62, 0], AC('door'), 0, { uv: A('door'), d: 26 })
    for (let i = 0; i < 4; i++) {
      const w = 0.86,
        x = -1.72 + i * w,
        a = x + 0.15 * w,
        b = x + 0.85 * w
      const q = A('win_a'),
        h = (q[2] - q[0]) / 2,
        u = [0, 1, 2, 1][i]
      pane(a, b, 1.06, 2.38, 'win_a', [q[0] + u * h, q[1], q[0] + (i < 2 ? u + 1 : u - 1) * h, q[3]], -0.155)
    }
    for (const s of [-1, 1]) box(s * 1.72, 0, z - f * 0.16, s * 1.8, 2.7, z + f * 0.07, BROWN, K.WOOD, 'y', { d: 14 })
    box(-1.8, 2.62, z - f * 0.16, 1.8, 2.76, z + f * 0.07, BROWN, K.WOOD, '', { d: 14 })
    walls.push([-AW, Math.min(z, z - f), AW, Math.max(z, z - f)])
  }
  endWall(-0.25, 1, false)
  endWall(LEN + 0.25, -1, true)
  // clock, exit signs, the long banner with a drawing of the front
  const disc = (x, y, z, r, n, f) => {
    const g = M.photo,
      a = g.nv,
      uv = A(n),
      p = patch(2 * r, 2 * r, 20),
      m = 28
    g.p.push(x, y, z)
    g.n.push(0, 0, f)
    g.t.push((uv[0] + uv[2]) / 2, (uv[1] + uv[3]) / 2)
    g.q.push({ r: p, s: 0.5, t: 0.5 })
    g.c.push(...AC(n), 0)
    for (let i = 0; i <= m; i++) {
      const t = (i / m) * Math.PI * 2,
        C = Math.cos(t),
        S = Math.sin(t)
      g.p.push(x + C * r * f, y + S * r, z)
      g.n.push(0, 0, f)
      g.t.push(uv[0] + (uv[2] - uv[0]) * (0.5 + C * 0.5), uv[1] + (uv[3] - uv[1]) * (0.5 - S * 0.5))
      g.q.push({ r: p, s: 0.5 + C / 2, t: 0.5 + S / 2 })
      g.c.push(...AC(n), 0)
    }
    for (let i = 1; i <= m; i++) g.i.push(a, a + i, a + i + 1)
    g.nv += m + 2
  }
  disc(0, 8.05, -0.12, 0.42, 'clock', 1)
  lathe(0, 8.05, -0.2, [[0, 0]], DARK, null)
  const banner = (z, f, n) => {
    quad('photo', f > 0 ? [-2.35, 4.95, z + 0.01] : [2.35, 4.95, z - 0.01], [f * 4.7, 0, 0], [0, 1.5, 0], AC(n), 0, {
      uv: A(n),
      d: 20
    })
  }
  for (const z of [LEN - 9.6]) {
    banner(z, -1, 'ban_h')
    banner(z, 1, 'ban_h2')
    for (const x of [-2.2, 2.2])
      box(x - 0.004, 6.45, z - 0.004, x + 0.004, chordY(x), z + 0.004, DARK, 0, 'yY', { d: 3 })
  }
  for (const [z, f] of [
    [-0.14, 1],
    [LEN + 0.14, -1]
  ])
    quad('glow', f > 0 ? [2.0, 2.45, z] : [-1.98 + 0.0, 2.45, z], [f * 0.46, 0, 0], [0, 0.24, 0], [1, 1, 1], 4, {
      uv: A('exit')
    })
  // cooker-hood of pipes over the door as in the hall: two thick white ducts that follow the roof
  for (const [r, off, y] of [
    [0.24, 0.55, 8.75],
    [0.22, 0.42, 8.12]
  ]) {
    const P = [
        [-8.6, 4.4],
        [-5.4, y - 0.35],
        [-3.9, y],
        [3.9, y],
        [5.4, y - 0.35],
        [8.6, 4.4]
      ].map(([x, yy]) => [x, yy, off]),
      g = M.paint
    void g
    const ref = quad('paint', [-4, y - 0.9, 0.0], [0.01, 0, 0], [0, 0.01, 0], [0.62, 0.72, 0.7], 0, { d: 4 })
    tube(P, r, [0.6, 0.71, 0.68], ref, { nu: 14, end: 1, k: K.ROUND })
  }

  yield
  // ---- place the light map rectangles: shelves of falling height
  const pad = 2,
    W = LM,
    order = rects.slice().sort((a, b) => b.h - a.h || b.w - a.w)
  let x = pad,
    y = pad,
    hh = 0
  for (const r of order) {
    if (x + r.w + pad > W) {
      x = pad
      y += hh + pad
      hh = 0
    }
    if (!hh) hh = r.h
    r.x = x
    r.y = y
    x += r.w + pad
  }
  const used = y + hh + pad
  for (const [nm, g] of Object.entries(M))
    if (nm !== 'glass')
      for (let i = 0; i < g.i.length; i += 3) {
        const [a, b, c] = [g.i[i] * 3, g.i[i + 1] * 3, g.i[i + 2] * 3],
          P = g.p,
          ux = P[b] - P[a],
          uy = P[b + 1] - P[a + 1],
          uz = P[b + 2] - P[a + 2],
          vx = P[c] - P[a],
          vy = P[c + 1] - P[a + 1],
          vz = P[c + 2] - P[a + 2],
          N = g.n
        if (
          (uy * vz - uz * vy) * (N[a] + N[b] + N[c]) +
            (uz * vx - ux * vz) * (N[a + 1] + N[b + 1] + N[c + 1]) +
            (ux * vy - uy * vx) * (N[a + 2] + N[b + 2] + N[c + 2]) <
          0
        ) {
          const t = g.i[i + 1]
          g.i[i + 1] = g.i[i + 2]
          g.i[i + 2] = t
        }
      }
  for (const g of Object.values(M)) {
    const o = new Float32Array(g.nv * 2)
    g.q.forEach((q, i) => {
      const r = q && q.r
      if (r) {
        o[i * 2] = (r.x + 0.5 + q.s * (r.w - 1)) / W
        o[i * 2 + 1] = (r.y + 0.5 + q.t * (r.h - 1)) / LMH
      } else o[i * 2] = o[i * 2 + 1] = -1
    })
    g.q = o
    g.p = new Float32Array(g.p)
    g.n = new Float32Array(g.n)
    g.t = new Float32Array(g.t)
    g.c = new Float32Array(g.c)
    g.i = new Uint32Array(g.i)
  }
  void opt
  return { M, walls, spots, lights, folk, used, rects }
}
