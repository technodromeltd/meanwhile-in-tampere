// Names, shop signs, pylons, petrol stations and road signs of an outer tile: worker part. One picture and up to three meshes for a tile (tools/signs makes the lists: photo/signs/<ti>_<tj>.json).
import { roadsigns } from './roadsigns.js'
const tri = (H, x, z) => {
  const u = Math.min(65.99, Math.max(0, x / 4 + 1)),
    v = Math.min(65.99, Math.max(0, z / 4 + 1)),
    i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    k = j * 67 + i
  return (
    (a + b <= 1
      ? H[k] + (H[k + 1] - H[k]) * a + (H[k + 67] - H[k]) * b
      : H[k + 68] + (H[k + 67] - H[k + 68]) * (1 - a) + (H[k + 1] - H[k + 68]) * (1 - b)) / 100
  )
}
export const SANS = '"Helvetica Neue",Arial,sans-serif'
const FONT = [
  `700 % ${SANS}`,
  `500 % ${SANS}`,
  '700 % Futura,"Trebuchet MS",Arial,sans-serif',
  'italic 700 % Georgia,serif',
  '900 % "Arial Black",Arial,sans-serif',
  '700 % "Avenir Next Condensed","Arial Narrow",Arial,sans-serif',
  '700 % Verdana,sans-serif',
  '600 % "Gill Sans",Optima,Arial,sans-serif',
  '400 % Georgia,"Times New Roman",serif',
  '700 % Rockwell,"American Typewriter",Georgia,serif'
]
const ft = (f, px) => (typeof f === 'string' ? f : FONT[f]).replace('%', Math.round(px) + 'px')
// ---- how the known brands look: t words, f font, b ground, c letters, q square mark in front of the words [ground, letters, text, form], l colour of loose letters on a wall
const K = ['#f26a00', '#ffffff', 'K', 'sq'],
  GR = '#00843d'
export const LOOK = {
  kmarket: { t: 'Market', f: 0, b: '#f26a00', c: '#fff', q: ['#fff', '#f26a00', 'K', 'sq'], l: '#f26a00' },
  ksuper: { t: 'Supermarket', f: 0, b: '#f26a00', c: '#fff', q: ['#fff', '#f26a00', 'K', 'sq'], l: '#f26a00' },
  kciti: { t: 'Citymarket', f: 0, b: '#f26a00', c: '#fff', q: ['#fff', '#f26a00', 'K', 'sq'], l: '#f26a00' },
  krauta: { t: 'Rauta', f: 0, b: '#003a78', c: '#fff', q: K, l: '#0a4da0' },
  klataus: { t: 'Lataus', f: 0, b: '#f26a00', c: '#fff', q: ['#fff', '#f26a00', 'K', 'sq'], l: '#f26a00' },
  smarket: { t: 'S-market', f: 0, b: GR, c: '#fff', l: '#00a04a' },
  prisma: { t: 'PRISMA', f: 2, b: GR, c: '#fff', l: '#00a04a', q: ['', '', '', 'prism'] },
  sale: { t: 'Sale', f: 'italic 900 % Arial,sans-serif', b: '#d5152b', c: '#fff', l: '#d5152b' },
  abc: { t: 'ABC', f: 'italic 900 % "Arial Black",Arial,sans-serif', b: '#0a3a8c', c: '#fff', l: '#0a4da8' },
  abclataus: { t: 'ABC-lataus', f: 0, b: '#0a3a8c', c: '#fff', l: '#0a4da8' },
  lidl: {
    t: 'LiDL',
    f: '900 % "Arial Black",Arial,sans-serif',
    b: '#0050aa',
    c: '#fff',
    q: ['#0050aa', '', '', 'lidl'],
    l: '#0050aa',
    only: 1
  },
  minimani: { t: 'MINIMANI', f: 4, b: '#ffd400', c: '#d4121c', l: '#d4121c' },
  neste: { t: 'NESTE', f: 6, b: '#ffffff', c: '#003a8c', l: '#003a8c', q: ['', '', '', 'neste'] },
  st1: { t: 'St1', f: '900 % Arial,sans-serif', b: '#ee152a', c: '#fff', l: '#ee152a', s: '#fdb922' },
  teboil: { t: 'TEBOIL', f: 'italic 900 % Arial,sans-serif', b: '#0b3f94', c: '#fff', l: '#0b3f94', s: '#e2141c' },
  gasum: { t: 'Gasum', f: 0, b: '#ffffff', c: '#004a98', l: '#004a98', s: '#79b829' },
  shell: { t: 'Shell', f: 0, b: '#ffd500', c: '#dd1d21', l: '#dd1d21' },
  seo: { t: 'SEO', f: 4, b: '#f4f4f0', c: '#12428c', l: '#12428c', s: '#e2141c' },
  rkioski: { t: 'kioski', f: 0, b: '#0047a0', c: '#fff', q: ['#ffdd00', '#0047a0', 'R', 'ro'], l: '#0047a0' },
  hese: {
    t: 'Hesburger',
    f: 'italic 800 % Futura,"Trebuchet MS",Arial,sans-serif',
    b: '#0d2f6e',
    c: '#fff',
    l: '#d5152b',
    s: '#d5152b'
  },
  mcd: { t: "McDonald's", f: 0, b: '#264f36', c: '#fff', q: ['', '#ffc72c', 'M', 'arch'], l: '#ffc72c' },
  bk: { t: 'BURGER KING', f: 4, b: '#502314', c: '#f5ebdc', q: ['#d62300', '#fff', 'BK', 'ro'], l: '#d62300' },
  subway: { t: 'SUBWAY', f: 'italic 900 % Arial,sans-serif', b: '#00743b', c: '#ffc600', l: '#008c15' },
  kotipizza: { t: 'Kotipizza', f: 2, b: '#d8232a', c: '#fff', l: '#d8232a' },
  taco: { t: 'TACO BELL', f: 4, b: '#702082', c: '#fff', l: '#702082' },
  pizzahut: { t: 'Pizza Hut', f: 'italic 700 % Georgia,serif', b: '#c8102e', c: '#fff', l: '#c8102e' },
  alko: { t: 'ALKO', f: 0, b: '#ffffff', c: '#d4001a', l: '#d4001a' },
  tokmanni: { t: 'Tokmanni', f: 2, b: '#e2001a', c: '#fff', l: '#e2001a' },
  motonet: { t: 'MOTONET', f: 'italic 900 % Arial,sans-serif', b: '#ffd500', c: '#111', l: '#ffd500' },
  puuilo: { t: 'PUUILO', f: 4, b: '#ffdc00', c: '#d4121c', l: '#d4121c' },
  biltema: { t: 'BILTEMA', f: 'italic 900 % Arial,sans-serif', b: '#0b3d91', c: '#fff', l: '#0b3d91', s: '#e2141c' },
  bauhaus: { t: 'BAUHAUS', f: 4, b: '#e30613', c: '#fff', l: '#e30613' },
  ikea: {
    t: 'IKEA',
    f: '900 % "Arial Black",Arial,sans-serif',
    b: '#0058a3',
    c: '#0058a3',
    l: '#ffdb00',
    o: '#ffdb00',
    only: 1
  },
  jysk: { t: 'JYSK', f: 4, b: '#143c8a', c: '#fff', l: '#143c8a' },
  gigantti: { t: 'GIGANTTI', f: 4, b: '#041752', c: '#fff', l: '#0a3cc8' },
  power: { t: 'POWER', f: 'italic 900 % Arial,sans-serif', b: '#ff5b00', c: '#fff', l: '#ff5b00' },
  xxl: { t: 'XXL', f: 4, b: '#101010', c: '#7ac143', l: '#7ac143' },
  clas: { t: 'clas ohlson', f: 0, b: '#003b8e', c: '#fff', l: '#003b8e' },
  stadium: { t: 'STADIUM', f: 4, b: '#ffffff', c: '#111', l: '#111' },
  musti: { t: 'Musti ja Mirri', f: 0, b: '#e4002b', c: '#fff', l: '#e4002b' },
  posti: { t: 'Posti', f: 0, b: '#ff8000', c: '#fff', l: '#ff8000' },
  fitness24: { t: 'FITNESS24SEVEN', f: 5, b: '#1c1c1c', c: '#f7e600', l: '#111' },
  apteekki: { t: 'Apteekki', f: 0, b: '#ffffff', c: '#007a3d', q: ['#007a3d', '#fff', '', 'cross'], l: '#009a4a' },
  spankki: { t: 'S-Pankki', f: 0, b: GR, c: '#fff', l: GR },
  op: { t: 'OP', f: 0, b: '#ff6a10', c: '#fff', l: '#ff6a10' },
  nordea: { t: 'Nordea', f: 0, b: '#0000a0', c: '#fff', l: '#0000a0' },
  stark: { t: 'STARK', f: 4, b: '#0a2a5e', c: '#fff', l: '#0a2a5e', s: '#f08a00' },
  vianor: { t: 'VIANOR', f: 'italic 900 % Arial,sans-serif', b: '#00693c', c: '#fff', l: '#00693c' },
  euromaster: {
    t: 'EUROMASTER',
    f: 'italic 900 % Arial,sans-serif',
    b: '#00843d',
    c: '#fff',
    l: '#00843d',
    s: '#ffd500'
  },
  sotka: { t: 'Sotka', f: 2, b: '#d4121c', c: '#fff', l: '#d4121c' },
  asko: { t: 'ASKO', f: 0, b: '#e30613', c: '#fff', l: '#e30613' },
  masku: { t: 'Masku', f: 0, b: '#e30613', c: '#ffe600', l: '#e30613' },
  toyota: { t: 'TOYOTA', f: 0, b: '#ffffff', c: '#eb0a1e', l: '#eb0a1e' },
  terveystalo: { t: 'Terveystalo', f: 0, b: '#ffffff', c: '#0a3c8c', l: '#0a3c8c' },
  mehilainen: { t: 'Mehiläinen', f: 0, b: '#ffffff', c: '#00468c', l: '#00468c' },
  ramirent: { t: 'RAMIRENT', f: 4, b: '#ffe600', c: '#111', l: '#111' },
  cramo: { t: '', f: 0, b: '#ffd100', c: '#111', l: '#111' },
  lindstrom: { t: 'LINDSTRÖM', f: 0, b: '#fff', c: '#0a2a6e', l: '#0a2a6e' },
  fixus: { t: 'FIXUS', f: 4, b: '#e30613', c: '#fff', l: '#e30613' },
  wurth: { t: 'WÜRTH', f: 0, b: '#ffffff', c: '#cc0000', l: '#cc0000' },
  halpahalli: { t: 'HalpaHalli', f: 0, b: '#e30613', c: '#ffe600', l: '#e30613' },
  dna: { t: 'DNA', f: 4, b: '#e4007f', c: '#fff', l: '#e4007f' },
  elisa: { t: 'elisa', f: 0, b: '#0019af', c: '#fff', l: '#0019af' },
  telia: { t: 'Telia', f: 0, b: '#990ae3', c: '#fff', l: '#990ae3' },
  instru: { t: 'Instrumentarium', f: 0, b: '#e4002b', c: '#fff', l: '#e4002b' },
  silma: { t: 'Silmäasema', f: 0, b: '#ffffff', c: '#e2001a', l: '#e2001a' },
  specsavers: { t: 'Specsavers', f: 0, b: '#00843d', c: '#fff', l: '#00843d' },
  scandic: { t: 'Scandic', f: 8, b: '#ffffff', c: '#b0122b', l: '#b0122b' }
}
// a look for every other name: calm pairs of ground and letters, always the same for the same name
const PAIR = [
    ['#efece2', '#14171c'],
    ['#15161a', '#f2efe4'],
    ['#7c1119', '#f6f0e4'],
    ['#12305f', '#f4f4f2'],
    ['#17482c', '#f4f2e6'],
    ['#d9a21b', '#17130c'],
    ['#3a2419', '#e6c98a'],
    ['#4b5157', '#f4f4f2'],
    ['#0f4f5c', '#f4f2e8'],
    ['#5c1f3a', '#f4e9e0'],
    ['#ffffff', '#b4161f'],
    ['#ffffff', '#1a4a96'],
    ['#e8e3d3', '#5a2d18'],
    ['#c84b16', '#fff8ee']
  ],
  LOOSE_L = ['#1b1d21', '#1a3f80', '#8f1720', '#1f5636', '#33373d', '#24262a'],
  LOOSE_D = ['#f4f2ea', '#ffffff', '#f3e7c8', '#eef2f6']
const hash = (s) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
export const lookOf = (b, n, dark) => {
  const h = hash(n || b)
  let L = LOOK[b]
  if (L && !L.t) L = { ...L, t: n }
  if (L) return L
  const p = PAIR[h % PAIR.length],
    f = (h >>> 5) % FONT.length
  return {
    t: f === 0 || f === 4 ? n.toUpperCase() : n,
    f,
    b: p[0],
    c: p[1],
    l: dark ? LOOSE_D[(h >>> 9) % 4] : LOOSE_L[(h >>> 9) % 6],
    free: 1
  }
}
// marks in front of the words, in a square of s pixels
const mark = (g, q, x, y, s) => {
  const [b, c, t, k] = q
  if (k === 'lidl') {
    g.fillStyle = '#0050aa'
    g.fillRect(x, y, s, s)
    g.fillStyle = '#ffe500'
    g.beginPath()
    g.arc(x + s / 2, y + s / 2, s * 0.46, 0, 7)
    g.fill()
    g.strokeStyle = '#e60a14'
    g.lineWidth = s * 0.035
    g.stroke()
    g.fillStyle = '#0050aa'
    g.font = `900 ${Math.round(s * 0.36)}px "Arial Black",Arial,sans-serif`
    g.textAlign = 'center'
    g.fillText('L  DL', x + s * 0.5, y + s * 0.53, s * 0.86)
    g.save()
    g.translate(x + s * 0.37, y + s * 0.52)
    g.rotate(0.35)
    g.fillStyle = '#e60a14'
    g.fillText('i', 0, 0)
    g.restore()
    return
  }
  if (k === 'prism') {
    const o = [
      ['#ffd400', 0],
      ['#f08a00', 1],
      ['#d4121c', 2]
    ]
    for (const [f, i] of o) {
      g.fillStyle = f
      g.beginPath()
      g.moveTo(x + s * (0.1 + i * 0.27), y + s * 0.85)
      g.lineTo(x + s * (0.37 + i * 0.27), y + s * 0.15)
      g.lineTo(x + s * (0.44 + i * 0.27), y + s * 0.85)
      g.fill()
    }
    return
  }
  if (k === 'neste') {
    g.fillStyle = '#7ab800'
    g.beginPath()
    g.moveTo(x + s * 0.1, y + s * 0.75)
    g.quadraticCurveTo(x + s * 0.35, y + s * 0.15, x + s * 0.95, y + s * 0.2)
    g.quadraticCurveTo(x + s * 0.55, y + s * 0.4, x + s * 0.45, y + s * 0.85)
    g.fill()
    return
  }
  if (b) {
    g.fillStyle = b
    g.beginPath()
    if (k === 'ro') g.arc(x + s / 2, y + s / 2, s / 2, 0, 7)
    else g.rect(x, y, s, s)
    g.fill()
  }
  g.fillStyle = c
  if (k === 'cross') {
    g.fillRect(x + s * 0.4, y + s * 0.16, s * 0.2, s * 0.68)
    g.fillRect(x + s * 0.16, y + s * 0.4, s * 0.68, s * 0.2)
    return
  }
  if (k === 'arch') {
    g.strokeStyle = c
    g.lineWidth = s * 0.13
    g.lineCap = 'butt'
    for (const e of [0.3, 0.7]) {
      g.beginPath()
      g.ellipse(x + s * e, y + s * 0.92, s * 0.2, s * 0.78, 0, Math.PI, 0)
      g.stroke()
    }
    return
  }
  g.font = `900 ${Math.round(s * (t.length > 1 ? 0.55 : 0.86))}px Arial,sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(t, x + s / 2, y + s * 0.54)
}
// ---------------------------------------------------------------- one picture for everything of the tile
export class Sheet {
  constructor(low) {
    this.k = low ? 0.5 : 1
    this.L = new Map()
    this.g = new OffscreenCanvas(8, 8).getContext('2d')
  }
  width(t, f, px) {
    this.g.font = ft(f, px)
    return this.g.measureText(t).width
  }
  // a picture of w x h pixels, drawn later by draw(g colours, m mask, w, h); lit 0..1; cut: only what the mask shows is there
  pic(key, w, h, draw, lit = 0, cut = null) {
    let q = this.L.get(key)
    if (!q) {
      w = Math.max(4, Math.ceil(w * this.k))
      h = Math.max(4, Math.ceil(h * this.k))
      this.L.set(key, (q = { w: Math.min(w, 2040), h: Math.min(h, 1000), draw, lit, cut }))
    }
    return q
  }
  dot(c, lit = 0) {
    return this.pic(
      '.' + c + lit,
      4 / this.k,
      4 / this.k,
      (g, m, w, h) => {
        g.fillStyle = c
        g.fillRect(-2, -2, w + 4, h + 4)
      },
      lit
    )
  }
  finish() {
    const l = [...this.L.values()].sort((a, b) => b.h - a.h || b.w - a.w),
      area = l.reduce((s, q) => s + (q.w + 6) * (q.h + 6), 0),
      wide = l.reduce((s, q) => Math.max(s, q.w + 6), 0),
      W = area < 200e3 && wide < 512 ? 512 : area < 1.5e6 && wide < 1024 ? 1024 : 2048
    let x = 3,
      y = 3,
      row = 0
    for (const q of l) {
      if (x + q.w + 3 > W) {
        x = 3
        y += row + 6
        row = 0
      }
      q.x = x
      q.y = y
      x += q.w + 6
      row = Math.max(row, q.h)
    }
    const Hh = Math.min(4096, Math.ceil((y + row + 3) / 64) * 64),
      a = new OffscreenCanvas(W, Hh).getContext('2d', { willReadFrequently: true }),
      b = new OffscreenCanvas(W, Hh).getContext('2d', { willReadFrequently: true })
    a.fillStyle = '#777'
    a.fillRect(0, 0, W, Hh)
    b.fillStyle = '#fff'
    b.fillRect(0, 0, W, Hh)
    for (const q of l) {
      for (const g of [a, b]) {
        g.save()
        g.beginPath()
        g.rect(q.x - 3, q.y - 3, q.w + 6, q.h + 6)
        g.clip()
        g.translate(q.x, q.y)
        g.textBaseline = 'middle'
        g.textAlign = 'center'
      }
      if (q.cut) {
        a.fillStyle = q.cut
        a.fillRect(-3, -3, q.w + 6, q.h + 6)
        b.fillStyle = '#000'
        b.fillRect(-3, -3, q.w + 6, q.h + 6)
      }
      q.draw(a, q.cut ? b : null, q.w, q.h)
      a.restore()
      b.restore()
    }
    const D = a.getImageData(0, 0, W, Hh).data,
      M = b.getImageData(0, 0, W, Hh).data
    for (const q of l) {
      const lit = 1 - 0.45 * q.lit
      if (!q.lit && !q.cut) continue
      for (let v = Math.max(0, q.y - 3); v < Math.min(Hh, q.y + q.h + 3); v++)
        for (let u = q.x - 3, o = (v * W + u) * 4; u < q.x + q.w + 3; u++, o += 4)
          D[o + 3] = q.cut ? M[o] * lit : 255 * lit
    }
    return { W, H: Hh, D: new Uint8Array(D.buffer) }
  }
}
// ---------------------------------------------------------------- shapes. Three lists: 0 things that throw a shadow, 1 large signs, 2 small ones
export class Kit {
  constructor(sheet, ox, oz, g) {
    Object.assign(this, {
      sheet,
      ox,
      oz,
      g,
      S: [0, 1, 2].map(() => ({ P: [], N: [], U: [], I: [] })),
      solid: [],
      lamps: [],
      glow: []
    })
  }
  // corners: lower left, lower right, upper right, upper left as one reads it; q a picture, r the part of it [u0, v0, u1, v1]
  quad(k, a, b, c, d, q, r = [0, 0, 1, 1]) {
    const s = this.S[k],
      m = this.one ? 2 : 0,
      o = s.P.length / 3,
      e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]],
      n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
      l = Math.hypot(...n) || 1
    for (const p of [a, b, c, d]) {
      s.P.push(p[0] - this.ox, p[1], p[2] - this.oz)
      s.N.push(n[0] / l, n[1] / l, n[2] / l)
    }
    s.U.push([q, r, m])
    s.I.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  // a frame: x, z a place, n the direction it looks to; u to the right as one reads it, v up, w towards the reader
  at(x, y, z, nx, nz) {
    return (u, v, w = 0) => [x + nz * u + nx * w, y + v, z - nx * u + nz * w]
  }
  // a box in such a frame: faces f front, s sides, t top, b back, e below (pictures; missing = side)
  box(k, F, u0, u1, v0, v1, w0, w1, f, s, t = s, b = s, e = s) {
    if (f) this.quad(k, F(u0, v0, w1), F(u1, v0, w1), F(u1, v1, w1), F(u0, v1, w1), f)
    if (b) this.quad(k, F(u1, v0, w0), F(u0, v0, w0), F(u0, v1, w0), F(u1, v1, w0), b)
    if (s) {
      this.quad(k, F(u1, v0, w1), F(u1, v0, w0), F(u1, v1, w0), F(u1, v1, w1), s)
      this.quad(k, F(u0, v0, w0), F(u0, v0, w1), F(u0, v1, w1), F(u0, v1, w0), s)
    }
    if (t) this.quad(k, F(u0, v1, w1), F(u1, v1, w1), F(u1, v1, w0), F(u0, v1, w0), t)
    if (e) this.quad(k, F(u0, v0, w0), F(u1, v0, w0), F(u1, v0, w1), F(u0, v0, w1), e)
  }
  pole(k, x, z, y0, y1, r, q, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832,
        b = ((i + 1) / n) * 6.2832
      this.quad(
        k,
        [x + Math.sin(a) * r, y0, z + Math.cos(a) * r],
        [x + Math.sin(b) * r, y0, z + Math.cos(b) * r],
        [x + Math.sin(b) * r, y1, z + Math.cos(b) * r],
        [x + Math.sin(a) * r, y1, z + Math.cos(a) * r],
        q
      )
    }
  }
  finish(W, H) {
    return this.S.map((s) => {
      if (!s.I.length) return null
      const T = new Float32Array(s.U.length * 8)
      s.U.forEach(([q, [u0, v0, u1, v1], m], i) => {
        const one = q.w <= 4 && q.h <= 4,
          X = (u) => (one ? q.x + q.w / 2 : q.x + q.w * u) / W + m,
          Y = (v) => (one ? q.y + q.h / 2 : q.y + q.h * v) / H
        T.set([X(u0), Y(v1), X(u1), Y(v1), X(u1), Y(v0), X(u0), Y(v0)], i * 8)
      })
      const nv = s.P.length / 3,
        lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9]
      for (let i = 0; i < s.P.length; i++) {
        const c = i % 3
        if (s.P[i] < lo[c]) lo[c] = s.P[i]
        if (s.P[i] > hi[c]) hi[c] = s.P[i]
      }
      const c = lo.map((v, i) => (v + hi[i]) / 2)
      return {
        P: new Float32Array(s.P),
        N: new Float32Array(s.N),
        T,
        I: nv < 65536 ? new Uint16Array(s.I) : new Uint32Array(s.I),
        s: [...c, Math.hypot(...hi.map((v, i) => v - c[i]))]
      }
    })
  }
}
const rgb = (c) => {
    const v = parseInt(c.length < 5 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1), 16)
    return [v >> 16, (v >> 8) & 255, v & 255].map((q) => Math.pow(q / 255, 2.2))
  },
  bright = (c) => {
    const v = rgb(c),
      m = Math.max(...v, 0.02)
    return v.map((q) => q / m)
  }
// the words with their mark. fill: letters stand free (cut) or on their ground; gives the picture and its width over height
export const words = (S, b, n, px, loose, dark, lit, wide = 0) => {
  const L = lookOf(b, n, dark),
    h = Math.round(px),
    pad = loose ? h * 0.06 : L.only && L.q && !wide ? h * 0.02 : h * 0.28,
    q = L.q && loose && L.q[3] === 'sq' && L.q[0] === '#fff' ? [L.q[1], '#fff', L.q[2], 'sq'] : L.q,
    only = L.only && q && !wide,
    tw = only && q ? 0 : S.width(L.t, L.f, h * (loose ? 0.86 : 0.62)),
    mw = q ? h * (loose ? 0.92 : only ? 0.96 : 0.74) : 0,
    gap = q && tw ? h * 0.14 : 0,
    w = Math.min(2000, Math.max(tw + mw + gap + pad * 2, h * 0.8)),
    W = Math.max(w, wide * h)
  const c = loose ? L.l : L.c
  return {
    L,
    ar: W / h,
    q: S.pic(
      [b, n, h, loose ? 1 : 0, dark ? 1 : 0, lit, Math.round(W)].join('|'),
      W,
      h,
      (g, m, X, Y) => {
        const k = Y / h,
          x0 = (X - w * k) / 2 + pad * k
        if (!m) {
          g.fillStyle = L.b
          g.fillRect(-3, -3, X + 6, Y + 6)
          if (L.o) {
            g.fillStyle = L.o
            g.beginPath()
            g.ellipse(X / 2, Y / 2, X * 0.47, Y * 0.45, 0, 0, 7)
            g.fill()
          }
          if (L.s) {
            g.fillStyle = L.s
            g.fillRect(-3, Y * 0.86, X + 6, Y * 0.14 + 3)
          }
        }
        const ms = mw * k,
          my = (Y - ms) / 2,
          tx = x0 + ms + gap * k + (tw * k) / 2
        if (q) {
          mark(g, q, x0, my, ms)
          if (m) {
            m.fillStyle = '#fff'
            if (q[3] === 'sq' || q[3] === 'lidl' || q[3] === 'cross') m.fillRect(x0, my, ms, ms)
            else if (q[3] === 'ro') {
              m.beginPath()
              m.arc(x0 + ms / 2, my + ms / 2, ms / 2, 0, 7)
              m.fill()
            } else {
              const f = q.map((v, i) => (i < 2 && v ? '#ffffff' : v))
              m.save()
              if (q[3] === 'arch') mark(m, f, x0, my, ms)
              else {
                m.beginPath()
                m.rect(x0 + ms * 0.08, my + ms * 0.14, ms * 0.9, ms * 0.72)
                m.fill()
              }
              m.restore()
            }
          }
        }
        if (tw)
          for (const e of m ? [g, m] : [g]) {
            e.textAlign = 'center'
            e.textBaseline = 'middle'
            e.font = ft(L.f, h * k * (loose ? 0.86 : 0.62))
            e.fillStyle = e === m ? '#fff' : c
            e.fillText(L.t, tx, Y * (L.s && !loose ? 0.47 : 0.535), X - ms - pad * k)
          }
      },
      lit,
      loose ? c : null
    )
  }
}
const PLAIN = [
  ['#f4f4f1', '#16325e'],
  ['#1d3f77', '#f6f6f4'],
  ['#f4f4f1', '#22262b'],
  ['#24443a', '#f4f4ee'],
  ['#3a3f45', '#f4f4f2']
]
// a calm plate for schools, offices, churches: the name in one or two lines
function plain(S, n, c, W, k) {
  const P = /school|public|care/.test(c) ? PLAIN[0] : PLAIN[hash(n) % PLAIN.length],
    ws = n.split(' '),
    cut = (k) => ws.slice(0, k).join(' ').length
  let two = [n]
  if (n.length > 13 && ws.length > 1) {
    let k = 1
    for (let i = 1; i < ws.length; i++) if (Math.abs(cut(i) - n.length / 2) < Math.abs(cut(k) - n.length / 2)) k = i
    two = [ws.slice(0, k).join(' '), ws.slice(k).join(' ')]
  }
  return S.pic(
    'yard' + n + W + k,
    W * 105,
    W * k * 105,
    (g, m, X, Y) => {
      g.fillStyle = P[0]
      g.fillRect(-3, -3, X + 6, Y + 6)
      g.fillStyle = P[1]
      g.fillRect(-3, Y * 0.9, X + 6, Y * 0.1 + 3)
      g.font = ft(0, Y * (two.length > 1 ? 0.25 : 0.3))
      two.forEach((t, i) => g.fillText(t, X / 2, Y * (two.length > 1 ? 0.3 + i * 0.32 : 0.47), X * 0.9))
    },
    0.15
  )
}
const DARK = '#1b1d20',
  ZINC = '#8b9094',
  WHITE = '#e6e7e4',
  LIGHT = '#fbfaf2'
function wallSigns(K_, S, J, y0) {
  for (const [x, z, nx, nz, w, abs, up, h, b, n, large, deep, c] of J.w || []) {
    const L = lookOf(b, n, 0),
      r = hash(n + x),
      y = abs ?? y0(x + nx * 1.2, z + nz * 1.2) + up,
      F = K_.at(x, y, z, nx, nz),
      side = S.dot(L.b === '#ffffff' ? '#b9bbb8' : L.b),
      quiet = /school|public|church|sport|office|care/.test(c)
    if (large) {
      // letters high on the wall, or the mark as a box
      const q = words(S, b, n, Math.min(150, 70 + h * 34), 0, 0, L.b === '#ffffff' ? 0.6 : 1)
      let hh = L.only ? h * 1.3 : h,
        ww = hh * q.ar
      if (ww > w) {
        hh *= w / ww
        ww = w
      }
      const v = large > 1 ? 0 : Math.min(h - hh, (h - hh) / 2),
        d = large > 1 ? 0.24 : 0.16,
        st = S.dot(ZINC)
      if (L.o) {
        const p = words(S, b, n, 120, 0, 0, 1, 2.6)
        K_.box(1, F, -h * 1.3, h * 1.3, 0, h, 0, 0.18, p.q, S.dot(L.b))
      } else K_.box(1, F, -ww / 2, ww / 2, v, v + hh, 0, d, q.q, side)
      if (large > 1)
        for (const u of [-ww * 0.36, 0, ww * 0.36])
          K_.box(1, F, u - 0.04, u + 0.04, 0, hh * 0.8, -0.35, 0.02, null, st, null)
      if (!quiet || b)
        K_.glow.push([x + nx * 0.5, z + nz * 0.5, 3.2, bright(L.b === '#ffffff' ? L.c : L.b), 4, y + v + hh / 2])
      continue
    }
    const fascia = !quiet && w > 2.4 && (b || (r & 7) < 5)
    if (quiet && !b) {
      const W = Math.min(w, n.length > 13 ? 1.9 : 1.6),
        q = plain(S, n, c, W, 0.4)
      K_.box(2, F, -W / 2, W / 2, 0, W * 0.4, 0, 0.05, q, S.dot('#8b9094'))
      continue
    }
    {
      const wide = fascia ? Math.min(w / h, 14) : 0,
        q = words(S, b, n, 72, 0, 0, 1, wide)
      let hh = h,
        ww = h * q.ar
      if (ww > w) {
        hh = Math.max(h * 0.6, (h * w) / ww)
        ww = w
      }
      K_.box(
        2,
        F,
        -ww / 2,
        ww / 2,
        (h - hh) / 2,
        (h + hh) / 2,
        0,
        c === 'market' || deep ? 0.3 : 0.17,
        q.q,
        side,
        side,
        null
      )
    }
    K_.glow.push([x + nx * 0.4, z + nz * 0.4, 3.2, bright(rgb(L.b)[1] > 0.5 || fascia ? L.b : L.c), 3.6, y + h / 2])
    if (w > 3 && /shop|food|care|market/.test(c) && (b === 'apteekki' || b || r & 1)) {
      // a sign that stands out from the wall: one reads it along the street
      const s = (w / 2 - 0.2) * (r & 2 ? 1 : -1),
        a = L.q && L.q[3] !== 'prism' ? 0.62 : 0.62,
        sq = !!(L.q && L.q[2] !== undefined && L.q[3] !== 'prism' && L.q[3] !== 'neste'),
        p = sq
          ? S.pic(
              'm' + b,
              96,
              96,
              (g, m, X, Y) => {
                g.fillStyle = L.q[3] === 'lidl' || L.q[3] === 'cross' ? L.q[0] : L.b
                g.fillRect(-3, -3, X + 6, Y + 6)
                mark(g, L.q, X * 0.06, Y * 0.06, X * 0.88)
              },
              1
            )
          : words(S, b, n, 64, 0, 0, 1).q,
        ar = sq ? 1 : Math.min(3.4, p.w / p.h),
        hh = sq ? a : Math.min(0.5, 1.15 / ar),
        ww = hh * ar,
        G = K_.at(...F(s, h * 0.5 - hh / 2 - 0.62, 0.24 + ww / 2), nz, -nx)
      K_.box(2, G, -ww / 2, ww / 2, 0, hh, -0.06, 0.06, p, S.dot(DARK), S.dot(DARK), p, S.dot(DARK))
      K_.box(2, G, -ww / 2 - 0.24, ww / 2 - 0.1, hh, hh + 0.035, -0.02, 0.02, S.dot(DARK), S.dot(DARK))
    }
  }
  // the hours beside the door, black on white
  for (const [x, z, nx, nz, n, H] of J.h || []) {
    const y = y0(x + nx, z + nz) + 1.32,
      F = K_.at(x, y, z, nx, nz),
      t = H || ['Avoinna', 'Tervetuloa'],
      q = S.pic('h' + n + t.join(), 100, 132, (g, m, X, Y) => {
        g.fillStyle = '#f2f1ec'
        g.fillRect(-3, -3, X + 6, Y + 6)
        g.fillStyle = '#1b2430'
        g.fillRect(-3, -3, X + 6, Y * 0.2 + 3)
        g.fillStyle = '#fff'
        g.font = ft(0, Y * 0.095)
        g.fillText(n, X / 2, Y * 0.105, X * 0.92)
        g.fillStyle = '#16181b'
        if (H) {
          g.font = ft(0, Y * 0.085)
          g.fillText('AVOINNA', X / 2, Y * 0.3, X * 0.9)
        }
        g.font = ft(1, Y * 0.105)
        t.forEach((s, i) => g.fillText(s, X / 2, Y * (0.44 + i * 0.14), X * 0.92))
      })
    K_.quad(2, F(-0.19, 0, 0.225), F(0.19, 0, 0.225), F(0.19, 0.5, 0.225), F(-0.19, 0.5, 0.225), q)
  }
  // names in the yard, on two posts: schools, offices, churches
  for (const [x, z, a, n, c, W] of J.y || []) {
    const y = y0(x, z),
      h = W * 0.44,
      v0 = W > 1.6 ? 0.75 : 0.95,
      q = plain(S, n, c, W, 0.44),
      F = K_.at(x, y, z, Math.sin(a), Math.cos(a)),
      e = W / 2,
      s = S.dot('#8b9094')
    K_.box(2, F, -e, e, v0, v0 + h, -0.03, 0.03, q, s, s, q, s)
    for (const u of [-e - 0.04, e + 0.04]) {
      K_.box(2, F, u - 0.035, u + 0.035, -0.3, v0 + h + 0.06, -0.035, 0.035, s, s, s, s, null)
    }
    K_.solid.push([3, x, z, a, e, 0.05, 0, y - 0.3, y + v0 + h])
  }
  // a board on the pavement
  for (const [x, z, a, n, k] of J.b || []) {
    const y = y0(x, z),
      q = S.pic('b' + n, 120, 190, (g, m, X, Y) => {
        g.fillStyle = '#4a3524'
        g.fillRect(-3, -3, X + 6, Y + 6)
        g.fillStyle = '#1d211f'
        g.fillRect(X * 0.06, Y * 0.04, X * 0.88, Y * 0.9)
        g.fillStyle = '#f0eee4'
        g.font = ft('700 % "Bradley Hand","Comic Sans MS",cursive', Y * 0.085)
        g.fillText(n, X / 2, Y * 0.15, X * 0.82)
        g.font = ft('700 % "Bradley Hand","Comic Sans MS",cursive', Y * 0.075)
        ;(k === 'cafe'
          ? ['kahvi', 'tee', 'pulla', 'lounas']
          : ['Tänään', 'lounas', 'à la carte', 'tervetuloa']
        ).forEach((s, i) => {
          g.fillStyle = ['#ffd98a', '#f0eee4', '#bfe3c0', '#f0eee4'][i]
          g.fillText(s, X / 2, Y * (0.34 + i * 0.145), X * 0.8)
        })
      }),
      sn = Math.sin(a),
      cs = Math.cos(a)
    for (const s of [1, -1]) {
      const F = K_.at(x, y, z, sn * s, cs * s)
      K_.quad(2, F(-0.3, 0, 0.26), F(0.3, 0, 0.26), F(0.3, 1.02, 0.03), F(-0.3, 1.02, 0.03), q)
    }
    K_.solid.push([3, x, z, a, 0.3, 0.24, 0, y, y + 1])
  }
  // names of the shops inside a large house
  for (const [x, z, nx, nz, L] of J.m || []) {
    const y = y0(x + nx, z + nz) + 0.9,
      F = K_.at(x, y, z, nx, nz),
      n = L.length,
      h = Math.min(2.6, 0.24 * n + 0.1),
      q = S.pic(
        'mall' + x + z,
        260,
        Math.min(420, 36 * n + 12),
        (g, m, X, Y) => {
          g.fillStyle = '#22262b'
          g.fillRect(-3, -3, X + 6, Y + 6)
          const e = (Y - 8) / n
          L.forEach(([b, s], i) => {
            const k = lookOf(b, s, 1)
            g.fillStyle = LOOK[b] ? k.b : '#eceae2'
            g.fillRect(6, 6 + i * e, X - 12, e - 4)
            g.fillStyle = LOOK[b] ? k.c : '#1c1e22'
            g.font = ft(LOOK[b] ? k.f : 1, e * 0.56)
            g.fillText(
              LOOK[b] && k.q ? (k.q[2] ? k.q[2] + (k.q[3] === 'sq' ? '-' : '-') : '') + k.t : k.t,
              X / 2,
              6 + (i + 0.5) * e - 1,
              X - 30
            )
          })
        },
        1
      )
    K_.box(2, F, -0.95, 0.95, 0, h, 0.02, 0.14, q, S.dot(DARK))
  }
}
// pylons: a body with one lit field for each name; at petrol stations the prices
const PRICE = [
  ['95', '1.789'],
  ['98', '1.889'],
  ['Diesel', '1.729']
]
function pylons(K_, S, J, y0) {
  for (const [x, z, yaw, fuel, rows, , area] of J.p || []) {
    const y = y0(x, z),
      nx = Math.sin(yaw),
      nz = Math.cos(yaw),
      F = K_.at(x, y, z, nx, nz),
      dk = S.dot('#2a2d31'),
      zn = S.dot(ZINC),
      n = rows.length,
      big = !fuel && (area > 2500 || n > 2),
      w = fuel ? 1.7 : big ? 2.9 : 2.1,
      e = big ? 0.19 : 0.13
    let H = fuel ? 6.4 : big ? 10.5 : 6.2
    if (fuel) {
      const [b, s] = rows[0],
        L = lookOf(b, s),
        p = words(S, b, s, 110, 0, 0, 1, w / 0.95).q,
        gas = b === 'gasum',
        PR = gas
          ? [
              ['Biokaasu', '1.999'],
              ['Maakaasu', '1.849']
            ]
          : PRICE,
        q = S.pic(
          'price' + b,
          150,
          PR.length * 52,
          (g, m, X, Y) => {
            g.fillStyle = '#14161a'
            g.fillRect(-3, -3, X + 6, Y + 6)
            const h = Y / PR.length
            PR.forEach(([a, c], i) => {
              g.textAlign = 'left'
              g.fillStyle = i === 2 ? '#ffd23a' : '#f4f4f0'
              g.font = ft(0, h * (a.length > 3 ? 0.36 : 0.52))
              g.fillText(a, X * 0.05, h * (i + 0.53), X * 0.42)
              g.textAlign = 'right'
              g.fillStyle = '#ffb020'
              g.font = `700 ${Math.round(h * 0.66)}px "DIN Alternate","Arial Narrow",Arial,sans-serif`
              g.fillText(c, X * 0.96, h * (i + 0.55), X * 0.5)
              g.fillStyle = '#33373d'
              g.fillRect(4, h * (i + 1) - 1, X - 8, 2)
            })
          },
          1
        )
      const body = S.dot(L.b === '#ffffff' ? '#e9eaea' : L.b)
      K_.box(0, F, -w / 2, w / 2, 0, 1.1, -e, e, body, body)
      K_.box(0, F, -w / 2, w / 2, 1.1, H - 1.55, -e, e, q, body, body, q, null)
      K_.box(0, F, -w / 2, w / 2, H - 1.55, H - 0.6, -e, e, p, body, body, p, null)
      K_.box(0, F, -w / 2, w / 2, H - 0.6, H, -e, e, S.dot(L.s || L.b), body)
      K_.glow.push([x + nx, z + nz, 4, bright(L.b), 6, y + 4])
      K_.solid.push([3, x, z, yaw, w / 2, e, 0, y - 0.5, y + H])
      continue
    }
    const fh = big ? 1.5 : 1.05,
      sum = rows.map((r, i) => (i ? (n > 4 ? 0.62 : 0.8) : 1))
    let top = H - 0.25
    for (const s of [-1, 1])
      K_.box(0, F, s * (w / 2 - 0.12) - 0.1, s * (w / 2 - 0.12) + 0.1, -0.4, H, -0.1, 0.1, zn, zn)
    K_.box(0, F, -w / 2, w / 2, H - 0.12, H, -0.14, 0.14, zn, zn)
    rows.forEach(([b, s], i) => {
      const h = fh * sum[i],
        p = words(S, b, s, 96, 0, 0, 1, (w - 0.1) / h).q,
        L = lookOf(b, s),
        c = S.dot(L.b === '#ffffff' ? '#c8cac8' : L.b)
      if (top - h < 1.7) return
      K_.box(0, F, -w / 2 + 0.05, w / 2 - 0.05, top - h, top, -e, e, p, c, c, p, c)
      top -= h + 0.08
    })
    K_.glow.push([x + nx, z + nz, 5, bright(lookOf(...rows[0]).b), 7, y + H - 1])
    for (const s of [-1, 1]) {
      const q = F(s * (w / 2 - 0.12), 0)
      K_.solid.push([2, q[0], q[2], 0, 0, 0, 0.14, y - 0.5, y + H])
    }
  }
  for (const [x, z, b, n] of J.l || []) {
    // flags: a cloth in an even wind
    const y = y0(x, z),
      L = lookOf(b, n),
      q = words(S, b, n, 80, 0, 0, 0, 1.6).q
    K_.pole(0, x, z, y - 0.2, y + 9.2, 0.05, S.dot('#d8dad8'))
    const s = 6,
      W = 2.3,
      a = 2.2,
      dx = Math.sin(a),
      dz = Math.cos(a),
      P = (i) => {
        const u = i / s,
          o = Math.sin(u * 5.2 + x) * 0.16 * u
        return [x + dx * u * W + dz * o, z + dz * u * W - dx * o, -0.35 * u * u]
      }
    for (let i = 0; i < s; i++) {
      const A = P(i),
        B = P(i + 1)
      K_.quad(
        0,
        [A[0], y + 7.5 + A[2], A[1]],
        [B[0], y + 7.5 + B[2], B[1]],
        [B[0], y + 9 + B[2], B[1]],
        [A[0], y + 9 + A[2], A[1]],
        q,
        [i / s, 0, (i + 1) / s, 1]
      )
    }
    K_.solid.push([2, x, z, 0, 0, 0, 0.07, y - 0.5, y + 9])
  }
}
// open roofs: petrol stations with pumps and lamps, and the plain ones (brand '-')
function roofs(K_, S, J, y0) {
  for (const [x, z, yaw, l, w, top, b, n] of J.c || []) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      F = K_.at(x, 0, z, s, c),
      g = y0(x, z),
      plain = b === '-',
      L = lookOf(plain ? '' : b, n || 'x'),
      T = top ?? g + 5.3,
      th = plain ? 0.28 : 0.7,
      wh = S.dot(plain ? '#a9adaf' : '#eceeed'),
      rf = S.dot('#70757a'),
      un = S.dot(plain ? '#c9cccb' : '#dfe2e2'),
      at = (u, v) => F(u, 0, v) // l along u
    if (l > 0) {
      if (plain) K_.box(0, F, -l / 2, l / 2, T - th, T, -w / 2, w / 2, wh, wh, rf, wh, un)
      else {
        const col = L.b === '#ffffff' ? '#f1f2f1' : L.b,
          wl = L.b === '#ffffff' ? 0.3 : 1,
          d = S.dot(col, wl),
          st = S.dot(L.s || (b === 'neste' ? '#7ab800' : b === 'abc' ? '#e8eaea' : '#f4f4f2'), 1)
        K_.box(0, F, -l / 2, l / 2, T - th, T, -w / 2, w / 2, d, d, rf, d, un)
        K_.box(
          0,
          F,
          -l / 2 - 0.03,
          l / 2 + 0.03,
          T - th - 0.02,
          T - th + 0.13,
          -w / 2 - 0.03,
          w / 2 + 0.03,
          st,
          st,
          null,
          st,
          null
        )
        const p = words(S, b, n, 90, 0, 0, wl, 0),
          hh = th * 0.98,
          ww = hh * p.ar
        for (const [G, q] of [
          [K_.at(...F(-l / 2 + ww / 2 + 0.6, T - th + 0.0, w / 2), s, c), 0],
          [K_.at(...F(l / 2 - ww / 2 - 0.6, T - th, -w / 2), -s, -c), 0],
          [K_.at(...F(l / 2, T - th, 0), c, -s), 1],
          [K_.at(...F(-l / 2, T - th, 0), -c, s), 1]
        ])
          if (!q || ww < w - 0.4)
            K_.quad(
              0,
              G(-ww / 2, 0.01, 0.045),
              G(ww / 2, 0.01, 0.045),
              G(ww / 2, hh, 0.045),
              G(-ww / 2, hh, 0.045),
              p.q
            )
      }
      const nl = Math.max(2, Math.round(l / (plain ? 4.5 : 6.5))),
        two = w > (plain ? 2.6 : 8.5),
        V = two ? [-(w / 2 - (plain ? 0.25 : w * 0.24)), w / 2 - (plain ? 0.25 : w * 0.24)] : [0],
        pc = S.dot(plain ? '#5c6166' : '#e4e6e6')
      for (let i = 0; i < nl; i++)
        for (const v of V) {
          const u = -l / 2 + (l / nl) * (i + 0.5) * (plain ? 1 : 1),
            e = plain ? 0.07 : 0.16,
            q = at(plain ? -l / 2 + 0.3 + ((l - 0.6) / (nl - 1)) * i : u, v),
            y = y0(q[0], q[2])
          K_.box(0, K_.at(q[0], 0, q[2], s, c), -e, e, y - 0.3, T - th, -e, e, pc, pc, null, pc, null)
          K_.solid.push([3, q[0], q[2], yaw, e, e, 0, y - 0.5, T - th])
        }
      if (!plain) {
        const lp = S.dot(LIGHT, 1)
        for (let i = 0; i < nl; i++)
          for (const v of [-w * 0.3, 0, w * 0.3]) {
            const u = -l / 2 + (l / nl) * (i + 0.5) + 1.6
            K_.quad(
              0,
              F(u - 0.35, T - th - 0.012, v - 0.35),
              F(u + 0.35, T - th - 0.012, v - 0.35),
              F(u + 0.35, T - th - 0.012, v + 0.35),
              F(u - 0.35, T - th - 0.012, v + 0.35),
              lp
            )
          }
        for (const u of [-l / 4, l / 4]) {
          const q = at(u, 0)
          K_.lamps.push([q[0], q[2], T - th - g, [1, 0.97, 0.9], 0.6, 11])
        }
      }
    }
    if (plain) continue // pumps on their islands
    const nl = l > 0 ? Math.max(2, Math.round(l / 6.5)) : 2,
      L0 = l || 9,
      W0 = l ? w : 6,
      V = W0 > 8.5 ? [-W0 * 0.24, W0 * 0.24] : [0],
      gas = b === 'gasum'
    for (let i = 0; i < nl; i++)
      for (const v of V) {
        const q = at(-L0 / 2 + (L0 / nl) * (i + 0.5) + 1.15, v),
          y = y0(q[0], q[2]),
          G = K_.at(q[0], y, q[2], s, c),
          bd = S.dot(L.b === '#ffffff' ? '#003a8c' : L.b),
          pf = S.pic(
            'pump' + b,
            72,
            130,
            (g2, m, X, Y) => {
              g2.fillStyle = L.b === '#ffffff' ? '#f0f2f2' : L.b
              g2.fillRect(-3, -3, X + 6, Y + 6)
              g2.fillStyle = '#e9ebea'
              g2.fillRect(X * 0.06, Y * 0.2, X * 0.88, Y * 0.74)
              g2.fillStyle = '#1a2226'
              g2.fillRect(X * 0.16, Y * 0.25, X * 0.68, Y * 0.2)
              g2.fillStyle = '#cfe8b0'
              g2.fillRect(X * 0.2, Y * 0.28, X * 0.6, Y * 0.06)
              g2.fillRect(X * 0.2, Y * 0.36, X * 0.6, Y * 0.06)
              ;['#3aa34a', '#2c6fc0', '#1b1d20'].forEach((f, k) => {
                g2.fillStyle = f
                g2.fillRect(X * (0.14 + k * 0.26), Y * 0.52, X * 0.2, Y * 0.2)
              })
              g2.fillStyle = '#fff'
              g2.font = ft(0, Y * 0.06)
              ;(gas ? ['CNG', 'CBG', ''] : ['95', '98', 'D']).forEach((t, k) =>
                g2.fillText(t, X * (0.24 + k * 0.26), Y * 0.62, X * 0.18)
              )
              g2.fillStyle = L.c === '#fff' ? '#fff' : L.c
              g2.font = ft(L.f, Y * 0.1)
              g2.fillText(L.t, X / 2, Y * 0.1, X * 0.84)
            },
            0.35
          )
        K_.box(0, G, -1.7, 1.3, -0.2, 0.14, -0.55, 0.55, S.dot('#9b9d9b'), S.dot('#9b9d9b'))
        K_.box(0, G, -0.5, 0.5, 0.14, 1.95, -0.26, 0.26, pf, bd, bd, pf, null)
        for (const u of [-0.56, 0.56])
          K_.box(2, G, u - 0.03, u + 0.03, 0.7, 1.7, -0.05, 0.05, S.dot('#15171a'), S.dot('#15171a'))
        K_.solid.push([3, q[0], q[2], yaw, 0.6, 0.3, 0, y - 0.3, y + 1.9])
      }
  }
}
export function build(J, H, x0, z0, low) {
  const S = new Sheet(low),
    g = (x, z) => tri(H, x - x0, z - z0),
    k = new Kit(S, x0 + 128, z0 + 128, g)
  k.one = 1
  wallSigns(k, S, J, g)
  k.one = 0
  pylons(k, S, J, g)
  roofs(k, S, J, g)
  roadsigns(k, S, J, g)
  const p = S.finish()
  return { pic: p, sets: k.finish(p.W, p.H), solid: k.solid, lamps: k.lamps, glow: k.glow, n: S.L.size }
}
