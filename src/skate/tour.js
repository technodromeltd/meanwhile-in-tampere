import * as T from 'three'
import { makeTrail, point, facing, add } from './trail.js'
import { makeSkater } from './people.js'
import { makeMarks } from './marks.js'
import { makeCafe, shore } from './cafe.js'
import { audioEngine } from './audio.js'
import { visitor, admit, serve, cafeAction } from './visit.js'
import { flyAlong } from './swans.js'
import { winterLight } from './lighting.js'
import { journey, advance, push, BEAT, LENGTH, clamp, split, ease } from './glide.js'
import { rental } from './landing.js'
import { read, write } from '../store.js'
import { button } from '../screen.js'
import { euros, prices } from '../wallet.js'
import { tr } from '../words.js'
import layout from './tour.html?raw'
import './tour.css'

const text = (node, s) => {
  if (node.textContent !== s) node.textContent = s
}
const V = T.Vector3,
  PI = Math.PI
const vec = (angle, distance) => new V(Math.sin(angle) * distance, 0, Math.cos(angle) * distance)

export async function makeTour({ S, W, camera, input, K, sound, toast, lock, letGo, money, night }) {
  const root = new T.Group()
  root.visible = false
  const [avatar, cafe] = await Promise.all([makeSkater(), makeCafe(root)])
  const trail = add(root, new T.Group()),
    depot = shore(root)
  const flags = makeTrail(trail)
  const skater = add(root, new T.Group())
  skater.add(avatar.group)
  const marks = makeMarks(skater, avatar.blades)
  const flock = flyAlong(skater)
  const flicker = winterLight(root, cafe.root, depot.root, S.p, night)
  const contact = add(
    skater,
    new T.Mesh(
      new T.CircleGeometry(0.33, 32),
      new T.MeshBasicMaterial({ color: 0x263345, transparent: true, opacity: 0.21, depthWrite: false })
    )
  )
  contact.rotation.x = -PI / 2
  contact.renderOrder = 5
  const ui = document.createElement('div')
  ui.id = 'tourUI'
  ui.translate = false
  ui.hidden = true
  ui.innerHTML = layout
  document.body.append(ui)
  const $ = (id) => ui.querySelector('#' + id)
  const player = $('polkka'),
    audio = audioEngine(sound, player, cafe.voices, cafe.hearth)
  let r = journey(),
    outward,
    guest = visitor(),
    time = 0,
    shot = 'ice',
    front = false
  let brake = false,
    touchBrake = false,
    hardCut = true,
    held = false,
    controller,
    unpatch
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let atStop = false,
    entering = -Infinity,
    drag,
    swivel = 0,
    tilt = 0
  const door = () => shot === 'door'
  const leaving = () => !$('departure').hidden
  function visit(view) {
    shot = view
    swivel = tilt = 0
    drag = null
    labels()
  }
  const aim = new V(),
    left = $('leftFoot'),
    right = $('rightFoot'),
    marker = $('swing').lastElementChild
  const timing = $('timing'),
    pointers = new Map()
  function label(button, name, key = '') {
    button.setAttribute('aria-label', name)
    button.title = name + key
  }
  function labels() {
    $('backTrip').hidden = !atStop
    $('leaveIce').hidden = atStop
    const skip =
      r.preview || r.arrived
        ? tr('Replay arrival', 'Saavu uudelleen')
        : r.back
          ? tr('Jump near shore', 'Siirry lähelle rantaa')
          : tr('Jump near café', 'Siirry lähelle kahvilaa')
    text($('jump').lastElementChild, skip)
    label($('jump'), skip, ' (J)')
    label($('view'), front ? tr('Face forward', 'Katso eteen') : tr('Look back', 'Katso taakse'), ' (V)')
    label(
      $('leaveIce'),
      atStop
        ? tr('Leave the café…', 'Lähde kahvilasta…')
        : tr('Return skates at Särkänniemi', 'Palauta luistimet Särkänniemeen'),
      ' (Esc)'
    )
    label($('quiet'), sound.off ? tr('Sound on', 'Äänet päälle') : tr('Mute', 'Äänet pois'), ' (X)')
    $('quiet').setAttribute('aria-pressed', !!sound.off)
    label(left, tr('Glide left', 'Liu’u vasemmalle'), ' (A)')
    label(right, tr('Glide right', 'Liu’u oikealle'), ' (D)')
    label($('snowplow'), tr('Hold to brake', 'Pidä pohjassa jarruttaaksesi'), ' (' + tr('Space', 'Välilyönti') + ')')
    text($('snowplow'), tr('Brake', 'Jarruta'))
    text($('destination'), r.back ? 'Särkänniemi' : 'Siilinkarin Kotakahvila')
    const stage = shot === 'stage',
      outside = door(),
      full = guest.sip < Infinity
    const price = euros(prices.kota),
      poor = !guest.paid && money.balance < prices.kota
    $('admit').hidden = $('ticket').hidden = !outside
    $('admit').disabled = poor
    const keyHint = input.pad ? button(input.pad, 'X') + '  ·  ' : input.touch ? '' : 'P  ·  '
    text(
      $('admit'),
      keyHint +
        (guest.paid ? tr('Come back in', 'Tule sisään') : tr('Pay & enter', 'Maksa ja astu sisään') + '  ' + price)
    )
    text(
      $('included'),
      guest.paid
        ? tr('Your ticket is still valid', 'Lippusi on voimassa')
        : tr('Quartet, coffee & munkki', 'Kuoro, kahvi ja munkki')
    )
    text(
      $('balance'),
      tr('Wallet  ', 'Lompakko  ') +
        euros(money.balance) +
        (poor
          ? tr('   ·   Earn more with a delivery in town (J)', '   ·   Tienaa lisää kuljetuksella kaupungissa (J)')
          : '')
    )
    $('order').hidden = stage || outside || full
    text(
      $('order'),
      guest.bite < Infinity
        ? tr('Sip coffee', 'Juo kahvia')
        : guest.ordered
          ? tr('Eat munkki', 'Syö munkki')
          : tr('Coffee & munkki', 'Kahvi ja munkki')
    )
    $('listen').hidden = outside
    text($('listen'), stage ? tr('Back to bench', 'Palaa penkille') : tr('Watch quartet', 'Kuuntele kuoroa'))
    $('seat').hidden = outside || stage
    text($('seat'), shot === 'side' ? tr('Back to table', 'Palaa pöytään') : tr('Change seats', 'Vaihda paikkaa'))
    $('explore').hidden = stage
    $('recording').hidden = $('toggleSong').hidden = $('restartSong').hidden = !stage
    $('music').hidden = !stage
    text($('toggleSong'), player.paused ? tr('Play', 'Soita') : tr('Pause', 'Tauko'))
    text($('restartSong'), tr('From the start', 'Alusta'))
    text($('music'), '♫  ' + ($('musicFile').files[0]?.name || 'Pyykkipojan polkka'))
    text($('recording'), $('musicFile').value ? tr('Back to polkka', 'Palaa polkkaan') : tr('Your audio', 'Oma äänite'))
    label(
      $('recording'),
      $('musicFile').value
        ? tr('Return to the quartet', 'Palaa kuoroon')
        : tr('Play a recording from this device', 'Soita äänite tältä laitteelta')
    )
    text($('explore'), outside ? tr('Walk around', 'Lähde kävelylle') : tr('Step outside', 'Käy ulkona'))
    text($('backTrip'), tr('Leave…', 'Lähde…'))
    text($('leaveQuestion'), tr('Leave the café?', 'Lähdetkö kahvilasta?'))
    text($('stay'), tr('Stay here', 'Jään tänne'))
    text(
      $('confirmSkate'),
      tr('Skate to Särkänniemi', 'Luistele Särkänniemeen') +
        (input.pad ? '  ·  ' + button(input.pad, 'X') : input.touch ? '' : '  ·  K')
    )
    text(
      $('returnNow'),
      tr('Return skates immediately', 'Palauta luistimet heti') +
        (input.pad ? '  ·  ' + button(input.pad, 'R1') : input.touch ? '' : '  ·  F')
    )
    if (r.arrived) text($('meters'), r.preview ? 'Näsijärvi' : tr('1.5 km', '1,5 km') + '   ·   ' + split(r.time))
  }
  window.addEventListener('game-language', labels)
  player.onplay = player.onpause = labels
  $('toggleSong').onclick = () => audio.toggle()
  $('restartSong').onclick = () => audio.replay()

  function show(near) {
    if (near === !!unpatch) return
    root.visible = near
    if (near) unpatch = W.patchIn([...depot.walls, ...cafe.walls], [])
    else {
      unpatch()
      unpatch = null
      audio.update(Infinity)
    }
  }
  function enter(camp) {
    audio.init()
    letGo()
    document.exitPointerLock?.()
    S.mode = 'skate'
    S.speed = S.vy = S.wet = 0
    S.on = true
    S.dry = S.dry1 = S.td = null
    document.body.classList.add('skating')
    ui.hidden = false
    ui.classList.remove('clean')
    if (camp) {
      // Walkers can also visit the fire without taking a timed trip.
      if (!atStop) {
        guest = visitor()
        r = journey(false, true)
        r.s = LENGTH
        r.speed = 0
        r.arrived = true
      }
      hardCut = true
      arrive()
    } else start()
  }
  function start(back = false, preview = false) {
    letGo()
    atStop = false
    if (!back) guest = visitor()
    r = journey(back, preview)
    hardCut = true
    front = false
    shot = 'ice'
    depart(false)
    $('stop').hidden = true
    $('jump').hidden = false
    $('stride').hidden = $('view').hidden = false
    for (const el of [left, right]) el.classList.remove('perfect', 'ready', 'pressed')
    timing.className = ''
    labels()
    document.activeElement?.blur()
  }
  function arrive() {
    release()
    if (S.speed > 0) audio.scrape(1, 0.74, true)
    if (!r.back) {
      atStop = true
      outward = r
      visit('door')
      $('jump').hidden = true
      ui.classList.remove('clean')
      $('stride').hidden = $('view').hidden = true
      $('stop').hidden = false
      depart(false)
      labels()
      return
    }
    leave(true)
    if (r.preview || outward.preview) return toast('Särkänniemi', tr('Skates returned', 'Luistimet palautettu'), 2600)
    const total = r.time + outward.time
    const key = 'tre-skate-best',
      previous = Number(read(key)) || Infinity
    write(key, String(Math.min(previous, total)))
    const best = total < previous ? tr('Personal best', 'Oma ennätys') : tr('Best ', 'Ennätys ') + split(previous)
    const streak = Math.max(outward.best, r.best)
    toast(
      'Näsijärvi  ·  3 km  ·  ' + split(total),
      best + '  ·  ' + streak + tr(' strokes in rhythm', ' potkua rytmissä'),
      6500
    )
  }
  // With the map open the destination already belongs to main.tp. Never
  // request a second teleport or re-lock the pointer over the map.
  function leave(home, walk = false) {
    depart(false)
    letGo()
    skater.visible = false
    ui.hidden = true
    document.body.classList.remove('skating')
    S.mode = 'walk'
    S.speed = S.vy = 0
    S.on = true
    if (!walk) {
      atStop = false
      guest = visitor()
      audio.update(Infinity)
    }
    if (home) {
      S.p.set(rental.x, 95.43, rental.z)
      S.yaw = rental.yaw
      S.pitch = rental.pitch
    }
    if (walk) {
      S.p.copy(point(LENGTH - 2))
      S.yaw = facing(LENGTH) + PI
      S.pitch = -0.1
    }
    if (walk || home) lock()
  }
  $('explore').onclick = () => leave(false, true)
  // Leaving is a distinct action. Finishing the meal, navigating the
  // stage or pressing the same button again never starts a trip.
  function depart(open) {
    $('departure').hidden = !open
    $('stop').inert = $('topBar').inert = open
    if (open) {
      ui.classList.remove('clean')
      $('stay').focus({ preventScroll: true })
    } else document.activeElement?.blur()
  }
  $('leaveIce').onclick = () => (atStop ? depart(true) : leave(true))
  $('backTrip').onclick = () => depart(true)
  $('stay').onclick = () => depart(false)
  $('confirmSkate').onclick = () => {
    if (leaving()) start(true)
  }
  $('returnNow').onclick = () => {
    if (leaving()) leave(true)
  }
  $('admit').onclick = () => {
    if (!door() || leaving() || !atStop) return
    if (!admit(guest, money)) return labels()
    entering = time
    visit('bench')
    audio.play()
  }
  $('view').onclick = () => {
    front = !front
    labels()
    hardCut = true
  }
  $('jump').onclick = () => {
    if (!atStop) start(r.back, true)
  }
  $('quiet').onclick = () => {
    sound.mute()
    labels()
  }
  $('order').onclick = () => {
    if (!guest.paid || door()) return
    serve(guest, time)
    visit('table')
  }
  $('listen').onclick = () => {
    if (!guest.paid || door()) return
    visit(shot === 'stage' ? 'bench' : 'stage')
    if (shot === 'stage') audio.play()
  }
  $('seat').onclick = () => {
    if (guest.paid && !door()) visit(shot === 'side' ? (guest.ordered ? 'table' : 'bench') : 'side')
  }
  ui.onpointerdown = (e) => {
    if (!atStop || leaving() || e.target.closest('button')) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, swivel, tilt }
    ui.setPointerCapture(e.pointerId)
  }
  ui.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return
    swivel = clamp(drag.swivel + (e.clientX - drag.x) * 0.004, -1.55, 1.55)
    tilt = clamp(drag.tilt + (e.clientY - drag.y) * 0.003, -0.65, 0.88)
  }
  ui.onlostpointercapture = () => {
    drag = null
  }
  $('recording').onclick = () => {
    if (!$('musicFile').value) return $('musicFile').click()
    audio.reset()
    $('musicFile').value = ''
    $('music').textContent = ''
    labels()
  }
  $('musicFile').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    $('recording').disabled = true
    try {
      await audio.select(file)
      labels()
    } catch {
      e.target.value = ''
      labels()
      $('music').textContent = tr(
        'Couldn’t play that file. Try MP3 or WAV.',
        'Äänite ei avaudu. Kokeile MP3- tai WAV-tiedostoa.'
      )
    } finally {
      $('recording').disabled = false
    }
  }

  function stride(side) {
    if (brake || touchBrake || !push(r, side)) return
    audio.scrape(r.pushingFoot, r.power)
    if (r.perfect && !reduced.matches) {
      const foot = side < 0 ? left : right
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 + 0.14,
          mote = document.createElement('i')
        foot.append(mote)
        const offset = (d) => 'translate(' + Math.cos(a) * d + 'px,' + Math.sin(a) * d + 'px) rotate(45deg)'
        const burst = mote.animate(
          [
            { transform: offset(22), opacity: 0 },
            { transform: offset(34), opacity: 1, offset: 0.23 },
            { transform: offset(46 + 14 * (i % 2)), opacity: 0 }
          ],
          { duration: 650 + 27 * i, easing: 'ease-out' }
        )
        burst.onfinish = () => mote.remove()
      }
    }
  }
  for (const [el, side] of [
    [left, -1],
    [right, 1]
  ]) {
    el.onpointerdown = (e) => {
      e.preventDefault()
      el.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, side)
      stride(side)
    }
    el.onlostpointercapture = (e) => pointers.delete(e.pointerId)
    el.onclick = (e) => {
      if (e.detail === 0) stride(side)
    }
  }
  $('snowplow').onpointerdown = (e) => {
    e.target.setPointerCapture(e.pointerId)
    touchBrake = true
  }
  $('snowplow').onlostpointercapture = () => {
    touchBrake = false
  }
  ui.oncontextmenu = (e) => e.preventDefault()
  function release() {
    brake = touchBrake = held = false
    controller = null
    pointers.clear()
  }
  function key(code) {
    if (leaving()) {
      if (code === 'Tab' || code === 'ArrowUp' || code === 'ArrowDown') {
        const items = [$('stay'), $('confirmSkate'), $('returnNow')]
        const next = items.indexOf(document.activeElement) + (code === 'ArrowUp' || K.ShiftLeft || K.ShiftRight ? 2 : 1)
        items[next % items.length].focus({ preventScroll: true })
      }
    } else {
      if (code === 'KeyU') return ui.classList.toggle('clean')
      if (code === 'KeyX') return $('quiet').click()
      if (code === 'Enter' && ui.contains(document.activeElement)) return
      if (code === 'Tab' && !ui.classList.contains('clean')) {
        const choices = Array.from(ui.querySelectorAll('button:not(:disabled)')).filter((el) => el.offsetWidth)
        const at = choices.indexOf(document.activeElement)
        choices[(at + (K.ShiftLeft || K.ShiftRight ? choices.length - 1 : 1)) % choices.length]?.focus({
          preventScroll: true
        })
        return
      }
    }
    if (r.arrived) {
      const action = cafeAction(code, shot, guest.sip < Infinity, leaving())
      if (action) $(action).click()
      return
    }
    if (code === 'Escape') return leave(true)
    if (code === 'KeyJ') return $('jump').click()
    if (code === 'KeyV') $('view').click()
    if (code === 'KeyA' || code === 'ArrowLeft') stride(-1)
    if (code === 'KeyD' || code === 'ArrowRight') stride(1)
  }
  function pad(p, hit) {
    controller = p
    if (leaving()) {
      if (hit('b') || hit('a')) key('Escape')
      else if (hit('x')) key('KeyK')
      else if (hit('r1')) key('KeyF')
      return
    }
    if (hit('b')) return key('Escape')
    if (r.arrived) {
      if (hit('a')) key('KeyE')
      if (hit('x')) key(door() ? 'KeyP' : 'KeyV')
      if (hit('l1')) key('KeyC')
      if (hit('y')) key('KeyL')
      return
    }
    if (hit('l1') || hit('left')) stride(-1)
    if (hit('r1') || hit('right')) stride(1)
    if (hit('y')) $('view').click()
  }
  function controls() {
    const pad = input.pad && controller,
      b = pad?.b
    const stop = !!(K.Space || pad?.l2 > 0.2 || touchBrake)
    if (stop && !brake && r.speed > 1) audio.scrape(-1, 0.74, true)
    brake = stop
    text(left, pad ? 'L1' : input.touch ? '←' : 'A')
    text(right, pad ? 'R1' : input.touch ? '→' : 'D')
    const l = K.KeyA || K.ArrowLeft || b?.l1 || b?.left
    const d = K.KeyD || K.ArrowRight || b?.r1 || b?.right
    held = !!(r.side < 0 ? l : d)
    for (const side of pointers.values()) if (side === r.side) held = true
  }
  function hud() {
    const gap = r.time - r.last,
      target = -r.side
    const t = r.side ? clamp(gap / BEAT) : 0.5
    const x = 0.5 + r.side * (0.5 - t)
    const perfect = !brake && r.perfect && gap < 0.85 && (r.chain < 4 || r.chain % 8 === 0)
    const early = r.side && !held && t < 0.79 && gap > 0.22
    const cue = brake
      ? tr('Slowing down', 'Jarrutus')
      : !r.side && !r.preview
        ? tr('Hold one side, then the other', 'Pidä pohjassa ja vaihda puolta')
        : early
          ? tr('Keep holding until the switch', 'Pidä pohjassa vaihtoon asti')
          : perfect
            ? tr('Perfect', 'Täydellinen')
            : r.strokes && r.strokes < 4 && !r.chain && gap < BEAT + 0.2
              ? tr('Switch as the light arrives', 'Vaihda, kun valo saapuu')
              : gap > BEAT * 2 && r.speed < 0.4 && r.side
                ? target < 0
                  ? tr('Glide left', 'Liu’u vasemmalle')
                  : tr('Glide right', 'Liu’u oikealle')
                : ''
    text(timing, cue)
    timing.classList.toggle('sweet', perfect && !early)
    const line = $('glideLine')
    line.style.strokeDashoffset = r.side && held && !brake ? 1 - t : 1
    line.style.transform = r.side > 0 ? 'scaleX(-1)' : ''
    $('swing').classList.toggle('flow', !!(r.perfect && !brake && gap < 0.83))

    const remaining = LENGTH - r.s
    text($('meters'), remaining > 100 ? Math.ceil(remaining / 10) * 10 + ' m' : Math.ceil(remaining) + ' m')
    for (const [el, side] of [
      [left, -1],
      [right, 1]
    ]) {
      const down = side === r.side && held && !brake
      el.classList.toggle('pressed', down)
      el.classList.toggle('released', !!early && side === r.side && !brake)
      if (down) el.style.setProperty('--hold', t + 'turn')
      el.classList.toggle('ready', !brake && side === target && Math.abs(gap - BEAT) < 0.2)
      el.classList.toggle('perfect', !brake && r.perfect && r.side === side && gap < 0.96)
    }
    marker.style.left = x * 100 + '%'
    marker.style.top = 10 + 44 * x * (1 - x) + 'px'
    $('cadence').classList.toggle('settled', r.chain >= 4 || (gap > BEAT * 1.6 && r.speed > 1))
    $('snowplow').classList.toggle('pressed', brake)
  }
  const midpoint = point(LENGTH / 2)
  const atCafe = () => S.p.distanceTo(cafe.root.position) < 7.5
  function update(dt) {
    const active = S.mode === 'skate'
    if (active && S.rest) {
      ui.hidden = true
      audio.update(Infinity, true)
      return
    }
    time += dt
    flicker(time)
    ui.hidden = !active
    if (!active) skater.visible = false
    if (active && !r.arrived) {
      controls()
      if (r.strokes || r.preview) advance(r, dt, brake, held)
      if (r.arrived) {
        arrive()
        if (r.back) return
      } else hud()
    }
    const s = r.back ? LENGTH - r.s : r.s,
      dir = r.back ? -1 : 1
    let yaw, pos
    if (active) {
      yaw = facing(s) + (r.back ? PI : 0)
      pos = point(s, dir * r.offset)
      S.p.copy(pos)
      S.yaw = yaw + PI
      S.speed = r.speed
    }
    const distance = S.p.distanceTo(cafe.root.position)
    if (S.p.distanceToSquared(midpoint) < 140 ** 2) flags(time)
    depot.root.visible = S.p.distanceToSquared(depot.root.position) < 360 ** 2
    cafe.root.visible = distance < 480
    cafe.near(distance)
    if (!active && atStop && distance > 35) {
      atStop = false
      guest = visitor()
    }
    if (distance < 128) audio.init()
    if (!active) {
      const levels = audio.update(camera.position.distanceTo(cafe.stage))
      if (distance < 150) cafe.update(time, guest, levels)
      return
    }
    const resting = r.arrived
    skater.visible = !resting
    if (!resting) {
      avatar.group.position.copy(pos)
      avatar.group.rotation.y = yaw - Math.atan2(r.lateral, Math.max(4.5, r.speed))
      avatar.update(r.time, dt, r)
      flock(r, dt)
      marks(r, pos.y, dt, brake)
      contact.position.copy(pos)
      contact.position.y += 0.011
    }
    let eye,
      focus,
      fov = 56
    const portrait = camera.aspect < 0.86
    if (resting) {
      const local = (...a) => cafe.root.localToWorld(new V(...a))
      // Enter at standing height down the aisle, then turn and settle onto
      // the sheepskin. The camera and the audio listener share this path.
      const outside = [0.27, 1.56, portrait ? 12 : 7.5]
      const entry = reduced.matches ? 1 : clamp((time - entering) / 2.45)
      if (door()) {
        eye = local(...outside)
        focus = local(0, 3.23, -12.5)
        fov = portrait ? 80 : 49
      } else {
        const seat = shot === 'side',
          stage = shot === 'stage',
          tray = shot === 'table'
        eye = stage
          ? local(-0.36, 1.66, portrait ? -9.14 : -13.41)
          : seat
            ? local(-3.85, 1.41, -12.35)
            : local(1.65, 1.39, -10.45)
        focus = stage ? local(0, 1.56, -17.35) : tray ? local(1.15, 0.93, -12.65) : local(0, 1.62, -17.35)
        fov = stage ? (portrait ? 63 : 48) : tray ? (portrait ? 79 : 68) : portrait ? 76 : 61
        // Keep the fire and stage in the same frame on narrow displays.
        // Lean back a little to see the mug without tilting past the hearth.
        if (portrait && !stage) {
          if (!seat) eye = local(1.84, 1.39, -10.36)
          focus = seat ? local(0.52, 1.53, -17.35) : tray ? local(0.83, 0.93, -12.65) : local(-1.32, 1.42, -17.35)
          const halfWidth = seat ? 0.42 : 0.51
          fov = clamp(2 * T.MathUtils.radToDeg(Math.atan(halfWidth / camera.aspect)), fov, 106)
        }
        if (entry < 1) {
          const aisle = ease(0, 0.89, entry),
            sit = ease(0.58, 1, entry)
          eye.lerp(local(0, 1.65, outside[2] - (outside[2] + 10.45) * aisle), 1 - sit)
          focus.lerp(local(0, 3.23, -12.5), 1 - ease(0, 0.75, entry))
        }
      }
      if (!leaving()) {
        const stick = input.pad && controller?.r
        swivel = clamp(
          swivel + ((K.ArrowLeft ? 1 : 0) - (K.ArrowRight ? 1 : 0) - (stick?.[0] || 0)) * dt * 1.27,
          -1.55,
          1.55
        )
        tilt = clamp(tilt + ((K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0) - (stick?.[1] || 0)) * dt, -0.65, 0.88)
      }
      const ray = focus.clone().sub(eye)
      ray.applyAxisAngle(new V(0, 1, 0), swivel)
      ray.y += ray.length() * tilt
      focus.copy(eye).add(ray)
    } else {
      const look = yaw + (front ? PI : 0)
      // Let the skater move across the frame. The camera follows the trail
      // and only takes up some of the weight shift between the two blades.
      const follow = dir * r.offset * (portrait ? 0.76 : 0.42)
      eye = point(s, follow).add(vec(look, portrait ? -4.85 : -4.29))
      // Start above the café table on the return, settling to blade height.
      eye.y += front ? 1.42 : 1.88 + (r.back ? 1.02 * (1 - ease(0, 7, r.s)) : 0)
      focus = point(s + dir * (front ? -1.32 : 2.14), follow, front ? 0.88 : 0.84)
      fov = 56 + ease(0, 10, r.speed) * 4
    }
    const k = hardCut || (resting && reduced.matches) ? 1 : 1 - Math.exp(-dt * (resting ? 4.7 : 10))
    camera.position.lerp(eye, k)
    aim.lerp(focus, k)
    camera.fov += (fov - camera.fov) * k
    camera.updateProjectionMatrix()
    camera.lookAt(aim)
    hardCut = false
    let inside = 0
    if (resting && !door()) {
      S.p.copy(camera.position)
      S.p.y = pos.y
      inside = ease(4.5, 7.4, -cafe.root.worldToLocal(camera.position.clone()).z)
    }
    const levels = audio.update(camera.position.distanceTo(cafe.stage), false, inside)
    if (distance < 150) cafe.update(time, guest, levels)
  }
  return {
    root,
    show,
    update,
    key,
    pad,
    release,
    enter,
    leave,
    atCafe,
    get indoors() {
      return S.mode === 'skate' && atStop && !door() && (reduced.matches || time - entering > 1.38)
    },
    get trip() {
      return r
    }
  }
}
