import { flightStick } from './drone.js'
import { showControls, helpOn, toggleHelp } from './controls.js'
import { input } from './touch.js'
import { driving } from './motion.js'
import { hasRadio } from './radio.js'
import { feel } from './driving.js'
import { button } from './screen.js'
// Game controllers. R2 accelerates, L2 brakes and then reverses, both by how far they are pressed.
// input.pad holds the name of the "use" button while a controller is in use, so prompts can show it.
const $ = (s) => document.querySelector(s),
  DEAD = 0.14
const list = (p) =>
  [
    ['R2', 'accelerate, run'],
    ['L2', 'lower from ledge, brake'],
    ['Left stick', 'move or steer'],
    ['Right stick', 'look'],
    ['A', 'jump or handbrake'],
    ['Y', 'drive, ride, take lift'],
    ['L3', 'vehicles, take controls or radio (press the left stick)'],
    ['X', 'change camera'],
    ['L1', `camera drone (${button(p, 'R2')} up, ${button(p, 'L2')} down)`],
    ['R1', 'handbrake, fast flight'],
    ['Share', 'map and travel'],
    ['D-pad ↑', 'time forward'],
    ['D-pad ←', 'weather'],
    ['D-pad →', 'next season'],
    ['D-pad ↓', 'delivery job'],
    ['B', 'city walk, 10 sights'],
    ['R3', 'photo mode (press the right stick)'],
    ['Options', 'show buttons'],
    ['X', 'drone camera / manual FPV'],
    ['D-pad ↑ ↓', 'zoom or FPV tilt'],
    ['A', 'drone look down / level'],
    ['Y', 'drone course lock']
  ].map(([n, t]) => [button(p, n), t])
const stick = (x = 0, y = 0) => {
  const l = Math.hypot(x, y)
  if (l < DEAD) return [0, 0]
  const k = Math.min(1, (l - DEAD) / (0.95 - DEAD)) / l
  return [x * k, y * k]
}
const trig = (v) => (v < 0.05 ? 0 : Math.min(1, (v - 0.05) / 0.9))
const read = (g, axes) => {
  const v = (i) => {
      const b = g.buttons[i]
      return b ? Math.max(b.value || 0, b.pressed ? (b.value > 0 ? 0 : 1) : 0) : 0
    },
    d = (i) => v(i) > 0.5
  if (g.mapping === 'standard')
    return {
      l: axes(g.axes[0], g.axes[1]),
      r: axes(g.axes[2], g.axes[3]),
      l2: trig(v(6)),
      r2: trig(v(7)),
      b: {
        a: d(0),
        b: d(1),
        x: d(2),
        y: d(3),
        l1: d(4),
        r1: d(5),
        view: d(8),
        menu: d(9),
        l3: d(10),
        r3: d(11),
        up: d(12),
        down: d(13),
        left: d(14),
        right: d(15)
      }
    }
  // unknown make: the usual Android order, where the D-pad is one axis in eight steps
  const h = g.axes[9] ?? 2,
    n = h >= -1.01 && h <= 1.01 && g.axes.length > 9 ? Math.round((h + 1) * 3.5) : -1
  return {
    l: axes(g.axes[0], g.axes[1]),
    r: axes(g.axes[2], g.axes[5] ?? g.axes[3]),
    l2: trig(v(8)),
    r2: trig(v(9)),
    b: {
      a: d(0),
      b: d(1),
      x: d(3),
      y: d(4),
      l1: d(6),
      r1: d(7),
      view: d(10),
      menu: d(11),
      l3: d(13),
      r3: d(14),
      up: n === 0,
      right: n === 2,
      down: n === 4,
      left: n === 6
    }
  }
}
export function initPad({ K, S, M, press, look, toast, sound }) {
  const held = {},
    map = $('#map'),
    play = $('#play')

  let prev = null,
    id = '',
    idle = 0,
    moving = false,
    run = false,
    shake = 0,
    warned = false
  const hold = (c, on) => {
    if (!!held[c] !== on) {
      held[c] = on
      K[c] = on
    }
  }
  const free = () => {
    for (const c in held) hold(c, false)
    if (moving) input.x = input.y = 0
    input.th = 0
    input.acro = null
    moving = run = false
  }
  // all lists of keys follow what the player has in his hands now: these buttons, or the keyboard again
  const names = (on) => {
    const q = list(id)
    showControls(on && q, on ? [5, 6, 10, 17].map((i) => q[i]) : [])
    if (on) play.dataset.pad = button(id, 'A')
    else delete play.dataset.pad
  }
  const show = (g) => {
    id = /054c|dualsense|dualshock|playstation/i.test(g.id) ? '△' : 'Y'
    names(true)
    toast(
      'Controller connected',
      `${button(id, 'R2')} accelerates and ${button(id, 'L2')} brakes. ${button(id, 'Options')} shows all buttons.`
    )
  }
  const gone = () => {
    free()
    prev = null
    input.pad = ''
    S.map?.pad({ l: [0, 0], r: [0, 0], l2: 0, r2: 0 }, () => false, 0, '', press)
    names(false)
    toast('Controller disconnected', 'Keyboard and mouse work as before.')
  }
  for (const n of ['keydown', 'pointerdown'])
    addEventListener(
      n,
      () => {
        if (input.pad) {
          free()
          input.pad = ''
          names(false)
        }
      },
      true
    )
  addEventListener('blur', free)
  const update = (dt) => {
    if (!navigator.getGamepads || (!prev && idle++ % 20)) return
    let g = null
    for (const q of navigator.getGamepads())
      if (
        q &&
        q.connected !== false &&
        q.axes.length > 1 &&
        q.buttons.length > 7 &&
        (!g ||
          (q.mapping === 'standard') > (g.mapping === 'standard') ||
          (q.mapping === g.mapping && q.timestamp > g.timestamp))
      )
        g = q
    if (!g) {
      if (prev) gone()
      return
    }
    const manual =
      S.mode === 'fly' && S.drone.acro && !S.photo?.on && !map.classList.contains('on') && !S.transport?.open
    const p = read(g, manual ? flightStick : stick),
      b = p.b
    if (!prev) {
      show(g)
      prev = b
    } // the press that wakes the controller does nothing else
    const hit = (n) => b[n] && !prev[n],
      any = p.l[0] || p.l[1] || p.r[0] || p.r[1] || p.l2 || p.r2 || Object.values(b).some(Boolean)
    if (any && !input.pad) {
      input.pad = id
      names(true)
    }
    // a page of text over the game or the start page: read it, close it, nothing else
    const credits = $('dialog[open]')
    if (credits || helpOn()) {
      free()
      const page = credits?.querySelector('.body') || $('#help')
      page.scrollTop += ((b.down ? 1 : 0) - (b.up ? 1 : 0) + p.l[1] + p.r[1]) * dt * 900
      if (['a', 'b', 'y', 'menu'].some(hit)) credits ? credits.close() : toggleHelp(false)
      prev = b
      return
    }
    if (!S.play) {
      if ($('#go').style.display === 'flex') {
        if (hit('a')) play.click()
        else if (hit('menu')) toggleHelp(true)
        else S.startPage?.pad((n) => +!!hit(n))
      }
      prev = b
      return
    }
    if (any && !warned && sound.x) {
      warned = true
      if (sound.x.state !== 'running')
        toast('Sound is waiting', 'Browsers need one click or key press before they play sound.')
    }
    if (S.photo?.on) {
      free()
      S.photo.pad(p, hit, look, dt)
      prev = b
      return
    }
    if (S.transport?.open) {
      free()
      if (hit('l3') || hit('b')) press('KeyB')
      else if (hit('a') || hit('y')) press('KeyE')
      else {
        const [x, y] = p.l,
          dx = Math.abs(x) > 0.55,
          dy = Math.abs(y) > 0.55
        if (hit('up') || (dy && y < 0 && !prev.dy)) press('ArrowUp')
        else if (hit('down') || (dy && !prev.dy)) press('ArrowDown')
        else if (hit('left') || (dx && x < 0 && !prev.dx)) press('ArrowLeft')
        else if (hit('right') || (dx && !prev.dx)) press('ArrowRight')
        b.dx = dx
        b.dy = dy
      }
      prev = b
      return
    }
    const on = map.classList.contains('on')
    if (on) {
      free()
      S.map.pad(p, hit, dt, input.pad, press)
      prev = b
      return
    }
    if (S.moments?.asking) {
      free()
      S.moments.pad(hit)
      prev = b
      return
    }
    if (S.mode === 'skate') {
      free()
      if (hit('menu')) press('KeyM')
      else S.skate.pad(p, hit)
      prev = b
      return
    }
    const car = driving(S),
      fly = S.mode === 'fly',
      m = Math.hypot(...p.l)
    if (m || moving) {
      moving = m > 0
      input.x = car ? Math.sign(p.l[0]) * Math.abs(p.l[0]) ** 1.4 : p.l[0]
      input.y = p.l[1]
    }
    input.th = car ? (p.l2 ? -p.l2 : p.r2) : fly ? p.r2 - p.l2 : 0
    input.acro = manual ? p : null
    const tuning = S.radio.open
    if (hit('l3') && hasRadio(S)) press('KeyQ')
    else if (hit('l3')) {
      if ((S.mode === 'walk' && !m) || S.mode === 'tram' || S.mode === 'boat' || S.mode === 'train') press('KeyB')
      else run = !run
    }
    if (!m) run = false
    hold('padLower', S.mode === 'walk' && p.l2 > 0.4)
    hold('ShiftLeft', !car && (fly ? b.r1 : p.r2 > 0.25 || run))
    // A held confirm button must not apply the handbrake when the wheel closes.
    b.selecting = b.a && (tuning || prev.selecting)
    hold('Space', !fly && ((b.a && !b.selecting) || (car && b.r1)))
    hold('padBrake', car && p.l2 > 0) // brake lights
    if (tuning) {
      if (!hit('l3')) {
        for (const [n, c] of [
          ['left', 'Comma'],
          ['right', 'Period'],
          ['up', 'NumpadAdd'],
          ['down', 'NumpadSubtract'],
          ['a', 'Enter'],
          ['b', 'Escape']
        ])
          if (hit(n)) press(c)
      }
      prev = b
      return
    }
    if (!input.acro && (p.r[0] || p.r[1])) {
      const c = (v) => Math.sign(v) * Math.abs(v) ** 1.6
      look((c(p.r[0]) * 2.8 * dt) / 0.0021, (c(p.r[1]) * 1.8 * dt) / 0.0021)
    }
    if (fly) {
      if (hit('a')) press('KeyZ')
      if (hit('y')) press('KeyX')
      if (b.up !== b.down) S.drone.adjustLens((b.up ? 1 : -1) * dt * 7)
    } else {
      if (hit('y')) press('KeyE')
      if (hit('up')) press('KeyT')
      if (hit('down')) press('KeyJ')
    }
    for (const [n, c] of [
      ['x', 'KeyV'],
      ['l1', 'KeyF'],
      ['view', 'KeyM'],
      ['menu', 'KeyH'],
      ['left', 'KeyR'],
      ['right', 'KeyN']
    ])
      if (hit(n)) press(c)
    if (fly && (hit('x') || hit('l1'))) free()
    if (hit('b')) press('KeyK')
    if (hit('r3')) press('KeyP')
    const s = S.shake || 0
    if (s > shake + 0.04 && !car) feel.kick(Math.min(1, s * 2), 0.4, 0.17)
    shake = s
    feel.pump(g, dt, !!input.pad)
    prev = b
  }
  return { update }
}
