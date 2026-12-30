// The loading screen: a model of the centre is built while the game loads, and turns into the real city at the end, because
// it is seen from where the camera of the start page stands. It is drawn by a worker (model.work.js), so it moves on while
// the page is busy. Without workers or WebGL there the plain background of index.html stays.
import { LOW } from '../quality.js'

const $ = (s) => document.querySelector(s)
const Q = new URLSearchParams(location.search)
let worker = null,
  canvas = null
export const intro = { ended: 0 } // ended: when the model gave way to the city, performance.now()

const remove = () => {
  worker?.terminate()
  canvas?.remove()
  $('#built').textContent = ''
  worker = canvas = null
}
const number = new Intl.NumberFormat('en')
const size = () => {
  const r = Math.min(devicePixelRatio, LOW ? 1 : 1.5)
  return [Math.round(innerWidth * r), Math.round(innerHeight * r)]
}

function start() {
  if (Q.has('auto') || Q.has('physics') || !HTMLCanvasElement.prototype.transferControlToOffscreen) return
  canvas = document.createElement('canvas')
  canvas.id = 'intro'
  try {
    const off = canvas.transferControlToOffscreen()
    worker = new Worker(new URL('./model.work.js', import.meta.url), { type: 'module' })
    worker.onerror = remove
    worker.onmessage = ({ data }) => {
      if (data.fail) return remove()
      if (data.ready) canvas?.classList.add('on')
      if (data.built) {
        const [km, houses, trees] = data.built.map((n) => number.format(n))
        $('#built').textContent = [
          km !== '0' && `${km} km of streets`,
          houses !== '0' && `${houses} houses`,
          trees !== '0' && `${trees} trees`
        ]
          .filter(Boolean)
          .join(', ')
      }
    }
    worker.postMessage(
      {
        canvas: off,
        size: size(),
        base: new URL(import.meta.env.BASE_URL + 'data/', document.baseURI).href,
        still: matchMedia('(prefers-reduced-motion: reduce)').matches
      },
      [off]
    )
    $('#c').after(canvas)
    addEventListener('resize', () => worker?.postMessage({ size: size() }))
  } catch (e) {
    console.warn('no model of the city', e)
    remove()
  }
}
start()

/** How far the game has loaded, 0 to 1. */
export const introProgress = (v) => worker?.postMessage({ progress: v })
/** The city is there: finish the model and fade it away. */
export function introEnd() {
  intro.ended = performance.now()
  if (!worker) return
  worker.postMessage({ end: true })
  canvas.classList.add('off')
  setTimeout(remove, 1900)
}
