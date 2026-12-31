// Graphics tier and input type. Phones and tablets default to the lighter pipeline.
import { drawDistance } from './distance.js'
import { read, readJSON } from './store.js'
import { GRAPHICS, preferences, profile } from './graphics.js'
const Q = new URLSearchParams(location.search),
  mm = (s) => matchMedia(s).matches
const phoneUA =
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) // iPads call themselves Macs
// Never rule touch out because a pen or trackpad also exists: Galaxy phones and iPads with keyboards report both.
export const TOUCH = Q.has('touch') || phoneUA || mm('(pointer:coarse)')
export const SETTINGS = preferences(Q, readJSON(GRAPHICS, null), read('tre-light'))
export const QUAL = profile(SETTINGS, TOUCH, devicePixelRatio)
export const LOW = QUAL.low
export const DISTANCE = drawDistance(LOW, QUAL.range)
