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
  el.innerHTML = `<div id="stick" class="stick"><i></i></div><div id="stickR" class="stick"><i></i></div>
  <div class="tb main">
    <button data-k="KeyB" class="rides">Drive</button><button data-k="KeyE" class="use">Use</button>
    <button data-h="Space">Jump</button><button data-h="KeyC" hidden aria-label="Descend"></button>
  </div>
  <button id="open-map" data-k="KeyM" aria-label="Open map"></button>
  <div class="tb side"><button data-x="menu" aria-controls="mobile-menu">Menu</button></div>
  <div class="tb more" id="mobile-menu">
    <select aria-label="Change place"><option value="" disabled selected>Places</option></select>
    <button data-k="KeyB">Vehicles</button><button data-k="KeyF">Drone</button>
    <button data-page="camera">Camera</button><button data-page="world">World</button><button data-k="F1">Graphics</button>
    <button data-full="long">Full screen</button><button data-k="KeyH">Controls</button><button data-k="KeyI">FIN / ENG</button><button data-credits>Credits</button>
    <div class="camera" hidden>
      <button data-page="">‹ Back</button><button data-k="KeyV">View</button><button data-k="KeyY">Copy view link</button>
      <button data-k="NumpadAdd" hidden>Zoom +</button><button data-k="NumpadSubtract" hidden>Zoom −</button>
      <button data-k="KeyZ" hidden>Look down</button><button data-k="KeyX" hidden>Lock course</button>
    </div>
    <div class="world" hidden>
      <button data-page="">‹ Back</button><button data-k="KeyT">+1 hour</button><button data-k="KeyN">Season</button>
      <button data-k="KeyR">Weather</button><button data-k="KeyK">City walk</button><button data-k="KeyJ">Delivery job</button>
    </div>
  </div>
  <div id="hint"><span>Drag to move</span><span>Drag to look</span></div>`
  document.body.append(el)
  const $ = (s) => el.querySelector(s),
    st = $('#stick'),
    nub = st.firstChild,
    more = $('.more'),
    jump = $('[data-h="Space"]'),
    down = $('[data-h="KeyC"]'),
    places = $('select'),
    useB = $('.use'),
    rides = $('.rides'),
    hint = $('#hint'),
    map = document.querySelector('#map'),
    expand = $('[data-x]')
  // Use the full map's named places and arrival points, including districts as they finish loading.
  let sections
  const panel = (name) => {
    more.classList.toggle('sub', !!name)
    for (const page of more.querySelectorAll('div')) page.hidden = page.className !== name
    more.scrollTop = 0
  }
  for (const b of more.querySelectorAll('[data-page]')) b.onclick = () => panel(b.dataset.page)
  const menu = (open) => {
    if (open && sections !== S.map.secs) {
      sections = S.map.secs
      places.length = 1
      for (const { n, L } of sections) {
        const group = document.createElement('optgroup')
        group.label = n
        for (const sight of L) group.append(new Option(sight[0], sight[0]))
        places.append(group)
      }
    }
    input.menu = open
    more.classList.toggle('on', open)
    expand.setAttribute('aria-expanded', String(open))
    if (!open) panel('')
  }
  places.onchange = () => {
    const sight = S.map.M.sights.find(([name]) => name === places.value)
    places.selectedIndex = 0
    menu(false)
    if (sight) S.map.go(sight)
  }
  menu(false)
  const right = $('#stickR'),
    tilt = $('[data-k="KeyZ"]'),
    course = $('[data-k="KeyX"]')
  const zoomIn = $('[data-k="NumpadAdd"]'),
    zoomOut = $('[data-k="NumpadSubtract"]')
  const manual = () => S.mode === 'fly' && S.drone.acro && !S.photo?.on
  let mv = null,
    lk = null,
    radius = 54,
    ox = 0,
    oy = 0,
    lx = 0,
    ly = 0,
    used = 0
  // On hybrid computers, defer switching away from the mouse layout until play begins.
  const on = () => {
    input.touch = true
    if (TOUCH || S.play) document.body.classList.add('touch')
  }
  if (TOUCH) on()
  hint.addEventListener('animationend', () => hint.classList.add('off'), { once: true })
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
      if (!S.play || S.mode === 'skate' || ui(e.target) || document.querySelector('#help.on')) return
      if (more.classList.contains('on')) {
        menu(false)
        return
      }
      e.preventDefault()
      // Read the responsive stick size once per gesture, never on a move.
      radius = st.clientWidth / 2 || 54
      const left = e.clientX < innerWidth * 0.5
      if (left) {
        mv = e.pointerId
        ox = manual() ? e.clientX : Math.max(radius + 8, e.clientX)
        oy = manual() ? e.clientY : Math.min(innerHeight - radius - 8, e.clientY)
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
    const x = (e.clientX - (left ? ox : lx)) / radius,
      y = (e.clientY - (left ? oy : ly)) / radius
    const l = Math.max(1, Math.hypot(x, y)),
      knob = left ? nub : right.firstChild
    knob.style.transform = `translate(${(x / l) * radius * 0.7}px,${(y / l) * radius * 0.7}px)`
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
  addEventListener('resize', () => {
    if (input.touch) free()
  })
  document.addEventListener('visibilitychange', free)
  el.querySelectorAll('[data-k]').forEach((b) =>
    b.addEventListener('click', () => {
      if (['KeyF', 'KeyV', 'KeyM', 'KeyB'].includes(b.dataset.k)) free()
      press(b.dataset.k)
      if (b !== zoomIn && b !== zoomOut && b.dataset.k !== 'KeyT') menu(false)
    })
  )
  expand.onclick = () => {
    free()
    menu(!more.classList.contains('on'))
  }
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-credits], [data-full]')) menu(false)
  })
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
  let state
  setInterval(() => {
    if (!input.touch || !S.play) return
    on()
    const active =
      !input.pad &&
      S.mode !== 'skate' &&
      !S.transport?.open &&
      !map.classList.contains('on') &&
      !document.querySelector('#help.on,dialog[open]')
    el.classList.toggle('on', active)
    if (!active) {
      if (mv !== null || lk !== null) free()
      if (more.classList.contains('on')) menu(false)
      return
    }
    useB.classList.toggle('hot', document.querySelector('#prompt').classList.contains('on'))
    const flying = S.mode === 'fly'
    const fpv = !!manual()
    if (input.twin && !fpv) free()
    const radio = hasRadio(S)
    // Keep press targets and menu scroll position stable while the camera moves.
    const next = [S.mode, fpv, S.pitch < -1.56, S.drone?.course != null, radio, !!S.cab, !!S.roof, driving(S)].join()
    if (state === next) return
    state = next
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
    useB.hidden = flying
    const flight = $('.more [data-k="KeyF"]')
    flight.textContent = flying ? 'Walk' : 'Drone'
    flight.hidden = ['tram', 'boat', 'park', 'lift'].includes(S.mode)
    jump.setAttribute('aria-label', driving(S) ? 'Brake' : flying ? 'Ascend' : 'Jump')
    hint.firstChild.textContent = flying ? 'Drag to fly' : 'Drag to move'
    $('[data-k="KeyV"]').textContent = flying ? (fpv ? 'Camera' : 'FPV') : 'View'
    rides.hidden = !radio && (!['tram', 'boat', 'train'].includes(S.mode) || S.cab)
    rides.dataset.k = radio ? 'KeyQ' : 'KeyB'
    rides.textContent = radio ? 'Radio' : S.mode === 'train' ? (S.roof ? 'Cab' : 'Roof') : 'Drive'
    jump.textContent = driving(S) ? 'Brake' : flying ? '' : 'Jump'
  }, 150)
}
