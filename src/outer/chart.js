// The drawn map of the whole area, 21 x 14 km, sharp at every size: sheets of pictures for the wide view (8, 4, 2 metres a pixel), closer than that the outlines
// of a cell of 1024 m (woods, fields, water, streets, paths, houses) are drawn by the page itself. Files and formats: tools/acquire/outer/map_cells.py, map_sheets.py.
import { AREA, INK, CELL, PX, cells, ink } from './chartink.js'
export { AREA, INK }
const BASE = import.meta.env.BASE_URL + 'map/'
export class Chart {
  constructor() {
    this.sheets = new Map()
    this.wait = []
    this.busy = 0
    this.n = 0
    this.on = new Set()
    this.whole = this.shade = null
    this.dead = false
  }
  // the small pictures of everything: wanted by the first map that is looked at
  start() {
    if (this.go) return this.go
    const pic = (f) =>
      fetch(BASE + f)
        .then((r) => {
          if (!r.ok) throw Error(f + ' ' + r.status)
          return r.blob()
        })
        .then((b) => createImageBitmap(b))
    return (this.go = Promise.all([
      pic('o.webp').then((b) => {
        this.whole = b
        this.tell()
      }),
      pic('shade.webp').then((b) => (this.shade = b))
    ]).catch((e) => {
      console.warn('no map', e)
      this.dead = true
      setTimeout(() => (this.go = null), 8000) // and then once more
    }))
  }
  tell() {
    for (const f of this.on) f()
  }
  // sheet i, j of size m (metres a pixel); null while it is on its way
  sheet(m, i, j, ask = true) {
    const k = m + ',' + i + ',' + j
    let s = this.sheets.get(k)
    if (!s) {
      if (!ask || i < 0 || j < 0 || i * m * PX >= AREA.w || j * m * PX >= AREA.h) return null
      s = { k, m, i, j, img: null, t: 0 }
      this.sheets.set(k, s)
      this.wait.push(s)
    }
    s.t = ++this.n
    if (!s.img && ask) this.run()
    return s.img
  }
  run() {
    while (this.busy < 4 && this.wait.length) {
      let b = 0
      for (let i = 1; i < this.wait.length; i++) if (this.wait[i].t > this.wait[b].t) b = i
      const s = this.wait.splice(b, 1)[0]
      if (this.n - s.t > 400) {
        this.sheets.delete(s.k)
        continue
      }
      /* nobody looks there any more */ this.busy++
      this.make(s)
        .catch((e) => {
          s.bad = true
          console.warn('map sheet', s.k, e.message)
          setTimeout(() => this.sheets.get(s.k) === s && this.sheets.delete(s.k), 8000) // and then once more
        })
        .then(() => {
          this.busy--
          this.trim()
          this.tell()
          this.run()
        })
    }
  }
  async make(s) {
    if (s.m >= 2) {
      const r = await fetch(`${BASE}${s.m}/${s.i}_${s.j}.webp`)
      if (!r.ok) throw Error(r.status)
      s.img = await createImageBitmap(await r.blob())
      return
    }
    s.img = await this.paint(s)
  }
  // a close sheet: drawn by the worker; where there is none, by the page, one sheet a picture
  paint(s) {
    if (this.wk === undefined) {
      this.wk = null
      this.ask = new Map()
      if (typeof OffscreenCanvas !== 'undefined')
        try {
          const w = new Worker(new URL('./chart.work.js', import.meta.url), { type: 'module' })
          w.onmessage = ({ data: a }) => {
            const p = this.ask.get(a.id)
            this.ask.delete(a.id)
            if (!p) return
            if (a.img) {
              this.ms = Math.max(this.ms || 0, a.ms)
              p[0](a.img)
            } else p[1](Error(a.err))
          }
          w.onerror = (e) => {
            console.warn('map worker', e.message)
            this.wk = null
            for (const [, p] of this.ask) p[1](Error('map worker'))
            this.ask.clear()
          }
          this.wk = w
        } catch (e) {
          console.warn('map worker', e)
        }
    }
    if (this.wk)
      return new Promise((ok, no) => {
        const id = (this.id = (this.id || 0) + 1)
        this.ask.set(id, [ok, no])
        this.wk.postMessage({ id, base: new URL(BASE, location.href).href, m: s.m, i: s.i, j: s.j })
      }).catch((e) => {
        if (this.wk) throw e
        return this.here(s)
      })
    return this.here(s)
  }
  async here(s) {
    const w = s.m * PX,
      c = await (this.cell ||= cells(BASE))(Math.floor((s.i * w) / CELL), Math.floor((s.j * w) / CELL))
    await this.start()
    await new Promise((r) => requestAnimationFrame(r))
    const cv = document.createElement('canvas')
    cv.width = cv.height = PX
    ink(cv.getContext('2d'), c, this.shade, s.i * w, s.j * w, s.m)
    return cv
  }
  // a sheet takes 4 MB: 24 stay while the big map is open, afterwards those round the player
  trim(n = 24) {
    if (this.sheets.size < n + 6) return
    const L = [...this.sheets.values()].filter((s) => s.img).sort((a, b) => a.t - b.t)
    for (let i = 0; i < L.length - n; i++) {
      L[i].img.close?.()
      if (L[i].img.width && !L[i].img.close) L[i].img.width = 0
      this.sheets.delete(L[i].k)
    }
  }
  // which size fits: the picture is shown at 1 : 1 or a little smaller, never blown up by more than a quarter while there is a finer one
  size(m) {
    for (const q of [8, 4, 2, 1, 0.5, 0.25]) if (q <= m * 1.25) return q
    return 0.25
  }
  // view without turning: x, z the middle, m metres a device pixel, w, h device pixels
  view(g, x, z, m, w, h) {
    this.start()
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = '#0d1216'
    g.fillRect(0, 0, w, h)
    const X = (v) => Math.round((v + AREA.x0 - x) / m + w / 2),
      Z = (v) => Math.round((v + AREA.z0 - z) / m + h / 2),
      L = x - AREA.x0 - (w / 2) * m,
      T = z - AREA.z0 - (h / 2) * m,
      q = this.size(m)
    let full = true
    const lay = (q, ask) => {
      const s = q * PX
      let ok = true
      for (let j = Math.max(0, Math.floor(T / s)); j * s < Math.min(AREA.h, T + h * m); j++)
        for (let i = Math.max(0, Math.floor(L / s)); i * s < Math.min(AREA.w, L + w * m); i++) {
          const p = this.sheet(q, i, j, ask)
          if (p) g.drawImage(p, X(i * s), Z(j * s), X((i + 1) * s) - X(i * s), Z((j + 1) * s) - Z(j * s))
          else ok = false
        }
      return ok
    }
    {
      const s = q * PX
      for (let j = Math.max(0, Math.floor(T / s)); full && j * s < Math.min(AREA.h, T + h * m); j++)
        for (let i = Math.max(0, Math.floor(L / s)); i * s < Math.min(AREA.w, L + w * m); i++)
          if (!this.sheets.get(q + ',' + i + ',' + j)?.img) {
            full = false
            break
          }
    }
    g.save()
    g.beginPath()
    g.rect(X(0), Z(0), X(AREA.w) - X(0), Z(AREA.h) - Z(0))
    g.clip()
    g.imageSmoothingQuality = 'high'
    if (!full) {
      if (this.whole) g.drawImage(this.whole, X(0), Z(0), X(AREA.w) - X(0), Z(AREA.h) - Z(0))
      for (const c of [8, 4, 2, 1, 0.5, 0.25]) if (c !== q && c <= m * 9 && c > m / 3) lay(c, false)
    }
    lay(q, true)
    g.restore()
    return full
  }
  // round a point: 0, 0 of the canvas is x, z; k pixels a metre; r how far it is seen, metres. For the round map and the car
  near(g, x, z, k, r) {
    const m = 1,
      s = PX * m,
      X = x - AREA.x0,
      Z = z - AREA.z0
    for (let j = Math.floor((Z - r) / s); j * s < Z + r; j++)
      for (let i = Math.floor((X - r) / s); i * s < X + r; i++) {
        const p = this.sheet(m, i, j)
        if (p) g.drawImage(p, (i * s - X) * k, (j * s - Z) * k, s * k + 0.4, s * k + 0.4)
        else if (this.whole) {
          const q = 1 / 16,
            a = Math.max(0, i * s),
            b = Math.max(0, j * s)
          if (a < AREA.w && b < AREA.h)
            g.drawImage(this.whole, a * q, b * q, s * q, s * q, (a - X) * k, (b - Z) * k, s * k + 0.4, s * k + 0.4)
        }
      }
  }
}
