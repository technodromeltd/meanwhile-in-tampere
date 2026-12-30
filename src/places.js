import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { QUAL } from './quality.js'
import { U } from './shared.js'
import { PATIO, HUTS, XM, TAXI, level } from './townlist.js'
import { railWires, portals, masts } from './trains.js'
import { LAMPS } from './lamps.js'
import { ROOMS } from './shippaint.js'
// Well known places built from plain shapes: the bus canopies of Keskustori, the market, terraces and ships of Laukontori, the pylons and cables of
// Laukonsilta and Vuolteensilta. Positions and sizes are measured in the city's aerial photographs of 2022 and 2025. props3d.js draws all of it.
const LOW = QUAL.low,
  { sin, cos, atan2, hypot, abs, min, max, PI } = Math,
  TAU = PI * 2
let sd = 7
const rnd = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646
// ---- small kit: every piece is a list entry with colour and own light (aE) per vertex
const paint = (g, c, e = 0) => {
  g = g.index ? g.toNonIndexed() : g
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set(c, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(e), 1))
  return g
}
const bare = (g, c, e) => {
  g = paint(g, c, e)
  g.deleteAttribute('uv')
  return g
}
const box = (w, h, d, x, y, z, c, e) => bare(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, e),
  cyl = (r0, r1, h, n, x, y, z, c, e) =>
    bare(new THREE.CylinderGeometry(r1, r0, h, n, 1).translate(x, y + h / 2, z), c, e)
const up = new THREE.Vector3(0, 1, 0),
  rod = (a, b, r, c, n = 6, e = 0, r1 = r) => {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      d = B.clone().sub(A),
      l = d.length()
    return bare(
      new THREE.CylinderGeometry(r1, r, l, n, 1)
        .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.divideScalar(l)))
        .translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2),
      c,
      e
    )
  }
const quads = (Q, c, e, two) => {
  const P = [],
    N = [],
    a = new THREE.Vector3(),
    b = new THREE.Vector3()
  for (const q of Q) {
    a.set(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2])
    b.set(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2])
    a.cross(b).normalize()
    const L = q.length > 3 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]
    for (const i of L) {
      P.push(...q[i])
      N.push(a.x, a.y, a.z)
    }
    if (two)
      for (const i of L.slice().reverse()) {
        P.push(...q[i])
        N.push(-a.x, -a.y, -a.z)
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  return bare(g, c, e)
}
// a beam of w x h along a line of points in the plane x = const
const beam = (P, w, h, c) => {
  const Q = []
  for (let i = 0; i + 1 < P.length; i++) {
    const [x, y, z] = P[i],
      [, y1, z1] = P[i + 1],
      l = x - w / 2,
      r = x + w / 2
    Q.push(
      [[l, y - h, z], [l, y - h, z1].map((v, k) => (k === 1 ? y1 - h : v)), [l, y1, z1], [l, y, z]],
      [
        [r, y, z],
        [r, y1, z1],
        [r, y1 - h, z1],
        [r, y - h, z]
      ],
      [
        [l, y - h, z],
        [r, y - h, z],
        [r, y1 - h, z1],
        [l, y1 - h, z1]
      ]
    )
  }
  return quads(Q, c, 0, true)
}
const STEEL = [0.105, 0.128, 0.115],
  DARK = [0.03, 0.033, 0.035],
  WHITE = [0.8, 0.8, 0.77],
  GREY = [0.34, 0.35, 0.35],
  WOOD = [0.3, 0.2, 0.12],
  RED = [0.36, 0.028, 0.026],
  BLUE = [0.02, 0.09, 0.34],
  WARM = [1, 0.84, 0.6]
// ---- printed things share one picture: x, y, w, h of 1024
const ART = {
    time: [0, 0, 512, 716],
    ad: [512, 0, 512, 716],
    KAHVILA: [0, 720, 512, 72],
    'MUIKUT & LOHTA': [512, 720, 512, 72],
    MUSTAMAKKARA: [0, 796, 512, 72],
    JÄÄTELÖ: [512, 796, 512, 72],
    'LETUT & VOHVELIT': [0, 872, 512, 72],
    KAUPPAHALLI: [512, 872, 512, 72],
    nysse: [0, 948, 256, 72],
    MARJAT: [256, 948, 256, 72],
    TORIPARKKI: [512, 948, 512, 72],
    'GLÖGI & PIPARIT': [0, 1030, 512, 72],
    KÄSITÖITÄ: [512, 1030, 512, 72],
    VILLASUKAT: [0, 1106, 512, 72],
    LEIVONNAISIA: [512, 1106, 512, 72],
    JOULULAHJAT: [0, 1182, 512, 72],
    JOULUTORI: [512, 1182, 512, 72],
    GRILLI: [0, 1258, 512, 72],
    'KAHVIA & PULLAA': [512, 1258, 512, 72],
    TAKSI: [0, 1334, 250, 72],
    ban0: [260, 1334, 74, 400],
    ban1: [338, 1334, 74, 400],
    menu: [420, 1334, 290, 400],
    dir: [716, 1334, 308, 150],
    col: [716, 1490, 308, 244],
    mint: [0, 1412, 250, 322],
    PYYNIKKI: [0, 1744, 384, 60],
    RATINA: [388, 1744, 300, 60],
    HATANPÄÄ: [0, 1808, 400, 60],
    TARJANNE: [404, 1808, 400, 60],
    TAMPERE: [692, 1744, 330, 60],
    TAMPERE_: [808, 1808, 214, 60],
    VIIKINSAARI: [0, 1872, 520, 60]
  },
  AH = 1936
const INK = {
  KAHVILA: ['#7a1518', '#fff4e2'],
  'MUIKUT & LOHTA': ['#123f6b', '#ffffff'],
  MUSTAMAKKARA: ['#a01818', '#fff'],
  JÄÄTELÖ: ['#f4efe6', '#c2255c'],
  'LETUT & VOHVELIT': ['#e3a91c', '#3a2206'],
  KAUPPAHALLI: ['#20332a', '#f3e2b0'],
  MARJAT: ['#2c5e2a', '#fff'],
  TORIPARKKI: ['#223', '#fff'],
  'GLÖGI & PIPARIT': ['#2a1a10', '#ffe2a8'],
  KÄSITÖITÄ: ['#2a1a10', '#ffe2a8'],
  VILLASUKAT: ['#4a0f12', '#fff1d8'],
  LEIVONNAISIA: ['#4a0f12', '#fff1d8'],
  JOULULAHJAT: ['#17301f', '#ffe9b8'],
  JOULUTORI: ['#5c0f12', '#ffe9b8'],
  GRILLI: ['#1d3a17', '#b6e04a'],
  'KAHVIA & PULLAA': ['#8c1420', '#fff'],
  TAKSI: ['#f4c415', '#141414']
}
function art() {
  const c = document.createElement('canvas'),
    s = LOW ? 0.5 : 1
  c.width = 1024 * s
  c.height = AH * s
  const x = c.getContext('2d')
  x.scale(s, s)
  const T = (t, X, Y, f, col, al = 'left') => {
      x.font = f
      x.fillStyle = col
      x.textAlign = al
      x.fillText(t, X, Y)
    },
    F = 'Helvetica, Arial, sans-serif'
  // timetable: header, line numbers, minute columns, route line
  x.fillStyle = '#f7f8f6'
  x.fillRect(0, 0, 512, 716)
  x.fillStyle = '#0b3f93'
  x.fillRect(0, 0, 512, 92)
  T('Nysse', 22, 60, `italic 700 46px ${F}`, '#fff')
  T('Aikataulu  Timetable', 488, 42, `600 21px ${F}`, '#fff', 'right')
  T('Vyöhyke A', 488, 72, `20px ${F}`, '#cfe0ff', 'right')
  const L = [
    ['1', '#0f6cc0'],
    ['3', '#c21f2c'],
    ['8', '#1b7f4a'],
    ['20', '#6b3fa0']
  ]
  L.forEach(([n, k], i) => {
    x.fillStyle = k
    x.fillRect(22 + i * 74, 106, 62, 42)
    T(n, 53 + i * 74, 137, `700 30px ${F}`, '#fff', 'center')
  })
  T('Ma-Pe  Mon-Fri', 330, 137, `600 22px ${F}`, '#111')
  for (let h = 5; h < 24; h++) {
    const Y = 178 + (h - 5) * 20.5
    if (h & 1) {
      x.fillStyle = '#e4ebf5'
      x.fillRect(16, Y - 16, 480, 20.5)
    }
    T(String(h).padStart(2, '0'), 24, Y, `700 17px ${F}`, '#0b3f93')
    const n = h > 6 && h < 19 ? 6 : 3
    for (let i = 0; i < n; i++)
      T(String(((3 + ((h * 7) % 5) + i * (60 / n)) % 60) | 0).padStart(2, '0'), 76 + i * 70, Y, `16px ${F}`, '#161616')
  }
  x.strokeStyle = '#0f6cc0'
  x.lineWidth = 7
  x.beginPath()
  x.moveTo(34, 604)
  x.lineTo(150, 604)
  x.lineTo(200, 640)
  x.lineTo(478, 640)
  x.stroke()
  x.strokeStyle = '#c21f2c'
  x.beginPath()
  x.moveTo(34, 680)
  x.lineTo(210, 680)
  x.lineTo(262, 640)
  x.stroke()
  for (const [X, Y] of [
    [34, 604],
    [92, 604],
    [150, 604],
    [262, 640],
    [334, 640],
    [406, 640],
    [478, 640],
    [34, 680],
    [122, 680]
  ]) {
    x.fillStyle = '#fff'
    x.strokeStyle = '#222'
    x.lineWidth = 3
    x.beginPath()
    x.arc(X, Y, 7, 0, 7)
    x.fill()
    x.stroke()
  }
  // an advertisement without a real brand: a summer day by the lake
  const g = x.createLinearGradient(0, 0, 0, 716)
  g.addColorStop(0, '#6db7e8')
  g.addColorStop(0.45, '#f7d9a8')
  g.addColorStop(0.5, '#2f6f86')
  g.addColorStop(1, '#0f3646')
  x.fillStyle = g
  x.fillRect(512, 0, 512, 716)
  x.fillStyle = '#fff3c4'
  x.beginPath()
  x.arc(860, 230, 62, 0, 7)
  x.fill()
  x.fillStyle = '#24452f'
  x.beginPath()
  x.moveTo(512, 352)
  for (let i = 0; i <= 32; i++) x.lineTo(512 + i * 16, 330 - ((i * 37) % 23) - (i & 1 ? 18 : 0))
  x.lineTo(1024, 356)
  x.lineTo(512, 356)
  x.fill()
  x.fillStyle = '#c8412e'
  x.fillRect(600, 300, 74, 52)
  x.fillStyle = '#3a2520'
  x.beginPath()
  x.moveTo(590, 302)
  x.lineTo(637, 268)
  x.lineTo(684, 302)
  x.fill()
  T('Kesä järvellä', 768, 120, `700 62px Georgia, serif`, '#fff', 'center')
  T('Laivat Laukontorilta joka päivä', 768, 640, `600 29px ${F}`, '#fff', 'center')
  for (const k in INK) {
    const [X, Y, w, h] = ART[k]
    x.fillStyle = INK[k][0]
    x.fillRect(X, Y, w, h)
    let f = 54
    do x.font = `700 ${f}px ${F}`
    while (x.measureText(k).width > w - 36 && (f -= 2) > 20)
    T(k, X + w / 2, Y + h / 2 + f * 0.36, `700 ${f}px ${F}`, INK[k][1], 'center')
  }
  for (const k of ['PYYNIKKI', 'VIIKINSAARI', 'RATINA', 'HATANPÄÄ', 'TARJANNE', 'TAMPERE', 'TAMPERE_']) {
    const [X, Y, w, h] = ART[k],
      d = k === 'TARJANNE' || k === 'TAMPERE_'
    x.fillStyle = d ? '#303234' : '#e7e7e3'
    x.fillRect(X - 2, Y - 2, w + 4, h + 4)
    T(
      k.replace('_', ''),
      X + w / 2,
      Y + h * 0.77,
      `700 ${k === 'TAMPERE_' ? 38 : 48}px Georgia, "Times New Roman", serif`,
      d ? '#ece3c6' : '#17356e',
      'center'
    )
  } // names of the ships
  {
    const [X, Y, w, h] = ART.nysse
    x.fillStyle = '#101214'
    x.fillRect(X, Y, w, h)
    x.fillStyle = '#f2c313'
    x.fillRect(X, Y, w, 20)
    T('8  Atala', X + 14, Y + 43, `700 21px ${F}`, '#ffb52e')
    T('3', X + w - 16, Y + 43, `700 21px ${F}`, '#ffb52e', 'right')
    T('20 Pyynikki', X + 14, Y + 66, `700 21px ${F}`, '#ffb52e')
    T('7', X + w - 16, Y + 66, `700 21px ${F}`, '#ffb52e', 'right')
  }
  for (const [k, a, b, t, a2, sun, hill] of [
    ['ban0', '#0f5f73', '#fff6e6', 'TAMPEREEN KESÄ', '#e9925c', '#ffd98a', '#123b45'],
    ['ban1', '#17305c', '#ffffff', 'TORIPÄIVÄT', '#a63a3a', '#f3e3c4', '#101d38']
  ]) {
    const [X, Y, w, h] = ART[k],
      g = x.createLinearGradient(0, Y, 0, Y + h)
    g.addColorStop(0, a)
    g.addColorStop(0.62, a)
    g.addColorStop(1, a2)
    x.save()
    x.beginPath()
    x.rect(X, Y, w, h)
    x.clip()
    x.fillStyle = g
    x.fillRect(X, Y, w, h)
    x.fillStyle = sun
    x.beginPath()
    x.arc(X + w * 0.66, Y + h * 0.865, 15, 0, 7)
    x.fill()
    x.fillStyle = hill
    for (const [u, v, s, e] of [
      [4, 0.8, 6, 90],
      [14, 0.9, 14, 50],
      [31, 0.87, 5, 60],
      [40, 0.915, 20, 50],
      [62, 0.89, 12, 60]
    ])
      x.fillRect(X + u, Y + h * v, s, e)
    /* mill roofs and chimneys before the evening sun, water below */ x.fillStyle = b
    x.globalAlpha = 0.55
    for (let i = 0; i < 3; i++) x.fillRect(X + 6 + i * 5, Y + h * 0.955 + i * 5, w - 12 - i * 10, 1.6)
    x.globalAlpha = 1
    x.fillRect(X, Y, w, 5)
    x.restore()
    x.save()
    x.translate(X + w / 2 + 11, Y + h * 0.76)
    x.rotate(-PI / 2)
    x.font = `800 34px ${F}`
    x.textAlign = 'left'
    x.fillStyle = b
    x.fillText(t, 0, 0, h * 0.68)
    x.restore()
  }
  {
    const [X, Y, w, h] = ART.menu
    x.fillStyle = '#0c0d0e'
    x.fillRect(X, Y, w, h)
    x.fillStyle = '#c21f2c'
    x.fillRect(X + 85, Y + 18, 120, 38)
    T('GRILLI', X + 145, Y + 46, `800 27px ${F}`, '#fff', 'center')
    x.fillStyle = '#23292c'
    x.fillRect(X + 16, Y + 82, w - 32, h - 90)
    ;[
      'MUSTAMAKKARA|8,90',
      'PUOLUKKAHILLO|0,60',
      'NAKKI|1,80',
      '',
      'LIHAPIIRAKKA|3,00',
      '- NAKEILLA 3 KPL|5,00',
      '- MUSTALLA|5,00',
      '',
      'KAHVI JA PULLA|4,00',
      'JUOMAT 0,5 L|3,00',
      'JÄÄTELÖ|3,00',
      'VOHVELI|4,50'
    ].forEach((l, i) => {
      const [a, b] = l.split('|')
      T(a, X + 28, Y + 112 + i * 23.5, `700 17px ${F}`, '#f3f3ee')
      if (b) T(b, X + w - 28, Y + 112 + i * 23.5, `700 17px ${F}`, '#f3f3ee', 'right')
    })
  }
  {
    const [X, Y, w, h] = ART.dir
    x.fillStyle = '#fff'
    x.fillRect(X, Y, w, h)
    x.fillStyle = '#0d47a1'
    x.fillRect(X + 5, Y + 5, w - 10, h - 10)
    T('Keskusta', X + 84, Y + 58, `600 40px ${F}`, '#fff')
    T('Hervanta', X + 84, Y + 118, `600 40px ${F}`, '#fff')
    x.strokeStyle = '#fff'
    x.lineWidth = 9
    x.beginPath()
    x.moveTo(X + 42, Y + 66)
    x.lineTo(X + 42, Y + 24)
    x.moveTo(X + 26, Y + 40)
    x.lineTo(X + 42, Y + 22)
    x.lineTo(X + 58, Y + 40)
    x.moveTo(X + 22, Y + 104)
    x.lineTo(X + 62, Y + 104)
    x.moveTo(X + 46, Y + 88)
    x.lineTo(X + 64, Y + 104)
    x.lineTo(X + 46, Y + 120)
    x.stroke()
  }
  {
    const [X, Y, w, h] = ART.col
    ;[
      ['#c8412e', '#fff', 'JAZZ', 'marraskuu'],
      ['#f1e7cf', '#24452f', 'TEATTERI', 'kevät ja kesä'],
      ['#1f6f8b', '#fff', 'MUSEO', 'Milavida']
    ].forEach(([a, b, t, u], i) => {
      const X0 = X + (i * w) / 3
      x.fillStyle = a
      x.fillRect(X0 + 2, Y, w / 3 - 4, h)
      x.fillStyle = b
      x.globalAlpha = 0.25
      x.beginPath()
      x.arc(X0 + w / 6, Y + h * 0.36, 34, 0, 7)
      x.fill()
      x.globalAlpha = 1
      T(t, X0 + w / 6, Y + h * 0.7, `800 ${t.length > 6 ? 17 : 26}px ${F}`, b, 'center')
      T(u, X0 + w / 6, Y + h * 0.8, `600 12px ${F}`, b, 'center')
    })
  }
  {
    const [X, Y, w, h] = ART.mint
    const q = ['#2a8fd0', '#f4d03f', '#e84f6a', '#ffffff', '#4cb979']
    x.fillStyle = '#2a8fd0'
    x.fillRect(X, Y, w, h)
    for (let i = 0; i < 26; i++) {
      x.fillStyle = q[(i * 7) % 5]
      x.beginPath()
      x.arc(X + ((i * 67) % w), Y + ((i * 101) % h), 12 + ((i * 5) % 22), 0, 7)
      x.fill()
    }
    x.fillStyle = '#fff'
    x.fillRect(X, Y + h * 0.4, w, h * 0.2)
    T('JÄÄTELÖÄ', X + w / 2, Y + h * 0.54, `800 42px ${F}`, '#c2255c', 'center')
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = LOW ? 2 : 8
  return t
}
const label = (k, w, h, x, y, z, a = 0, e = 0.12) => {
  const [u, v, p, q] = ART[k],
    g = new THREE.PlaneGeometry(w, h).toNonIndexed(),
    U = g.attributes.uv
  for (let i = 0; i < U.count; i++) U.setXY(i, (u + U.getX(i) * p) / 1024, 1 - (v + (1 - U.getY(i)) * q) / AH)
  return paint(g.rotateY(a).translate(x, y, z), [1, 1, 1], e)
}
// ---- Keskustori: one unit is a tube on two groups of posts with a glass wing to either side, 17.8 x 6.4 m; five of them stand side by side
const vault = (z) => {
  const u = 1 - abs(z) / 3.2
  return 5.8 + 1.5 * (1 - u * u)
}
function canopy() {
  const S = [],
    G = [],
    P = [],
    n = LOW ? 5 : 8,
    line = (x, s, o = 0) => Array.from({ length: n + 1 }, (_, j) => [x, vault((3.2 * j) / n) + o, (s * 3.2 * j) / n])
  for (let i = 0; i < 9; i++) {
    const x = -8.8 + i * 2.2
    for (const s of [-1, 1]) S.push(beam(line(x, s), 0.075, 0.17, STEEL))
    S.push(
      quads(
        [
          [
            [x, 5.28, -0.09],
            [x, 5.28, 0.09],
            [x, vault(0.85) - 0.12, 0.85],
            [x, vault(0) - 0.05, 0]
          ],
          [
            [x, 5.28, -0.09],
            [x, vault(0) - 0.05, 0],
            [x, vault(0.85) - 0.12, -0.85]
          ]
        ],
        STEEL,
        0,
        true
      )
    )
  }
  for (let j = 0; j <= 5; j++)
    for (const s of j ? [-1, 1] : [1])
      S.push(box(17.8, j === 0 ? 0.12 : 0.045, j === 0 ? 0.3 : 0.05, 0, vault(j * 0.64) + 0.035, s * j * 0.64, STEEL))
  for (const s of [-1, 1]) {
    const A = line(-8.95, s, 0.07),
      B = line(8.95, s, 0.07),
      g = quads(
        A.slice(1).map((p, j) => (s > 0 ? [A[j], p, B[j + 1], B[j]] : [B[j], B[j + 1], p, A[j]])),
        [1, 1, 1]
      )
    G.push(g)
  }
  S.push(bare(new THREE.CylinderGeometry(0.29, 0.29, 19, 16, 1, true).rotateZ(PI / 2).translate(0.6, 5, 0), STEEL))
  for (const x of [-8.9, 10.1])
    S.push(
      bare(
        new THREE.CylinderGeometry(0.285, 0.285, 0.02, 16).rotateZ(PI / 2).translate(x + (x < 0 ? 0.12 : -0.12), 5, 0),
        DARK
      )
    )
  for (const x of [-4.8, 4.6]) {
    for (const [u, v] of [
      [-0.2, -0.17],
      [0.2, -0.17],
      [-0.2, 0.17],
      [0.2, 0.17]
    ])
      S.push(cyl(0.085, 0.085, 4.75, 8, x + u, 0, v, STEEL))
    S.push(
      cyl(0.46, 0.42, 1, 14, x, -0.55, 0, [0.3, 0.29, 0.27]),
      box(0.62, 0.14, 0.52, x, 4.66, 0, STEEL),
      box(0.56, 0.08, 0.46, x, 2.6, 0, STEEL)
    )
    S.push(
      rod([x, 5.8, 0], [x, 8.35, 0], 0.045, GREY),
      rod([x, 8.25, 0], [x, vault(2.5), 2.5], 0.014, GREY, 4),
      rod([x, 8.25, 0], [x, vault(2.5), -2.5], 0.014, GREY, 4)
    )
  }
  for (const x of [-6.6, 6.5]) {
    S.push(
      box(0.12, 0.62, 1.5, x, 3.95, 0, DARK),
      rod([x, 4.2, -0.5], [x, 4.75, -0.5], 0.02, STEEL, 4),
      rod([x, 4.2, 0.5], [x, 4.75, 0.5], 0.02, STEEL, 4)
    )
    P.push(
      label('nysse', 1.44, 0.56, x + 0.065, 3.95, 0, PI / 2, 0.32),
      label('nysse', 1.44, 0.56, x - 0.065, 3.95, 0, -PI / 2, 0.32)
    )
  }
  for (const x of [-2, 1.8]) {
    S.push(
      box(1.7, 0.05, 0.42, x, 0.56, 0, WOOD),
      box(0.06, 0.8, 0.36, x - 0.7, 0.14, 0, STEEL),
      box(0.06, 0.8, 0.36, x + 0.7, 0.14, 0, STEEL)
    )
  }
  S.push(
    box(0.09, 1.6, 0.95, -0.1, 1.45, 0, STEEL),
    box(0.07, 1.4, 0.07, -0.1, 0.4, -0.4, STEEL),
    box(0.07, 1.4, 0.07, -0.1, 0.4, 0.4, STEEL)
  )
  P.push(label('time', 0.8, 1.12, -0.05, 1.55, 0, PI / 2, 0.12), label('ad', 0.8, 1.12, -0.15, 1.55, 0, -PI / 2, 0.12))
  return { S, G, P }
}
const flat = () => {
  const S = [],
    G = []
  for (let i = 0; i <= 12; i++) {
    const z = -17 + i * 2.833
    S.push(box(5.5, 0.12, 0.07, 0, 3.72, z, STEEL))
    if (i % 3 === 0)
      S.push(
        cyl(0.09, 0.09, 3.7, 8, -1.2, 0, z, STEEL),
        cyl(0.09, 0.09, 3.7, 8, 1.2, 0, z, STEEL),
        cyl(0.2, 0.2, 0.05, 10, -1.2, 0, z, GREY),
        cyl(0.2, 0.2, 0.05, 10, 1.2, 0, z, GREY)
      )
  }
  for (const x of [-2.72, -1.2, 1.2, 2.72]) S.push(box(0.08, 0.16, 34.2, x, 3.8, 0, STEEL))
  for (const x of [-2, 0, 2]) S.push(box(0.04, 0.05, 34.2, x, 3.84, 0, STEEL))
  G.push(
    quads(
      [
        [
          [-2.75, 3.9, -17.1],
          [-2.75, 3.9, 17.1],
          [2.75, 3.9, 17.1],
          [2.75, 3.9, -17.1]
        ]
      ],
      [1, 1, 1]
    )
  )
  return { S, G }
}
// the platforms below follow the slope of the square
function platforms(W) {
  const top = [[], [], []],
    edge = [],
    y0 = W.ground(-57.9, 118.15),
    H = (u, v) => {
      const x = u * 0.9867 + v * 0.1626,
        z = -u * 0.1626 + v * 0.9867
      return [x, W.height(-57.9 + x, 118.15 + z) - y0, z]
    },
    up = (p, d) => [p[0], p[1] + d, p[2]]
  for (const s of [-12.8, -6.4, 0, 6.4, 12.8])
    for (let i = 0; i < 8; i++) {
      const a = -9.4 + i * 2.425,
        b = a + 2.425
      const cell = (a, b, v0, v1, d) => [
        up(H(a, s + v0), d),
        up(H(a, s + v1), d),
        up(H(b, s + v1), d),
        up(H(b, s + v0), d)
      ]
      edge.push(cell(a, b, -1.37, -1.25, 0.095), cell(a, b, 1.25, 1.37, 0.095))
      for (let j = 0; j < (LOW ? 2 : 12); j++)
        for (let l = 0; l < (LOW ? 2 : 10); l++) {
          const w = 2.425 / (LOW ? 2 : 12),
            q = 2.5 / (LOW ? 2 : 10)
          top[(rnd() * 3) | 0].push(cell(a + j * w, a + (j + 1) * w, -1.25 + l * q, -1.25 + (l + 1) * q, 0.1))
        }
      for (const v of [-1.37, 1.37]) {
        const p = H(a, s + v),
          q = H(b, s + v),
          f = [up(p, -0.1), up(q, -0.1), up(q, 0.095), up(p, 0.095)]
        edge.push(v > 0 ? f : f.reverse())
      }
      if (!i || i === 7) {
        const u = i ? b : a,
          p = H(u, s - 1.37),
          q = H(u, s + 1.37),
          f = [up(p, -0.1), up(q, -0.1), up(q, 0.095), up(p, 0.095)]
        edge.push(i ? f.reverse() : f)
      }
    }
  return {
    S: [
      ...top.map((t, i) =>
        quads(
          t,
          [
            [0.15, 0.082, 0.066],
            [0.175, 0.105, 0.085],
            [0.13, 0.078, 0.066]
          ][i]
        )
      ),
      quads(edge, [0.36, 0.35, 0.33])
    ]
  }
}
// ---- market: tents, kiosks, food vans
const stripe = (w, d, y0, y1, zz, x0, a, b, n) => {
  const A = [],
    B = []
  for (let i = 0; i < n; i++)
    (i & 1 ? A : B).push([
      [x0 + (w * i) / n, y0, zz],
      [x0 + (w * (i + 1)) / n, y0, zz],
      [x0 + (w * (i + 1)) / n, y1, zz + d],
      [x0 + (w * i) / n, y1, zz + d]
    ])
  return [quads(A, a, 0, true), quads(B, b, 0, true)]
}
const FRUIT = [
  [0.55, 0.03, 0.03],
  [0.75, 0.28, 0.02],
  [0.75, 0.55, 0.04],
  [0.12, 0.32, 0.04],
  [0.28, 0.02, 0.05],
  [0.05, 0.06, 0.2],
  [0.7, 0.5, 0.35]
]
const goods = (w, z, S) => {
  S.push(box(w, 0.06, 1, 0, 0.82, z, WOOD), box(w - 0.1, 0.74, 0.03, 0, 0.42, z + 0.46, [0.55, 0.53, 0.48]))
  const n = max(3, (w / 0.52) | 0)
  for (let i = 0; i < n; i++)
    for (const r of LOW ? [0.1] : [-0.24, 0.24]) {
      const c = FRUIT[(rnd() * FRUIT.length) | 0],
        x = -w / 2 + ((i + 0.5) * w) / n
      S.push(box(w / n - 0.05, 0.12, 0.42, x, 0.91, z + r, WOOD), box(w / n - 0.09, 0.05, 0.37, x, 0.955, z + r, c))
      for (let k = 0; k < (LOW ? 1 : 12); k++)
        S.push(
          bare(
            (LOW ? new THREE.IcosahedronGeometry(0.17, 0) : new THREE.SphereGeometry(0.055, 6, 4)).translate(
              x + (LOW ? 0 : (k % 4) - 1.5) * 0.1,
              0.985 + (LOW ? 0 : rnd() * 0.05),
              z + r + (LOW ? 0 : (k >> 2) - 1) * 0.12
            ),
            c.map((v) => v * (0.8 + rnd() * 0.4))
          )
        )
    }
}
const tent = (w, d, a, b) => {
  const S = [],
    h = 2.35,
    t = 3.35,
    x = w / 2,
    z = d / 2
  for (const s of [-1, 1])
    for (const q of [-1, 1]) S.push(cyl(0.03, 0.03, h, 5, s * (x - 0.05), 0, q * (z - 0.05), GREY))
  const n = max(4, (w / 0.42) | 0)
  S.push(
    ...stripe(w, -z, h, t, z, -x, a, b, n),
    ...stripe(w, z, h, t, -z, -x, a, b, n),
    quads(
      [
        [
          [-x, h, -z],
          [-x, h, z],
          [-x, t, 0]
        ],
        [
          [x, h, z],
          [x, h, -z],
          [x, t, 0]
        ]
      ],
      a,
      0,
      true
    )
  )
  for (const s of [1, -1]) S.push(...stripe(w, 0, h - 0.26, h, s * z, -x, a, b, n))
  S.push(
    quads(
      [
        [
          [-x, h - 0.26, -z],
          [-x, h - 0.26, z],
          [-x, h, z],
          [-x, h, -z]
        ],
        [
          [x, h - 0.26, z],
          [x, h - 0.26, -z],
          [x, h, -z],
          [x, h, z]
        ]
      ],
      b,
      0,
      true
    )
  )
  goods(w - 0.5, z - 0.75, S)
  if (d > 4) goods(w - 0.8, -z + 0.9, S)
  return S
}
const kiosk = (w, d, wall, roof, sign, aw, part = 0) => {
  // counter and awning towards +z
  const S = [],
    P = [],
    h = 2.55,
    x = w / 2,
    z = d / 2,
    t = h + d * 0.24,
    o = 0.32,
    sl = (t - h) / z
  if (part === 2) {
    S.push(box(w - 0.6, 1.16, 0.06, 0, 1.58, z - 0.06, [0.42, 0.42, 0.4]))
    for (let i = 0; i < 9; i++) S.push(box(w - 0.6, 0.02, 0.02, 0, 1.06 + i * 0.13, z - 0.02, [0.3, 0.3, 0.29]))
    return { S, P }
  }
  if (!part)
    S.push(
      box(w, h, 0.1, 0, h / 2, -z + 0.05, wall),
      box(0.1, h, d, -x + 0.05, h / 2, 0, wall),
      box(0.1, h, d, x - 0.05, h / 2, 0, wall),
      box(w, 1.02, 0.1, 0, 0.51, z - 0.05, wall),
      box(w, 0.42, 0.1, 0, h - 0.21, z - 0.05, wall),
      box(0.3, h, 0.1, -x + 0.15, h / 2, z - 0.05, wall),
      box(0.3, h, 0.1, x - 0.15, h / 2, z - 0.05, wall)
    )
  if (!part)
    S.push(
      quads(
        [
          [
            [-x, h, -z],
            [-x, h, z],
            [-x, t, 0]
          ],
          [
            [x, h, z],
            [x, h, -z],
            [x, t, 0]
          ]
        ],
        wall,
        0,
        true
      ),
      quads(
        [
          [
            [-x - o, h - o * sl, z + o],
            [x + o, h - o * sl, z + o],
            [x + o, t + 0.05, 0],
            [-x - o, t + 0.05, 0]
          ],
          [
            [x + o, h - o * sl, -z - o],
            [-x - o, h - o * sl, -z - o],
            [-x - o, t + 0.05, 0],
            [x + o, t + 0.05, 0]
          ]
        ],
        roof,
        0,
        true
      )
    )
  if (!part)
    for (const s of [-1, 1])
      for (const q of [-1, 1])
        S.push(rod([s * (x + o), h - o * sl, q * (z + o)], [s * (x + o), t + 0.05, 0], 0.05, WHITE, 4))
  if (part) {
    S.push(
      box(w + 0.1, 0.06, 0.5, 0, 1.05, z + 0.12, WOOD),
      box(w - 0.6, 1.1, 0.04, 0, 1.6, -z + 0.35, [0.3, 0.24, 0.17], 0.55)
    )
    for (let i = 0; i < 6; i++)
      S.push(box(0.22, 0.3, 0.2, -x + 0.6 + (i * (w - 1.2)) / 5, 1.72, -z + 0.5, FRUIT[i % 7], 0.3))
    S.push(box(w - 0.7, 0.05, 0.1, 0, h - 0.5, z - 0.3, WARM, 0.4))
  }
  if (!part) {
    for (let i = 1; i < w / 0.25; i++)
      S.push(
        box(
          0.05,
          h,
          0.024,
          -x + i * 0.25,
          h / 2,
          -z - 0.01,
          wall.map((v) => v * 0.86)
        )
      )
    for (const s of [-1, 1])
      for (let i = 1; i < d / 0.25; i++)
        S.push(
          box(
            0.024,
            h,
            0.05,
            s * (x + 0.01),
            h / 2,
            -z + i * 0.25,
            wall.map((v) => v * 0.86)
          )
        )
    S.push(
      box(0.95, 2.05, 0.06, x * 0.45, 1.03, -z - 0.03, [0.16, 0.15, 0.14]),
      box(0.08, 0.08, 0.06, x * 0.45 - 0.36, 1, -z - 0.07, GREY),
      box(0.9, 0.7, 0.05, -x * 0.4, 1.65, -z - 0.03, WHITE),
      box(0.76, 0.56, 0.06, -x * 0.4, 1.65, -z - 0.035, [0.03, 0.04, 0.045], 0.6),
      box(w + 0.1, 0.3, d + 0.1, 0, 0.1, 0, [0.2, 0.19, 0.18])
    )
  }
  const n = (w / 0.32) | 0
  if (part) {
    S.push(
      ...stripe(w - 0.1, 1.55, h - 0.18, h - 0.62, z + 0.02, -x + 0.05, aw[0], aw[1], n),
      ...stripe(w - 0.1, 0, h - 0.84, h - 0.62, z + 1.57, -x + 0.05, aw[0], aw[1], n)
    )
    for (const s of [-1, 1])
      S.push(rod([s * (x - 0.1), h - 0.62, z + 1.55], [s * (x - 0.05), h - 0.75, z], 0.018, GREY, 4))
  }
  if (sign && !part) {
    S.push(box(min(w - 0.4, 3.2), 0.5, 0.06, 0, h + 0.26, z + o + 0.02, DARK))
    P.push(label(sign, min(w - 0.45, 3.15), 0.45, 0, h + 0.26, z + o + 0.06, 0, 0.12))
  }
  return { S, P }
}
const van = (c, sign) => {
  const S = [
    box(4.6, 2.05, 2.1, 0, 1.45, 0, c),
    box(4.62, 0.16, 2.12, 0, 0.5, 0, GREY),
    box(4.4, 0.05, 1.95, 0, 2.5, 0, WHITE),
    box(2.7, 0.95, 0.06, 0, 1.72, 1.04, DARK),
    box(2.5, 0.1, 0.04, 0, 2.1, 1.08, WARM, 0.4),
    box(2.8, 0.05, 0.4, 0, 1.2, 1.22, GREY),
    quads(
      [
        [
          [-1.4, 2.24, 1.06],
          [1.4, 2.24, 1.06],
          [1.4, 2.62, 2.1],
          [-1.4, 2.62, 2.1]
        ]
      ],
      c,
      0,
      true
    ),
    box(1.1, 0.06, 0.06, -2.8, 0.48, 0, DARK)
  ]
  for (const x of [-0.5, 0.35])
    for (const z of [-0.95, 0.95])
      S.push(bare(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 12).rotateX(PI / 2).translate(x, 0.32, z), DARK))
  return { S, P: sign ? [label(sign, 2.6, 0.36, 0, 2.38, 1.07, 0, 0.12)] : [] }
}
const bigParasol = (c, c2) => {
  const S = [cyl(0.035, 0.03, 2.75, 6, 0, 0, 0, GREY), cyl(0.3, 0.28, 0.12, 10, 0, 0, 0, GREY)],
    Q = [],
    Q2 = [],
    R = 1.75,
    n = c2 ? 16 : 8
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      b = ((i + 1) / n) * TAU,
      p = [cos(a) * R, 2.28, sin(a) * R],
      q = [cos(b) * R, 2.28, sin(b) * R]
    ;(c2 && i & 1 ? Q2 : Q).push([q, p, [0, 2.86, 0]], [p, q, [q[0], 2.1, q[2]], [p[0], 2.1, p[2]]])
  }
  S.push(quads(Q, c, 0, true))
  if (c2) S.push(quads(Q2, c2, 0, true))
  return S
}
// a tuft: n small leaves or petals of size q in a ball of radius r, each bent in the middle, seen from both sides
const tuft = (x, y, z, r, q, n, c, t = 0.5) => {
  const Q = []
  for (let i = 0; i < n; i++) {
    const b = rnd() * TAU,
      d = r * (0.3 + rnd() * 0.7),
      h = (rnd() - 0.35) * r,
      k = q * (0.7 + rnd() * 0.6),
      X = x + cos(b) * d,
      Z = z + sin(b) * d,
      Y = y + h,
      u = cos(b),
      v = sin(b),
      l = k * (0.4 + rnd() * t),
      w = k * 0.42,
      m = [X + u * k * 0.5, Y + l * 0.75, Z + v * k * 0.5]
    Q.push([
      [X, Y, Z],
      [m[0] - v * w, m[1], m[2] + u * w],
      [X + u * k, Y + l * 0.6, Z + v * k],
      [m[0] + v * w, m[1], m[2] - u * w]
    ])
  }
  return quads(Q, c, 0, true)
}
const flowers = () => {
  // round granite tub, low leaves, summer flowers
  const S = [
      cyl(0.62, 0.78, 0.5, 16, 0, 0, 0, [0.3, 0.29, 0.28]),
      cyl(0.7, 0.7, 0.03, 16, 0, 0.49, 0, [0.04, 0.03, 0.02])
    ],
    C = [
      [0.62, 0.02, 0.06],
      [0.75, 0.16, 0.34],
      [0.8, 0.72, 0.68],
      [0.78, 0.42, 0.02],
      [0.3, 0.06, 0.42]
    ]
  const N = LOW ? 40 : 120
  for (let i = 0; i < N; i++) {
    const a = i * 2.39996,
      r = 0.76 * Math.sqrt((i + 0.5) / N),
      y = 0.5 + 0.3 * (1 - (r / 0.8) ** 2) + rnd() * 0.07,
      x = cos(a) * r,
      z = sin(a) * r,
      g = 0.7 + rnd() * 0.6
    S.push(
      LOW
        ? bare(
            new THREE.OctahedronGeometry(0.1, 0)
              .scale(1, 0.6, 1)
              .rotateY(a)
              .translate(x, y - 0.04, z),
            [0.07 * g, 0.2 * g, 0.035 * g]
          )
        : tuft(x, y - 0.05, z, 0.075, 0.1, 6, [0.05 * g, 0.13 * g, 0.03 * g])
    )
    if (i % 2)
      S.push(
        LOW
          ? bare(new THREE.OctahedronGeometry(0.052, 0).translate(x, y + 0.05, z), C[((a * 0.8 + r * 2) | 0) % 5])
          : tuft(x, y + 0.04, z, 0.028, 0.045, 6, C[((a * 0.8 + r * 2) | 0) % 5], 0.9)
      )
  }
  return [S[0], S[1], mergeGeometries(S.slice(2))]
}
const halli = () => {
  const S = [
      box(5.5, 0.86, 0.14, 0, 5.75, 0.62, DARK),
      box(0.08, 0.08, 0.7, -2, 5.75, 0.3, DARK),
      box(0.08, 0.08, 0.7, 2, 5.75, 0.3, DARK),
      box(5.6, 0.05, 0.3, 0, 6.2, 0.16, STEEL)
    ],
    P = [label('KAUPPAHALLI', 5.3, 0.745, 0, 5.75, 0.71, 0, 0.3)]
  for (const s of [-1, 1]) {
    S.push(
      rod([s * 2.45, 3.6, 0], [s * 2.45, 3.75, 0.45], 0.03, DARK),
      cyl(0.1, 0.17, 0.42, 8, s * 2.45, 3.22, 0.45, WARM, 0.5),
      cyl(0.2, 0.05, 0.12, 8, s * 2.45, 3.64, 0.45, DARK)
    )
  }
  S.push(box(0.75, 1.15, 0.05, 1.3, 0.62, 2.2, DARK))
  P.push(label('MARJAT', 0.68, 0.19, 1.3, 1.02, 2.23), label('ad', 0.62, 0.8, 1.3, 0.5, 2.23))
  return { S, P }
}
// ---- ships: bow towards +z, water line at y = 0
const PANE = [0.03, 0.042, 0.052],
  SKYP = [0.2, 0.27, 0.33]
export function ship(L, W, o) {
  // hull lofted from cross sections: raked stem, flare at the bow, rounded stern, boot stripe and a coloured band under the deck
  const RM = (ROOMS[L] = { r: [] }),
    S = [],
    n = LOW ? 14 : 34,
    half = (t) => (W / 2) * (t > 0 ? (1 - t ** o.bow) ** 0.86 : 1 - 0.3 * (-t) ** 6),
    dk = (t) => o.f + 0.62 * max(0, t) ** 2.2 + 0.14 * t * t,
    RW = [-0.7, 0, o.band, 0.62, 0.8, 1, 1.28].map((v, i) => [v, i])
  const at = (t, k) => {
    const D = dk(t),
      y =
        k === 0
          ? -0.7
          : k === 1
            ? 0.02
            : k === 2
              ? o.band
              : k === 3
                ? D * 0.72
                : k === 4
                  ? D * 0.86
                  : k === 5
                    ? D
                    : D + (t > 0.1 ? 0.62 * min(1, (t - 0.1) / 0.18) : t < -0.86 ? 0.5 : 0.02),
      q = min(1.15, max(0, (y + 0.7) / (D + 0.7))),
      u = t > 0 ? min(1, t + (1 - min(1, q)) * 0.2 * t ** 2.4) : t,
      w = half(u) * (0.72 + 0.28 * min(1, q) ** 0.45) + (t > 0 ? 0.12 * max(0, q - 0.75) * t * (1 - t ** 9) : 0)
    return [
      w,
      y,
      (t * L) / 2 - (1 - min(1, q)) * 0.085 * L * max(0, t) ** 5 + max(0, q - 1) * 0.02 * L * max(0, t) ** 5
    ]
  }
  const COLR = [o.low, o.low, o.hull, o.str || o.hull, o.hull, o.hull]
  for (let k = 0; k < 6; k++)
    for (const s of [1, -1]) {
      const P = [],
        I = []
      for (let i = 0; i <= n; i++)
        for (const j of [k, k + 1]) {
          const [w, y, z] = at(-1 + (2 * i) / n, j)
          P.push(s * w, y, z)
        }
      for (let i = 0; i < n; i++) {
        const a = i * 2,
          q = [a, a + 1, a + 3, a, a + 3, a + 2]
        I.push(...(s > 0 ? q : q.reverse()))
      }
      void RW
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g.setIndex(I)
      g.computeVertexNormals()
      S.push(bare(g, COLR[k]))
      if (k === 5) {
        const r = g.clone()
        r.setIndex(I.slice().reverse())
        r.computeVertexNormals()
        S.push(bare(r, o.hull))
      }
    }
  {
    const Q = [],
      T = []
    for (let k = 0; k < 6; k++) {
      const a = at(-1, k),
        b = at(-1, k + 1)
      T.push([
        [-a[0], a[1], a[2]],
        [-b[0], b[1], b[2]],
        [b[0], b[1], b[2]],
        [a[0], a[1], a[2]]
      ])
    }
    for (let i = 0; i < n; i++) {
      const a = at(-1 + (2 * i) / n, 5),
        b = at(-1 + (2 * (i + 1)) / n, 5)
      Q.push([
        [a[0], a[1], a[2]],
        [b[0], b[1], b[2]],
        [-b[0], b[1], b[2]],
        [-a[0], a[1], a[2]]
      ])
    }
    S.push(quads(Q, o.deck, 0, true), quads(T, o.hull, 0, true))
  }
  {
    const cap = [],
      m = LOW ? 8 : 20
    for (let i = 0; i <= m; i++) cap.push(at(0.1 + (0.9 * i) / m, 6))
    for (let i = 0; i < m; i++)
      for (const s of [-1, 1])
        S.push(
          rod(
            [s * cap[i][0], cap[i][1], cap[i][2]],
            [s * cap[i + 1][0], cap[i + 1][1], cap[i + 1][2]],
            0.04,
            o.trim || BLUE,
            4
          )
        )
    for (let i = 0; i < n; i++)
      for (const s of [-1, 1]) {
        const a = at(-1 + (2 * i) / n, 4),
          b = at(-1 + (2 * (i + 1)) / n, 4)
        S.push(rod([s * (a[0] + 0.02), a[1], a[2]], [s * (b[0] + 0.02), b[1], b[2]], 0.045, o.trim || BLUE, 4))
      }
  }
  // a deck house: straight sides, rounded front, a pane between slim posts all the way round, the roof stands over
  const house = (w, z0, z1, y, h, col = WHITE, lo = 0.42, hi = 0.84) => {
    RM.r.push([w / 2, z0, z1, y, h])
    const r = w * 0.36,
      m = LOW ? 4 : 8,
      O = [[w / 2, z0]]
    for (let i = 0; i <= m; i++) {
      const a = (i / m) * PI
      O.push([(cos(a) * w) / 2, z1 - r + sin(a) * r])
    }
    O.push([-w / 2, z0])
    const out = (p, d) => {
      const c = p[1] > z1 - r ? hypot(p[0] / (w / 2), (p[1] - z1 + r) / r) || 1 : 1
      return p[1] > z1 - r + 0.001
        ? [p[0] * (1 + d / (w / 2) / c), p[1] + d * ((p[1] - z1 + r) / r)]
        : [p[0] + Math.sign(p[0]) * d, p[1]]
    }
    const Q = [],
      A = [],
      B_ = [],
      F = []
    O.forEach((p, i) => {
      const q = O[(i + 1) % O.length],
        l = hypot(q[0] - p[0], q[1] - p[1]),
        c = max(1, Math.round(l / (i === 0 || i === O.length - 2 ? 1.5 : 1.2)))
      Q.push([
        [p[0], y, p[1]],
        [p[0], y + h, p[1]],
        [q[0], y + h, q[1]],
        [q[0], y, q[1]]
      ])
      if (l < 0.3) return
      const nx = ((q[1] - p[1]) / l) * -1,
        nz = (q[0] - p[0]) / l
      for (let k = 0; k < c; k++) {
        const g = 0.13 / (l / c),
          a = (k + g) / c,
          b = (k + 1 - g) / c,
          f = (t, v, e) => [p[0] + (q[0] - p[0]) * t - nx * e, y + h * v, p[1] + (q[1] - p[1]) * t - nz * e]
        A.push([f(a, lo, 0.02), f(a, hi - 0.16, 0.02), f(b, hi - 0.16, 0.02), f(b, lo, 0.02)])
        B_.push([f(a, hi - 0.16, 0.02), f(a, hi, 0.02), f(b, hi, 0.02), f(b, hi - 0.16, 0.02)])
        if (!LOW)
          F.push([
            f(a - g * 0.35, lo - 0.03, 0.01),
            f(a - g * 0.35, hi + 0.03, 0.01),
            f(b + g * 0.35, hi + 0.03, 0.01),
            f(b + g * 0.35, lo - 0.03, 0.01)
          ])
      }
    })
    S.push(
      quads(Q, col, 0, true),
      quads(F, [0.42, 0.44, 0.45], 0, true),
      quads(A, PANE, 0.5, true),
      quads(B_, SKYP, 0.6, true)
    )
    const R = O.map((p) => out(p, 0.22))
    R[0][1] -= 0.3
    R[R.length - 1][1] -= 0.3
    const V = R.map(([x, z]) => new THREE.Vector2(x, z)),
      Tt = THREE.ShapeUtils.triangulateShape(V, [])
    S.push(
      quads(
        Tt.map((t) => t.map((i) => [R[i][0], y + h + 0.1, R[i][1]])),
        [0.72, 0.73, 0.72],
        0,
        true
      ),
      quads(
        R.map((p, i) => {
          const q = R[(i + 1) % R.length]
          return [
            [p[0], y + h - 0.02, p[1]],
            [p[0], y + h + 0.1, p[1]],
            [q[0], y + h + 0.1, q[1]],
            [q[0], y + h - 0.02, q[1]]
          ]
        }),
        col,
        0,
        true
      )
    )
  }
  const rail = (w, z0, z1, y) => {
    const st = Math.round((z1 - z0) / 1.4)
    for (const s of [-1, 1]) {
      for (const h of LOW ? [0.95] : [0.32, 0.64, 0.98])
        S.push(rod([(s * w) / 2, y + h, z0], [(s * w) / 2, y + h, z1], h > 0.9 ? 0.024 : 0.012, WHITE, LOW ? 4 : 8))
      for (let i = 0; i <= st; i++)
        S.push(
          rod(
            [(s * w) / 2, y, z0 + ((z1 - z0) * i) / st],
            [(s * w) / 2, y + 0.98, z0 + ((z1 - z0) * i) / st],
            0.016,
            WHITE,
            4
          )
        )
    }
    for (const h of LOW ? [0.95] : [0.32, 0.64, 0.98])
      S.push(rod([-w / 2, y + h, z0], [w / 2, y + h, z0], 0.016, WHITE, 4))
  }
  const y0 = o.f + 0.06,
    w1 = W * 0.8,
    a0 = -L * (0.07 + o.d1 / 2),
    a1 = L * (o.d1 / 2 - 0.07),
    y1 = y0 + 2.32
  house(w1, a0, a1, y0, 2.2, o.cab || WHITE)
  rail(w1 + 0.1, a0 - 0.2, a1 - w1 * 0.36, y1)
  const u1 = o.d2 ? L * (0.06 + o.d2 / 2) : 0
  if (o.d2) house(w1 * 0.78, L * (0.06 - o.d2 / 2), u1, y1, 2.05)
  const zb = o.d2 ? u1 - 0.7 : L * 0.2,
    yb = o.d2 ? y1 + 2.15 : y1
  house(w1 * 0.52, zb - 2.7, zb, yb, 1.95, o.cab || WHITE, 0.46, 0.9)
  if (o.d2) rail(w1 * 0.76, L * (0.06 - o.d2 / 2) + 0.2, zb - 2.9, y1 + 2.15)
  const ym = yb + 2.05
  if (o.low_mast)
    S.push(
      rod([0, ym, zb - 1.6], [0, ym + 0.7, zb - 1.7], 0.04, WHITE, 6),
      box(1.1, 0.12, 0.16, 0, ym + 0.45, zb - 1.6, [0.7, 0.7, 0.7])
    )
  else
    S.push(
      rod([0, ym, zb - 1.6], [0, ym + 3.6, zb - 2], 0.05, WHITE, 6, 0, 0.03),
      rod([-0.8, ym + 2.3, zb - 1.86], [0.8, ym + 2.3, zb - 1.86], 0.025, WHITE, 4),
      box(1.1, 0.12, 0.16, 0, ym + 1.1, zb - 1.4, [0.7, 0.7, 0.7]),
      rod([0, ym + 3.5, zb - 2], [0, dk(0.95) + 0.7, L * 0.47], 0.008, DARK, 3),
      rod([0, ym + 3.5, zb - 2], [0, y1 + 1, a0], 0.008, DARK, 3)
    )
  if (o.aw) {
    const z0 = a0 + 0.3,
      z1 = o.d2 ? L * (0.06 - o.d2 / 2) - 0.1 : zb - 3
    RM.aw = [z0, z1, y1, w1]
    const Q = [],
      m = 6
    for (let i = 0; i < m; i++) {
      const f = (j) => {
          const x = (j / m - 0.5) * w1 * 0.94
          return [x, y1 + 2.05 + 0.24 * (1 - ((2 * j) / m - 1) ** 2)]
        },
        [xa, ya] = f(i),
        [xb, yb2] = f(i + 1)
      Q.push([
        [xa, ya, z0],
        [xa, ya, z1],
        [xb, yb2, z1],
        [xb, yb2, z0]
      ])
    }
    S.push(quads(Q, o.aw, 0, true))
    for (const s of [-1, 1]) {
      S.push(box(0.03, 0.24, z1 - z0, s * w1 * 0.47, y1 + 1.94, (z0 + z1) / 2, o.aw))
      for (let i = 0; i <= 3; i++)
        S.push(
          rod(
            [s * w1 * 0.46, y1, z0 + ((z1 - z0) * i) / 3],
            [s * w1 * 0.46, y1 + 2.05, z0 + ((z1 - z0) * i) / 3],
            0.025,
            WHITE,
            LOW ? 5 : 12
          )
        )
    }
    for (let i = 0; i < 6; i++)
      S.push(
        box(w1 * 0.62, 0.05, 0.42, 0, y1 + 0.44, z0 + 0.6 + (i * (z1 - z0 - 1)) / 6, WOOD),
        box(w1 * 0.62, 0.42, 0.05, 0, y1 + 0.72, z0 + 0.38 + (i * (z1 - z0 - 1)) / 6, WOOD)
      )
  }
  if (o.fun) {
    const zf = zb - 4.4
    S.push(
      bare(
        new THREE.CylinderGeometry(0.5, 0.58, 2.6, 16)
          .scale(0.85, 1, 1.35)
          .rotateX(-0.1)
          .translate(0, yb + 1.3, zf),
        o.fun
      ),
      bare(
        new THREE.CylinderGeometry(0.52, 0.53, 0.5, 16)
          .scale(0.85, 1, 1.35)
          .rotateX(-0.1)
          .translate(0, yb + 2.55, zf - 0.13),
        DARK
      ),
      bare(
        new THREE.CylinderGeometry(0.55, 0.555, 0.34, 16)
          .scale(0.86, 1, 1.36)
          .rotateX(-0.1)
          .translate(0, yb + 1.75, zf - 0.05),
        WHITE
      )
    )
  }
  if (o.boats)
    for (const s of [-1, 1])
      for (const z of [-L * 0.22, L * 0.02]) {
        S.push(
          bare(
            new THREE.SphereGeometry(1, 12, 6, 0, TAU, PI / 2, PI / 2)
              .scale(0.62, 0.72, 2)
              .translate(s * (W / 2 + 0.1), y1 + 0.9, z),
            WHITE
          ),
          box(1.05, 0.08, 3.3, s * (W / 2 + 0.1), y1 + 0.92, z, [0.7, 0.3, 0.06])
        )
        for (const q of [-1.2, 1.2])
          S.push(rod([s * (W / 2 - 0.5), y1, z + q], [s * (W / 2 + 0.05), y1 + 1.9, z + q], 0.04, WHITE, 5))
      }
  for (const s of [-1, 1])
    for (const z of [-L * 0.24, -L * 0.02, L * 0.12])
      S.push(
        bare(
          new THREE.TorusGeometry(0.31, 0.075, 6, 14).rotateY(PI / 2).translate(s * (w1 / 2 + 0.12), y1 + 0.52, z),
          [0.85, 0.12, 0.03]
        )
      )
  for (const s of [-1, 1])
    for (const t of [-0.55, -0.15, 0.25]) {
      const a = at(t, 3)
      S.push(
        bare(
          new THREE.CapsuleGeometry(0.13, 0.42, 3, 8).translate(s * (a[0] + 0.16), a[1] - 0.25, a[2]),
          [0.05, 0.06, 0.1]
        )
      )
    }
  S.push(
    rod([0, dk(-1), -L / 2 + 0.15], [0, dk(-1) + 2.4, -L / 2 - 0.35], 0.03, WOOD, 5),
    quads(
      [
        [
          [0, dk(-1) + 1.4, -L / 2 - 0.2],
          [0, dk(-1) + 1.5, -L / 2 - 1.5],
          [0, dk(-1) + 2.3, -L / 2 - 1.6],
          [0, dk(-1) + 2.35, -L / 2 - 0.35]
        ]
      ],
      WHITE,
      0,
      true
    ),
    box(0.05, 0.22, 1.25, 0, dk(-1) + 1.9, -L / 2 - 0.92, BLUE),
    box(0.05, 0.86, 0.24, 0, dk(-1) + 1.87, -L / 2 - 0.68, BLUE)
  )
  if (o.name) {
    // the name on both bows and on the wheelhouse, the home port on the stern; portholes, doors, a gangway door in the bulwark
    const strip = (k, t0, t1, y0, y1, s) => {
      const [u, v, p, q] = ART[k],
        m = 6,
        P = [],
        N = [],
        T = []
      const pt = (t, y) => {
        let k = 2
        const a = [2, 3, 4, 5].map((i) => at(t, i))
        while (k < 4 && a[k - 1][1] < y) k++
        const A = a[k - 2],
          B = a[k - 1],
          f = (y - A[1]) / (B[1] - A[1] || 1)
        return [s * (A[0] + (B[0] - A[0]) * f + 0.025), y, A[2] + (B[2] - A[2]) * f]
      }
      for (let i = 0; i < m; i++) {
        const c = [
            [i, y0],
            [i + 1, y0],
            [i + 1, y1],
            [i, y1]
          ].map(([j, y]) => {
            const f = j / m,
              t = s > 0 ? t1 + (t0 - t1) * f : t0 + (t1 - t0) * f
            return [pt(t, y), [(u + f * p) / 1024, 1 - (v + (y === y0 ? q : 0)) / AH]]
          }),
          a = new THREE.Vector3(...c[1][0]).sub(new THREE.Vector3(...c[0][0])),
          b = new THREE.Vector3(...c[3][0]).sub(new THREE.Vector3(...c[0][0])),
          nn = a.cross(b).normalize()
        for (const j of [0, 1, 2, 0, 2, 3]) {
          P.push(...c[j][0])
          T.push(...c[j][1])
          N.push(nn.x, nn.y, nn.z)
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2))
      return paint(g, [1, 1, 1], 0.02)
    }
    const len = (ART[o.name][2] / 60) * 0.5,
      dt = (len * 2) / L,
      yn = dk(0.6) * 0.72 - 0.56,
      home = o.hull === DARK ? 'TAMPERE_' : 'TAMPERE',
      hw = (ART[home][2] / 60) * 0.26
    S.P = [
      ...[1, -1].map((s) =>
        strip(o.name, 0.52 - dt / 2, 0.52 + dt / 2, max(o.band + 0.05, yn), max(o.band + 0.05, yn) + 0.5, s)
      ),
      label(home, hw, 0.26, 0, dk(-1) * 0.72 - 0.2, -L / 2 - 0.02, PI)
    ]
    if (!LOW)
      for (const s of [-1, 1])
        for (let i = 0; i < 9; i++) {
          const t = -0.72 + i * 0.125
          const a = at(t, 2),
            b = at(t, 3),
            y = (a[1] + b[1]) / 2,
            x = s * ((a[0] + b[0]) / 2 + 0.02),
            la = -s * atan2(b[0] - a[0], b[1] - a[1])
          if (abs(t + 0.55) < 0.05 || abs(t + 0.15) < 0.05 || abs(t - 0.25) < 0.05) continue
          S.push(
            bare(
              new THREE.TorusGeometry(0.17, 0.034, 6, 18)
                .rotateY(PI / 2)
                .rotateZ(la)
                .translate(x, y, (t * L) / 2),
              [0.42, 0.36, 0.2]
            ),
            bare(
              new THREE.CircleGeometry(0.16, 18)
                .rotateY((s * PI) / 2)
                .rotateZ(la)
                .translate(x, y, (t * L) / 2),
              [0.02, 0.026, 0.032],
              0.3
            )
          )
        }
    for (const s of [-1, 1])
      for (const z of [a0 + 1.1, a1 - w1 * 0.36 - 0.9])
        S.push(
          box(
            0.05,
            1.86,
            0.78,
            s * (w1 / 2 + 0.03),
            y0 + 0.98,
            z,
            o.cab === undefined || o.cab === WHITE ? [0.62, 0.64, 0.63] : o.cab
          ),
          box(0.02, 0.5, 0.42, s * (w1 / 2 + 0.06), y0 + 1.45, z, PANE, 0.3),
          box(0.07, 0.04, 0.13, s * (w1 / 2 + 0.08), y0 + 1.02, z + 0.28, [0.5, 0.5, 0.5])
        )
  }
  return S
}
// ---- bridges. Points along the deck of Laukonsilta, its pylon stands on the quay east of the deck and leans over it
const LS = [
    [-117.8, 474.2],
    [-114.7, 497.7],
    [-111.5, 514.6],
    [-107.7, 532.7],
    [-103.6, 550],
    [-98, 569.5],
    [-93.3, 585.3],
    [-90.1, 596.1],
    [-82.3, 617.5]
  ],
  VS = [
    [42.6, 358.7],
    [165.2, 339.4]
  ]
const along = (L, d) => {
  for (let i = 0; i + 1 < L.length; i++) {
    const [x, z] = L[i],
      [u, v] = L[i + 1],
      l = hypot(u - x, v - z)
    if (d <= l || i + 2 === L.length) return [x + ((u - x) * d) / l, z + ((v - z) * d) / l, (u - x) / l, (v - z) / l]
    d -= l
  }
}
const PY = [-90.7, 573.9],
  PT = [-99.4, 560.6],
  LIT = [0.82, 0.81, 0.77],
  PYL = [0.84, 0.79, 0.67]
function laukonsilta(W) {
  // origin at the foot of the pylon
  const S = [],
    [X, Z] = PY,
    y0 = W.height(X, Z),
    D = W.ground(PT[0], PT[1], 1e4),
    top = [PT[0] - X, D + 31 - y0, PT[1] - Z],
    n = 12,
    r = (t) => (t < 0.12 ? 0.55 + t * 3.4 : 0.96 - (t - 0.12) * 0.72),
    at = (t) => top.map((v) => v * t)
  for (let i = 0; i < n; i++)
    S.push(rod(at(i / n), at((i + 1) / n), r(i / n), PYL, 14, 0.055 + 0.045 * (1 - i / n), r((i + 1) / n)))
  S.push(rod(at(1), at(1.045), r(1), PYL, 14, 0.055, 0.05), cyl(1.3, 1.2, 0.5, 16, 0, -0.1, 0, [0.35, 0.34, 0.32]))
  for (let d = 3; d < 146; d += 3.6)
    for (const s of [-1, 1]) {
      const [x, z, u, v] = along(LS, d),
        px = x - v * s * 2.62 - X,
        pz = z + u * s * 2.62 - Z,
        y = W.ground(x, z, 1e4) - y0
      S.push(
        rod([px, y - 0.1, pz], [px, y + 1.06, pz], 0.028, LIT, 5),
        bare(new THREE.SphereGeometry(0.07, 6, 5).translate(px, y + 1.1, pz), WARM, 1.6)
      )
    }
  for (let d = 1; d < 146; d += 5)
    for (const s of [-1, 1]) {
      const e = (q) => {
          const [x, z, u, v] = along(LS, q)
          return [x - v * s * 3.5 - X, W.ground(x, z, 1e4) - y0, z + u * s * 3.5 - Z]
        },
        a = e(d),
        b = e(min(d + 5, 146)),
        f = (y0, y1, c, g) =>
          S.push(
            quads(
              [
                [
                  [a[0], a[1] + y0, a[2]],
                  [b[0], b[1] + y0, b[2]],
                  [b[0], b[1] + y1, b[2]],
                  [a[0], a[1] + y1, a[2]]
                ]
              ],
              c,
              g,
              true
            )
          )
      f(-0.75, -0.2, PYL, 0.04)
      f(-0.2, 0.12, PYL, 0.34)
      f(0.98, 1.03, PYL, 0.3)
    }
  return { S }
}
function vuolteensilta(W) {
  // two concrete posts with a cross beam, west bank of the rapids
  const S = [],
    c = [0.34, 0.32, 0.29],
    w = 3.4,
    h = 21
  for (const s of [-1, 1]) S.push(rod([0, -4, s * w], [0, h, s * (w - 1.2)], 0.62, c, 8, 0, 0.42))
  S.push(box(0.9, 0.9, 2 * w - 1.6, 0, h - 2.2, 0, c), box(1, 0.8, 2 * w + 0.6, 0, -0.9, 0, c))
  void W
  return { S }
}
// cables as lines: [from, to, radius, day colour and strength at night]
// street lamps that hang on a wire between the houses: every 44 m on the streets of the centre where a wall stands on both sides
let HL = null
const HS_ =
  /^(Lapintie|Itsenäisyydenkatu|Tammelankatu|Kyllikinkatu|Rautatienkatu|Pinninkatu|Åkerlundinkatu|Otavalankatu|Tuomiokirkonkatu|Aleksanterinkatu|Hallituskatu|Kuninkaankatu|Näsilinnankatu|Kauppakatu|Puutarhakatu|Pyynikintori|Papinkatu|Kalevantie|Salhojankatu|Vellamonkatu|Pohjolankatu|Ilmarinkatu|Kullervonkatu|Väinölänkatu|Sammonkatu|Tammelan puistokatu)$/
function hang(W) {
  if (HL) return HL
  HL = []
  let q = 5
  const seen = []
  for (const r of W.meta.roads) {
    if (!HS_.test(r.n || '')) continue
    for (let i = 2; i < r.p.length; i += 2) {
      const ax = r.p[i - 2],
        az = r.p[i - 1],
        bx = r.p[i],
        bz = r.p[i + 1],
        l = hypot(bx - ax, bz - az)
      if (l < 0.5) continue
      const dx = (bx - ax) / l,
        dz = (bz - az) / l
      for (let d = 0; d < l; d += 5) {
        const x = ax + dx * d,
          z = az + dz * d
        if (seen.some((v) => hypot(v[0] - x, v[1] - z) < 44)) continue
        const y = W.ground(x, z),
          e = [1, -1].map((s) => {
            for (let t = 4; t < 21; t += 0.5) {
              const X = x - dz * s * t,
                Z = z + dx * s * t,
                p = W.house(X, Z, y + 6)
              if (p) return [X, min(p[0] - 0.6, y + 8.6), Z]
            }
            return null
          })
        if (!e[0] || !e[1]) continue
        seen.push([x, z])
        const m = [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2 - 0.55, (e[0][2] + e[1][2]) / 2]
        HL.push([e[0], e[1], m])
        SPOT.hlamp.push([m[0], m[2], q++ * 0.7, { y: m[1] }])
      }
    }
  }
  for (const [x, z, dx, dz, h] of [[727, -59, 0.643, 0.766, 10.6]]) {
    const y = W.ground(x, z),
      e = [1, -1].map((s) => {
        for (let t = 3; t < 46; t += 0.5) {
          const p = W.house(x + dx * s * t, z + dz * s * t, y + 6)
          if (p) return [x + dx * s * t, min(p[0] - 0.6, y + h + (s > 0 ? 0 : 3)), z + dz * s * t]
        }
        return null
      })
    if (e[0] && e[1]) {
      const m = [x, (e[0][1] + e[1][1]) / 2 - 0.7, z]
      HL.push([e[0], e[1], m])
      SPOT.hlamp.push([x, z, 1, { y: m[1] }])
    }
  }
  return HL
}
export function cables(W) {
  const L = [],
    D = W.ground(PT[0], PT[1], 1e4),
    yb = W.height(...PY),
    yt = D + 31,
    at = (t) => [PY[0] + (PT[0] - PY[0]) * t, yb + (yt - yb) * t, PY[1] + (PT[1] - PY[1]) * t],
    K = [0.9, 0.9, 0.88, 0.5],
    deck = (d, s, P = LS, w = 2.65) => {
      const [x, z, u, v] = along(P, d)
      return [x - v * s * w, W.ground(x, z, 1e4) + 0.15, z + u * s * w]
    }
  for (let i = 0; i < 11; i++) for (const s of [-1, 1]) L.push([at(0.99 - i * 0.02), deck(9 + i * 6.3, s), 0.05, K]) // main span
  for (let i = 0; i < 5; i++) {
    const e = [-79.3 + i * 1.9, 0, 612.8],
      w = [-91.2 + i * 0.75, 0, 617.6]
    for (const q of [e, w]) {
      q[1] = W.height(q[0], q[2]) + 0.6
      L.push([at(0.985 - i * 0.022), q, 0.055, K])
    }
  }
  const [x0, z0] = [104, 349],
    y = W.ground(103.9, 349, 1e4) + 20.4,
    u = 0.988,
    v = -0.155
  for (const s of [-1, 1])
    for (const l of [11, 23, 36])
      for (const q of [-1, 1]) {
        const x = x0 + u * l * q - v * s * 2.7,
          z = z0 + v * l * q + u * s * 2.7
        L.push([
          [x0 - v * s * 2.3, y - (36 - l) * 0.05, z0 + u * s * 2.3],
          [x, W.ground(x0 + u * l * q, z0 + v * l * q, 1e4) + 0.2, z],
          0.035,
          [0.6, 0.6, 0.6, 0.1]
        ])
      }
  for (const w of railWires(W)) L.push(w)
  for (const [a, b, m] of hang(W)) L.push([a, m, 0.009], [m, b, 0.009])
  for (const [x, z, H, c] of LAMPS.list)
    if (H > 3 && z > 235 && z < 1050 && x > -900 && x < 900) {
      const y = W.ground(x, z) + H
      L.push([
        [x, y - 0.2, z],
        [x, y + 0.2, z],
        0.3,
        c[2] < 0.3 ? [1, 0.46, 0.12, 8] : c[2] < 0.7 ? [1, 0.62, 0.25, 8] : [1, 0.76, 0.42, 7]
      ])
    } // lamps round the lake: points of light from afar (props3d.js)
  if (W.water) {
    const S = [],
      C = [-150, 560]
    for (let a = 0; a < 6.283; a += 0.014) {
      const u = cos(a),
        v = sin(a)
      let r = 8,
        dry = 0
      for (; r < 640 && dry < 5; r += 2) dry = W.water(C[0] + u * r, C[1] + v * r) > 0 ? 0 : dry + 1
      r -= 5
      const x = C[0] + u * r,
        z = C[1] + v * r
      if (dry < 5 || S.some((q) => hypot(q[0] - x, q[1] - z) < 15)) continue
      S.push([x, z])
      const y = W.height(x, z) + [1.5, 4.2, 2.6][S.length % 3]
      L.push([
        [x, y - 0.2, z],
        [x, y + 0.2, z],
        0.3,
        S.length % 7 === 3 ? [1, 0.86, 0.66, 7] : S.length % 2 ? [1, 0.5, 0.14, 6] : [1, 0.68, 0.32, 6]
      ])
    }
  } // the lamps along the shore of the harbour, which the map does not have
  return L
}
// ---- sauna restaurant Kuuma on the quay of Laukontori: white curved bands, glass between them, terrace on the lower roof. Heights from the laser scan
const KO = [
  [-111.4, 465.3],
  [-114.1, 461.1],
  [-115.2, 459.3],
  [-116.9, 456.6],
  [-117.4, 454.6],
  [-117.6, 453.3],
  [-117.5, 451.6],
  [-117.1, 449.9],
  [-116.6, 448.6],
  [-115.9, 446.3],
  [-109.2, 440.7],
  [-112.3, 435],
  [-111.6, 433.9],
  [-110.6, 432.9],
  [-109.4, 432.4],
  [-107.9, 432.2],
  [-106.3, 432.8],
  [-102.9, 435.5],
  [-95.5, 441.1],
  [-92.2, 443.6],
  [-89.8, 446.6],
  [-89.3, 447.5],
  [-89, 448.6],
  [-88.9, 449.7],
  [-89.1, 450.7],
  [-89.4, 451.8],
  [-89.9, 452.7],
  [-91.1, 454],
  [-104.1, 466.1],
  [-105.2, 466.7],
  [-106.4, 467],
  [-107.7, 467.1],
  [-109.1, 466.8],
  [-110.3, 466.2]
]
const KU = [
  [-112.3, 435],
  [-109.2, 440.7],
  [-115.9, 446.3],
  [-116.6, 448.6],
  [-117.1, 449.9],
  [-117.5, 451.6],
  [-117.6, 453.3],
  [-117.4, 454.6],
  [-116.9, 456.6],
  [-115.2, 459.3],
  [-111, 456.4],
  [-109.5, 455.4],
  [-107.7, 458.8],
  [-107.3, 459.3],
  [-106.6, 459.6],
  [-106.1, 459.5],
  [-105.6, 459.2],
  [-95.9, 452.8],
  [-95.7, 452.3],
  [-95.7, 451.8],
  [-95.8, 451.3],
  [-96, 450.8],
  [-97.7, 447.2],
  [-92.2, 443.6],
  [-95.5, 441.1],
  [-102.9, 435.5],
  [-106.3, 432.8],
  [-107.9, 432.2],
  [-109.4, 432.4],
  [-110.6, 432.9],
  [-111.6, 433.9]
]
const K0 = [-104, 77, 449]
// the wooden walk along the water below Kuuma: a smooth edge over the angular deck of the map, with a railing
export const WALK = new THREE.CatmullRomCurve3(
  [
    [-93.6, 456.6],
    [-95.3, 461],
    [-97, 465.2],
    [-100.6, 468.7],
    [-103.9, 471.8],
    [-106.9, 473.9],
    [-110, 475.3],
    [-113.2, 475.9]
  ].map(([x, z]) => new THREE.Vector3(x, 0, z))
)
  .getSpacedPoints(28)
  .map((p, i, a) => {
    const q = a[Math.min(28, i + 1)],
      r = a[Math.max(0, i - 1)],
      l = hypot(q.x - r.x, q.z - r.z)
    return [p.x, p.z, (q.z - r.z) / l, -(q.x - r.x) / l]
  })
function kuuma() {
  const S = [],
    grow = (R, d) => {
      let A = 0
      R.forEach((p, i) => {
        const q = R[(i + 1) % R.length]
        A += p[0] * q[1] - q[0] * p[1]
      })
      const g = A > 0 ? 1 : -1
      return R.map((p, i) => {
        const a = R[(i + R.length - 1) % R.length],
          b = R[(i + 1) % R.length],
          l = hypot(p[0] - a[0], p[1] - a[1]),
          m = hypot(b[0] - p[0], b[1] - p[1]),
          n = [((p[1] - a[1]) / l + (b[1] - p[1]) / m) * g, (-(p[0] - a[0]) / l - (b[0] - p[0]) / m) * g],
          k = hypot(...n),
          c = max(0.6, k / 2)
        return [p[0] + ((n[0] / k) * d) / c - K0[0], p[1] + ((n[1] / k) * d) / c - K0[2]]
      })
    }
  const wall = (R, y0, y1, c, e) =>
      S.push(
        quads(
          R.map((p, i) => {
            const q = R[(i + 1) % R.length]
            return [
              [p[0], y0 - 77, p[1]],
              [q[0], y0 - 77, q[1]],
              [q[0], y1 - 77, q[1]],
              [p[0], y1 - 77, p[1]]
            ]
          }),
          c,
          e,
          true
        )
      ),
    ledge = (A, B, y, c) =>
      S.push(
        quads(
          A.map((p, i) => {
            const j = (i + 1) % A.length
            return [
              [p[0], y - 77, p[1]],
              [A[j][0], y - 77, A[j][1]],
              [B[j][0], y - 77, B[j][1]],
              [B[i][0], y - 77, B[i][1]]
            ]
          }),
          c,
          0,
          true
        )
      )
  const band = (R, y0, y1, d) => {
      const o = grow(R, d + 0.28),
        i = grow(R, d - 0.05)
      wall(o, y0, y1, WHITE)
      wall(i, y0, y1, WHITE)
      ledge(i, o, y0, WHITE)
      ledge(i, o, y1, WHITE)
    },
    glass = (R, y0, y1, d) => {
      const g = grow(R, d),
        f = grow(R, d + 0.1)
      wall(g, y0, y1, [0.056, 0.045, 0.034], 0.35)
      f.forEach((p, i) => {
        const q = f[(i + 1) % f.length],
          l = hypot(q[0] - p[0], q[1] - p[1]),
          n = max(1, Math.round(l / 1.5)),
          a = atan2(-(q[1] - p[1]), q[0] - p[0])
        for (let k = 0; k < n; k++)
          S.push(
            bare(
              new THREE.BoxGeometry(0.07, y1 - y0, 0.14)
                .rotateY(a)
                .translate(p[0] + ((q[0] - p[0]) * k) / n, (y0 + y1) / 2 - 77, p[1] + ((q[1] - p[1]) * k) / n),
              WHITE
            )
          )
      })
    }
  wall(grow(KO, 0.12), 75.5, 79.7, [0.3, 0.29, 0.27])
  glass(KO, 79.6, 83.6, 0.1)
  band(KO, 83.4, 84.5, 0.1)
  wall(grow(KO, 0.2), 84.5, 85.75, [0.72, 0.72, 0.69])
  glass(KU, 84.6, 87.6, 0.08)
  band(KU, 87.4, 88.75, 0.1)
  {
    const F = KO.map(([x, z]) => new THREE.Vector2(x, z))
    S.push(
      quads(
        THREE.ShapeUtils.triangulateShape(F, []).map((t) => t.map((i) => [KO[i][0] - K0[0], 7.86, KO[i][1] - K0[2]])),
        [0.25, 0.185, 0.125],
        0,
        true
      )
    )
  }
  {
    const D = [],
      F = [],
      y = 3.04,
      f = ([x, z, nx, nz], d, h) => [x - nx * d - K0[0], h, z - nz * d - K0[2]]
    for (let i = 0; i < 28; i++) {
      const a = WALK[i],
        b = WALK[i + 1]
      for (let k = 0; k < 14; k++)
        D.push([f(a, k * 0.2 + 0.006, y), f(b, k * 0.2 + 0.006, y), f(b, k * 0.2 + 0.194, y), f(a, k * 0.2 + 0.194, y)])
      F.push(
        [f(a, 0, y - 0.62), f(b, 0, y - 0.62), f(b, 0, y), f(a, 0, y)],
        [f(a, 0, y - 0.62), f(b, 0, y - 0.62), f(b, 2.8, y - 0.62), f(a, 2.8, y - 0.62)]
      )
      S.push(
        rod(f(a, 0.12, y + 1.06), f(b, 0.12, y + 1.06), 0.025, STEEL, 5),
        rod(f(a, 0.12, y), f(a, 0.12, y + 1.06), 0.02, STEEL, 5)
      )
      for (const h of [0.2, 0.4, 0.6, 0.8]) S.push(rod(f(a, 0.12, y + h), f(b, 0.12, y + h), 0.007, GREY, 3))
    }
    S.push(quads(D, [0.3, 0.23, 0.16], 0, true), quads(F, [0.2, 0.15, 0.1], 0, true))
  }
  for (const [x, z] of [
    [-91.6, 449],
    [-93.4, 453.4],
    [-97.4, 456.6],
    [-101.4, 460.2],
    [-105.2, 463.4],
    [-109.4, 461.6]
  ])
    S.push(
      ...bigParasol([0.76, 0.74, 0.68]).map((g) => g.translate(x - K0[0], 7.85, z - K0[2])),
      box(0.8, 0.05, 0.8, x - K0[0], 8.6, z - K0[2], WOOD)
    )
  return { S }
}
// ---- squares and pavements: flat benches, slatted benches, menu boards, advertising columns, banners, hanging lamps, arms with direction signs, suitcases
const kbench = () => {
  const S = [box(3.4, 0.09, 1.15, 0, 0.47, 0, [0.21, 0.135, 0.088])]
  for (let i = 0; i < 7; i++) S.push(box(3.4, 0.012, 0.012, 0, 0.518, -0.5 + i * 0.165, DARK))
  for (const x of [-1.15, 1.15]) S.push(box(0.55, 0.44, 0.95, x, 0.2, 0, [0.33, 0.32, 0.31]))
  return { S }
}
const slat = () => {
    const S = [],
      c = [0.27, 0.22, 0.17]
    for (let i = 0; i < 9; i++)
      S.push(box(2.5, 0.045, 0.085, 0, 0.47, -0.5 + i * 0.125, tone(c, 0.85 + ((i * 7) % 5) * 0.08)))
    for (const x of [-1.22, 1.22]) S.push(box(0.06, 0.12, 1.15, x, 0.45, 0, c))
    for (const x of [-1.05, 1.05]) for (const z of [-0.44, 0.44]) S.push(box(0.07, 0.46, 0.07, x, 0.2, z, GREY))
    for (const z of [-0.44, 0.44]) S.push(box(2.1, 0.05, 0.04, 0, 0.16, z, GREY))
    return { S }
  },
  tone = (c, k) => c.map((v) => v * k)
const cafe = () => {
  const S = [
      cyl(0.38, 0.38, 0.03, 20, 0, 0.72, 0, [0.36, 0.05, 0.045]),
      cyl(0.025, 0.025, 0.72, 8, 0, 0, 0, [0.5, 0.51, 0.52]),
      cyl(0.24, 0.2, 0.03, 14, 0, 0, 0, [0.3, 0.31, 0.32]),
      cyl(0.03, 0.03, 0.11, 8, 0.1, 0.75, 0.08, WHITE),
      cyl(0.03, 0.03, 0.11, 8, -0.12, 0.75, -0.04, WHITE)
    ],
    c = [0.27, 0.285, 0.3]
  for (const [a, d] of [
    [0.2, 0.78],
    [1.9, 0.86],
    [3.4, 0.74],
    [4.9, 0.9]
  ]) {
    const s = [
      box(0.4, 0.025, 0.4, 0, 0.46, 0, c),
      box(0.17, 0.4, 0.015, 0, 0.67, 0.19, c),
      rod([-0.19, 0.46, 0.19], [-0.17, 0.86, 0.24], 0.013, c, 5),
      rod([0.19, 0.46, 0.19], [0.17, 0.86, 0.24], 0.013, c, 5),
      rod([-0.17, 0.86, 0.24], [0.17, 0.86, 0.24], 0.014, c, 5),
      rod([-0.2, 0.66, 0.2], [-0.2, 0.64, -0.16], 0.011, c, 4),
      rod([0.2, 0.66, 0.2], [0.2, 0.64, -0.16], 0.011, c, 4)
    ]
    for (const u of [-1, 1])
      for (const v of [-1, 1]) s.push(rod([u * 0.17, 0.46, v * 0.17], [u * 0.23, 0, v * 0.23], 0.016, c, 5))
    for (const g of s) S.push(g.translate(0, 0, d).rotateY(a))
  }
  return { S }
}
const aboard = () => {
  const S = [],
    P = []
  for (const s of [-1, 1]) {
    S.push(
      bare(
        new THREE.BoxGeometry(0.72, 1.12, 0.03).rotateX(-s * 0.2).translate(0, 0.56, s * 0.2),
        [0.012, 0.012, 0.013]
      ),
      bare(
        new THREE.CylinderGeometry(0.36, 0.36, 0.03, 18, 1, false, -PI / 2, PI)
          .rotateX(PI / 2)
          .rotateX(-s * 0.2)
          .translate(0, 1.1, s * 0.09),
        [0.012, 0.012, 0.013]
      )
    )
    const g = label('menu', 0.62, 0.98, 0, 0, 0.018, 0, 0.05)
    if (s < 0) g.rotateY(PI)
    P.push(g.rotateX(-s * 0.2).translate(0, 0.6, s * 0.196))
  }
  return { S, P }
}
const column = () => {
  const S = [
      cyl(0.72, 0.72, 0.35, 20, 0, -0.05, 0, [0.05, 0.08, 0.06]),
      cyl(0.62, 0.62, 2.9, 20, 0, 0.3, 0, [0.05, 0.08, 0.06]),
      cyl(0.8, 0.74, 0.16, 20, 0, 3.15, 0, [0.05, 0.08, 0.06]),
      bare(
        new THREE.SphereGeometry(0.7, 18, 6, 0, TAU, 0, PI / 2).scale(1, 0.55, 1).translate(0, 3.3, 0),
        [0.05, 0.08, 0.06]
      ),
      cyl(0.05, 0.02, 0.35, 6, 0, 3.66, 0, [0.4, 0.3, 0.08])
    ],
    g = new THREE.CylinderGeometry(0.635, 0.635, 2.2, 24, 1, true).toNonIndexed(),
    [u, v, p, q] = ART.col,
    t = g.attributes.uv
  for (let i = 0; i < t.count; i += 3) {
    const a = [0, 1, 2].map((j) => t.getX(i + j) * 2),
      f = Math.floor(min(...a) + 1e-4)
    a.forEach((w, j) =>
      t.setXY(i + j, (u + 1 + (w - f) * (p - 2)) / 1024, 1 - (v + 1 + (1 - t.getY(i + j)) * (q - 2)) / AH)
    )
  }
  return { S, P: [paint(g.translate(0, 1.75, 0), [1, 1, 1], 0.06)] }
}
const banner = (k) => () => ({
  S: [rod([0, 5.35, 0], [0, 5.35, 0.78], 0.018, GREY, 4), rod([0, 3.35, 0], [0, 3.35, 0.78], 0.018, GREY, 4)],
  P: [label(k, 0.6, 1.95, 0.012, 4.35, 0.44, PI / 2, 0.02), label(k, 0.6, 1.95, -0.012, 4.35, 0.44, -PI / 2, 0.02)]
})
const hlamp = () => ({
  S: [
    rod([0, 0, 0], [0, -0.35, 0], 0.012, DARK, 4),
    cyl(0.36, 0.09, 0.2, 14, 0, -0.62, 0, [0.03, 0.045, 0.04]),
    cyl(0.09, 0.05, 0.12, 10, 0, -0.44, 0, DARK),
    bare(new THREE.SphereGeometry(0.15, 10, 6).translate(0, -0.64, 0), [0.8, 0.76, 0.66], 0.9)
  ]
})
const sigarm = () => ({
  S: [
    cyl(0.13, 0.1, 6.4, 10, 0, -0.1, 0, [0.3, 0.32, 0.33]),
    cyl(0.2, 0.2, 0.12, 10, 0, -0.02, 0, GREY),
    rod([0, 5.95, 0], [-5.4, 6.3, 0], 0.07, [0.3, 0.32, 0.33], 8, 0, 0.045),
    box(2.1, 1.06, 0.05, -3.9, 5.62, 0.02, GREY),
    box(0.05, 0.6, 0.05, -3.2, 5.95, 0, GREY),
    box(0.05, 0.6, 0.05, -4.6, 5.95, 0, GREY)
  ],
  P: [label('dir', 2.06, 1.0, -3.9, 5.62, 0.055, 0, 0.1)]
})
const suitcase = () => ({
  S: [
    box(0.42, 0.6, 0.24, 0, 0.36, 0, [0.6, 0.6, 0.6]),
    box(0.3, 0.02, 0.02, 0, 0.98, -0.1, DARK),
    rod([-0.14, 0.66, -0.1], [-0.14, 0.98, -0.1], 0.01, GREY, 4),
    rod([0.14, 0.66, -0.1], [0.14, 0.98, -0.1], 0.01, GREY, 4),
    box(0.44, 0.03, 0.25, 0, 0.36, 0, DARK),
    box(0.36, 0.05, 0.2, 0, 0.035, 0, DARK)
  ]
})
const taxi = () => ({
  S: [box(0.62, 0.06, 0.2, 0, 1.47, 0, DARK)],
  P: [label('TAKSI', 0.58, 0.16, 0, 1.58, 0.085, 0, 0.4), label('TAKSI', 0.58, 0.16, 0, 1.58, -0.085, PI, 0.4)]
})
const cube = () => {
  const S = [
      box(3.1, 0.12, 2.1, 0, 2.55, 0, WHITE),
      box(3, 0.12, 2, 0, 0.06, 0, DARK),
      box(2.2, 0.9, 0.04, 0, 1.75, 1.01, [0.05, 0.05, 0.055], 0.3)
    ],
    P = []
  for (const [w, x, z, a] of [
    [3, 0, -1, PI],
    [2, 1.5, 0, PI / 2],
    [2, -1.5, 0, -PI / 2]
  ])
    P.push(label('mint', w, 2.4, x, 1.3, z, a, 0.03))
  P.push(label('mint', 3, 2.4, 0, 1.3, 1, 0, 0.03))
  S.push(box(2.4, 0.05, 0.4, 0, 1.24, 1.2, WHITE))
  return { S, P }
}
// street cabinet of the power company, 1.2 m high: two doors with a gap, louvres, a handle and a yellow sign, the same on both sides
const trafo = () => {
  const S = [
    box(1.4, 1.08, 0.42, 0, 0.64, 0, [0.2, 0.225, 0.205]),
    box(1.46, 0.05, 0.5, 0, 1.2, 0, [0.15, 0.17, 0.155]),
    box(1.36, 0.12, 0.38, 0, 0.06, 0, [0.3, 0.29, 0.27])
  ]
  for (const s of [-1, 1]) {
    S.push(
      box(0.014, 1.02, 0.012, 0, 0.65, s * 0.212, DARK),
      box(0.03, 0.13, 0.035, 0.07, 0.72, s * 0.225, DARK),
      box(0.17, 0.17, 0.01, -0.36 * s, 0.93, s * 0.214, [0.72, 0.5, 0.02]),
      box(0.03, 0.09, 0.012, -0.36 * s, 0.93, s * 0.216, DARK)
    )
    for (const x of [-0.35, 0.35]) {
      for (const e of [-0.33, 0.33]) S.push(box(0.01, 1, 0.012, x + e, 0.65, s * 0.211, [0.09, 0.115, 0.1]))
      for (let i = 0; i < 4; i++) S.push(box(0.4, 0.014, 0.012, x, 0.26 + i * 0.045, s * 0.212, [0.06, 0.075, 0.07]))
    }
  }
  return { S }
}
// long concrete roof of the bus station on thick pillars: 62 m along z
const bcan = () => {
  const S = [],
    c = [0.5, 0.49, 0.46],
    Q = [],
    n = 12,
    f = (x, z, u) => [x, 4.75 + 0.16 * abs(x) + (u ? 0.2 + 0.12 * (1 - abs(x) / 4) : 0), z]
  for (let i = 0; i < n; i++) {
    const a = -31 + (62 * i) / n,
      b = -31 + (62 * (i + 1)) / n
    for (const [x0, x1] of [
      [-4, 0],
      [0, 4]
    ]) {
      Q.push([f(x0, a, 0), f(x1, a, 0), f(x1, b, 0), f(x0, b, 0)], [f(x0, a, 1), f(x0, b, 1), f(x1, b, 1), f(x1, a, 1)])
    }
    for (const s of [-1, 1])
      Q.push(
        s > 0 ? [f(4, a, 0), f(4, a, 1), f(4, b, 1), f(4, b, 0)] : [f(-4, a, 0), f(-4, b, 0), f(-4, b, 1), f(-4, a, 1)]
      )
  }
  for (const z of [-31, 31])
    for (const [x0, x1] of [
      [-4, 0],
      [0, 4]
    ])
      Q.push([f(x0, z, 0), f(x1, z, 0), f(x1, z, 1), f(x0, z, 1)])
  S.push(quads(Q, c, 0, true))
  for (let i = 0; i < 7; i++) {
    const z = -26.4 + i * 8.8
    S.push(
      box(0.62, 5.1, 0.95, 0, 2.35, z, [0.2, 0.2, 0.2]),
      box(0.1, 0.1, 1.4, 1.6, 4.85, z + 4.4, WARM, 0.8),
      box(0.1, 0.1, 1.4, -1.6, 4.85, z + 4.4, WARM, 0.8)
    )
    if (i % 2)
      S.push(
        box(0.5, 0.06, 2.2, 1.15, 0.46, z + 4, WOOD),
        box(0.4, 0.42, 0.1, 1.15, 0.22, z + 3.2, GREY),
        box(0.4, 0.42, 0.1, 1.15, 0.22, z + 4.8, GREY)
      )
  }
  const P = []
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1]) P.push(label('nysse', 1.3, 0.42, 0, 3.6, -22 + i * 8.8 + s * 0.03, s > 0 ? 0 : PI, 0.3))
  return { S, P }
}
// ---- railway: posts and beam of a portal over the tracks (the beam is 1 m long and stretched), a mast with one arm
const IRON = [0.2, 0.215, 0.22],
  rpost = () => {
    const S = [box(0.5, 0.4, 0.5, 0, 0.1, 0, [0.4, 0.39, 0.37])]
    for (const x of [-0.17, 0.17]) S.push(box(0.09, 8.3, 0.2, x, 4.15, 0, IRON))
    for (let i = 0; i < (LOW ? 6 : 14); i++) {
      const h = 8 / (LOW ? 6 : 14)
      S.push(rod([i & 1 ? -0.17 : 0.17, 0.2 + i * h, 0], [i & 1 ? 0.17 : -0.17, 0.2 + (i + 1) * h, 0], 0.025, IRON, 4))
    }
    return { S }
  }
const rbeam = () => {
  const S = []
  for (const y of [0, 0.72]) for (const z of [-0.2, 0.2]) S.push(box(1, 0.09, 0.07, 0, y, z, IRON))
  const n = 18
  for (let i = 0; i < n; i++)
    for (const z of [-0.2, 0.2]) {
      const a = i / n - 0.5,
        b = (i + 1) / n - 0.5
      S.push(
        quads(
          [
            [
              [a, i & 1 ? 0.68 : 0.02, z],
              [a + 0.004, i & 1 ? 0.76 : 0.1, z],
              [b + 0.004, i & 1 ? 0.1 : 0.76, z],
              [b, i & 1 ? 0.02 : 0.68, z]
            ]
          ],
          IRON,
          0,
          true
        )
      )
    }
  return { S }
}
const rmast = () => ({
  S: [
    box(0.24, 8, 0.24, 0, 4, 0, IRON),
    rod([0, 7.6, 0], [3.3, 7.45, 0], 0.035, IRON, 5),
    rod([0, 6.2, 0], [3.3, 7.4, 0], 0.03, IRON, 5),
    rod([1.4, 6.65, 0], [3.4, 6.1, 0], 0.025, IRON, 5),
    box(0.6, 0.4, 0.6, 0, 0.1, 0, GREY)
  ]
})
// ---- the list: positions [x, z, direction, options] and how to build each kind
const A0 = 0.26,
  R1 = [RED, WHITE],
  B1 = [BLUE, WHITE],
  O1 = [
    [0.72, 0.2, 0.02],
    [0.78, 0.74, 0.66]
  ],
  G1 = [[0.05, 0.26, 0.08], WHITE],
  W1 = [WHITE, [0.62, 0.6, 0.55]]
const KS = {
  kiosk_a: [5.6, 3.6, RED, [0.36, 0.05, 0.045], 'KAHVILA', R1],
  kiosk_b: [6, 3.4, [0.62, 0.36, 0.05], [0.1, 0.1, 0.1], 'MUIKUT & LOHTA', B1],
  kiosk_c: [5, 3.2, [0.36, 0.52, 0.42], [0.12, 0.12, 0.12], 'JÄÄTELÖ', R1],
  kiosk_d: [5.4, 3.4, [0.55, 0.53, 0.47], [0.13, 0.12, 0.11], 'MUSTAMAKKARA', R1],
  kiosk_e: [5, 3.2, [0.3, 0.03, 0.028], [0.09, 0.085, 0.08], 'KAHVIA & PULLAA', R1]
}
const KIND = {
  ...Object.fromEntries(
    Object.entries(KS).flatMap(([k, v]) => [
      [k, { far: 500, sh: 1, make: () => kiosk(...v) }],
      [k + '_o', { far: 420, sh: 1, when: 1, make: () => kiosk(...v, 1) }],
      [k + '_x', { far: 260, when: 14, make: () => kiosk(...v, 2) }]
    ])
  ),
  canopy: { far: 700, sh: 1, make: canopy },
  plat: { far: 300, make: platforms },
  flat: { far: 600, sh: 1, make: flat },
  tent_a: { far: 420, sh: 1, when: 1, make: () => ({ S: tent(5.4, 5, ...R1) }) },
  tent_b: { far: 420, sh: 1, when: 1, make: () => ({ S: tent(4.2, 3.4, ...W1) }) },
  tent_c: { far: 420, sh: 1, when: 1, make: () => ({ S: tent(4.2, 3.4, ...O1) }) },
  tent_d: { far: 420, sh: 1, when: 1, make: () => ({ S: tent(3.4, 3.2, ...B1) }) },
  van_a: { far: 420, sh: 1, when: 1, make: () => van(WHITE, 'LETUT & VOHVELIT') },
  van_b: { far: 420, sh: 1, when: 1, make: () => van([0.62, 0.6, 0.55], 'MARJAT') },
  halli: { far: 260, sh: 1, make: halli },
  cafe: { far: 120, sh: 1, warm: 1, make: cafe },
  kbench: { far: 220, sh: 1, make: kbench },
  slat: { far: 160, sh: 1, make: slat },
  aboard: { far: 110, sh: 1, warm: 1, make: aboard },
  column: { far: 360, sh: 1, make: column },
  ban_a: { far: 260, sh: 1, when: 5, make: banner('ban0') },
  ban_b: { far: 260, sh: 1, make: banner('ban1') },
  hlamp: { far: 420, make: hlamp },
  sigarm: { far: 420, sh: 1, make: sigarm },
  suitcase: { far: 90, sh: 1, make: suitcase },
  taxi: { far: 160, make: taxi },
  cube: { far: 320, sh: 1, warm: 1, make: cube },
  trafo: { far: 260, sh: 1, make: trafo },
  bcan: { far: 900, sh: 1, make: bcan },
  grill: {
    far: 420,
    sh: 1,
    make: () =>
      kiosk(4.4, 3, [0.16, 0.34, 0.05], [0.05, 0.05, 0.05], 'GRILLI', [
        [0.35, 0.6, 0.1],
        [0.3, 0.52, 0.08]
      ])
  },
  grill_o: {
    far: 420,
    sh: 1,
    when: 1,
    make: () =>
      kiosk(
        4.4,
        3,
        [0.16, 0.34, 0.05],
        [0.05, 0.05, 0.05],
        'GRILLI',
        [
          [0.35, 0.6, 0.1],
          [0.3, 0.52, 0.08]
        ],
        1
      )
  },
  rpost: { far: 1100, make: rpost },
  rbeam: { far: 1500, make: rbeam },
  rmast: { far: 900, make: rmast },
  sun_w: { far: 300, sh: 1, warm: 1, make: () => ({ S: bigParasol([0.76, 0.74, 0.68]) }) },
  sun_r: { far: 300, sh: 1, warm: 1, make: () => ({ S: bigParasol([0.42, 0.03, 0.028], [0.76, 0.74, 0.68]) }) },
  sun_b: { far: 300, sh: 1, warm: 1, make: () => ({ S: bigParasol([0.05, 0.12, 0.3]) }) },
  tub: {
    far: 170,
    sh: 1,
    warm: 1,
    near: 34,
    make: () => {
      const F = flowers()
      return LOW
        ? { S: F }
        : {
            S: [
              F[0],
              F[1],
              bare(
                new THREE.SphereGeometry(0.66, 14, 5, 0, TAU, 0, PI / 2).scale(1, 0.07, 1).translate(0, 0.485, 0),
                [0.018, 0.036, 0.012]
              )
            ],
            far: { S: F }
          }
    } /* near the eye flora.js plants it */
  },
  ship_a: {
    far: 1400,
    sh: 1,
    make: () => {
      const S = ship(29, 6.8, {
        bow: 2.4,
        f: 1.55,
        band: 0.3,
        low: [0.3, 0.03, 0.02],
        hull: WHITE,
        deck: [0.4, 0.38, 0.34],
        d1: 0.72,
        d2: 0.34,
        aw: BLUE,
        str: BLUE,
        fun: BLUE,
        name: 'PYYNIKKI'
      })
      return { S, P: S.P }
    }
  },
  ship_b: {
    far: 1400,
    sh: 1,
    make: () => {
      const S = ship(27, 5.6, {
        bow: 2,
        f: 1.4,
        band: 0.15,
        low: [0.3, 0.03, 0.02],
        hull: WHITE,
        deck: WOOD,
        d1: 0.6,
        d2: 0,
        aw: [0.7, 0.68, 0.62],
        fun: [0.5, 0.05, 0.03],
        name: 'RATINA'
      })
      return { S, P: S.P }
    }
  },
  ship_c: {
    far: 1400,
    sh: 1,
    make: () => {
      const S = ship(32, 7.2, {
        bow: 1.9,
        f: 1.7,
        band: 0.2,
        low: DARK,
        hull: WHITE,
        deck: WOOD,
        d1: 0.62,
        d2: 0,
        aw: [0.03, 0.14, 0.5],
        fun: [0.62, 0.56, 0.42],
        boats: 1,
        name: 'HATANPÄÄ'
      })
      return { S, P: S.P }
    }
  },
  ship_d: {
    far: 1400,
    sh: 1,
    make: () => {
      const S = ship(29.6, 6.6, {
        bow: 2,
        f: 1.5,
        band: 0.3,
        low: [0.25, 0.03, 0.02],
        hull: DARK,
        deck: WOOD,
        d1: 0.66,
        d2: 0.3,
        aw: [0.7, 0.68, 0.62],
        fun: DARK,
        boats: 1,
        name: 'TARJANNE'
      })
      return { S, P: S.P }
    }
  },
  kuuma: { far: 1300, sh: 1, make: kuuma },
  laukko: { far: 1500, sh: 1, make: laukonsilta },
  vuolle: { far: 900, sh: 1, make: vuolteensilta }
}
export const SPOT = {
  canopy: [-12.8, -6.4, 0, 6.4, 12.8].map((s) => [-57.9 + s * 0.1626, 118.15 + s * 0.9867, 0.1633]),
  flat: [[-124.7, 128.15, 0.1633]],
  plat: [[-57.9, 118.15, 0]],
  tent_a: [
    [-129.5, 376, A0 - 0.05],
    [-114.6, 372.2, A0 - 0.05],
    [-78.5, 356, A0]
  ],
  tent_b: [
    [-122.2, 374, A0 - 0.05],
    [-94.6, 358.9, A0],
    [-105.4, 387.9, 0.1]
  ],
  tent_c: [
    [-100.3, 360.4, A0],
    [-124, 382.4, 1.72],
    [-117.6, 399.6, 0.2]
  ],
  tent_d: [
    [-108.4, 370.5, A0 - 0.05],
    [-112, 392, 0.1]
  ],
  kiosk_a: [
    [-71, 352.6, A0],
    [-105.4, 403.9, -0.575]
  ],
  kiosk_b: [[-62.6, 350.4, A0]],
  kiosk_d: [[-85.6, 357, A0]],
  kiosk_c: [
    [-46, 361, A0 + PI],
    [-46.2, 351.6, A0 - PI / 2],
    [-55.6, 348.4, A0]
  ],
  van_a: [
    [-128.4, 392.5, 1.72],
    [-126.4, 405, 1.72]
  ],
  van_b: [[-127.4, 398.6, 1.72]],
  ship_a: [
    [-94.6, 411, -0.484],
    [15.4, 405, 0.13 + PI],
    [-813, -657.5, 2.22 + PI]
  ],
  ship_b: [
    [-55.2, 400.4, 0.299, { y: -90 }],
    [0, 392.5, 0.134, { y: -90 }],
    [-844, -634, 2.22]
  ],
  ship_c: [[-37.5, 374.6, -1.377]],
  ship_d: [[-779.8, -682.8, 2.22]],
  laukko: [[PY[0], PY[1], 0]],
  vuolle: [[104, 349, 0.155]],
  kiosk_e: [[-113.6, 403.6, 0.35]],
  halli: [[-210.4, 119, 0.1633 + PI]],
  kuuma: [[K0[0], K0[2], 0]],
  rpost: portals.flatMap(([a, b, z]) => [
    [a, z, 0],
    [b, z, 0]
  ]),
  rbeam: portals.map(([a, b, z]) => [(a + b) / 2, z, 0, { up: 7.45, s: b - a, sy: 1, sz: 1 }]),
  rmast: masts,
  tub: [
    [-104.8, 113],
    [-103.6, 121],
    [-102.3, 128.8],
    [-101.2, 136.6],
    [-72.8, 65.2],
    [-82.8, 66.7],
    [-97.4, 68.9],
    [-107.4, 70.4],
    [-100, 377],
    [-90, 372],
    [-80, 368.6],
    [-70, 366.4],
    [-44, 142.4],
    [-52, 143.7]
  ],
  sun_w: [],
  sun_r: [],
  sun_b: []
}
for (const k in KS) SPOT[k + '_o'] = SPOT[k + '_x'] = SPOT[k]
{
  const [x, z, a] = SPOT.halli[0]
  for (const s of [-1, 1])
    for (const q of [1.1, 2.8]) SPOT.tub.push([x + cos(a) * s * 2.7 + sin(a) * q, z - sin(a) * s * 2.7 + cos(a) * q])
} // no flowers in winter
const BS = [380.1, 605.1, 0.2688],
  bst = (u, v) => [BS[0] + v * 0.2657 + u * 0.964, BS[1] + v * 0.964 - u * 0.2657]
const BUS = [
  ...[
    [9.6, 0.4],
    [-3.2, -2.2],
    [-9.6, 1.2]
  ].map(([s, u]) => [-57.9 + s * 0.1626 + u * 0.9867, 118.15 + s * 0.9867 - u * 0.1626, 1.7341]),
  ...[
    [5.4, -20],
    [5.6, -3.4],
    [5.3, 17],
    [-4.4, 21],
    [9.4, -21]
  ].map(([u, v], i) => [...bst(u, v), BS[2] + (i === 4 || u < 0 ? PI : 0)])
]
Object.assign(SPOT, {
  bcan: [[...BS]],
  kbench: [
    [-117, 66.4, 0.163],
    [-108.4, 65, 0.163],
    [-99.5, 63.5, 0.163],
    [-92.7, 62.4, 0.163],
    [-79, 60.2, 0.163],
    [-83.6, 60.9, 0.163],
    [-97, 98.5, 0.163],
    [-88, 97, 0.163],
    [-79, 95.6, 0.163],
    [-121, 50, 1.734],
    [-52, 45, 1.734],
    [-54, 55, 1.734]
  ],
  trafo: [[-103.8, 59.6, 0.163 + PI]],
  cube: [
    [-57.4, 60.4, 0.163 + PI],
    [-126, 60, 1.2]
  ],
  slat: [
    [-108.2, 421.4, 1.17],
    [-105.4, 415.9, 1.17],
    [-105.2, 411.8, -0.75],
    [-98.4, 401.3, -0.8],
    [-86, 384.6, 0.4],
    [-78, 381.5, 0.35]
  ],
  aboard: [
    [-116.35, 420.2, -1.05],
    [-110.6, 411.2, -0.9],
    [-104.9, 402, -0.8],
    [-90, 361.6, A0],
    [-67, 354.8, A0],
    [-99, 377, 0.4]
  ],
  grill: [[-107.4, 397.4, 0.35]],
  cafe: [
    [-116.7, 418.6, 0.4],
    [-114.2, 422.9, 2],
    [-112.2, 414.9, 1],
    [-109.4, 411.2, 3],
    [-106.2, 407.9, 0.6],
    [-100.2, 405.2, 2.4],
    [-118.4, 414.2, 1.4],
    [-100.6, 399.6, 0.2]
  ],
  taxi: [],
  suitcase: [],
  column: [
    [150, 60.8, 0],
    [-300, 129, 1],
    [400, -0.9, 2],
    [-61, 63.6, 0.5],
    [521, -14, 1.2],
    [-126.5, 398, 2],
    [-455, 152, 0]
  ],
  ban_a: [],
  ban_b: [],
  hlamp: [],
  sigarm: [
    [511.6, 63.4, 0.17],
    [426, -337, -1.406],
    [425.6, 505.4, 0.263]
  ]
})
SPOT.grill_o = SPOT.grill
for (const [x, z, a] of [[-120.4, 406.4, 0.5]]) SPOT.tent_a.push([x, z, a])
for (const [x, z] of [
  [-131.5, 40],
  [-131, 46.5]
])
  SPOT.tent_d.push([x, z, 1.734])
const SEAT = 0.8,
  TABLES = [] // terraces: [x, z, direction, kind of parasol]
for (let i = 0; i < 9; i++)
  for (let j = 0; j < 3; j++) {
    if (rnd() < 0.12) continue
    TABLES.push([
      -83 + i * 4.1 + j * 1.05 + (rnd() - 0.5) * 1.1,
      362.4 - i * 1.1 + j * 3.4 + (rnd() - 0.5) * 1.1,
      rnd() * TAU,
      rnd() < 0.2 ? 'sun_w' : i < 3 ? 'sun_r' : i < 6 ? 'sun_w' : 'sun_b'
    ])
  }
for (let i = 0; i < 8; i++) TABLES.push([-118 + (i % 4) * 3.7, 388.5 + (i >> 2) * 4.2 + (i & 1), rnd() * TAU, 'sun_w'])
for (let i = 0; i < 7; i++) TABLES.push([-27.2 - i * 4.3, 139.4 + i * 0.7, rnd() * TAU, i & 1 ? 'sun_w' : 'sun_r'])
for (const [x, z, k] of [
  [-115.4, 418.6, 0],
  [-113.2, 421.1, 0],
  [-112.4, 416.6, 0],
  [-110, 419.8, 0],
  [-114.4, 414.6, 'sun_w'],
  [-108.6, 414.6, 0],
  [-111.4, 412.9, 'sun_r'],
  [-116.8, 415.6, 0],
  [-107.4, 418.4, 0],
  [-105.6, 415.2, 'sun_r'],
  [-117.4, 411.6, 'sun_r'],
  [-114.6, 410.4, 0],
  [-104.2, 409.9, 'sun_r']
])
  TABLES.push([x, z, rnd() * TAU, k])
for (let i = 0; i < 5; i++) TABLES.push([-205.6 + i * 4.2, 115.5 - i * 0.68, 0.16, 'sun_r'])
export const folk = (W) => {
  const cold = U.uSnow.value > 0.5 // who waits, eats and walks about there: x, z, direction, movement, options for people3d.js add()
  sd = 91
  const L = [],
    idle = () => ['idle', 'idle2', 'text', 'talk'][(rnd() * 4) | 0]
  for (const s of [-12.8, -6.4, 0, 6.4, 12.8])
    for (let i = 0; i < (LOW ? 3 : 7); i++) {
      const u = -8.5 + rnd() * 17,
        v = s + (rnd() < 0.5 ? 1 : -1) * (0.55 + rnd() * 0.5)
      L.push([
        -57.9 + u * 0.9867 + v * 0.1626,
        118.15 - u * 0.1626 + v * 0.9867,
        rnd() * TAU,
        idle(),
        { in: true, dy: 0.09 }
      ])
    }
  for (const [x, z, a, k] of TABLES)
    if (!cold && rnd() < (LOW ? 0.4 : 0.85)) {
      const b = rnd() * TAU
      void k
      if (rnd() < 0.25) L.push([x + sin(b) * 1.6, z + cos(b) * 1.6, b, idle(), { in: true }])
      for (const s of [1, -1])
        if (rnd() < 0.62)
          L.push([x + sin(a) * s * SEAT, z + cos(a) * s * SEAT, s > 0 ? a : a + PI, 'sit', { in: true, dy: 0.02 }])
    }
  if (!cold)
    for (const [x, z, a, n, d] of W ? PATIO.filter((q) => level(W, q)) : PATIO)
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) * 2.3,
          X = x + cos(a) * u + sin(a) * d * 0.52,
          Z = z - sin(a) * u + cos(a) * d * 0.52,
          b = a + PI / 2
        for (const s of [1, -1])
          if (rnd() < (LOW ? 0.3 : 0.6))
            L.push([X + sin(b) * s * SEAT, Z + cos(b) * s * SEAT, s > 0 ? b : b + PI, 'sit', { in: true, dy: 0.02 }])
      }
  if (cold) {
    for (const [x, z, a] of HUTS)
      for (let i = 0; i < 1 + ((rnd() * 2.6) | 0); i++) {
        const u = (rnd() - 0.5) * 2.4,
          d = 1.9 + rnd() * 1.3
        L.push([
          x + cos(a) * u + sin(a) * d,
          z - sin(a) * u + cos(a) * d,
          a + (rnd() - 0.5) * 0.8,
          idle(),
          { in: true }
        ])
      }
    for (let i = 0; i < (LOW ? 5 : 14); i++) {
      const b = rnd() * TAU,
        d = 4.5 + rnd() * 5
      L.push([XM[0] + cos(b) * d, XM[1] + sin(b) * d * 0.6, rnd() * TAU, idle(), { in: true }])
    }
  }
  {
    const G = (x, z, n, o = {}) => {
        const a0 = rnd() * TAU,
          d = n > 2 ? 0.66 : 0.5
        for (let i = 0; i < n; i++) {
          const a = a0 + (i / n) * TAU
          L.push([
            x + sin(a) * d,
            z + cos(a) * d,
            a + (rnd() - 0.5) * 0.3,
            n < 2 ? idle() : rnd() < 0.6 ? 'talk' : idle(),
            { day: 1, ...o }
          ])
        }
      },
      f = LOW ? 0.4 : 1 // groups on Keskustori, along Hämeenkatu, at the station and between the buses; bags stand beside some of them
    for (let i = 0; i < 48 * f; i++) G(-124 + rnd() * 74, 28 + rnd() * 74, 1 + ((rnd() * 3.4) | 0))
    for (let i = 0; i < 64 * f; i++) {
      const x = -500 + rnd() * 960,
        s = rnd() < 0.5 ? -1 : 1
      G(x, 35.6 - 0.151 * (x - 239.5) + s * (10 + rnd() * 3.6), 1 + ((rnd() * 3) | 0))
    }
    for (const [x, z, a] of SPOT.kbench)
      for (const u of [-1, 0.2, 1.1])
        if (!cold && rnd() < 0.55) {
          const s = rnd() < 0.5 ? 0 : PI
          L.push([
            x + cos(a) * u - sin(a + s) * 0.2,
            z - sin(a) * u - cos(a + s) * 0.2,
            a + s,
            'sit',
            { in: true, dy: 0.04, day: 1 }
          ]) /* on the side to which he looks, feet on the paving */
        }
    for (const [x, z, a] of SPOT.slat)
      for (const u of [-0.7, 0.1, 0.8])
        if (!cold && rnd() < 0.7) {
          const s = rnd() < 0.7 ? 0 : PI
          L.push([
            x + cos(a) * u - sin(a + s) * 0.2,
            z - sin(a) * u - cos(a + s) * 0.2,
            a + s,
            'sit',
            { in: true, dy: 0.03, day: 1 }
          ])
        }
    for (let i = 0; i < 26 * f; i++) {
      const [x, z] = bst((rnd() < 0.7 ? 1 : -1) * (1.2 + rnd() * 2.2), -28 + rnd() * 56)
      G(x, z, 1 + ((rnd() * 2) | 0), { in: true })
    }
    for (let i = 0; i < 26 * f; i++) {
      const [x, z] = bst(8 + rnd() * 26, -24 + rnd() * 44)
      G(x, z, 1 + ((rnd() * 2) | 0))
    }
    for (let i = 0; i < 12 * f; i++) G(541 + rnd() * 6, -22 + rnd() * 62, 1 + ((rnd() * 3) | 0))
    for (let i = 0; i < 30 * f; i++) G(595 + (rnd() - 0.5) * 6, -160 + rnd() * 250, 1 + ((rnd() * 2) | 0), { in: true })
    if (!cold) for (let i = 0; i < 22 * f; i++) G(-118 + rnd() * 20, 398 + rnd() * 16, 1 + ((rnd() * 3) | 0))
  }
  if (!cold)
    for (const k of ['kiosk_a', 'kiosk_b', 'kiosk_d', 'kiosk_e', 'grill', 'tent_a', 'tent_b', 'van_a'])
      for (const [x, z, a] of SPOT[k])
        for (let i = 0; i < 2 + ((rnd() * 2) | 0); i++) {
          const u = (rnd() - 0.5) * 3,
            d = 2.9 + rnd() * 1.6 + (k === 'tent_a' ? 0.8 : 0)
          L.push([
            x + cos(a) * u + sin(a) * d,
            z - sin(a) * u + cos(a) * d,
            a + (rnd() - 0.5) * 0.7,
            idle(),
            { in: true }
          ])
        }
  return L
}
{
  let q = 77
  const r = () => ((q = (q * 16807) % 2147483647) - 1) / 2147483646,
    C = [
      [0.9, 0.1, 0.1],
      [0.12, 0.14, 0.2],
      [0.15, 0.4, 0.75],
      [0.1, 0.1, 0.1],
      [0.9, 0.3, 0.55],
      [0.35, 0.36, 0.38]
    ]
  for (let i = 0; i < 26; i++) {
    const [x, z] = bst((r() < 0.7 ? 1 : -1) * (1.2 + r() * 2.4), -28 + r() * 56)
    SPOT.suitcase.push([x, z, r() * TAU, { c: C[(r() * 6) | 0] }])
  }
  for (let i = 0; i < 18; i++)
    SPOT.suitcase.push([595 + (r() - 0.5) * 6, -150 + r() * 230, r() * TAU, { c: C[(r() * 6) | 0] }])
  for (const v of TAXI) SPOT.taxi.push(v)
}
// ---- what props3d.js asks for
const near = (v, L, r) => L.some((q) => hypot(v[0] - q[0], v[1] - q[1]) < r)
export const GONE = [
  {
    name: 'old ship house',
    footprint: [
      [
        [-57, 368.6],
        [-56, 385],
        [-17, 379],
        [-18, 363.4]
      ]
    ],
    min: [-57, 0, 363],
    max: [-17, 0, 385]
  },
  { name: 'plain walls of Kuuma', footprint: [KO], min: [-118, 0, 432], max: [-88, 0, 468] }
] // walls of facades3d.js
export const prune = (buf, M) => {
  const D = new DataView(buf),
    u = new Uint8Array(buf)
  for (let o = 8; o + 10 <= buf.byteLength; o += 10) {
    const x = D.getUint16(o, true) / 16 + M.x0,
      z = D.getUint16(o + 2, true) / 16 + M.z0
    if (x > -106 && x < -100 && z > 112 && z < 138) u[o + 4] = u[o + 5] = 0
  }
  return buf
} // bushes of trees.bin that stood in the tubs of Keskustori
export function amend(D) {
  SPOT.ban_a.length = SPOT.ban_b.length = 0
  let bn = 0
  for (const l of D.lamp_street)
    if (
      (l[0] > 385 && l[0] < 475 && l[1] > 470 && l[1] < 760) ||
      (abs(l[1] - 35.6 + 0.151 * (l[0] - 239.5)) < 24 && l[0] > -520 && l[0] < 480)
    )
      SPOT[bn++ & 1 ? 'ban_a' : 'ban_b'].push([l[0], l[1], l[2] + PI])
  for (const k of ['ban_a', 'ban_b']) SPOT[k].splice(0, 1e4, ...SPOT[k].filter((_, i) => i % 2 === 0)) // every fourth lamp of the main street, none in the parks
  // changes to the lists of props.json before they are placed
  const ships = [...SPOT.ship_a, ...SPOT.ship_b, ...SPOT.ship_c],
    far = (v) =>
      !near(v, ships, 9) &&
      !(
        v[0] > -100 &&
        v[0] < 25 &&
        v[1] > 370 &&
        v[1] < 432 &&
        ships.some(([x, z, a]) => {
          const dx = v[0] - x,
            dz = v[1] - z,
            f = dx * sin(a) + dz * cos(a),
            s = dx * cos(a) - dz * sin(a)
          return abs(f) < 18 && abs(s) < 6
        })
      )
  D.boat = D.boat.filter(far)
  D.stall = D.stall.filter((v) => v[1] < 300)
  D.crate = (D.crate || []).filter((v) => v[1] < 300)
  D.planter_low = D.planter_low.filter((v) => !near(v, SPOT.tub, 1.5))
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const z = 425 + i * 3.7
      if ((i * 7) % 5 !== 3 || s > 0)
        D.boat.push([4.6 + (z - 363) * 0.164 + s * 5.4, z - s * 0.9, 1.733 + (s > 0 ? PI : 0), 2, i * 3 + s + 1])
    }
  for (let i = 0; i < 19; i++) {
    const z = 311 - i * 10.4,
      s = i & 1 ? 1 : -1,
      x = -524.5 + (z - 323) * 0.1415 + s * 3.75
    if (!near([x, z], D.bench, 4) && hypot(x + 555, z - 117) > 14) D.bench.push([x, z, s < 0 ? 1.71 : 4.85, 1, 1])
  }
  D.terrace.push(...TABLES.map(([x, z, a], i) => [x, z, a, [0, 3, 2][i % 3]]))
  for (const [x, z, , k] of TABLES) if (k) SPOT[k].push([x + 0.05, z + 0.05, 0])
  for (const t of D.terrace.slice())
    if (!near(t, D.parasol, 2) && !near(t, TABLES, 2) && (((t[0] * 1.37 + t[1]) % 1) + 1) % 1 < 0.6)
      D.parasol.push([t[0], t[1], t[2] + 0.4, (abs(t[0]) | 0) & 1])
}
export const bus = (W) =>
  BUS.map(([x, z, a]) => {
    const s = sin(a),
      c = cos(a),
      f = W.ground(x + s * 4, z + c * 4),
      b = W.ground(x - s * 4, z - c * 4),
      p = atan2(f - b, 8),
      cp = cos(p),
      sp = sin(p)
    return [c, 0, -s, -s * sp, cp, -c * sp, s * cp, sp, c * cp, x, (f + b) / 2, z, 1, 1, 1]
  })
// geometry of one kind: parts with their materials
let mats
const M = () =>
  (mats ||= (() => {
    const S = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 })
    S.name = 'plain'
    const G = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0.24, 0.4, 0.4),
      roughness: 0.08,
      metalness: 0,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      vertexColors: true
    })
    G.name = 'roofglass'
    const P = new THREE.MeshStandardMaterial({ vertexColors: true, map: art(), roughness: 0.45 })
    P.name = 'print'
    G.userData.pane = 1
    const H = new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8
    })
    H.name = 'pad'
    H.userData.pad = 1
    return { S, G, P, H }
  })())
export const poster = (list) => {
  const m = M().P
  return list.map(([k, w, h, x, y, z, a, e]) => ({ g: label(k, w, h, x, y, z, a, e), m }))
}
export const kit = {
  tuft,
  bare,
  box,
  cyl,
  rod,
  quads,
  label,
  rnd,
  stripe,
  STEEL,
  DARK,
  WHITE,
  GREY,
  WOOD,
  RED,
  BLUE,
  WARM
}
export async function build(W, add, one, KD = KIND, SP = SPOT) {
  if (SP === SPOT) hang(W) // add(kind, x, z, direction, options) places it, one(kind, parts, triangles, options) hands over the finished shape
  for (const k in KD) {
    const L = SP[k]
    if (!L?.length) continue
    const K = KD[k],
      ship = k.startsWith('ship')
    for (const [x, z, a = 0, o] of L)
      add(
        k,
        x,
        z,
        a,
        o
          ? o
          : ship
            ? { y: W.water(x, z) }
            : k === 'kuuma'
              ? { y: K0[1] }
              : k === 'laukko'
                ? { y: W.height(x, z) }
                : k === 'vuolle'
                  ? { y: W.ground(x, z, 1e4) }
                  : {}
      )
    const mk = (g) =>
        ['S', 'P', 'G', 'H']
          .filter((q) => g[q]?.length)
          .map((q) => ({ g: mergeGeometries(g[q].filter((v) => v.attributes.position.count)), m: M()[q] })),
      g = K.make(W)
    const big = (L) =>
        L?.filter((v) => {
          v.computeBoundingSphere()
          return v.boundingSphere.radius > 0.2
        }),
      cnt = (L) => (L || []).reduce((s, v) => s + v.attributes.position.count, 0)
    if (!g.far && cnt(g.S) > 4500) {
      const S = big(g.S)
      if (cnt(S) < cnt(g.S) * 0.7) g.far = { ...g, S }
    } // from afar without the small parts
    await one(k, mk(g), K, g.far && mk(g.far))
  }
}
// ---- pieces of the generic world that these places replace: triangles inside an outline and between two heights
export const CUT = [
  {
    ring: [
      [367.6, 575.9],
      [376, 573.6],
      [392.6, 634.4],
      [384.4, 636.6]
    ]
  },
  {
    ring: [
      [-130.9, 110.9],
      [-125.1, 146.3],
      [-118.5, 145.2],
      [-124.3, 109.9]
    ]
  },
  {
    ring: [
      [-70, 103.2],
      [-64.6, 136.1],
      [-45.8, 133],
      [-51, 100.2]
    ]
  },
  {
    ring: [
      [-57, 368.6],
      [-56, 385],
      [-17, 379],
      [-18, 363.4]
    ],
    y: 79.5
  },
  { line: LS, w: 4, z0: 478, z1: 566, under: 1.6 }
]
export async function cut(W, pause) {
  const inR = (p, x, z) => {
    let c = false
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
      if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0])
        c = !c
    return c
  }
  let n = 0
  for (const c of W.chunks || []) {
    const g = c.geometry,
      b = g.boundingSphere
    if (!b || !g.index) continue
    const P = g.attributes.position,
      I = g.index.array
    for (const q of CUT) {
      const R = q.ring || q.line,
        x0 = min(...R.map((p) => p[0])) - 5,
        x1 = max(...R.map((p) => p[0])) + 5,
        z0 = q.z0 ?? min(...R.map((p) => p[1])) - 1,
        z1 = q.z1 ?? max(...R.map((p) => p[1])) + 1
      if (
        b.center.x + b.radius < x0 ||
        b.center.x - b.radius > x1 ||
        b.center.z + b.radius < z0 ||
        b.center.z - b.radius > z1
      )
        continue
      let hit = false
      for (let i = 0; i < I.length; i += 3) {
        const x = (P.getX(I[i]) + P.getX(I[i + 1]) + P.getX(I[i + 2])) / 3
        if (x < x0 || x > x1) continue
        const z = (P.getZ(I[i]) + P.getZ(I[i + 1]) + P.getZ(I[i + 2])) / 3
        if (z < z0 || z > z1) continue
        if (q.ring) {
          if (!inR(q.ring, x, z)) continue
        } else {
          const y = max(P.getY(I[i]), P.getY(I[i + 1]), P.getY(I[i + 2])),
            lo = min(P.getY(I[i]), P.getY(I[i + 1]), P.getY(I[i + 2])),
            d = W.ground(x, z, 1e4)
          if (lo > d - q.under) continue
          void y
        }
        I[i + 1] = I[i + 2] = I[i]
        hit = true
        n++
      }
      if (hit) {
        g.index.needsUpdate = true
        await pause()
      }
    }
  }
  return n
}
