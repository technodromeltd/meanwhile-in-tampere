import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { material } from './kit.js'

// Fish of Tammerkoski, built and painted here. One metre long, the head at +x, the back up; scaled to the centimetres of the catch.
// The body is a row of ovals. One flank is painted and used on both sides; the fins have their own row in the same picture.
const W = 512,
  H = 320, // the flank; the fins lie below it
  S = [0, 0.012, 0.035, 0.07, 0.12, 0.18, 0.26, 0.36, 0.47, 0.58, 0.68, 0.77, 0.84, 0.885],
  SHAPE = {
    trout: {
      up: [0, 0.014, 0.028, 0.044, 0.062, 0.077, 0.092, 0.101, 0.099, 0.086, 0.066, 0.049, 0.042, 0.044],
      low: [0, 0.014, 0.027, 0.04, 0.059, 0.077, 0.095, 0.107, 0.103, 0.083, 0.058, 0.041, 0.037, 0.04],
      side: [0, 0.012, 0.022, 0.032, 0.043, 0.051, 0.058, 0.061, 0.058, 0.049, 0.036, 0.024, 0.014, 0.008]
    },
    perch: {
      up: [0, 0.014, 0.03, 0.052, 0.082, 0.115, 0.138, 0.14, 0.125, 0.1, 0.072, 0.048, 0.039, 0.04],
      low: [0, 0.014, 0.028, 0.046, 0.068, 0.088, 0.107, 0.116, 0.109, 0.086, 0.057, 0.039, 0.034, 0.037],
      side: [0, 0.012, 0.022, 0.034, 0.047, 0.057, 0.064, 0.065, 0.059, 0.047, 0.033, 0.021, 0.013, 0.008]
    },
    zander: {
      up: [0, 0.011, 0.021, 0.034, 0.052, 0.069, 0.082, 0.085, 0.079, 0.068, 0.054, 0.042, 0.035, 0.036],
      low: [0, 0.012, 0.023, 0.034, 0.048, 0.062, 0.076, 0.083, 0.078, 0.062, 0.046, 0.034, 0.03, 0.033],
      side: [0, 0.01, 0.018, 0.027, 0.038, 0.047, 0.053, 0.054, 0.05, 0.041, 0.03, 0.02, 0.012, 0.007]
    }
  }
SHAPE.rainbow = SHAPE.trout
const at = (row, s) => {
  for (let i = 1; i < S.length; i++)
    if (s <= S[i]) return row[i - 1] + ((row[i] - row[i - 1]) * (s - S[i - 1])) / (S[i] - S[i - 1])
  return row[S.length - 1]
}
function body(P) {
  const R = 20,
    N = 30,
    pos = [],
    uv = [],
    idx = []
  for (let i = 0; i <= N; i++) {
    const t = i / N,
      s = 0.885 * t ** 1.35, // closer together at the head
      a = at(P.up, s),
      b = at(P.low, s),
      w = at(P.side, s)
    for (let j = 0; j <= R; j++) {
      const q = (j / R) * Math.PI * 2, // from the belly round over the back
        c = -Math.cos(q)
      pos.push(0.5 - s, c > 0 ? c * a : c * b, Math.sin(q) * w * (1 - 0.18 * Math.max(0, c)))
      uv.push(s / 0.885, 1 - ((1 - (c + 1) / 2) * H) / W)
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < R; j++) {
      const k = i * (R + 1) + j
      idx.push(k, k + 1, k + R + 1, k + 1, k + R + 2, k + R + 1)
    }
  return make(pos, uv, idx)
}
function make(pos, uv, idx) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
// a fin between its root (n points) and its edge; cell: which of the five pictures
function fin(root, edge, cell) {
  const pos = [],
    uv = [],
    idx = [],
    n = root.length,
    M = 3
  for (let j = 0; j <= M; j++)
    for (let i = 0; i < n; i++) {
      const k = j / M
      for (let c = 0; c < 3; c++) pos.push(root[i][c] + (edge[i][c] - root[i][c]) * k)
      uv.push((cell + 0.04 + (0.92 * i) / (n - 1)) / 5, (1 - k) * 0.36 + 0.005)
    }
  for (let j = 0; j < M; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n)
    }
  return make(pos, uv, idx)
}
const line = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)))
function geometry(id, whole) {
  const P = SHAPE[id],
    top = (s) => at(P.up, s) * 0.96,
    low = (s) => at(P.low, s) * 0.96,
    g = [body(P)],
    back = (s0, s1, h, sweep, cell, side = 1, n = 9) =>
      g.push(
        fin(
          line(n, (t) => [0.5 - s0 - (s1 - s0) * t, side * (side > 0 ? top : low)(s0 + (s1 - s0) * t), 0]),
          line(n, (t) => [
            0.5 - s0 - (s1 - s0) * t - sweep * (1 - 0.35 * t),
            side * ((side > 0 ? top : low)(s0 + (s1 - s0) * t) + h(t)),
            0
          ]),
          cell
        )
      ),
    pair = (s, y, len, wide, out, cell) => {
      for (const k of [-1, 1]) {
        const z = k * at(P.side, s) * 0.86,
          root = line(5, (t) => [0.5 - s - wide * 0.45 * t, -low(s) * y - 0.004 * t, z])
        g.push(
          fin(
            root,
            line(5, (t) => [
              0.5 - s - len * (0.62 + 0.38 * Math.sin(t * 2.6 + 0.4)) - wide * 0.3 * t,
              -low(s) * y - len * (0.24 + 0.5 * t),
              z + k * len * out
            ]),
            cell
          )
        )
      }
    }
  const salmon = id === 'trout' || id === 'rainbow'
  if (salmon) {
    back(0.42, 0.54, (t) => 0.072 - 0.034 * t + 0.01 * Math.sin(t * 3), 0.03, 0)
    back(0.675, 0.76, (t) => 0.034 * (1 - t) * (1 - t) + 0.02 * (1 - t), 0.018, 2, -1)
    // the small soft fin that tells a wild fish; where it was clipped only a low scar is left
    back(0.71, 0.745, whole ? (t) => 0.047 - 0.01 * t : () => 0.005, whole ? 0.038 : 0.001, 3, 1, 6)
  } else {
    const h = id === 'perch' ? 0.085 : 0.068
    back(0.27, 0.5, (t) => h * Math.sin(Math.min(1, t * 2.4 + 0.35) * 1.57) * (1 - 0.72 * t * t), 0.02, 0, 1, 13)
    back(0.53, 0.7, (t) => h * (0.78 - 0.5 * t), 0.02, id === 'perch' ? 3 : 0)
    back(0.66, 0.74, (t) => 0.055 * (1 - 0.6 * t), 0.02, 2, -1)
  }
  pair(0.2, 0.52, 0.098, 0.05, 0.3, 2)
  pair(salmon ? 0.49 : 0.25, 0.94, 0.072, 0.045, 0.1, 2)
  // the tail
  const fork = id === 'rainbow' ? 0.02 : id === 'trout' ? 0.012 : 0.034,
    th = id === 'zander' ? 0.078 : 0.088
  g.push(
    fin(
      line(13, (t) => [-0.383, (t * 2 - 1) * 0.04, 0]),
      line(13, (t) => {
        const k = t * 2 - 1
        return [-0.5 + fork * (1 - k * k) + 0.016 * k ** 6, k * th, 0]
      }),
      1
    )
  )
  // eyes stand out a little
  for (const k of [-1, 1]) {
    const e = new T.SphereGeometry(id === 'zander' ? 0.0125 : 0.0115, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      p = e.attributes.position,
      u = e.attributes.uv
    for (let i = 0; i < p.count; i++) u.setXY(i, 0.9 + p.getX(i) * 6.6, 0.18 + p.getZ(i) * 12)
    e.rotateX((k * Math.PI) / 2)
    e.scale(1, 1, 0.5)
    e.translate(0.5 - 0.066, at(P.up, 0.066) * 0.42, k * at(P.side, 0.066) * 0.9)
    g.push(e)
  }
  const all = mergeGeometries(g)
  for (const q of g) q.dispose()
  return all
}
// ---- the picture
function paint(id) {
  const c = document.createElement('canvas')
  c.width = c.height = W
  const g = c.getContext('2d'),
    X = (s) => (s / 0.885) * W
  let seed = { trout: 5, rainbow: 11, perch: 17, zander: 23 }[id]
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    dot = (x, y, a, color, alpha = 1, flat = 1) => {
      g.globalAlpha = alpha
      g.fillStyle = color
      g.beginPath()
      g.ellipse(x, y, a, a * flat, 0, 0, 7)
      g.fill()
      g.globalAlpha = 1
    },
    grad = (stops) => {
      const q = g.createLinearGradient(0, 0, 0, H)
      for (const [t, v] of stops) q.addColorStop(t, v)
      g.fillStyle = q
      g.fillRect(0, 0, W, H)
    }
  grad(
    {
      trout: [
        [0, '#4a4226'],
        [0.14, '#6b5d2f'],
        [0.32, '#a18540'],
        [0.52, '#d1a550'],
        [0.72, '#e6c67d'],
        [0.88, '#f1e4bd'],
        [1, '#f6f0dc']
      ],
      rainbow: [
        [0, '#2c3830'],
        [0.18, '#4b5a4b'],
        [0.36, '#8d9a8d'],
        [0.5, '#b58f8d'],
        [0.62, '#b9a9a4'],
        [0.76, '#ccd0cb'],
        [1, '#e9eae4']
      ],
      perch: [
        [0, '#232a17'],
        [0.2, '#3f4a22'],
        [0.48, '#7f8a3c'],
        [0.72, '#bcb878'],
        [0.9, '#e0dcc4'],
        [1, '#eceade']
      ],
      zander: [
        [0, '#2f3226'],
        [0.22, '#57583f'],
        [0.48, '#97936f'],
        [0.7, '#c4c2ab'],
        [1, '#e6e5dc']
      ]
    }[id]
  )
  // scales: short arcs, seen only close by
  g.lineWidth = 0.8
  for (let y = 8; y < H; y += 5)
    for (let x = X(0.2) + (y % 10 ? 0 : 4); x < W; x += 8) {
      g.strokeStyle = r() < 0.5 ? '#fff6d8' : '#1d1a10'
      g.globalAlpha = 0.05 + 0.09 * r()
      g.beginPath()
      g.arc(x, y, 4, 1.9, 4.4)
      g.stroke()
    }
  g.globalAlpha = 1
  if (id === 'rainbow') {
    // the pink band that names it
    const q = g.createLinearGradient(0, H * 0.4, 0, H * 0.66)
    q.addColorStop(0, '#c4566000')
    q.addColorStop(0.5, '#c45660')
    q.addColorStop(1, '#c4566000')
    g.globalAlpha = 0.75
    g.fillStyle = q
    g.fillRect(X(0.06), H * 0.38, W, H * 0.3)
    g.globalAlpha = 1
    for (let i = 0; i < 260; i++) {
      const t = r() ** 1.5
      dot(X(0.05) + r() * W, 8 + t * H * 0.56, 1.3 + r() * 1.7, '#15170f', 0.85)
    }
  }
  if (id === 'trout') {
    const put = []
    const far = (x, y, d) => put.every(([a, b]) => Math.hypot(a - x, b - y) > d)
    for (let i = 0; i < 16; i++) {
      // red ones with a pale edge, near the middle line
      const x = X(0.25) + (i / 16) * (W - X(0.3)) + r() * 14,
        y = H * (0.45 + 0.2 * r())
      put.push([x, y])
      dot(x, y, 7.6, '#e6d3a0', 0.72)
      dot(x, y, 4.3, '#b3261a')
    }
    for (let i = 0; i < 700 && put.length < 104; i++) {
      const x = X(0.055) + r() * (W - X(0.06)),
        y = 12 + r() ** 1.2 * H * 0.62
      if (!far(x, y, 14)) continue
      put.push([x, y])
      const a = (x < X(0.2) ? 2.2 : 3) + r() * 1.9
      dot(x, y, a + 2.6, '#d8bd7c', 0.42)
      dot(x, y, a, '#14110a', 0.94, 0.9 + 0.2 * r())
    }
  }
  if (id === 'perch')
    for (let i = 0; i < 7; i++) {
      // dark bars that run out towards the belly
      const x = X(0.25 + i * 0.096),
        q = g.createLinearGradient(0, 0, 0, H * 0.78)
      q.addColorStop(0, '#171b0e')
      q.addColorStop(0.55, '#1f2612d0')
      q.addColorStop(1, '#1f261200')
      g.fillStyle = q
      g.beginPath()
      const w = 13 - i * 0.8
      g.moveTo(x - w, 0)
      g.lineTo(x + w, 0)
      g.quadraticCurveTo(x + w * 0.9, H * 0.4, x + 1 + (i % 2) * 3, H * (0.68 + 0.1 * r()))
      g.quadraticCurveTo(x - w * 0.9, H * 0.4, x - w, 0)
      g.fill()
    }
  if (id === 'zander')
    for (let i = 0; i < 90; i++)
      dot(X(0.24 + (i % 9) * 0.07) + (r() - 0.5) * 20, r() * H * 0.52, 3 + r() * 6, '#25281b', 0.2, 1.7)
  // the head: smooth, gill cover, jaw
  const head = g.createLinearGradient(0, 0, 0, H)
  for (const [t, v] of {
    trout: [
      [0, '#4a4226'],
      [0.35, '#917a40'],
      [0.62, '#cfab62'],
      [1, '#efe3c0']
    ],
    rainbow: [
      [0, '#2e3a31'],
      [0.35, '#737f74'],
      [0.58, '#b98c88'],
      [1, '#dfe0d8']
    ],
    perch: [
      [0, '#272d18'],
      [0.45, '#6f7838'],
      [1, '#dcd6b4']
    ],
    zander: [
      [0, '#33352a'],
      [0.5, '#8a8665'],
      [1, '#dcdacb']
    ]
  }[id])
    head.addColorStop(t, v)
  g.globalAlpha = 0.72
  g.fillStyle = head
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(X(0.15), 0)
  g.quadraticCurveTo(X(0.235), H * 0.55, X(0.15), H)
  g.lineTo(0, H)
  g.fill()
  g.globalAlpha = 1
  if (id === 'trout' || id === 'rainbow')
    for (let i = 0; i < 15; i++) dot(X(0.045 + 0.12 * r()), H * (0.1 + 0.42 * r()), 1.6 + r() * 2, '#15120b', 0.8)
  g.lineCap = 'round'
  const stroke = (w, color, a, ...p) => {
    g.globalAlpha = a
    g.strokeStyle = color
    g.lineWidth = w
    g.beginPath()
    g.moveTo(p[0], p[1])
    g.quadraticCurveTo(...p.slice(2))
    g.stroke()
    g.globalAlpha = 1
  }
  stroke(5, '#1c150c', 0.7, X(0.148), H * 0.2, X(0.232), H * 0.56, X(0.14), H * 0.95)
  stroke(2, '#f1e3b6', 0.45, X(0.143), H * 0.22, X(0.226), H * 0.56, X(0.135), H * 0.93)
  stroke(2.4, '#1c150c', 0.4, X(0.108), H * 0.36, X(0.15), H * 0.55, X(0.1), H * 0.78)
  stroke(4, '#150f0a', 0.85, 0, H * 0.56, X(0.04), H * 0.6, X(0.088), H * 0.74)
  stroke(1.4, '#efdfb4', 0.5, 0, H * 0.53, X(0.04), H * 0.565, X(0.086), H * 0.69)
  // the line along the flank
  stroke(1.5, '#2a2415', 0.4, X(0.2), H * 0.42, X(0.5), H * 0.5, W, H * 0.5)
  // ---- fins: five pictures side by side, the root at the top
  const cells = {
      trout: ['#94793a', '#7f6a30', '#d9a04c', '#a9823f'],
      rainbow: ['#7b8378', '#76806f', '#c7b6a4', '#8b9188'],
      perch: ['#5d5f38', '#c65a25', '#d3521f', '#8f8a4a'],
      zander: ['#8f8b6b', '#8a8465', '#c9bd97', '#8f8b6b']
    }[id],
    cw = W / 5,
    y0 = W * 0.625,
    hh = W - y0
  cells.forEach((color, k) => {
    const q = g.createLinearGradient(0, y0, 0, W)
    q.addColorStop(0, color)
    q.addColorStop(1, '#' + new T.Color(color).multiplyScalar(k === 2 ? 1.15 : 0.62).getHexString())
    g.fillStyle = q
    g.fillRect(k * cw, y0, cw + 1, hh)
    g.save()
    g.beginPath()
    g.rect(k * cw, y0, cw, hh)
    g.clip()
    if (k !== 3 || id === 'perch')
      for (let i = 0; i <= 15; i++) {
        stroke(
          1.6,
          '#1a150b',
          0.42,
          k * cw + (i / 15) * cw,
          y0,
          k * cw + (i / 15) * cw + 2,
          y0 + hh / 2,
          k * cw + (i / 15) * cw,
          W
        )
        stroke(
          1,
          '#fff0c8',
          0.22,
          k * cw + (i / 15) * cw + 3,
          y0,
          k * cw + (i / 15) * cw + 5,
          y0 + hh / 2,
          k * cw + (i / 15) * cw + 3,
          W
        )
      }
    if ((id === 'trout' && k === 0) || (id === 'rainbow' && k < 2) || (id === 'zander' && k < 2))
      for (let i = 0; i < 20; i++) dot(k * cw + r() * cw, y0 + r() * hh * 0.85, 3.2, '#14110a', 0.8)
    if (id === 'trout' && k === 3) {
      dot(k * cw + cw * 0.5, W - 12, 34, '#d8441f', 0.95, 0.9)
      dot(k * cw + cw * 0.35, y0 + hh * 0.4, 6, '#17130b', 0.85)
    }
    if (id === 'perch' && k === 0) dot(k * cw + cw * 0.9, y0 + hh * 0.5, 13, '#14140c', 0.9, 2)
    g.restore()
  })
  // the eye
  const ex = W * 0.9,
    ey = W * 0.82
  g.fillStyle = { trout: '#a98137', rainbow: '#b9ac86', perch: '#c98a2b', zander: '#b7b59c' }[id]
  g.fillRect(4 * cw, y0, cw, hh)
  dot(ex, ey, 40, '#3a2c12', 0.75)
  dot(ex, ey, 34, { trout: '#c59a45', rainbow: '#cfc298', perch: '#dd9a30', zander: '#cfcdb4' }[id])
  dot(ex, ey, 21, '#07080a')
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
// ---- one of each is enough: two catches never hang side by side, the kept ones are copies
const made = new Map()
export function fishModel(id, whole) {
  const key = id + (whole ? 1 : 0)
  if (!made.has(key)) {
    const bend = { value: new T.Vector3(0, 0, 0) }, // strength of the swing, its phase, a lasting curve
      mat = material(
        {
          map: paint(id),
          roughness: 0.3,
          metalness: id === 'rainbow' ? 0.22 : 0.08,
          side: T.DoubleSide
        },
        0.12,
        'fish',
        (s) => {
          s.uniforms.uBend = bend
          s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nuniform vec3 uBend;')
            .replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\nfloat q_=clamp(.5-position.x,0.,1.); transformed.z+=uBend.x*sin(uBend.y-q_*4.4)*(.1+q_*q_)+uBend.z*(q_-.42)*(q_-.42);'
            )
        }
      ),
      mesh = new T.Mesh(geometry(id, whole), mat)
    mat.fill = 0.16 // the wet flank gives back light of the sky and the water
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.bend = bend.value
    made.set(key, mesh)
  }
  return made.get(key)
}
/** a copy for the bucket: it keeps still, in a bow */
export function stiff(mesh) {
  const g = mesh.geometry.clone(),
    p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const q = 0.5 - p.getX(i)
    p.setZ(i, p.getZ(i) + 0.5 * (q - 0.3) * (q - 0.3))
  }
  const m = new T.Mesh(
    g,
    (mesh.still ||= material({ map: mesh.material.map, roughness: 0.34, side: T.DoubleSide }, 0.12))
  )
  m.castShadow = m.receiveShadow = true
  return m
}
