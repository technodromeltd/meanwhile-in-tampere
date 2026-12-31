// Graphics tier and input type. Phones and tablets get a lighter pipeline; ?q=low|high and ?touch override.
import { drawDistance } from './distance.js'
const Q = new URLSearchParams(location.search),
  q = Q.get('q'),
  mm = (s) => matchMedia(s).matches
const phoneUA =
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) // iPads call themselves Macs
// Never rule touch out because a pen or trackpad also exists: Galaxy phones and iPads with keyboards report both.
export const TOUCH = Q.has('touch') || phoneUA || mm('(pointer:coarse)')
// a computer that is too slow for the full graphics keeps the lighter ones it was given (key L, button on the start page)
export const LITE = 'tre-light'
let lt = null
try {
  lt = localStorage.getItem(LITE)
} catch {}
export const LOW = q ? q === 'low' : TOUCH || lt === '1'
export const DISTANCE = drawDistance(LOW, Q.get('distance'))
// pr: first pixel ratio; it moves between prMin and prMax (at most mpix million pixels) with the time that is left (pace.js); fps: most pictures a second
export const QUAL = LOW
  ? {
      low: true,
      pr: 1.25,
      prMin: 0.7,
      prMax: 2,
      mpix: 1.6,
      fps: 60,
      shadow: 2048,
      ao: false,
      smaa: false,
      cars: 70,
      people: 60,
      near: 1,
      hi: false
    }
  : {
      low: false,
      pr: 1.5,
      prMin: devicePixelRatio > 1.4 ? 1 : 0.75,
      prMax: 2,
      mpix: 5,
      fps: 0,
      shadow: 4096,
      ao: true,
      smaa: true,
      cars: 170,
      people: 170,
      near: 2,
      hi: true
    }
