import { translated } from './language.js'
// Optional ?physics overlay. All dimensions below are CSS pixels.
const WHITE = '#f6f7f5',
  GREY = '#b2c2cb',
  AQUA = '#63e3cc',
  AMBER = '#ffbd64',
  RED = '#ff806b'
const names = ['FL', 'FR', 'RL', 'RR']
const surfaces = { stone: 'Stone', road: 'Road', grass: 'Grass', gravel: 'Gravel', ice: 'Ice' }
const turn = Math.PI * 2
const angle = (radians) => {
  const deg = Math.round((radians * 1800) / Math.PI) / 10
  return (deg > 0 ? '+' : '') + deg.toFixed(1) + '°'
}

function surface(w, snow) {
  if (!w.load) return 'Airborne'
  if (w.surface === 'ice') return 'Ice'
  if (w.rail > 0.4) return 'Steel rail'
  if (snow) return 'Snow'
  if (w.wet > 0.68) return 'Puddle'
  const label = surfaces[w.surface] || 'Road'
  return w.wet > 0.2 ? 'Wet ' + label.toLowerCase() : label
}

export function createTelemetry() {
  const hud = document.getElementById('hud'),
    canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!hud || !ctx) return () => {}
  canvas.id = 'physics'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute(
    'aria-label',
    'Tyre forces relative to grip limit. Forward is up, right is right. Wheel loads in kilonewtons.'
  )
  canvas.style.cssText = `display:none;pointer-events:none;position:absolute;left:28px;bottom:108px;
    background:linear-gradient(130deg,#101b23ee,#0c131be3);border-radius:11px;
    box-shadow:inset 0 0 0 1px #ffffff24,0 3px 15px #0002`
  hud.append(canvas)
  const map = document.getElementById('map'),
    rides = document.getElementById('rides')
  const help = document.getElementById('help'),
    toast = document.getElementById('toast')
  const more = document.querySelector('#touch .more')
  let visible = false,
    wait = 0,
    compact,
    width,
    height,
    layout = ''

  function resize(touch) {
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    const key = [innerWidth, innerHeight, touch, ratio].join('/')
    if (key === layout) return
    layout = key
    compact = innerHeight < 540 || innerWidth < 840 || touch
    width = compact ? 264 : 284
    height = compact ? 102 : 208
    // On touch, leave both the mini-map and the thumb controls accessible.
    const short = touch && innerHeight < 408 && innerWidth > innerHeight
    const top = touch ? (innerHeight >= innerWidth ? 186 : short ? 72 : 126) : 18
    const left = touch ? (short ? 126 : 12) : compact ? 16 : 28
    Object.assign(canvas.style, {
      width: short
        ? 'min(264px, 100vw - 420px - env(safe-area-inset-left) - env(safe-area-inset-right))'
        : width + 'px',
      height: 'auto',
      left: 'calc(' + left + 'px + env(safe-area-inset-left))',
      top: compact ? 'calc(' + top + 'px + env(safe-area-inset-top))' : 'auto',
      bottom: compact ? 'auto' : '108px'
    })
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
    ctx.textBaseline = 'middle'
  }

  function text(label, x, y, colour, size, align = 'left', max = 120, mono = false) {
    ctx.font = '600 ' + size + 'px ' + (mono ? 'Menlo,Consolas,monospace' : 'system-ui,sans-serif')
    ctx.fillStyle = colour
    ctx.textAlign = align
    ctx.fillText(translated(label), x, y, max)
  }

  function ring(x, y, radius, fraction, colour, thickness) {
    ctx.beginPath()
    if (fraction === 1) ctx.arc(x, y, radius, 0, turn)
    else ctx.arc(x, y, radius, -turn / 4, turn * (fraction - 0.25))
    ctx.strokeStyle = colour
    ctx.lineWidth = thickness
    ctx.stroke()
  }

  function wheel(w, i, snow) {
    const x = compact ? 36 + i * 64 : 37 + (i % 2) * 137
    const y = compact ? 47 : i < 2 ? 70 : 137,
      r = compact ? 15 : 21
    // Compare the solved vector with the exact load-sensitive limit used
    // during the force step. The next suspension step may already have run.
    const limit = w.load > 0 && w.limit > 0 ? w.limit : 0
    const right = limit ? w.fy / limit : 0,
      forward = limit ? w.fx / limit : 0
    const use = Math.min(1, Math.hypot(right, forward))
    const colour = !w.load ? GREY : use >= 0.96 || w.skid > 0.25 ? RED : use >= 0.75 ? AMBER : AQUA
    ctx.fillStyle = '#ffffff30'
    ctx.fillRect(x - r, y - 0.5, 2 * r, 1)
    ctx.fillRect(x - 0.5, y - r, 1, 2 * r)
    ring(x, y, r, 1, '#ffffff40', 1)
    if (use) ring(x, y, r, use, colour, 2)
    if (w.load > 0) {
      const a = x + right * r,
        b = y - forward * r
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(a, b)
      ctx.lineWidth = 1.8
      ctx.strokeStyle = colour
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(a, b, 3, 0, turn)
      ctx.fillStyle = colour
      ctx.fill()
    }
    const load = (w.load * 0.001).toFixed(1)
    if (compact) {
      text(names[i] + ' ' + load + ' kN', x, 76, WHITE, 11, 'center', 61)
      text(surface(w, snow), x, 90, GREY, 10.5, 'center', 61)
    } else {
      text(names[i], x + 34, y - 17, GREY, 11)
      text(w.load ? Math.round(use * 100) + '%' : '—', x + 89, y - 17, colour, 12, 'right', 45, true)
      text(load + ' kN', x + 34, y + 1, WHITE, 14, 'left', 69, true)
      text(surface(w, snow), x + 34, y + 18, GREY, 12, 'left', 69)
    }
  }

  function draw(S, rig, handbrake) {
    ctx.clearRect(0, 0, width, height)
    const acceleration = (Math.hypot(rig.ax, rig.right) / 9.81).toFixed(2) + ' g'
    const pitch = angle(S.car.p),
      roll = angle(S.car.r)
    if (compact) {
      text(acceleration, 10, 14, WHITE, 12)
      text('Pitch ' + pitch, 78, 14, GREY, 11)
      text('Roll ' + roll, 157, 14, GREY, 11)
    } else {
      text('Tyre forces', 15, 20, WHITE, 15)
      text(acceleration, width - 15, 20, WHITE, 14, 'right', 90, true)
      ctx.fillStyle = '#ffffff26'
      ctx.fillRect(15, 37, width - 30, 1)
      ctx.fillRect(15, 169, width - 30, 1)
      ctx.fillRect(142, 49, 1, 109)
      text('Pitch', 15, 189, GREY, 12)
      text(pitch, 119, 189, WHITE, 14, 'right', 62, true)
      text('Roll', 156, 189, GREY, 12)
      text(roll, width - 15, 189, WHITE, 14, 'right', 62, true)
    }
    const brake = handbrake ? (compact ? 'HB' : 'Handbrake') : 'ABS'
    text(brake, compact ? 241 : 142, compact ? 14 : 20, handbrake || rig.abs ? AMBER : '#84929b', 11, 'center')
    for (let i = 0; i < 4; i++) wheel(S.wheels[i], i, S.snow)
  }

  return (S, dv, dt) => {
    const body = document.body.classList
    const active =
      S.mode === 'drive' &&
      S.wheels?.length === 4 &&
      dv.chassis &&
      !S.photo?.on &&
      !body.contains('clean') &&
      !body.contains('dashcam') &&
      !map.classList.contains('on') &&
      rides.hidden &&
      !help.classList.contains('on') &&
      !more?.classList.contains('on')
    if (active && visible && (wait -= dt) > 1e-6) return
    if (active) resize(body.contains('touch'))
    const show = !!active && !(compact && toast.classList.contains('on'))
    if (show !== visible) {
      visible = show
      canvas.style.display = show ? 'block' : 'none'
    }
    if (!show) return
    wait = 1 / 20
    draw(S, dv.chassis, dv.c.hb)
  }
}
