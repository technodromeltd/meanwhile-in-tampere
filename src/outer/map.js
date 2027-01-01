import { translated } from '../language.js'
// The big map (M): the whole area, 21 x 14 km. Wheel, pinch, + and - or the triggers zoom; dragging, arrow keys or the stick move it; a click, tap, Enter or A travels there.
import { AREA } from './chartink.js'
import { rental } from '../skate/landing.js'
import { ARRIVE } from '../arrive.js'
import { read, write } from '../store.js'
import { SIGHTS, VIEW, PARTS, STARTS } from './sightlist.js'
const FONT = '"Avenir Next","Segoe UI",system-ui,sans-serif',
  CORE = [-1856, -1632, 1984, 1440],
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  el = (t, c, h) => {
    const e = document.createElement(t)
    if (c) e.className = c
    if (h !== undefined) e.innerHTML = h
    return e
  }
const inCore = (x, z, e = 0) => x > CORE[0] + e && x < CORE[2] - e && z > CORE[1] + e && z < CORE[3] - e
const CSS = `#map{overflow:hidden;user-select:none;-webkit-user-select:none}#map canvas{left:0;top:0;transform:none;max-width:none;max-height:none;width:100%;height:100%;cursor:grab;touch-action:none}#map canvas.on{cursor:pointer}#map canvas.drag{cursor:grabbing}
#map>.tip{left:20px;top:18px;z-index:1;max-width:min(520px,calc(100vw - 420px));padding:9px 14px;border-radius:8px;background:var(--plate);font-weight:500;font-size:14px;pointer-events:none}
#map .skating{font-size:14px;padding:10px 14px;background:none;color:#b9e8ff}#map .skating:hover{color:white;background:#1d252c}
#map>.skating{position:absolute;bottom:78px;left:20px;z-index:1;border-radius:8px;background:var(--plate)}
#map aside{position:absolute;right:16px;top:16px;bottom:84px;width:290px;background:#12171cee;border:1px solid #fff2;border-radius:10px;overflow-y:auto;overscroll-behavior:contain;padding:6px 0 10px;scrollbar-width:thin;scrollbar-color:#fff4 transparent}#map aside h4{position:sticky;top:-6px;display:flex;align-items:baseline;gap:8px;margin:0;padding:10px 14px 7px;background:#12171c;font-size:15px;font-weight:600;cursor:pointer}#map aside h4::before{content:'';flex:none;width:6px;height:6px;border:solid #fffa;border-width:0 1.8px 1.8px 0;transform:translateY(-2px) rotate(-45deg);transition:transform .15s}#map aside h4.open::before{transform:translateY(-3px) rotate(45deg)}#map aside h4 small{margin-left:auto;color:var(--dim);font-size:12.5px;font-weight:500;font-variant-numeric:tabular-nums}#map aside h4:hover{color:#fff;background:#1d252c}
#map aside a{display:flex;align-items:center;gap:9px;padding:3px 14px;color:var(--dim);font-size:14px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#map aside a i{flex:none;width:9px;height:9px;border-radius:50%;box-shadow:inset 0 0 0 1.5px #e9867f}#map aside a.f{color:var(--ink)}#map aside a.f i{background:var(--red);box-shadow:none}#map aside a.cw i{background:#ffd23c;box-shadow:none}#map aside a:hover,#map aside a.on{background:#fff2;color:#fff}#map aside section[hidden]{display:none}#map aside a .got{margin-left:auto;color:#ffd23c;letter-spacing:1px}
#map .zoom{position:absolute;left:20px;bottom:20px;display:flex;gap:6px;align-items:center}#map .zoom button{padding:9px 13px;font-size:15px;line-height:1.1;background:var(--plate);box-shadow:inset 0 0 0 1px #fff3;border-radius:7px}#map .zoom button.sq{width:38px;padding:9px 0;font-size:18px}#map .bar{left:0;top:0;height:7px;border:1.5px solid #fffc;border-top:0;margin-left:10px;font:600 12px ${FONT};position:relative}#map .bar b{font-weight:600;position:absolute;left:0;right:0;bottom:7px;text-align:center;white-space:nowrap;text-shadow:0 1px 2px #000}
.touch #map>.tip{display:none}@media(max-width:900px),(max-height:470px){#map aside{display:none}#map>.tip{max-width:calc(100vw - 40px)}}`
export class BigMap {
  // o: S, W, M, chart, sights, trams, tour, found, tp, toast, closed(), goal() = [x, z, word] of the delivery job
  constructor(o) {
    Object.assign(this, o)
    const M = this.M,
      st = el('style')
    st.textContent = CSS
    document.head.append(st)
    Object.assign(ARRIVE, VIEW)
    this.el = document.querySelector('#map')
    this.cv = this.el.querySelector('canvas')
    this.g = this.cv.getContext('2d', { alpha: false })
    this.tip = this.el.querySelector('div')
    this.tip.className = 'tip'
    this.tip0 =
      'Click to travel anywhere, or pick a place from the list. Scroll to zoom, drag to move. With the keys: arrows, + and −, Tab for the next sight, Enter to go there. M or Esc closes the map.'
    this.tip.textContent = this.tip0
    this.v = null
    this.to = null
    this.hot = null
    this.dirty = true
    this.names = null
    this.box = []
    this.width = new Map()
    this.ptr = new Map()
    this.keys = {}
    this.mx = this.my = 0.5
    this.group = new Map()
    for (const [n, , , , L] of PARTS) for (const s of L) this.group.set(s, n)
    window.addEventListener('game-language', () => {
      this.dirty = true
    })
    this.chart.on.add(() => (this.dirty = true))
    this.panel()
    this.buttons()
    this.hand()
    addEventListener('resize', () => {
      this.v && this.limit(this.v)
      this.dirty = true
    })
  }
  get on() {
    return this.el.classList.contains('on')
  }
  // ---------------------------------------------------------------- the list on the right
  panel() {
    const M = this.M,
      was = this.list,
      p = (this.list = el('aside'))
    this.links = new Map()
    was ? was.replaceWith(p) : this.el.append(p)
    this.secs = []
    this.games(p)
    for (const part of [['City centre', 60, -90, 3300], ...PARTS]) {
      const [n, x, z, w] = part,
        L = M.sights
          .filter((s) => (this.group.get(s[0]) || 'City centre') === n)
          .sort((a, b) => a[0].localeCompare(b[0], 'fi')),
        h = el('h4', '', `${n}<small></small>`),
        sec = el('section')
      if (!L.length) continue
      sec.hidden = true
      h.onclick = () => {
        const shut = !sec.hidden
        this.unfold(shut ? null : n)
        if (!shut) this.fly(x, z, w / this.free())
      }
      for (const s of L) {
        const a = el('a', '', '<i></i>')
        a.append(s[0])
        a.onmouseenter = () => this.over(s, true)
        a.onmouseleave = () => this.over(null)
        a.onclick = () => this.go(s)
        sec.append(a)
        this.links.set(s, a)
      }
      this.secs.push({ n, x, z, h, sec, L, c: h.lastChild })
      p.append(h, sec)
    }
  }
  // the small games come first: a click goes to where they begin
  games(p) {
    const list = this.S.moments?.cards
    if (!list) return
    const h = el('h4', 'open', 'Things to do<small></small>'),
      sec = el('section')
    h.onclick = () => (sec.hidden = !h.classList.toggle('open'))
    for (const c of list) {
      const a = el('a', 'cw', '<i></i>')
      a.append(c.name, el('span', 'got'))
      a.title = c.goal
      a.onclick = () =>
        this.travel({ x: c.stand?.[0] ?? c.x, z: c.stand?.[1] ?? c.z, yaw: c.yaw, dry: true, name: c.name })
      sec.append(a)
    }
    this.played = { h, sec, list }
    p.append(h, sec)
  }
  // one group is open at a time, so that all the districts stay in sight
  unfold(n) {
    for (const q of this.secs) {
      q.sec.hidden = q.n !== n
      q.h.classList.toggle('open', q.n === n)
    }
    const q = this.secs.find((v) => v.n === n)
    if (q)
      requestAnimationFrame(() => {
        const t = q.h.offsetTop
        if (t < this.list.scrollTop || t > this.list.scrollTop + this.list.clientHeight - 160)
          this.list.scrollTop = t - 6
      })
  }
  marks() {
    if (this.played) {
      const { h, sec, list } = this.played,
        got = list.map((c) => this.S.moments.stars(c.id))
      got.forEach((n, i) => (sec.children[i].lastChild.textContent = n < 0 ? '' : '★'.repeat(n) + '☆'.repeat(3 - n)))
      h.lastChild.textContent = `${got.reduce((a, n) => a + Math.max(0, n), 0)} of ${list.length * 3} ★`
    }
    const f = this.found,
      next = this.sights.next?.()
    for (const [s, a] of this.links) {
      a.classList.toggle('f', f.has(s[0]))
      a.classList.toggle('cw', s[0] === next)
    }
    for (const q of this.secs) q.c.textContent = `${q.L.filter((s) => f.has(s[0])).length} of ${q.L.length}`
  }
  buttons() {
    // A seasonal stop doesn't change the permanent city sightseeing totals.
    const skate = (this.skate = el('button', 'skating', 'Särkänniemi · Lake skating'))
    skate.type = 'button'
    skate.onclick = () => this.travel(rental)
    const z = el('div', 'zoom'),
      b = (t, f, c, l) => {
        const e = el('button', c, t)
        e.type = 'button'
        if (l) e.setAttribute('aria-label', l)
        e.onclick = () => {
          f()
          e.blur() // Enter travels, it does not press this button again
        }
        z.append(e)
      }
    b('+', () => this.zoom(1 / 1.8), 'sq', 'Zoom in')
    b('−', () => this.zoom(1.8), 'sq', 'Zoom out')
    b('Whole area', () => this.whole())
    b('Where I am', () => this.fly(this.S.p.x, this.S.p.z, Math.min(this.v.m, 2)))
    this.bar = el('div', 'bar', '<b></b>')
    z.append(this.bar)
    z.style.cssText = 'left:20px;top:auto'
    this.el.append(z)
  }
  // ---------------------------------------------------------------- the view: x, z the middle, m metres a css pixel
  get w() {
    return innerWidth
  }
  get h() {
    return innerHeight
  }
  side() {
    return this.list.offsetWidth ? 306 : 0
  } // hidden under the list
  free() {
    return Math.max(300, this.w - this.side())
  }
  most() {
    return Math.max(AREA.w / this.free(), AREA.h / this.h) * 1.04
  }
  limit(v) {
    const e = this.side() / 2
    v.m = clamp(v.m, 0.2, this.most())
    const hw = (this.w / 2) * v.m,
      hh = (this.h / 2) * v.m,
      L = AREA.x0 + hw,
      R = AREA.x1 - hw + 2 * e * v.m,
      T = AREA.z0 + hh,
      B = AREA.z1 - hh
    v.x = L < R ? clamp(v.x, L, R) : (AREA.x0 + AREA.x1) / 2 + e * v.m
    v.z = T < B ? clamp(v.z, T, B) : (AREA.z0 + AREA.z1) / 2
    return v
  }
  // x, z in the middle of the part that is not under the list
  fly(x, z, m) {
    m = clamp(m, 0.2, this.most())
    this.to = this.limit({ x: x + (this.side() / 2) * m, z, m })
    this.t = 0
    this.from = { ...this.v }
    this.dirty = true
  }
  whole() {
    this.fly((AREA.x0 + AREA.x1) / 2, (AREA.z0 + AREA.z1) / 2, 99)
  }
  zoom(k, px = this.free() / 2, py = this.h / 2, now) {
    const v = now ? this.v : { ...(this.to || this.v) },
      X = v.x + (px - this.w / 2) * v.m,
      Z = v.z + (py - this.h / 2) * v.m
    if (now) this.to = null
    v.m = clamp(v.m * k, 0.2, this.most())
    v.x = X - (px - this.w / 2) * v.m
    v.z = Z - (py - this.h / 2) * v.m
    this.limit(v)
    if (!now) {
      this.to = v
      this.from = { ...this.v }
      this.t = 0
    }
    this.dirty = true
  }
  X(x) {
    return (x - this.v.x) / this.v.m + this.w / 2
  }
  Y(z) {
    return (z - this.v.z) / this.v.m + this.h / 2
  }
  world(px, py) {
    return [this.v.x + (px - this.w / 2) * this.v.m, this.v.z + (py - this.h / 2) * this.v.m]
  }
  toggle() {
    this.on ? this.close() : this.open()
  }
  open() {
    const p = this.S.p
    this.el.classList.add('on')
    this.skate.hidden = !this.S.snow
    ;(this.list.offsetWidth ? this.list : this.el).prepend(this.skate)
    this.keys = {}
    this.over(null)
    this.marks()
    this.chart.start()
    this.text()
    if (!this.secs.some((q) => !q.sec.hidden) && this.v)
      this.unfold(
        inCore(p.x, p.z)
          ? 'City centre'
          : this.secs.reduce((a, q) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? q : a)).n
      )
    if (!this.v) {
      this.v = { x: p.x, z: p.z, m: this.most() }
      this.limit(this.v)
      this.v.x = (AREA.x0 + AREA.x1) / 2 + (this.side() / 2) * this.v.m
    } // the first look: everything
    else {
      const X = this.X(p.x),
        Y = this.Y(p.z)
      if (X < 40 || Y < 40 || X > this.free() - 40 || Y > this.h - 40) {
        this.v.x = p.x + (this.side() / 2) * this.v.m
        this.v.z = p.z
        this.limit(this.v)
      }
    }
    this.to = null
    this.dirty = true
    this.last = performance.now()
    if (!this.loop) {
      this.loop = true
      const f = (t) => {
        if (!this.on) {
          this.loop = false
          return
        }
        requestAnimationFrame(f)
        this.tick(Math.min(0.05, (t - this.last) / 1000))
        this.last = t
      }
      requestAnimationFrame(f)
    }
  }
  close() {
    const was = this.on
    this.el.classList.remove('on')
    if (was) this.closed?.()
    this.chart.trim(8)
    this.ptr.clear()
    this.ring && (this.ring.style.display = 'none')
  }
  async text() {
    if (this.names || this.asked) return
    this.asked = true
    try {
      const r = await fetch(import.meta.env.BASE_URL + 'map/names.json')
      this.names = await r.json()
      const G = (this.sg = new Map())
      for (const s of this.names.streets) {
        const k = Math.floor((s[2] - AREA.x0) / 512) * 64 + Math.floor((s[3] - AREA.z0) / 512)
        G.has(k) ? G.get(k).push(s) : G.set(k, [s])
      }
      this.dirty = true
    } catch (e) {
      console.warn('no names on the map', e)
      this.asked = false // the next look at the map asks again
    }
  }
  tick(dt) {
    const k = this.keys,
      dx = (k.right ? 1 : 0) - (k.left ? 1 : 0),
      dz = (k.down ? 1 : 0) - (k.up ? 1 : 0)
    if (dx || dz) {
      this.to = null
      this.v.x += dx * dt * 700 * this.v.m
      this.v.z += dz * dt * 700 * this.v.m
      this.limit(this.v)
      this.dirty = true
    }
    if (k.in || k.out) this.zoom(Math.exp((k.out ? 1 : -1) * dt * 1.9), undefined, undefined, true)
    if (this.to) {
      this.t = Math.min(1, this.t + dt / 0.38)
      const e = 1 - (1 - this.t) ** 3,
        a = this.from,
        b = this.to,
        m = a.m * (b.m / a.m) ** e,
        q = Math.abs(b.m - a.m) < 1e-6 ? e : (m - a.m) / (b.m - a.m)
      this.v.x = a.x + (b.x - a.x) * q
      this.v.z = a.z + (b.z - a.z) * q
      this.v.m = m
      if (this.t >= 1) {
        this.v = this.to
        this.to = null
      }
      this.dirty = true
    }
    if (this.dirty) this.draw()
  }
  // ---------------------------------------------------------------- drawing
  draw() {
    if (!this.on || !this.v) return
    this.dirty = false
    const { g, cv, v, S, M } = this,
      d = Math.min(2, devicePixelRatio || 1),
      w = this.w,
      h = this.h
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
      cv.width = Math.round(w * d)
      cv.height = Math.round(h * d)
    }
    this.chart.view(g, v.x, v.z, v.m / d, cv.width, cv.height)
    g.setTransform(d, 0, 0, d, 0, 0)
    g.lineJoin = 'round'
    this.shut(g)
    // no word is written under the list, the line at the top and the buttons
    const used = (this.used = this.side() ? [[this.free() - 2, 0, w, h]] : []),
      P = (this.pts = []),
      next = this.sights.next?.(),
      m = v.m
    for (const e of [this.tip, this.bar.parentNode]) {
      const r = e.getBoundingClientRect()
      if (r.width) used.push([r.left, r.top, r.right, r.bottom])
    }
    // the city walk, tram stops and trams: their own drawing, in a frame where k is one of its pixels
    if (m < 9) {
      const k = clamp(0.62 - (m - 3) * 0.03, 0.42, 0.62),
        q = 1 / (m * k),
        un = []
      g.save()
      g.translate(this.X(M.x0), this.Y(M.z0))
      g.scale(k, k)
      this.tour.map(g, q)
      for (const s of M.sights) if (inCore(s[1], s[2])) un.push([(s[1] - M.x0) * q - 9, (s[2] - M.z0) * q + 8, 18])
      if (m < 5) this.trams.map(g, q, un)
      g.restore()
      const ox = this.X(M.x0),
        oy = this.Y(M.z0)
      for (const u of un)
        used.push([u[0] * k + ox, u[1] * k + oy - 14 * k, (u[0] + u[2]) * k + ox, u[1] * k + oy + 4 * k])
    }
    // sights
    const big = (s) => this.group.has(s[0]) || M.sights.indexOf(s) < this.sights.n0,
      show = M.sights
        .map((s) => [s, this.X(s[1]), this.Y(s[2]), big(s)])
        .filter((q) => (m < 9 || q[3] || q[0] === next) && q[1] > -60 && q[1] < w + 60 && q[2] > -30 && q[2] < h + 30)
    for (const [s, x, y, b] of show) {
      const r = clamp((b ? 6 : 4.6) - (m - 4) * 0.12, 2.6, 6)
      g.fillStyle = s[0] === next ? '#ffd23c' : this.found.has(s[0]) ? '#e0382f' : '#ef9a93'
      g.strokeStyle = '#0d1216'
      g.lineWidth = 2
      g.beginPath()
      g.arc(x, y, r, 0, 7)
      g.stroke()
      g.fill()
      P.push([x, y, r, s])
      used.push([x - r, y - r, x + r, y + r])
    }
    this.me(g)
    const put = (t, x, y, f, c, o = {}) => this.word(t, x, y, f, c, o)
    if (this.v.m < 6)
      for (const c of this.S.moments?.cards || [])
        put('★ ' + translated(c.name), this.X(c.x), this.Y(c.z), 'bold 14px ' + FONT, '#ffd23c')
    if (this.v.m < 3) put('♫ Laikunlava', this.X(-44.6), this.Y(-103), 'bold 14px ' + FONT, '#ffcb87')
    if (this.v.m < 1.6)
      put(translated('Black sausage kiosk'), this.X(-107), this.Y(38) + 18, 'bold 13px ' + FONT, '#ffcb87')
    const to = this.goal?.()
    if (to) {
      const x = this.X(to[0]),
        y = this.Y(to[1])
      g.fillStyle = '#ffd23c'
      g.strokeStyle = '#0d1216'
      g.lineWidth = 3
      g.beginPath()
      g.arc(x, y, 7, 0, 7)
      g.stroke()
      g.fill()
      used.push([x - 7, y - 7, x + 7, y + 7])
      for (const [ox, oy, al] of [
        [13, 0, 0],
        [-13, 0, 1],
        [0, 19, 0.5],
        [0, -19, 0.5]
      ])
        if (put(to[2], x + ox, y + oy, `700 14px ${FONT}`, '#ffd23c', { al })) break
    }
    if (this.names) {
      const N = this.names,
        u = w / 1500
      for (const [n, x, z, k] of N.towns)
        if (m > 5.5)
          for (const [ox, oy] of [
            [0, 0],
            [0, 20],
            [0, -20],
            [0, 42],
            [0, -42],
            [0, 64],
            [0, -64],
            [70, 30],
            [-70, 30],
            [0, 92]
          ])
            if (put(n, this.X(x) + ox, this.Y(z) + oy, `700 ${k ? 15 : 19}px ${FONT}`, '#ffffff', { sp: 1.5 })) break
      for (const [n, x, z, r] of N.lakes)
        if (m * n.length * (r > 1100 ? 6 : 9.4) < r)
          put(n, this.X(x), this.Y(z), `italic 500 ${r > 1600 ? clamp(26 - m, 15, 20) : 13.5}px ${FONT}`, '#9fd0ea', {
            sp: r > 1600 ? 1.2 : 0.2
          })
      const first = m > 4 ? 0 : m > 2.6 ? 1 : 2
      for (const [n, x, z, k] of N.districts)
        if (k <= first && m > 0.8)
          put(n, this.X(x), this.Y(z), `600 ${k === 0 ? 14 : 12.5}px ${FONT}`, '#e9ece6', { sp: 0.7, a: 0.95 })
      void u
    }
    for (const [s, x, y, b] of show)
      if (b ? m < 7 : m < 2.6 || (m < 4 && this.found.has(s[0])))
        for (const [ox, al] of [
          [10, 0],
          [-10, 1]
        ])
          if (put(s[0], x + ox, y, `600 ${b ? 13.5 : 12.5}px ${FONT}`, b ? '#fff' : '#e4e7e3', { al, hit: s })) break
    if (this.names && m < 3.4) {
      const [x0, z0] = this.world(0, 0),
        [x1, z1] = this.world(w, h),
        top = m > 2 ? 1 : m > 1.25 ? 2 : m > 0.6 ? 3 : 5,
        L = []
      for (let i = Math.floor((x0 - AREA.x0) / 512); i <= (x1 - AREA.x0) / 512; i++)
        for (let j = Math.floor((z0 - AREA.z0) / 512); j <= (z1 - AREA.z0) / 512; j++)
          for (const s of this.sg.get(i * 64 + j) || []) if (s[1] <= top) L.push(s)
      L.sort((a, b) => a[1] - b[1] || b[5] - a[5])
      for (const s of L) {
        const f = `500 ${s[1] < 2 ? 12.5 : 11.5}px ${FONT}`,
          l = this.wide(s[0], f)
        if (l * m > s[5] * 1.15) continue
        put(s[0], this.X(s[2]), this.Y(s[3]), f, s[1] < 2 ? '#fff6dc' : '#dfe4de', { an: s[4], halo: '#1d2625' })
      }
    }
    this.card(g)
    this.scale()
  }
  wide(t, f) {
    const k = f + t
    let l = this.width.get(k)
    if (l === undefined) {
      this.g.font = f
      l = this.g.measureText(t).width
      if (this.width.size > 9000) this.width.clear()
      this.width.set(k, l)
    }
    return l
  }
  // a word where nothing else is written; al 0 starts at x, 1 ends there, else its middle; an: angle
  word(t, x, y, f, c, { al = 0.5, an = 0, sp = 0, a = 1, halo = '#0d1216', hit } = {}) {
    if (x < -90 || y < -20 || x > this.w + 90 || y > this.h + 20) return false
    const g = this.g,
      l = this.wide(t, f) + sp * t.length,
      hh = +f.match(/([\d.]+)px/)[1] * 0.56,
      cx = x + (0.5 - al) * l,
      C = Math.abs(Math.cos(an)),
      N = Math.abs(Math.sin(an)),
      n = N > 0.12 ? Math.max(1, Math.ceil(l / 26)) : 1,
      B = []
    for (let i = 0; i < n; i++) {
      const q = ((i + 0.5) / n - 0.5) * l,
        bx = cx + Math.cos(an) * q,
        by = y + Math.sin(an) * q,
        ex = (l / n / 2) * C + hh * N,
        ey = (l / n / 2) * N + hh * C
      B.push([bx - ex - 3, by - ey - 1, bx + ex + 3, by + ey + 1])
    }
    for (const b of B)
      for (const u of this.used)
        if (
          b[0] < u[2] &&
          b[2] > u[0] &&
          b[1] < u[3] &&
          b[3] > u[1] &&
          !(hit && u[2] - u[0] < 13 && Math.abs((u[1] + u[3]) / 2 - y) < 1 && Math.abs((u[0] + u[2]) / 2 - x) < 12)
        )
          return false
    this.used.push(...B)
    if (hit) this.pts.push([B[0][0], B[0][1], B[0][2], B[0][3], hit])
    g.save()
    g.translate(cx, y)
    if (an) g.rotate(an)
    g.font = f
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.letterSpacing = sp + 'px'
    g.globalAlpha = a
    g.strokeStyle = halo
    g.lineWidth = 3.4
    g.strokeText(t, 0, 0.5)
    g.fillStyle = c
    g.fillText(t, 0, 0.5)
    g.restore()
    return true
  }
  // what cannot be visited yet lies in shadow
  shut(g) {
    const I = this.W.outer?.index,
      s = 256 / this.v.m
    g.fillStyle = 'rgba(13,18,22,.52)'
    if (!I) {
      const [a, b, c, d] = [this.X(CORE[0]), this.Y(CORE[1]), this.X(CORE[2]), this.Y(CORE[3])]
      g.beginPath()
      g.rect(0, 0, this.w, this.h)
      g.rect(a, b, c - a, d - b)
      g.fill('evenodd')
      return
    }
    I.kind.forEach((row, j) => {
      for (let i = 0; i < row.length;) {
        if (row[i] !== '.') {
          i++
          continue
        }
        let k = i
        while (row[k] === '.') k++
        let a = i
        for (; a < k;) {
          const core = j >= 14 && j < 26 && a >= 40 && a < 55
          let b = a
          while (b < k && (j >= 14 && j < 26 && b >= 40 && b < 55) === core) b++
          if (!core) {
            const x = Math.round(this.X(AREA.x0 + a * 256)),
              y = Math.round(this.Y(AREA.z0 + j * 256))
            g.fillRect(x, y, Math.round(this.X(AREA.x0 + b * 256)) - x, Math.round(this.Y(AREA.z0 + (j + 1) * 256)) - y)
          }
          a = b
        }
        i = k
      }
    })
    void s
  }
  me(g) {
    const S = this.S,
      x = this.X(S.p.x),
      y = this.Y(S.p.z)
    g.save()
    g.translate(x, y)
    g.rotate(-S.yaw)
    g.fillStyle = '#fff'
    g.strokeStyle = '#0d1216'
    g.lineWidth = 2.5
    g.beginPath()
    g.moveTo(0, -13)
    g.lineTo(8.5, 9)
    g.lineTo(0, 5)
    g.lineTo(-8.5, 9)
    g.closePath()
    g.stroke()
    g.fill()
    g.restore()
    this.used.push([x - 9, y - 9, x + 9, y + 9])
  }
  card(g) {
    const s = this.hot
    if (!s) return
    const x = this.X(s[1]),
      y = this.Y(s[2]),
      A = `600 16px ${FONT}`,
      B = `500 13px ${FONT}`,
      w = this.free() - 16
    g.font = B
    const max = Math.min(330, w - 20),
      L = []
    let l = ''
    for (const q of translated(s[3]).split(' ')) {
      if (l && g.measureText(l + ' ' + q).width > max) {
        L.push(l)
        l = q
      } else l = l ? l + ' ' + q : q
    }
    L.push(l)
    const wd = Math.max(this.wide(s[0], A), ...L.map((t) => g.measureText(t).width)) + 26,
      hh = 38 + L.length * 18,
      bx = clamp(x + 14, 8, w - wd),
      by = y + hh + 20 > this.h ? y - hh - 14 : y + 12
    g.fillStyle = '#fff'
    g.beginPath()
    g.arc(x, y, 8, 0, 7)
    g.fill()
    g.fillStyle = '#d8342f'
    g.beginPath()
    g.arc(x, y, 5.6, 0, 7)
    g.fill()
    g.fillStyle = '#12171cf6'
    g.strokeStyle = '#fff3'
    g.lineWidth = 1
    g.beginPath()
    g.roundRect(bx, by, wd, hh, 7)
    g.fill()
    g.stroke()
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.fillStyle = '#fff'
    g.font = A
    g.fillText(s[0], bx + 13, by + 24)
    g.fillStyle = '#f3f1ecc8'
    g.font = B
    L.forEach((t, i) => g.fillText(t, bx + 13, by + 44 + i * 18))
  }
  scale() {
    const m = this.v.m
    let s = 1
    for (const q of [20, 50, 100, 200, 500, 1000, 2000, 5000]) if (q / m < 150) s = q
    this.bar.style.width = s / m + 'px'
    this.bar.firstChild.textContent = s < 1000 ? s + ' m' : s / 1000 + ' km'
  }
  // ---------------------------------------------------------------- pointing and travelling
  over(s, list) {
    if (s === this.hot) return
    if (this.hot) this.links.get(this.hot)?.classList.remove('on')
    this.hot = s || null
    if (s) this.links.get(s)?.classList.add('on')
    this.dirty = true
    if (list && s && this.v) {
      const x = this.X(s[1]),
        y = this.Y(s[2])
      if (x < 20 || y < 20 || x > this.free() - 20 || y > this.h - 20) this.fly(s[1], s[2], this.v.m)
    }
  }
  // the sight under a point of the screen: its name first, then the nearest dot
  at(px, py, r = 11) {
    let b = null,
      d = r
    for (const q of this.pts || [])
      if (q.length === 5) {
        if (px > q[0] && px < q[2] && py > q[1] && py < q[3]) return q[4]
      } else {
        const e = Math.hypot(q[0] - px, q[1] - py)
        if (e < d) {
          d = e
          b = q[3]
        }
      }
    return b
  }
  click(px, py, r) {
    const s = this.at(px, py, r)
    if (s) return this.go(s)
    const [x, z] = this.world(px, py),
      t = this.v.m < 5 && inCore(x, z) && this.trams.pick(x, z)
    if (t) return this.travel({ x: t[0], z: t[1], yaw: t[2] })
    return this.travel({ x, z })
  }
  go(s) {
    const a = ARRIVE[s[0]]
    return this.travel(
      a
        ? { x: a[0], z: a[1], yaw: a[2], pitch: a[3], dry: true, look: s, name: s[0] }
        : { x: s[1], z: s[2] + 6, dry: true, look: s, name: s[0] }
    )
  }
  // q: x, z and, when known, yaw, pitch, look (a sight to turn to), dry (not into the water)
  async travel(q) {
    const { S, W } = this,
      O = W.outer,
      core = inCore(q.x, q.z, 12)
    if (this.going) return false
    if (!core && !(O ? O.built(q.x, q.z) : false)) {
      this.toast(q.name || 'Nothing there yet', 'This place cannot be visited yet.', 3500)
      this.say('This place cannot be visited yet.')
      return false
    }
    document.querySelector('#toast').classList.remove('on')
    this.quit?.()
    this.close()
    const far = Math.hypot(q.x - S.p.x, q.z - S.p.z) > 500
    const land = () => {
      this.tp(q.x, q.z, q.yaw, !!q.dry)
      this.arrival = null
      if (this.input.touch && S.mode === 'fly' && q.look) {
        // Street-level arrival angles point above the skyline from the drone.
        const dx = q.look[1] - S.p.x,
          dz = q.look[2] - S.p.z
        if (dx || dz) S.yaw = Math.atan2(-dx, -dz)
        S.pitch = -Math.atan2(50, Math.max(12, Math.hypot(dx, dz)))
        S.drone.reset(S.yaw, null, S.pitch)
        // The camera is often above the pavement beside a landmark, not its footprint.
        this.arrival = { name: q.name, p: S.p.clone() }
      } else if (q.pitch !== undefined && q.yaw !== undefined) S.pitch = q.pitch
      else if (q.look) S.yaw = Math.atan2(-(q.look[1] - S.p.x), -(q.look[2] - S.p.z))
      if (S.mode === 'walk' && (!S.car.kt || (far && !core))) this.park()
    } // one's own car comes along
    // A short hop over ground already in memory need not cross the clouds.
    if (!far && (core || O?.at(q.x, q.z))) {
      land()
      return true
    }
    this.going = true
    try {
      if (!q.name) await this.text() // for the name of the part of the city
      let ok = true
      if (O) {
        ok = await O.go(q.x, q.z, land, q.name || this.near(q.x, q.z))
      } else land()
      return ok !== false
    } finally {
      this.going = false
    }
  }
  // the part of the city that a place lies in
  near(x, z) {
    if (inCore(x, z)) return 'City centre'
    let best = 1800,
      name = ''
    for (const [n, a, b] of this.names?.districts || []) {
      const d = Math.hypot(a - x, b - z)
      if (d < best) [best, name] = [d, n]
    }
    return name
  }
  say(t) {
    this.tip.textContent = t
    clearTimeout(this.st)
    this.st = setTimeout(() => (this.tip.textContent = this.tip0), 3500)
  }
  // ---------------------------------------------------------------- mouse, fingers, keys
  hand() {
    const c = this.cv,
      P = this.ptr
    let sum = 0,
      pin = 0
    c.addEventListener('pointerdown', (e) => {
      if (!this.v || e.button > 0) return
      c.setPointerCapture?.(e.pointerId)
      P.set(e.pointerId, [e.clientX, e.clientY])
      if (P.size === 1) sum = 0
      else {
        sum = 99
        const [a, b] = [...P.values()]
        pin = Math.hypot(a[0] - b[0], a[1] - b[1])
      }
      this.to = null
    })
    c.addEventListener('pointermove', (e) => {
      if (!this.v) return
      const q = P.get(e.pointerId)
      if (!q) {
        if (e.pointerType === 'mouse') {
          const s = this.at(e.clientX, e.clientY)
          this.over(s)
          c.classList.toggle('on', !!s)
        }
        return
      }
      const dx = e.clientX - q[0],
        dy = e.clientY - q[1]
      if (P.size === 1) {
        sum += Math.abs(dx) + Math.abs(dy)
        if (sum > 5) {
          c.classList.add('drag')
          this.v.x -= dx * this.v.m
          this.v.z -= dy * this.v.m
          this.limit(this.v)
          this.dirty = true
          q[0] = e.clientX
          q[1] = e.clientY
        }
      } else {
        const L = [...P.values()].slice(0, 2),
          mx = (L[0][0] + L[1][0]) / 2,
          my = (L[0][1] + L[1][1]) / 2
        q[0] = e.clientX
        q[1] = e.clientY
        const nx = (L[0][0] + L[1][0]) / 2,
          ny = (L[0][1] + L[1][1]) / 2,
          l = Math.hypot(L[0][0] - L[1][0], L[0][1] - L[1][1])
        this.v.x -= (nx - mx) * this.v.m
        this.v.z -= (ny - my) * this.v.m
        if (l > 20 && pin > 20) this.zoom(pin / l, nx, ny, true)
        pin = l
      }
    })
    const up = (e) => {
      if (!P.delete(e.pointerId)) return
      c.classList.remove('drag')
      if (e.type === 'pointerup' && sum <= 5 && !P.size)
        this.click(e.clientX, e.clientY, e.pointerType === 'touch' ? 24 : 11)
    }
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('pointerleave', () => this.ptr.size || this.over(null))
    this.el.addEventListener(
      'wheel',
      (e) => {
        if (e.target.closest?.('aside')) {
          e.stopPropagation()
          return
        }
        e.preventDefault()
        e.stopPropagation()
        if (!this.v) return
        const d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY
        this.zoom(Math.exp(clamp(d, -160, 160) * (e.ctrlKey ? 0.012 : 0.0022)), e.clientX, e.clientY, true)
      },
      { passive: false }
    )
    const A = {
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      ArrowUp: 'up',
      KeyW: 'up',
      ArrowDown: 'down',
      KeyS: 'down',
      Equal: 'in',
      NumpadAdd: 'in',
      KeyE: 'in',
      PageUp: 'in',
      Minus: 'out',
      NumpadSubtract: 'out',
      Slash: 'out',
      KeyQ: 'out',
      PageDown: 'out'
    }
    addEventListener(
      'keydown',
      (e) => {
        if (!this.on || e.metaKey || e.ctrlKey) return
        const a = A[e.code] || (e.key === '+' ? 'in' : e.key === '-' ? 'out' : '')
        if (a) {
          this.keys[a] = true
          e.preventDefault()
        } else if (e.code === 'Home' || e.code === 'Digit0') this.whole()
        else if (e.code === 'Tab') {
          e.preventDefault()
          if (!e.repeat) this.step(e.shiftKey ? -1 : 1)
        } else if (e.code === 'Enter' && this.hot) this.go(this.hot)
      },
      true
    )
    addEventListener(
      'keyup',
      (e) => {
        const a = A[e.code] || (e.key === '+' ? 'in' : e.key === '-' ? 'out' : '')
        if (a) this.keys[a] = false
      },
      true
    )
    addEventListener('blur', () => (this.keys = {}))
  }
  // the next sight on the part of the map that is seen, from west to east; the last one leads back to the first
  step(d) {
    const L = this.M.sights
      .filter((s) => {
        const x = this.X(s[1]),
          y = this.Y(s[2])
        return x > 10 && y > 10 && x < this.free() - 10 && y < this.h - 10
      })
      .sort((a, b) => a[1] - b[1] || a[2] - b[2])
    if (!L.length) return
    const i = this.hot ? L.indexOf(this.hot) : d > 0 ? -1 : 0,
      s = L[(i + d + L.length) % L.length]
    this.over(s)
    this.mx = this.X(s[1]) / this.w
    this.my = this.Y(s[2]) / this.h
  }
  // ---------------------------------------------------------------- game pad: the stick moves a ring, at the edge the map follows; the triggers zoom
  pad(p, hit, dt, name, press) {
    if (!this.v) return
    const ps = name !== 'Y'
    if (!this.ring) {
      this.ring = el('i')
      this.ring.style.cssText =
        'position:absolute;left:0;top:0;width:26px;height:26px;margin:-13px;border:3px solid #fff;border-radius:50%;box-shadow:0 0 0 2px #000,inset 0 0 0 2px #000;pointer-events:none;display:none'
      this.el.append(this.ring)
    }
    if (this.ring.style.display !== 'block') {
      if (!name) return
      this.ring.style.display = 'block'
      this.mx = clamp(this.X(this.S.p.x) / this.w, 0.05, 0.95)
      this.my = clamp(this.Y(this.S.p.z) / this.h, 0.05, 0.95)
      this.tip.textContent = `Left stick moves, ${ps ? 'R2 and L2' : 'RT and LT'} zoom, D-pad steps through the sights. ${ps ? '✕ travels there, ○ closes the map.' : 'A travels there, B closes the map.'}`
    }
    if (!name) {
      this.ring.style.display = 'none'
      this.tip.textContent = this.tip0
      return
    }
    const l = Math.hypot(...p.l),
      sp = 620 * dt * l
    let x = this.mx * this.w + p.l[0] * sp,
      y = this.my * this.h + p.l[1] * sp
    const L = 70,
      R = this.free() - 70,
      T = 70,
      B = this.h - 70,
      ox = x < L ? x - L : x > R ? x - R : 0,
      oy = y < T ? y - T : y > B ? y - B : 0
    if (l && (ox || oy)) {
      this.to = null
      const a = this.v.x,
        b = this.v.z
      this.v.x += ox * this.v.m
      this.v.z += oy * this.v.m
      this.limit(this.v)
      x -= (this.v.x - a) / this.v.m
      y -= (this.v.z - b) / this.v.m
      this.dirty = true
    }
    if (p.r[0] || p.r[1]) {
      this.to = null
      this.v.x += p.r[0] * dt * 800 * this.v.m
      this.v.z += p.r[1] * dt * 800 * this.v.m
      this.limit(this.v)
      this.dirty = true
    }
    x = clamp(x, 8, this.free() - 8)
    y = clamp(y, 8, this.h - 8)
    this.mx = x / this.w
    this.my = y / this.h
    const z = p.l2 - p.r2
    if (z) this.zoom(Math.exp(z * dt * 2.2), x, y, true)
    const st = hit('right') || hit('down') ? 1 : hit('left') || hit('up') ? -1 : 0
    if (st) {
      this.step(st)
      x = this.mx * this.w
      y = this.my * this.h
    } else if (l || z) this.over(this.at(x, y, 15))
    this.ring.style.transform = `translate(${x}px,${y}px)`
    if (hit('a')) this.click(x, y, 15)
    else if (hit('b') || hit('view')) press('KeyM')
    if (!this.on) this.tip.textContent = this.tip0
  }
  // when the list of tiles has come: the sights that can be reached join the others (and only those: all of them can be found)
  async offer() {
    const O = this.W.outer,
      M = this.M
    if (!O || !(await O.came)) return
    for (const s of SIGHTS)
      if (O.built(VIEW[s[0]][0], VIEW[s[0]][1]) && O.built(s[1], s[2]) && !M.sights.some((q) => q[0] === s[0]))
        M.sights.push(s.slice(0, 5))
    this.panel()
    this.marks()
    this.dirty = true
  }
  // the game begins in the centre: a word about how far one can go
  welcome() {
    const O = this.W.outer
    const N = O?.index
      ? ['Pispala', 'Pirkkala', 'Hervanta', 'Lielahti', 'Hatanpää', 'Härmälä', 'Tesoma']
          .filter((n) =>
            STARTS.some((q) => (q[0] === n || (n === 'Lielahti' && q[0] === 'Hiedanranta')) && O.built(q[1], q[2]))
          )
          .slice(0, 3)
      : []
    if (N.length && !read('tre-wide'))
      setTimeout(() => {
        if (!this.S.play || this.on || this.S.photo?.on) return
        write('tre-wide', '1')
        this.toast(
          'The city goes on',
          `You can walk, drive or sail out of the centre: to ${N.length > 1 ? N.slice(0, -1).join(', ') + ' or ' + N[N.length - 1] : N[0]}. ${document.body.classList.contains('touch') ? 'Map' : 'M'} opens the map.`,
          9000
        )
      }, 14000)
  }
}
