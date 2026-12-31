import { flightStick } from './drone.js'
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
  el.innerHTML = `<div id="stick" class="stick"><i></i></div><div id="stickR" class="stick"><i></i></div><div class="tb main"><button data-k="KeyB" class="rides">Rides</button><button data-k="KeyE" class="use">Use</button><button data-h="Space">Jump</button></div>
  <div class="tb side"><button data-full="short">Full</button><button data-k="KeyM">Map</button><button data-k="KeyV">View</button><button data-x="more">More</button></div>
  <div class="tb more"><button data-k="KeyZ" hidden>Look down</button><button data-k="KeyX" hidden>Lock course</button><button data-k="NumpadAdd" hidden>Zoom +</button><button data-k="NumpadSubtract" hidden>Zoom −</button><button data-k="KeyT">+1 hour</button><button data-k="KeyN">Season</button><button data-k="KeyR">Weather</button><button data-k="KeyF">Drone</button><button data-k="KeyY">Copy view link</button><button data-k="KeyK">City walk</button><button data-k="KeyJ">Delivery job</button><button data-k="F1">Graphics</button></div>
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
  const right = $('#stickR'),
    tilt = $('[data-k="KeyZ"]'),
    course = $('[data-k="KeyX"]')
  const zoomIn = $('[data-k="NumpadAdd"]'),
    zoomOut = $('[data-k="NumpadSubtract"]')
  const manual = () => S.mode === 'fly' && S.drone.acro && !S.photo?.on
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
  const release = (left) => {
    const stick = left ? st : right
    stick.firstChild.style.transform = ''
    stick.removeAttribute('style')
    if (left) {
      mv = null
      axes(0, 0)
    } else lk = null
    if (input.twin) {
      input.twin[left ? 'l' : 'r'] = [0, 0]
      if (mv === null && lk === null) input.twin = null
    }
  }
  const free = () => {
    release(true)
    release(false)
    K.KeyC = K.Space = false
  }
  const ui = (t) =>
    t instanceof Element && t.closest('button,a,dialog,.tb.more,#map,#rides,#tuner,#help,#fstip,#start:not(.off)')
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse') return
      on()
      if (!S.play || S.mode === 'skate' || ui(e.target)) return
      e.preventDefault()
      const left = e.clientX < innerWidth * 0.5
      if (left) {
        mv = e.pointerId
        ox = manual() ? e.clientX : Math.max(R + 8, e.clientX)
        oy = manual() ? e.clientY : Math.min(innerHeight - R - 8, e.clientY)
        used |= 1
      } else {
        lk = e.pointerId
        lx = e.clientX
        ly = e.clientY
        used |= 2
      }
      if (manual()) input.twin ||= { l: [0, 0], r: [0, 0] }
      if (left || input.twin) {
        const stick = left ? st : right
        stick.style.cssText = `left:${left ? ox : lx}px;top:${left ? oy : ly}px;opacity:1`
        move(e)
      }
      if (used === 3) hint.classList.add('off')
    },
    { capture: true, passive: false }
  )
  const move = (e) => {
    const left = e.pointerId === mv
    if (!left && e.pointerId !== lk) return
    if (!left && !input.twin) {
      look((e.clientX - lx) * 2.1, (e.clientY - ly) * 2.1)
      lx = e.clientX
      ly = e.clientY
      return
    }
    const x = (e.clientX - (left ? ox : lx)) / R,
      y = (e.clientY - (left ? oy : ly)) / R
    const l = Math.max(1, Math.hypot(x, y)),
      knob = left ? nub : right.firstChild
    knob.style.transform = `translate(${(x / l) * R * 0.7}px,${(y / l) * R * 0.7}px)`
    if (input.twin) input.twin[left ? 'l' : 'r'] = flightStick(x, y)
    else axes(x / l, y / l)
  }
  addEventListener('pointermove', move, { capture: true })
  const up = (e) => {
    if (e.pointerId === mv) release(true)
    if (e.pointerId === lk) release(false)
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
  addEventListener('blur', free)
  document.addEventListener('visibilitychange', free)
  el.querySelectorAll('[data-k]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.k === 'KeyF' || (b.dataset.k === 'KeyV' && S.mode === 'fly')) free()
      press(b.dataset.k)
      if (b !== zoomIn && b !== zoomOut && b.dataset.k !== 'KeyT') more.classList.remove('on')
    })
  )
  $('[data-x]').onclick = () => more.classList.toggle('on')
  const down = document.createElement('button')
  down.textContent = 'Down'
  down.hidden = true
  jump.after(down)
  down.addEventListener('pointerdown', () => {
    K.KeyC = true
  })
  for (const n of ['pointerup', 'pointercancel', 'pointerleave'])
    down.addEventListener(n, () => {
      K.KeyC = false
    })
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
    const flying = S.mode === 'fly'
    const fpv = !!manual()
    if (input.twin && (!fpv || input.pad || !el.classList.contains('on'))) free()
    el.classList.toggle('manual', fpv)
    el.classList.toggle('flying', flying)
    down.hidden = !flying || fpv
    jump.hidden = fpv
    tilt.hidden = course.hidden = !flying || fpv
    tilt.textContent = S.pitch < -1.56 ? 'Level' : 'Look down'
    course.textContent = S.drone?.course != null ? 'Unlock course' : 'Lock course'
    zoomIn.hidden = zoomOut.hidden = !flying
    zoomIn.textContent = fpv ? 'Tilt +' : 'Zoom +'
    zoomOut.textContent = fpv ? 'Tilt −' : 'Zoom −'
    useB.dataset.k = flying ? 'KeyF' : 'KeyE'
    useB.textContent = flying ? 'Return' : 'Use'
    $('.more [data-k="KeyF"]').hidden = flying
    $('[data-k="KeyV"]').textContent = flying ? (fpv ? 'Camera' : 'FPV') : 'View'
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
    jump.textContent = driving(S) ? 'Brake' : flying ? 'Up' : 'Jump'
  }, 150)
}
