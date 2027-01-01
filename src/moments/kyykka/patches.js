import { tr } from '../../words.js'
import { readJSON, write } from '../../store.js'
// The sewn badges that Finnish students collect on their overalls. Every win gives one that is still missing, six in all.
const KEY = 'tre-kyykka-patches'
export const PATCHES = [
  ['pin', tr('The pin', 'Kyykkä')],
  ['rapids', tr('The rapids', 'Koski')],
  ['chimney', tr('The chimney', 'Piippu')],
  ['sausage', tr('The black sausage', 'Mustamakkara')],
  ['tram', tr('The tram', 'Ratikka')],
  ['sauna', tr('The sauna bucket', 'Löylykiulu')]
]
/** numbers of the patches that were won, in the order of winning */
export const won = () => (readJSON(KEY, []) || []).filter((n, i, a) => PATCHES[n] && a.indexOf(n) === i)
/** a new one, or undefined when all six are there */
export function award() {
  const have = won(),
    open = PATCHES.map((_, i) => i).filter((i) => !have.includes(i))
  if (!open.length) return
  write(KEY, JSON.stringify([...have, open[0]]))
  return open[0]
}
const C = { paper: '#f3ead2', red: '#c5302a', blue: '#1f55a0', dark: '#1d2530', gold: '#e6a92b', green: '#3d7f4a' }
const ART = {
  pin(g) {
    ground(g, C.blue, C.gold)
    g.save()
    g.translate(128, 132)
    for (const a of [-0.75, 0.75]) {
      g.save()
      g.rotate(a)
      fill(g, C.paper, () => g.roundRect(-9, -84, 18, 168, 9))
      fill(g, C.red, () => g.roundRect(-13, -84, 26, 84, 10))
      g.restore()
    }
    fill(g, C.paper, () => g.roundRect(-25, -44, 50, 88, 6))
    fill(g, C.red, () => g.rect(-25, -40, 50, 20))
    fill(g, C.red, () => g.rect(-25, 20, 50, 20))
    g.restore()
  },
  rapids(g) {
    ground(g, C.dark, C.paper)
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = ['#8cc4e8', '#f3ead2', '#4d94cf', '#f3ead2', '#2b6cb0'][i]
      g.lineWidth = 15
      g.beginPath()
      for (let x = 30; x <= 226; x += 4) g.lineTo(x, 84 + i * 25 + 11 * Math.sin(x / 15 + i * 1.3))
      g.stroke()
    }
  },
  chimney(g) {
    ground(g, '#d9763a', C.dark)
    fill(g, C.red, () => (g.moveTo(108, 204), g.lineTo(116, 80), g.lineTo(140, 80), g.lineTo(148, 204)))
    fill(g, C.paper, () => g.rect(113, 92, 30, 10))
    fill(g, C.dark, () => g.rect(52, 168, 152, 40))
    for (let i = 0; i < 6; i++) fill(g, C.gold, () => g.rect(62 + i * 23, 178, 12, 14))
    for (const [x, y, r] of [
      [136, 66, 13],
      [156, 54, 17],
      [182, 52, 20]
    ])
      fill(g, C.paper, () => g.arc(x, y, r, 0, 7))
  },
  sausage(g) {
    ground(g, C.red, C.paper)
    fill(g, C.paper, () => g.ellipse(128, 138, 82, 54, 0, 0, 7))
    g.lineCap = 'round'
    g.strokeStyle = '#2a1713'
    g.lineWidth = 36
    g.beginPath()
    g.arc(128, 92, 62, 0.5, Math.PI - 0.5)
    g.stroke()
    g.strokeStyle = '#5a342b'
    g.lineWidth = 6
    g.beginPath()
    g.arc(128, 86, 60, 0.7, Math.PI - 1.2)
    g.stroke()
    fill(g, C.red, () => g.ellipse(176, 118, 20, 13, 0.3, 0, 7))
  },
  tram(g) {
    ground(g, C.gold, C.red)
    fill(g, C.red, () => g.roundRect(72, 62, 112, 122, 22))
    fill(g, C.dark, () => g.roundRect(84, 80, 88, 52, 9))
    fill(g, C.paper, () => g.rect(72, 142, 112, 9))
    for (const x of [94, 162]) fill(g, C.paper, () => g.arc(x, 166, 8, 0, 7))
    g.strokeStyle = C.dark
    g.lineWidth = 7
    g.beginPath()
    for (const k of [-1, 1]) (g.moveTo(128 + k * 30, 188), g.lineTo(128 + k * 46, 214))
    g.moveTo(112, 62)
    g.lineTo(128, 42)
    g.lineTo(144, 62)
    g.stroke()
  },
  sauna(g) {
    ground(g, C.green, C.paper)
    fill(g, '#b97a3f', () => (g.moveTo(70, 112), g.lineTo(186, 112), g.lineTo(174, 200), g.lineTo(82, 200)))
    g.strokeStyle = '#7c4b22'
    g.lineWidth = 4
    for (const x of [100, 128, 156]) (g.beginPath(), g.moveTo(x, 114), g.lineTo(x, 198), g.stroke())
    for (const y of [126, 182]) fill(g, C.gold, () => g.rect(74, y, 108, 8))
    g.strokeStyle = C.paper
    g.lineWidth = 9
    g.lineCap = 'round'
    for (const x of [100, 128, 156]) {
      g.beginPath()
      for (let y = 100; y > 48; y -= 3) g.lineTo(x + 8 * Math.sin(y / 9), y)
      g.stroke()
    }
  }
}
function fill(g, color, path) {
  g.fillStyle = color
  g.beginPath()
  path()
  g.fill()
}
function ground(g, color, edge) {
  fill(g, edge, () => g.arc(128, 128, 122, 0, 7))
  fill(g, color, () => g.arc(128, 128, 104, 0, 7))
}
/** the picture of a patch, 256 pixels, with its stitches */
export function paint(n) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const g = cv.getContext('2d')
  ART[PATCHES[n][0]](g)
  // thread: fine slanting lines over all colours, and a thick sewn edge
  g.globalCompositeOperation = 'source-atop'
  for (let i = -256; i < 256; i += 4) {
    g.strokeStyle = i % 8 ? '#0000001f' : '#ffffff26'
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i + 150, 256)
    g.stroke()
  }
  for (let a = 0; a < 6.283; a += 0.045) {
    g.strokeStyle = '#00000038'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(128 + Math.cos(a) * 106, 128 + Math.sin(a) * 106)
    g.lineTo(128 + Math.cos(a + 0.03) * 122, 128 + Math.sin(a + 0.03) * 122)
    g.stroke()
  }
  return cv
}
