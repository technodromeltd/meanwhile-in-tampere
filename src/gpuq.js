// One line for everything that has to happen between two pictures: uploads and building of models, for all modules together.
// Every module has a lane with a priority (small = first). A frame gives them a few milliseconds and a number of bytes, so that ten modules
// that load at the same time cost no more than one. Longer work of the page itself (reading files, placing trees) takes turns in `pause`.
import { QUAL } from './quality.js'
const lanes = [],
  now = () => performance.now()
export class Lane {
  constructor(p = 5) {
    this.p = p
    this.q = []
    lanes.push(this)
  }
  get length() {
    return this.q.length
  }
  push(fn, b = 0) {
    fn.b = b
    return this.q.push(fn)
  }
  add(fn, b = 0) {
    return new Promise((res, rej) =>
      this.push(() => {
        try {
          res(fn())
        } catch (e) {
          rej(e)
        }
      }, b)
    )
  }
}
export const GQ = {
  ms: 4,
  bytes: QUAL.low ? 800e3 : 2.4e6,
  slice: 6,
  on: false,
  max: 0,
  sum: 0,
  // once a frame, before the picture is drawn
  step(ms = GQ.ms, bytes = GQ.bytes) {
    const t0 = now()
    let b = 0,
      n = 0
    for (;;) {
      let L = null
      for (const l of lanes) if (l.q.length && (!L || l.p < L.p)) L = l
      if (!L) break
      const j = L.q[0]
      if (n && (now() - t0 > ms || b + j.b > bytes)) break
      L.q.shift()
      try {
        j()
      } catch (e) {
        console.error('work between two pictures:', e) // its picture is drawn all the same
      }
      b += j.b
      n++
    }
    const d = now() - t0
    if (d > GQ.max) GQ.max = d
    GQ.sum += b
    used = 0
    if (wait.length && !busy) next()
    return n
  },
  get length() {
    let n = 0
    for (const l of lanes) n += l.q.length
    return n
  },
  // before the first picture nobody calls `step`: work through the lanes between the other steps of the start
  pump() {
    if (GQ.on) return
    GQ.step(6, 3e6)
    setTimeout(GQ.pump, 4)
  }
}
// ---- turns for long work: `await pause()` inside a loop. While the game runs all loops together get GQ.slice milliseconds a frame; before that they run on.
const wait = [],
  ch = new MessageChannel()
let busy = false,
  used = 0,
  t1 = 0
const next = () => {
  if (busy || !wait.length) return
  busy = true
  ch.port2.postMessage(0)
}
ch.port1.onmessage = () => {
  busy = false
  if (t1) {
    used += now() - t1
    t1 = 0
  }
  if (!wait.length || (GQ.on && used > GQ.slice && document.visibilityState === 'visible')) return
  t1 = now()
  wait.shift()()
  busy = true
  ch.port2.postMessage(0)
} // the second message comes after the piece of work and measures it
export const pause = () =>
  new Promise((r) => {
    wait.push(r)
    next()
  })
export const slice = (ms = 4) => {
  let t = now()
  return () =>
    now() - t > ms
      ? pause().then(() => {
          t = now()
        })
      : null
}
document.addEventListener('visibilitychange', next)
