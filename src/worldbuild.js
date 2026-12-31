import SRC from './world.worker.js?raw'
import { pack, Tex } from './texgpu.js'
import { Lane } from './gpuq.js'
import { DISTANCE } from './quality.js'
import { TOWN, floodlit } from './lamps.js'
import { PARKLIGHT } from './parklight.js'
// Reads the world in a worker of its own (world.worker.js); every call gets one worker that ends with its answer, so its memory is free again.
let url = null
const here = (f, a) => new Function(SRC + '\nreturn fns')()[f](...a)
export const work = (f, a, move = []) =>
  new Promise((res, rej) => {
    let w
    try {
      url ||= URL.createObjectURL(new Blob([SRC], { type: 'text/javascript' }))
      w = new Worker(url)
    } catch {
      return res(here(f, a))
    }
    w.onmessage = (e) => {
      w.terminate()
      e.data.err ? rej(new Error(e.data.err)) : res(e.data.r)
    }
    w.onerror = (e) => {
      w.terminate()
      rej(new Error(e.message))
    }
    w.postMessage({ f, a }, move)
  })
// half width and middle line of the streets with red-brown granite: Haemeenkatu and Kuninkaankatu
export const RED = [
  [
    15, -527.7, 151.9, -416.6, 135.2, -317.1, 120.1, -221.8, 105.6, -133.7, 92.2, -45.9, 78.8, 34, 66.6, 99.6, 56.8,
    179.6, 44.5, 239.5, 35.6, 336.8, 20.7, 420, 8, 471.6, 0.5, 520, -4
  ],
  [6, -279.3, 114.4, -291.8, 48.2, -311.3, -70.8, -322.9, -144.1, -333.7, -211.1]
]
export const lampMap = (m, wires, shops, props) => {
  const a = [
    {
      x0: m.x0,
      z0: m.z0,
      lamps: m.lamps,
      coll: floodlit(m.coll),
      roads: m.roads.map(({ t, w, p }) => ({ t, w, p })),
      tram: m.tram.map(({ t, p }) => ({ t, p })),
      red: RED,
      extra: PARKLIGHT
    },
    wires,
    shops,
    props,
    TOWN
  ]
  return work('lamps', a).catch(() => here('lamps', a))
}

// ---- the twenty class maps of the ground: whole size only round the player, half size (a quarter of the memory) farther away, where a pixel of the screen covers more than one of theirs
const lane = new Lane(0)
export class GroundMaps {
  // urls: [name, stand-in] in drawing order, five in a row; px = whole size; far = metres from which half the size will do
  constructor(r, urls, { x0, z0, size = 768, px, far, an }) {
    Object.assign(this, {
      r,
      urls,
      x0,
      z0,
      size,
      px,
      far,
      an,
      u: urls.map(() => ({ value: null })),
      full: urls.map(() => null),
      busy: 0,
      idle: false,
      t: 0
    })
  }
  dist(i, p) {
    const x = this.x0 + (i % 5) * this.size,
      z = this.z0 + ((i / 5) | 0) * this.size
    return Math.hypot(Math.max(x - p.x, p.x - x - this.size, 0), Math.max(z - p.z, p.z - z - this.size, 0))
  }
  async set(i, full, p) {
    this.busy++
    const px = full ? this.px : this.px / 2,
      get = (u) =>
        fetch(u).then((r) => {
          if (!r.ok || !/image/.test(r.headers.get('content-type') || '')) throw new Error(u)
          return r.blob()
        }),
      [u, v] = this.urls[i],
      b = ((this.blob ||= [])[i] ||= v ? get(u).catch(() => get(v)) : get(u))
    b.catch(() => (this.blob[i] = null)) // the next attempt asks for it again
    try {
      const o = { src: [await b], w: this.px, h: this.px, fmt: -1, p }
      if (!full) o.skip = 1
      const q = await pack(o),
        t = new Tex(this.r, px, px, 0, { plain: true, an: this.an })
      await t.put(0, q.lv, lane)
      const old = this.u[i].value
      this.u[i].value = t.tex
      this.full[i] = full
      old?.dispose()
    } finally {
      this.busy--
    }
  }
  // a map that cannot be had now stays plain ground, and `update` tries again: the city does not wait for it
  load(p) {
    p = DISTANCE.focus ?? p
    return Promise.all(this.urls.map((_, i) => this.set(i, this.dist(i, p) < this.far, 0).catch(() => this.miss(i))))
  }
  miss(i) {
    console.warn('ground map', i, 'is missing for now')
    ;(this.bad ||= [])[i] = performance.now() + 15000
  }
  update(p) {
    // A shot can start as soon as the last upload finishes and a full
    // scan finds no other maps to replace. Keep the usual pace in play.
    if (this.busy || (!DISTANCE.cinematic && ++this.t % 20)) return
    p = DISTANCE.focus ?? p
    let k = -1,
      b = 0
    for (let i = 0; i < this.u.length; i++) {
      const d = this.dist(i, p),
        w = this.full[i] ? d < this.far * 1.35 : d < this.far
      if (w !== this.full[i] && !(this.bad?.[i] > performance.now()) && (k < 0 || (w && d < b))) {
        k = i
        b = w ? d : 1e9
      }
    }
    this.idle = k < 0
    if (k >= 0) this.set(k, !this.full[k], 1).catch(() => this.miss(k))
  }
}
