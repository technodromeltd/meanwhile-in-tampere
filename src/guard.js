// What keeps the game alive when something breaks: a system that throws is left out of that one picture and the others go on, a graphics card
// that was taken away starts the game again at the same place, and what cannot run at all says so in words.
const $ = (s) => document.querySelector(s),
  seen = new Map()
/** names a fault once in the console, then again after 10, 100, 1000 times: it may come back in every picture */
export const fault = (name, e) => {
  const k = name + ': ' + (e?.message || e),
    n = (seen.get(k) || 0) + 1
  if (seen.size < 200 || n > 1) seen.set(k, n)
  if (n === 1 || /^10+$/.test(n)) console.error(`${name}${n > 1 ? ` (${n} times)` : ''}:`, e)
}
export const faults = () => [...seen]
/** o[k] never throws from now on. Only for what is called once a picture and whose answer nobody needs. */
export const guard = (name, o, k = 'update') => {
  const f = o[k]
  o[k] = function (a, b, c, d, e) {
    try {
      return f.call(this, a, b, c, d, e)
    } catch (x) {
      fault(name + '.' + k, x)
    }
  }
}

const sound = (v) => v - v === 0 // a number, and not an endless one
/**
 * A place that is not a number spreads from the player to the eye, the ground and all that looks at them, and never goes away by itself.
 * The answer is called after every picture: it remembers where all was well and calls `back` with that place when it is not.
 */
export const keepPlace = (S, back) => {
  const good = { x: S.p.x, y: S.p.y, z: S.p.z, yaw: S.yaw }
  return () => {
    const { p, car: c } = S
    if (sound(p.x + p.y + p.z + S.yaw + S.pitch) && sound(c.x + c.y + c.z + c.a + c.p + c.r) && sound(+S.v)) {
      good.x = p.x
      good.y = p.y
      good.z = p.z
      good.yaw = S.yaw
      return true
    }
    fault('place', new Error('not a number in ' + S.mode))
    p.set(good.x, good.y, good.z)
    S.yaw = good.yaw
    S.pitch = S.v = S.steer = S.speed = 0
    for (const k of ['a', 'p', 'r']) if (!sound(c[k])) c[k] = k === 'a' ? good.yaw : 0
    if (!sound(c.x + c.y + c.z)) Object.assign(c, { x: good.x, y: good.y, z: good.z })
    back(good)
    return false
  }
}

/** a full page of words over everything, with one button */
export const notice = (title, text, button, press) => {
  let e = $('#halt')
  if (!e) {
    e = document.createElement('div')
    e.id = 'halt'
    e.setAttribute('role', 'alert')
    e.style.cssText =
      'position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:14px;padding:8vw;background:#0a1a25ee;color:#fff'
    document.body.append(e)
  }
  e.replaceChildren()
  const h = document.createElement('h2'),
    p = document.createElement('p')
  h.textContent = title
  p.textContent = text
  p.style.maxWidth = '34em'
  e.append(h, p)
  if (button) {
    const b = document.createElement('button')
    b.textContent = button
    b.onclick = press
    e.append(b)
    b.focus()
  }
  document.exitPointerLock?.()
}

/** makes the renderer; a browser without WebGL 2 gets a word about it instead of a loading bar that never ends */
export const card = (make) => {
  try {
    return make()
  } catch (e) {
    notice(
      'This browser cannot draw the city',
      'The game needs WebGL 2. Switch on graphics (hardware) acceleration in the settings of the browser, or try a new version of Chrome, Edge, Firefox or Safari.',
      'Try again',
      () => location.reload()
    )
    throw e
  }
}

const LOST = 'tre-lost',
  SOON = 90e3
/** may the page start itself again? Not when it did so a moment ago: then the card would be lost again and again */
export const mayRestart = (last, now) => !(last > 0 && now - last < SOON && now >= last)
/** the browser took the graphics card away (driver restarted, computer slept, too little memory): nothing that lay on it comes back, so the game starts again. again(): where one stands */
export const watchCard = (canvas, again) => {
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    let auto = false
    try {
      auto = mayRestart(+sessionStorage.getItem(LOST), Date.now())
      sessionStorage.setItem(LOST, Date.now())
    } catch {}
    // A saved preset that exhausts this GPU must not trap the player in a reload loop.
    document.querySelector('#graphics[open]')?.close()
    const go = () => again(!auto)
    notice(
      'The graphics card was interrupted',
      auto
        ? 'The game loads again. You stay where you are.'
        : 'This happened again. Reload with Low graphics to reduce memory use.',
      auto ? 'Load again' : 'Reload with Low graphics',
      go
    )
    if (auto) setTimeout(go, 1500)
  })
}
