// At most three workers for all parts of the outer world; after half a minute without work they go.
import { QUAL } from '../quality.js'
const line = [],
  ws = [],
  done = new Map()
let id = 0,
  idle = 0
const N = QUAL.low ? 1 : Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 4) - 3))
const make = () => {
  const w = new Worker(new URL('./work.js', import.meta.url), { type: 'module' })
  w.n = 0
  w.onmessage = ({ data: { id, r, e } }) => {
    const p = done.get(id)
    done.delete(id)
    w.n--
    if (p) e ? p[1](new Error(e)) : p[0](r)
    feed()
    clearTimeout(idle)
    idle = setTimeout(rest, 30000)
  }
  w.onerror = (e) => {
    console.error('outer worker', e.message)
    for (const [k, p] of done)
      if (p[2] === w) {
        done.delete(k)
        p[1](new Error(e.message || 'worker'))
      }
    w.n = 0
    ws.splice(ws.indexOf(w), 1)
    w.terminate()
    feed()
  }
  ws.push(w)
  return w
}
const rest = () => {
  if (line.length || ws.some((w) => w.n)) return
  for (const w of ws) w.terminate()
  ws.length = 0
}
const feed = () => {
  while (line.length) {
    let w = ws.find((q) => !q.n) || (ws.length < N ? make() : ws.reduce((a, b) => (b.n < a.n ? b : a)))
    if (w.n > 1) return
    const [f, a, res, rej, move] = line.shift()
    w.n++
    done.set(++id, [res, rej, w])
    w.postMessage({ id, f, a }, move)
  }
}
// arguments are copied to the worker (a last argument { move: [buffers] } hands them over instead)
export const work = (f, ...a) =>
  new Promise((res, rej) => {
    const l = a[a.length - 1],
      move = l && l.move ? a.pop().move : []
    line.push([f, a, res, rej, move])
    feed()
  })
