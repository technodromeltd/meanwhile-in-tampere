import { driving } from './motion.js'
import { hasRadio } from './radio.js'
import { TOUCH } from './quality.js'
// On-screen controls. Left thumb moves or drives, right thumb looks, buttons do the rest.
// Listens on the whole window with pointer events, and switches itself on at the first real touch,
// so it does not depend on guessing the device correctly.
export const input = { x: 0, y: 0, th: 0, pad: '', touch: TOUCH }
export function initTouch({ K, S, press, look }) {
  const el = document.createElement('div')
  el.id = 'touch'
  el.innerHTML = `<div id="stick"><i></i></div><div class="tb main"><button data-k="KeyB" class="rides">Rides</button><button data-k="KeyE" class="use">Use</button><button data-h="Space">Jump</button></div>
  <div class="tb side"><button data-full="short">Full</button><button data-k="KeyM">Map</button><button data-k="KeyV">View</button><button data-x="more">More</button></div>
  <div class="tb more"><button data-k="KeyT">+1 hour</button><button data-k="KeyN">Season</button><button data-k="KeyR">Weather</button><button data-k="KeyF">Fly</button><button data-k="KeyK">City walk</button><button data-k="KeyJ">Delivery job</button></div>
  <div id="hint"><span>Drag here<br>to move</span><span>Drag here<br>to look</span></div>`
  document.body.append(el)
  const $ = (s) => el.querySelector(s),
    st = $('#stick'),
    nub = st.firstChild,
    more = $('.more'),
    jump = $('[data-h]'),
    useB = $('.use'),
    rides = $('.rides'),
    hint = $('#hint'),
    map = document.querySelector('#map'),
    start = document.querySelector('#start'),
    R = 54
  let mv = null,
    lk = null,
    ox = 0,
    oy = 0,
    lx = 0,
    ly = 0,
    used = 0
  // the touch layout waits until play begins, so the Start button never moves under a finger
  const on = () => {
    input.touch = true
    if (TOUCH || S.play) document.body.classList.add('touch')
  }
  if (TOUCH) on()
  const axes = (x, y) => {
    input.x = x
    input.y = y
    K.KeyW = y < -0.25
    K.KeyS = y > 0.25
    K.KeyA = x < -0.25
    K.KeyD = x > 0.25
    K.ShiftLeft = !driving(S) && Math.hypot(x, y) > 0.93
  }
  const free = () => {
    mv = null
    axes(0, 0)
    nub.style.transform = ''
    st.removeAttribute('style')
  }
  const ui = (t) => t instanceof Element && t.closest('button,a,#map,#rides,#tuner,#help,#fstip,#start:not(.off)')
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse') return
      on()
      if (!S.play || ui(e.target)) return
      e.preventDefault()
      if (e.clientX < innerWidth * 0.5) {
        mv = e.pointerId
        ox = Math.max(R + 8, e.clientX)
        oy = Math.min(innerHeight - R - 8, e.clientY)
        st.style.cssText = `left:${ox}px;top:${oy}px;opacity:1`
        move(e)
        used |= 1
      } else {
        lk = e.pointerId
        lx = e.clientX
        ly = e.clientY
        used |= 2
      }
      if (used === 3) hint.classList.add('off')
    },
    { capture: true, passive: false }
  )
  const move = (e) => {
    if (e.pointerId === mv) {
      let x = (e.clientX - ox) / R,
        y = (e.clientY - oy) / R
      const l = Math.hypot(x, y)
      if (l > 1) {
        x /= l
        y /= l
      }
      nub.style.transform = `translate(${x * R * 0.7}px,${y * R * 0.7}px)`
      axes(x, y)
    } else if (e.pointerId === lk) {
      look((e.clientX - lx) * 2.1, (e.clientY - ly) * 2.1)
      lx = e.clientX
      ly = e.clientY
    }
  }
  addEventListener('pointermove', move, { capture: true })
  const up = (e) => {
    if (e.pointerId === mv) free()
    if (e.pointerId === lk) lk = null
  }
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, up, { capture: true })
  // stop the browser from scrolling, zooming or selecting instead of playing
  for (const n of ['touchstart', 'touchmove'])
    document.addEventListener(
      n,
      (e) => {
        if (S.play && !ui(e.target) && e.cancelable) e.preventDefault()
      },
      { passive: false }
    )
  for (const n of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'])
    document.addEventListener(
      n,
      (e) => {
        if (input.touch) e.preventDefault()
      },
      { passive: false }
    )
  addEventListener('blur', () => {
    free()
    lk = null
    K.Space = false
  })
  document.addEventListener('visibilitychange', () => {
    free()
    lk = null
  })
  el.querySelectorAll('[data-k]').forEach((b) =>
    b.addEventListener('click', () => {
      press(b.dataset.k)
      if (b.parentElement === more && b.dataset.k !== 'KeyT') more.classList.remove('on')
    })
  )
  $('[data-x]').onclick = () => more.classList.toggle('on')
  jump.addEventListener('pointerdown', () => {
    K.Space = true
    if (S.mode === 'walk') press('Space')
  })
  for (const n of ['pointerup', 'pointercancel', 'pointerleave']) jump.addEventListener(n, () => (K.Space = false))
  const x = document.createElement('button')
  x.textContent = 'Close map'
  x.className = 'closemap'
  x.onclick = (e) => {
    e.stopPropagation()
    press('KeyM')
  }
  map.append(x)
  setInterval(() => {
    if (input.touch && S.play) on()
    el.classList.toggle(
      'on',
      input.touch && !input.pad && !!S.play && !S.transport?.open && !map.classList.contains('on')
    )
    useB.classList.toggle('hot', document.querySelector('#prompt').classList.contains('on'))
    const radio = hasRadio(S)
    rides.hidden = !radio && (!['walk', 'tram', 'boat', 'train'].includes(S.mode) || S.cab)
    rides.dataset.k = radio ? 'KeyQ' : 'KeyB'
    rides.textContent = radio
      ? 'Radio'
      : S.mode === 'walk'
        ? 'Rides'
        : S.mode === 'train'
          ? S.roof
            ? 'Cab'
            : 'Roof'
          : 'Drive'
    jump.textContent = driving(S) ? 'Brake' : S.mode === 'fly' ? 'Up' : 'Jump'
  }, 150)
}
