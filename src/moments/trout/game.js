import './trout.css'
import * as T from 'three'
import { U } from '../../shared.js'
import { key as named } from '../../keyname.js'
import { readJSON, write } from '../../store.js'
import { Day, ARC, LEND, ZONE, castTo } from './rules.js'
import { night } from './kit.js'
import { fishModel } from './fish.js'
import { makeBell, makeBoot, makeCamp, makeFloat, makeLine, makeRod } from './gear.js'
import { makeHold } from './hold.js'
import { makeWater } from './water.js'
import { makeNoise } from './sound.js'

// Fishing in the middle of the city. rules.js decides what happens, this file shows it: the eye on the bank, the arms, the rod with its
// line, the fish on the hook; hold.js has the fish in the hands. Places on the water are metres out from the bank (o) and downstream (f).
const V = T.Vector3,
  { min, max, sin, cos, abs, PI, exp, hypot } = Math,
  clamp = (v, a, b) => max(a, min(b, v)),
  ease = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  UP = new V(0, 1, 0),
  X0 = -0.63,
  Z0 = -301.6,
  FLOW = new V(0.35, 0, 1).normalize(), // as in water.js
  OUT = new V(FLOW.z, 0, -FLOW.x),
  YAW = Math.atan2(-OUT.x, -OUT.z),
  EYE = 1.6,
  LOW = 0.62, // the eyes over the water when one kneels in the shallows
  WADE = 1.15, // and how far out that is
  KEY = 'tre-trout' // the longest fish so far

export async function make(ctx) {
  const { S, W, K, scene, camera, renderer, sound, act, ui, tr, finish } = ctx,
    Y = W.water(X0 + 6 * OUT.x, Z0 + 6 * OUT.z),
    G = W.ground(X0, Z0),
    at = (o, f, y = Y) => new V(X0 + OUT.x * o + FLOW.x * f, y, Z0 + OUT.z * o + FLOW.z * f),
    root = new T.Group(),
    water = makeWater(at, Y, FLOW),
    noise = makeNoise(sound),
    rod = makeRod(),
    line = makeLine(),
    float = makeFloat(),
    camp = makeCamp(),
    jokes = { boot: makeBoot(), bell: makeBell() },
    hands = await import('./hands.js')
      .then((m) => m.makeHands())
      .catch((e) => (console.warn('trout: no hands', e.message), null))
  root.name = 'trout'
  // the box and the bucket stand to the right, where one can turn to them
  const campAt = new V(X0 - 0.25 * OUT.x + 0.95 * FLOW.x, 0, Z0 - 0.25 * OUT.z + 0.95 * FLOW.z)
  campAt.y = W.ground(campAt.x, campAt.z) - 0.012
  camp.position.copy(campAt)
  camp.rotation.y = YAW - 0.35
  camp.updateMatrixWorld()
  const bucket = camp.localToWorld(new V(0.52, 0.2, 0.1)),
    fork = camp.localToWorld(new V(-0.52, 0.6, -0.285)),
    butt = camp.localToWorld(new V(-0.2, 0.05, 0.62)),
    lie = fork.clone().sub(butt).normalize()
  root.add(water.group, rod.group, line.mesh, float, camp, jokes.boot, jokes.bell)
  if (hands) root.add(hands.body)
  for (const m of [rod.group, camp]) m.traverse((o) => (o.castShadow = o.isMesh))
  scene.add(root)
  const show = (v) => {
    for (const o of [line.mesh, float]) o.visible = v
    if (hands) hands.body.visible = v
  }
  show(false)
  jokes.boot.visible = jokes.bell.visible = root.visible = false

  let day = null,
    fish = null, // the model on the hook or in the hands
    plate = null,
    quiet = null,
    was = null,
    rest = true, // the rod lies on its stick
    taught = false,
    ring = 0,
    wakeT = 0,
    lineT = 0,
    strikeT = 9,
    nibT = 9,
    shake = 0,
    still = 9, // seconds since the player moved the view
    over = false,
    pace = 1, // slower while a fish hangs in the air
    rolling = null, // the Old Master shows his back
    ghost = null, // the shadow that comes after the lure
    counted = 0,
    record = null, // what was the longest before this day
    best = null,
    hint = '', // one thing at a time, and not for less than a moment
    hintT = 0,
    heavyT = 0,
    bow = 0,
    slant = -0.27 // the rod leans to the middle; out of the way when there is something to see
  const view = { yaw: YAW, pitch: -0.12, low: 0, yawS: YAW },
    el = { v: 0.5, s: 0 }, // how high the rod points, with its speed
    az = { v: 0, s: 0 },
    jolt = { p: { v: 0, s: 0 }, y: { v: 0, s: 0 }, r: { v: 0, s: 0 } }, // what the body feels goes through the camera
    bend = new V(),
    bendV = new V(),
    dir = new V(),
    hand = new V(),
    eye = new V(),
    fwd = new V(),
    right = new V(),
    end = new V(), // where the line ends
    hang = new V(),
    hangV = new V(),
    old = new V(),
    from = new V(),
    face = new V(),
    a = new V(),
    b = new V(),
    c = new V(),
    q = new T.Quaternion()
  const spring = (s, goal, k, d, dt) => {
      s.s += ((goal - s.v) * k - s.s * d) * dt
      s.v += s.s * dt
    },
    // a push of the camera in radians: down, to the side, over
    kick = (p, y = 0, r = 0) => {
      jolt.p.s -= p * 22
      jolt.y.s += y * 22
      jolt.r.s += r * 22
    }
  // a place before the eyes: right, up, forward
  const put = (o, x, y, z) => {
    const pitch = view.pitch * 0.55,
      zz = z * cos(pitch) - y * sin(pitch),
      yy = y * cos(pitch) + z * sin(pitch)
    return o.copy(eye).addScaledVector(right, x).addScaledVector(UP, yy).addScaledVector(fwd, zz)
  }
  const hold = makeHold({
    ...{ W, S, hands, water, noise, camp, campAt, bucket, Y, YAW, OUT, FLOW, root, view, kick },
    frame: { right, fwd, put, eye }
  })

  // ---- what the rules tell
  const near = (r) => clamp(7 / max(3, r), 0.25, 1) // how much of a blow out there reaches the body
  const hear = {
    fly() {
      noise.whip(day.power)
      from.copy(end)
      water.mark.visible = false
    },
    splash(l) {
      const p = at(l.o, l.f)
      water.splash(p.x, p.z, 0.8)
      noise.plop(1)
    },
    rise(r) {
      const p = at(r.o + Math.random() * 0.8 - 0.4, r.f + Math.random() * 0.8 - 0.4)
      water.splash(p.x, p.z, 1.35)
      water.ring(p.x, p.z, 2.3, 3.4, 0.9)
      noise.plop(clamp(9 / hypot(r.o, r.f), 0.3, 0.9))
    },
    roll(m) {
      rolling = { t: 0, o: m.o + 0.5, f: m.f + 0.5 }
      const k = fishModel('old', true)
      root.add(k)
      k.scale.setScalar(1.15)
      noise.splash(0.5)
    },
    follow(b) {
      const l = day.lure,
        a = Math.atan2(l.f, l.o) + (Math.random() < 0.5 ? 0.9 : -0.7)
      ghost = { all: b.come, a, L: b.old ? 1.35 : 0.9, x: 0, z: 0, yaw: 0, off: 0, phase: 0, jab: 0 }
      noise.hush(0.42, 0.5)
    },
    shy() {
      ghost && (ghost.off = 0.001)
      const p = at(day.lure.o, day.lure.f)
      water.ring(p.x, p.z, 1.2, 1.8, 0.7)
      noise.plop(0.3)
      ui.flash(tr('It turned away', 'Se kääntyi pois'), '', 1300)
    },
    twitch(l) {
      const p = at(l.o, l.f)
      water.ring(p.x, p.z, 0.45, 1, 0.8)
      bendV.addScaledVector(UP, 2.4)
      el.s += 2.2
      noise.plop(0.22)
    },
    nibble(l) {
      nibT = 0
      if (ghost) ghost.jab = 1
      const p = at(l.o, l.f)
      water.ring(p.x, p.z, 0.5, 1.1, 0.9)
      noise.nibble()
      kick(0.004)
    },
    bite(l) {
      strikeT = 0
      const p = at(l.o, l.f)
      water.crown(p.x, p.z, 0.7)
      noise.strike()
      noise.hush(1, 0.08)
      kick(0.05, ghost ? 0.02 * Math.sign(ghost.a) : 0)
      bendV.addScaledVector(UP, -7)
      if (day.n < 2) ui.flash(tr('Now', 'Nyt'), 'good', 600)
    },
    early() {
      if (ghost) ghost.off = 0.001
      ui.flash(tr('Too early', 'Liian aikaisin'), 'bad', 1200)
    },
    late() {
      if (ghost) ghost.off = 0.001
      ui.flash(tr('It let go', 'Ehti irrottaa'), 'bad', 1200)
    },
    hook(f) {
      el.s += 7
      noise.splash(0.5)
      noise.strike()
      kick(0.06, 0.02, 0.015)
      rolling = null
      fish = f.joke ? jokes[f.id] : fishModel(f.id, f.wild)
      for (const o of root.children) if (o.bend) o.visible = false
      root.add(fish)
      fish.visible = true
      fish.scale.setScalar(f.joke ? (f.id === 'boot' ? 0.88 : 1) : f.cm / 100)
      fish.head = f.a > 0 ? 0 : PI
      fish.past = null
      fish.air = false
      fish.life?.set(0, 0, 0.1)
      fish.joke = null
    },
    run(f) {
      shake = 0.5
      kick(0.03 * near(f.r), 0.02 * f.side)
      bendV.addScaledVector(UP, -4)
    },
    jerk(f) {
      noise.jerk()
      bendV.addScaledVector(UP, -6 * f.pull)
      kick(0.02 + 0.014 * f.pull, 0.01 * f.side)
    },
    jump(f) {
      const p = at(f.r * cos(f.a), f.r * sin(f.a))
      water.crown(p.x, p.z, 1)
      noise.splash(0.55 + 0.35 * near(f.r))
      noise.hush(0.4, 0.15)
      fish.air = true
    },
    snap() {
      noise.snap()
      bendV.addScaledVector(UP, 11)
      shake = 1
      kick(-0.09, 0.02, 0.03)
      if (fish && !fish.joke) water.crown(fish.position.x, fish.position.z, 0.8)
      const f = day.oldLost && !day.old && heavyT > 0
      drop()
      ui.flash(
        f ? tr('The Old Master took the lure', 'Vanha patruuna vei perhon') : tr('The line broke', 'Siima poikki'),
        'bad',
        1900
      )
    },
    off() {
      bendV.addScaledVector(UP, 5)
      kick(-0.05)
      const p = fish.position
      water.splash(p.x, p.z, 1.2)
      noise.splash(0.4)
      drop()
      ui.flash(
        day.why === 'jump'
          ? tr('It shook the hook out in the air', 'Ravisti koukun irti ilmassa')
          : tr('It got off', 'Kala pääsi irti'),
        'bad',
        1900
      )
    },
    land() {
      ui.keys([])
      noise.hush(0.6, 0.4)
      if (day.fish.id === 'bell' || day.fish.id === 'boot') noise.splash(0.5)
    },
    show() {
      const p = fish.position
      water.ring(p.x, p.z, 1.1, 1.6, 0.6)
      water.spray(p.x, Y + 0.05, p.z, 14, 1.6, 0.5, 0.7)
      noise.lift()
      noise.hush(0.32, 0.25) // the city holds its breath
      kick(0.03)
      enter(day.fish)
      counted = 0
      offer(day.fish)
      if (day.fish.id === 'bell') setTimeout(() => day?.state === 'show' && sound.bell?.(0.1, [2100, 3150]), 900)
    },
    free() {
      plate.classList.remove('on')
      noise.plop(0.6)
      noise.hush(0.3, 0.4)
      if (!day.last.right)
        say(
          tr('Its small fin was whole. A wild trout goes back', 'Rasvaevä oli ehjä. Villi taimen palaa koskeen'),
          2600
        )
    },
    weak: () => hold.weak(),
    strong() {
      noise.slap(0.35)
      kick(0.018, 0.012)
      water.ring(fish.position.x, fish.position.z, 0.8, 1.6, 0.9)
    },
    after() {
      plate.classList.remove('on')
      const { fish: f, keep } = day.last
      if (f.joke) return
      if (keep) return ui.flash(tr('Dinner', 'Illallinen'), 'good')
      noise.hush(0.12, 0.2) // and then it is quiet
      const lines = f.id === 'old' ? OLD : HOME
      setTimeout(
        () => day?.state === 'after' && say(lines[((day.caught.length + S.hour * 7) % lines.length) | 0], 2100),
        950
      )
    },
    ready() {
      if (rest) {
        rest = false
        el.v = 0.2
      }
      noise.hush(1, 0.7)
      drop()
    },
    done: () => (over = true)
  }
  const HOME = [
      tr('Back behind its stone', 'Takaisin oman kiven taakse'),
      tr('Only a ring is left', 'Vain rengas jäi'),
      tr('The river has it back', 'Koski sai omansa'),
      tr('It did not say thank you', 'Ei se mitään kiittänyt')
    ],
    OLD = [tr('He knows your lure now', 'Nyt se tuntee perhosi')]
  function drop() {
    if (fish && !fish.joke) fish.visible = false // what was put aside stays there
    fish = null
    water.shade()
  }
  // a quiet line low in the picture
  let sayT = 0
  function say(text, ms) {
    quiet.textContent = text
    quiet.classList.add('on')
    clearTimeout(sayT)
    sayT = setTimeout(() => quiet?.classList.remove('on'), ms)
  }
  const NAME = {
    trout: tr('Brown trout', 'Taimen'),
    rainbow: tr('Rainbow trout', 'Kirjolohi'),
    perch: tr('Perch', 'Ahven'),
    zander: tr('Pike-perch', 'Kuha'),
    old: tr('The Old Master', 'Vanha patruuna')
  }
  const kilos = (v) => v.toFixed(1).replace('.', tr('.', ','))
  // ---- the plate under a catch: the name, the size that counts up while it is weighed, the two choices
  function offer(f) {
    const title = plate.querySelector('b'),
      text = plate.querySelector('p'),
      [free, keep] = plate.querySelectorAll('button')
    free.hidden = !!f.joke
    keep.hidden = f.id === 'old' // nobody would
    const label = (e, k, s) => {
      e.replaceChildren()
      if (!ctx.input.touch || ctx.input.pad) {
        const d = document.createElement('kbd')
        d.textContent = named(k)
        e.append(d)
      }
      e.append(s)
    }
    label(free, 'E', tr('Let it go', 'Päästä takaisin'))
    label(keep, 'Space', f.joke ? tr('Put it aside', 'Laita sivuun') : tr('Keep it', 'Pidä kala'))
    text.textContent = ''
    size.textContent = ''
    if (f.id === 'boot') {
      title.textContent = tr('Rubber boot, left, size 43', 'Kumisaapas, vasen, koko 43')
      text.textContent = tr('Fought well for its weight.', 'Pani hyvin vastaan kokoisekseen.')
    } else if (f.id === 'bell') {
      title.textContent = tr('Bicycle bell', 'Polkupyörän kello')
      text.textContent = tr('It still rings. The bicycle must be near.', 'Soi vielä. Pyörä on varmaan lähellä.')
    } else {
      title.textContent = NAME[f.id]
      if (f.id === 'old')
        text.textContent = tr('The fishermen have talked about him for years.', 'Siitä on puhuttu rannalla vuosia.')
      else if (f.finned && !taught) {
        taught = true
        text.textContent = tr(
          'The small fin before the tail is whole: a wild trout, let it go. Clipped: you may keep it.',
          'Pieni rasvaevä pyrstön edessä on ehjä: villi taimen, päästä se. Leikattu: saat pitää.'
        )
      }
    }
    setTimeout(() => day?.state === 'show' && plate.classList.add('on'), f.joke ? 1500 : 950)
  }
  let size = null,
    longest = false
  // written down as soon as it is in the hands: who decides quickly must not lose the record
  function enter(f) {
    longest = !f.joke && f.cm > (best.cm || 0) && !!best.cm
    if (f.joke) return
    if (f.cm > (best.cm || 0)) best = { ...best, cm: f.cm, id: f.id }
    if (f.id === 'old') best = { ...best, old: (best.old || 0) + 1 }
    write(KEY, JSON.stringify(best))
  }
  // the numbers run up with the fish and stop with a small sound
  function count(f, t) {
    if (f.joke || counted >= 1) return
    const k = clamp((t - 1) / 0.9, 0, 1),
      v = 1 - (1 - k) ** 3
    if (k <= 0) return
    const cm = Math.round(f.cm * v)
    if (cm !== count.was) noise.tick((count.was = cm) / 75)
    size.textContent = cm + ' cm, ' + kilos(f.kg * v) + ' kg'
    if (k < 1) return
    counted = 1
    noise.thump()
    if (longest) {
      const e = document.createElement('em')
      e.textContent = tr('your longest', 'pisimpäsi')
      size.append(e)
      sound.bell?.(0.06, [660, 990])
    }
    if (f.id === 'old') sound.bell?.(0.08, [440, 660, 880])
  }
  const choose = (keep) => day?.choose(keep && day.fish?.id !== 'old')

  async function begin() {
    was ||= { mode: S.mode, cam: S.cam }
    S.mode = 'moment'
    S.cam = 0
    S.speed = 0
    S.p.set(X0, G, Z0)
    clean()
    root.visible = true
    Object.assign(view, { yaw: YAW, pitch: -0.13, low: 0, yawS: YAW })
    Object.assign(el, { v: 0.5, s: 0 })
    Object.assign(az, { v: 0, s: 0 })
    for (const j of Object.values(jolt)) j.v = j.s = 0
    bend.set(0, 0, 0)
    bendV.set(0, 0, 0)
    over = taught = rest = false
    strikeT = nibT = still = 9
    shake = 0
    pace = 1
    hint = ''
    best = { ...readJSON(KEY, {}) }
    record = best.cm || 0
    const dusk = S.hour > 18 || S.hour < 7,
      dark = U.uNight.value > 0.5
    day = new Day({
      night: dark,
      luck: (dusk ? 1.3 : 1) * (U.uRain.value > 0.2 ? 1.25 : 1),
      old: best.seen ? 0.5 : 1, // on the first day everybody sees him
      on: (n, x) => hear[n]?.(x)
    })
    plate = document.createElement('div')
    plate.className = 'trout-catch'
    size = document.createElement('strong')
    plate.append(document.createElement('b'), size, document.createElement('p'), document.createElement('div'))
    for (const keep of [false, true]) {
      const e = document.createElement('button')
      e.type = 'button'
      e.onclick = () => choose(keep)
      plate.lastChild.append(e)
    }
    quiet = document.createElement('div')
    quiet.className = 'trout-line'
    ui.stage.append(plate, quiet)
    show(true)
    noise.start()
    // fish are painted while the screen is dark, one in each picture
    for (const [id, whole] of [
      ['trout', true],
      ['old', true],
      ['rainbow', false]
    ]) {
      const k = fishModel(id, whole)
      k.visible = false
      root.add(k)
      await new Promise((r) => setTimeout(r, 0))
    }
    pose(1 / 60)
    // shaders are made while the screen is dark, but nobody waits long for them
    await Promise.race([
      renderer.compileAsync?.(root, camera, scene).catch(() => {}),
      new Promise((r) => setTimeout(r, 2500))
    ])
  }
  function clean() {
    hold.clean()
    if (fish) fish.visible = false
    fish = rolling = ghost = null
    for (const o of root.children) if (o.bend) o.visible = false
    jokes.boot.visible = jokes.bell.visible = false
    jokes.boot.joke = jokes.bell.joke = null
    water.still()
  }
  function stop() {
    clean()
    clearTimeout(sayT)
    noise.stop()
    show(false)
    rest = true
    day = null
    lay()
    freeze()
    if (was) {
      S.mode = was.mode
      S.cam = was.cam
      S.yaw = view.yaw
      S.pitch = -0.08
      was = null
      camera.fov = 62
      camera.updateProjectionMatrix()
    }
  }
  // the rod on its forked stick
  function lay() {
    rod.shape(butt, lie, c.set(0, -0.03, 0))
  }

  // ---- one picture
  const input = {}
  function update(real) {
    const f = day.fish
    // at the top of a jump time nearly stands still; the lift is a little slow as well
    const goal =
      day.state === 'fight' && f.mode === 'jump'
        ? f.m > 0.16 && f.m < 0.74
          ? 0.27
          : 0.75
        : day.state === 'show' && day.t < 0.5
          ? 0.7
          : 1
    pace += (goal - pace) * (1 - exp(-(goal < pace ? 16 : 7) * real))
    const dt = real * pace
    input.hold = act.hold
    input.tap = act.tap
    input.lean = act.x
    input.keep = !!K.KeyE || act.hold
    input.aim = clamp(YAW - view.yaw, -ARC, ARC)
    // a controller has only its round button; with a mouse a click decides nothing here
    if (day.state === 'show' && act.tap && ctx.input.pad) choose(true)
    heavyT = f?.id === 'old' ? 1 : max(0, heavyT - dt)
    day.update(dt, input)
    words(real)
    if (over) return result()
    still += real
    strikeT += dt
    nibT += dt
    pose(dt)
    effects(dt)
  }
  function effects(dt) {
    const s = day.state,
      f = day.fish,
      T_ = day.tension
    if (s === 'load') {
      const p = at(...Object.values(castTo(day.power, input.aim)))
      water.mark.visible = true
      water.mark.position.set(p.x, Y + 0.035, p.z)
      water.mark.scale.setScalar(0.8 + hypot(p.x - X0, p.z - Z0) * 0.05)
    }
    const fight = s === 'fight'
    noise.set(
      fight ? day.reeling : s === 'back' ? 1 : 0,
      fight && day.out > 0.5 ? clamp(day.out / 2.6, 0.2, 1) : s === 'drift' && strikeT < 0.7 ? 0.55 : 0,
      fight ? T_ : 0,
      fight ? clamp(f.a * 1.2, -1, 1) : 0,
      dt
    )
    if (fight) {
      const p = fish.position,
        run = f.mode === 'run',
        sulk = f.mode === 'sulk'
      wakeT -= dt * (run ? 2.6 : 1)
      if (wakeT < 0 && f.up <= 0) {
        wakeT = sulk ? 1.1 : 0.5
        water.ring(p.x, p.z, run ? 1.5 : 0.95, 1.6, run ? 0.9 : 0.55)
        if (run || f.r < 5) water.spray(p.x, Y + 0.03, p.z, 5, 1.7, 0.8)
      }
      // where the line cuts the water it throws up a little of it
      if ((lineT -= dt * (run ? 2 : 1)) < 0 && !f.joke && f.up <= 0 && T_ > 0.3) {
        lineT = 0.09
        a.copy(rod.tip).sub(end).setY(0).normalize()
        b.copy(end).addScaledVector(a, 0.35)
        water.ring(b.x, b.z, 0.2 + 0.12 * T_, 0.55, 0.9)
        if (run) water.spray(b.x, Y + 0.02, b.z, 2, 1, 0.25, 0.45)
      }
      if (fish.air && f.up > 0.25 && Math.random() < dt * 260)
        water.spray(
          p.x + (Math.random() - 0.5) * 0.35,
          p.y - 0.03,
          p.z + (Math.random() - 0.5) * 0.35,
          2,
          1.1,
          0.8,
          0.7
        )
      if (fish.air && f.mode !== 'jump') {
        fish.air = false
        water.crown(p.x, p.z, 1.35)
        noise.hush(0.85, 0.1)
        noise.splash(0.7 + 0.3 * near(f.r))
        kick(0.045 * near(f.r), 0, 0.01)
      }
      if (f.up <= 0 && !f.joke) {
        const L = f.cm / 100
        water.shade(
          p.x + cos(fish.head) * L * 0.55,
          p.z - sin(fish.head) * L * 0.55,
          fish.head,
          L * 1.25,
          sulk ? 0.95 : 0.75,
          run ? 1 : sulk ? 0.1 : 0.45,
          fish.bend.y
        )
      } else water.shade()
      if (T_ > 0.8) shake = max(shake, 0.35 * ((T_ - 0.8) / 0.2) + 0.15)
    } else if (ghost) stalk(dt)
    else if (s !== 'after') water.shade()
    if (rolling) porpoise(dt)
    shake = max(0, shake - dt * 1.6)
    water.update(dt)
    night.update(renderer.toneMappingExposure)
    thaw()
  }
  // it comes from behind, looks, tastes, and is gone again. Drawn larger than it is: from the bank one sees little of a flat shadow
  function stalk(dt) {
    const g = ghost,
      l = day.lure,
      hit = day.bite?.hit,
      p = at(l.o, l.f)
    g.phase += dt * (g.off || hit ? 24 : 8)
    g.jab = max(0, g.jab - dt * 2.6)
    if (day.state !== 'drift' && !g.off) g.off = 0.001
    if (g.off) {
      g.off += dt
      g.yaw += dt * 2.4 * ease(1 - g.off)
      g.x += cos(g.yaw) * 3 * dt
      g.z -= sin(g.yaw) * 3 * dt
    } else {
      const k = day.bite ? max(0, day.bite.come) / g.all : 0,
        d = 0.16 + 3 * k ** 0.8 + (k ? 0 : 0.34 * (1 - g.jab)) + 0.1 * sin(g.phase * 0.3),
        w = Math.atan2(OUT.z * cos(g.a) + FLOW.z * sin(g.a), OUT.x * cos(g.a) + FLOW.x * sin(g.a)) + 0.9 * k,
        x = p.x + cos(w) * d,
        z = p.z + sin(w) * d
      if (hit) {
        // it has it and turns away
        g.yaw += dt * 5 * (1 - min(1, strikeT * 2))
        g.x += cos(g.yaw) * 1.5 * dt
        g.z -= sin(g.yaw) * 1.5 * dt
      } else {
        g.x = x
        g.z = z
        g.yaw = Math.atan2(-(p.z - z), p.x - x)
      }
    }
    const seen = ease((g.all - (day.bite?.come ?? 0)) / 0.5) * (1 - ease((g.off - 0.3) / 0.7))
    water.shade(g.x, g.z, g.yaw, g.L, 0.9 * seen, (g.off ? 0.9 : hit ? 0.9 : 0.5) * seen, g.phase)
    if (g.off > 1.05) {
      ghost = null
      water.shade()
      if (day.state === 'drift') noise.hush(0.72, 0.5)
    }
  }
  // the back of something very large behind the big stone
  function porpoise(dt) {
    const r = rolling,
      k = fishModel('old', true),
      t = (r.t += dt) / 1.7
    if (t >= 1 || fish === k) {
      rolling = null
      if (fish !== k) k.visible = false
      return
    }
    const p = at(r.o - 0.3 * t, r.f - 1.5 * t)
    k.visible = true
    k.position.set(p.x, Y - 0.26 + 0.34 * sin(t * PI), p.z)
    k.rotation.set(0.25, Math.atan2(FLOW.z, -FLOW.x), 0.5 * cos(t * PI), 'YZX')
    k.bend.x = 0.16
    k.bend.y += dt * 7
    if (r.n !== Math.floor(t * 5)) {
      r.n = Math.floor(t * 5)
      water.ring(p.x, p.z, 1.4, 2.6, 0.9)
      water.spray(p.x, Y + 0.04, p.z, 5, 1.3, 0.6)
      if (r.n === 3) noise.splash(0.55)
    }
  }
  // ---- words: one thing at a time, and only while it is new or something goes wrong
  function words(dt) {
    const s = day.state,
      left = Math.ceil(day.left),
      n = day.good,
      first = day.n < 2,
      time = left > 60 ? '' : ', ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'),
      head = tr(`${n} of 3 fish`, `${n}/3 kalaa`) + time
    let text = '',
      keys = []
    if (day.oldSeen && !best.seen) {
      best = { ...best, seen: 1 }
      write(KEY, JSON.stringify(best))
    }
    if (s === 'ready') {
      text = day.old
        ? tr('Something very large rolled behind the big stone', 'Ison kiven takana kierähti jotain hyvin suurta')
        : day.rise && first
          ? tr('The ring on the water is a feeding fish', 'Rengas vedessä on syövä kala')
          : ''
      keys = first || day.t > 4 ? [['Space', tr('hold', 'pidä pohjassa')]] : []
      ui.say(head, text)
    } else if (s === 'load') {
      ui.say()
      keys = first ? [['Space', tr('let go when the circle is there', 'päästä, kun ympyrä on kohdalla')]] : []
    } else if (s === 'drift' && !day.bite?.hit) {
      if (first) ui.say(tr('Wait for the hard pull', 'Odota kovaa nykäisyä'))
      else if (day.bite?.shy) ui.say(tr('It only looks. One small twitch', 'Se vain katsoo. Pieni nykäys'))
      else ui.say()
      if (!first && day.bite?.shy) keys = [['Space', tr('tap', 'napauta')]]
    } else if (s === 'drift') {
      ui.say()
      keys = day.n < 2 ? [['Space', tr('strike', 'iske')]] : []
    } else if (s === 'fight') {
      const f = day.fish,
        T_ = day.tension,
        against = -f.side * act.x > 0.4
      const want =
        f.mode === 'jump' || T_ > ZONE[1]
          ? 'give'
          : f.mode === 'run'
            ? 'run'
            : f.mode === 'sulk'
              ? 'wake'
              : T_ < ZONE[0]
                ? 'reel'
                : !against && f.m > 0.3
                  ? f.side > 0
                    ? 'left'
                    : 'right'
                  : 'good'
      hintT += dt
      if (want !== hint && (!hint || hintT > 0.45 || want === 'give')) {
        hint = want
        hintT = 0
      }
      const let_ = tr('let go', 'päästä'),
        [title, key] = {
          give: [
            f.mode === 'jump' ? tr('Give it line', 'Anna siimaa') : tr('Too tight', 'Liian kireällä'),
            ['Space', let_]
          ],
          run: [tr('Let it run', 'Anna mennä'), ['Space', let_]],
          wake: [tr('It sulks at the bottom', 'Jurottaa pohjassa'), ['A D', tr('lean', 'kallista')]],
          reel: [tr('Reel in', 'Kelaa'), ['Space', tr('hold', 'pidä')]],
          left: [tr('It pulls right', 'Vetää oikealle'), ['A', tr('lean left', 'kallista vasemmalle')]],
          right: [tr('It pulls left', 'Vetää vasemmalle'), ['D', tr('lean right', 'kallista oikealle')]],
          good: [
            f.wind < 0.28 ? tr('It is tired', 'Kala väsyi') : tr('Reel in', 'Kelaa'),
            ['Space', tr('hold', 'pidä')]
          ]
        }[hint]
      ui.say(title)
      keys = first || hint === 'wake' || (hint === 'give' && f.mode !== 'jump') ? [key] : []
    } else if (s === 'free') {
      ui.say()
      if (day.t > LEND * 0.6)
        keys =
          day.strength >= 1
            ? [['E', tr('let go', 'päästä irti')]]
            : [['E', tr('hold it against the stream', 'pidä sitä virtaa vasten')]]
    } else ui.say()
    ui.keys(keys)
    if (s === 'fight')
      ui.bar('line', '', day.tension, {
        from: ZONE[0],
        to: ZONE[1],
        tone: day.tension > ZONE[1] ? 'bad' : day.tension < ZONE[0] ? 'warn' : 'good'
      })
    else ui.bar('line')
  }
  function result() {
    over = false
    const r = day.result(),
      lines = [],
      f = r.longest,
      what = {
        trout: ['brown trout', 'taimen'],
        rainbow: ['rainbow trout', 'kirjolohi'],
        perch: ['perch', 'ahven'],
        zander: ['pike-perch', 'kuha'],
        old: ['the Old Master', 'vanha patruuna']
      }
    if (f) {
      const [en, fi] = what[f.id],
        more =
          f.cm > record
            ? record
              ? tr(', your longest so far', ', pisimpäsi tähän asti')
              : ''
            : tr(`. Your record is ${best.cm} cm`, `. Ennätyksesi on ${best.cm} cm`)
      lines.push(tr(`Longest: ${en}, ${f.cm} cm${more}`, `Pisin: ${fi}, ${f.cm} cm${more}`))
    } else
      lines.push(
        r.lost + r.broken
          ? tr('The fish won today', 'Tänään kalat voittivat')
          : tr('No fish today, but a fine river', 'Ei kalaa tänään, mutta komea koski')
      )
    // what the next star would have taken
    const miss = r.missing?.[0]
    if (miss)
      lines.push(
        {
          wrong: tr('Next star: a wild trout goes back into the river', 'Seuraava tähti: villi taimen palaa koskeen'),
          broken: tr(
            'Next star: one broken line fewer. Let go when it runs',
            'Seuraava tähti: yksi siima ehjänä. Päästä, kun se ryntää'
          ),
          quick: tr(
            'Next star: strike at the first hard pull',
            'Seuraava tähti: iske heti ensimmäiseen kovaan nykäisyyn'
          ),
          gentle: tr(
            'Next star: hold the fish until it is strong, then let go',
            'Seuraava tähti: pidä kalaa, kunnes se jaksaa, ja päästä sitten'
          ),
          more: r.lost
            ? tr(
                'Next star: one more fish. Keep the line from going slack',
                'Seuraava tähti: yksi kala lisää. Älä päästä siimaa löysäksi'
              )
            : tr('Next star: one more fish', 'Seuraava tähti: yksi kala lisää'),
          steady: tr('Next star: a steadier line', 'Seuraava tähti: tasaisempi siima'),
          big: tr('Next star: a bigger fish', 'Seuraava tähti: isompi kala')
        }[miss]
      )
    else if (r.wildBack)
      lines.push(
        r.wildBack > 1
          ? tr(`${r.wildBack} wild trout back in the river`, `${r.wildBack} villiä taimenta palasi koskeen`)
          : tr('1 wild trout back in the river', '1 villi taimen palasi koskeen')
      )
    if (r.old === 'met') lines.push(tr('You held the Old Master himself', 'Pitelit itse vanhaa patruunaa'))
    else if (r.old === 'lost')
      lines.push(tr('The Old Master got away. This time', 'Vanha patruuna karkasi. Tällä kertaa'))
    else if (r.old === 'seen')
      lines.push(tr('The Old Master still lies behind the big stone', 'Vanha patruuna makaa yhä ison kiven takana'))
    noise.set(0, 0)
    noise.hush(1)
    finish({ stars: r.stars, lines, score: r.score })
  }

  // ---- arms, rod, line and fish
  const tan = () => Math.tan((camera.fov * PI) / 360)
  // where a point would be in the picture, -1..1
  const seen = (p, o) => {
    o.copy(p).applyMatrix4(camera.matrixWorldInverse)
    const z = max(0.05, -o.z) * tan()
    return o.set(o.x / z / camera.aspect, o.y / z, o.z)
  }
  function pose(dt) {
    const s = day.state,
      t = day.t,
      f = day.fish,
      l = day.lure,
      inHand = s === 'land' || s === 'show' || s === 'free' || s === 'after'
    // the body follows the eyes a little later
    view.yawS += (view.yaw - view.yawS) * (1 - exp(-9 * dt))
    const wade =
      s === 'land' || s === 'show' || s === 'free' || (s === 'after' && !day.last.keep && !day.last.fish.joke)
    view.low += ((wade ? 1 : 0) - view.low) * (1 - exp(-(wade ? 3.6 : 3) * dt))
    const yaw = view.yawS,
      low = view.low
    fwd.set(-sin(yaw), 0, -cos(yaw))
    right.set(cos(yaw), 0, -sin(yaw))
    eye.set(X0 + OUT.x * WADE * low, G + EYE + (Y + LOW - G - EYE) * low, Z0 + OUT.z * WADE * low)
    // while kneeling and turning to the bucket the shoulders come along
    // and the back bends when the hands have to reach the water
    bow += ((s === 'show' ? 0.5 : wade ? 1 : 0) - bow) * (1 - exp(-6 * dt))
    const lean = 0.16 - 0.42 * low * min(bow, 0.53)
    hands?.stand(eye.x - fwd.x * lean, eye.y - EYE - 0.24 * low * bow * bow, eye.z - fwd.z * lean, yaw)
    if (s === 'land' && t > 0.3) rest = true
    line.mesh.visible = float.visible = !rest && s !== 'tie' && !inHand
    if (inHand && fish) {
      if (s === 'land') hold.land(fish, f, t, dt)
      else if (s === 'show') {
        hold.show(fish, f, t, dt)
        count(f, t)
      } else if (s === 'free') hold.free(fish, t, dt, day.strength, input.keep)
      else if (day.last.keep || day.last.fish.joke) hold.keep(fish, day.last.fish, t, dt)
      else hold.off(fish, t, dt)
    }
    if (rest) return lay()
    // where the rod points
    const load = s === 'load' ? ease(day.power * 0.75 + 0.25 * min(1, t * 3)) : 0,
      cast = s === 'fly' ? 1 - ease(t / 0.55) : 0,
      fight = s === 'fight'
    spring(
      el,
      s === 'load'
        ? 0.62 + 1.35 * load
        : s === 'land'
          ? -1.1
          : s === 'fly'
            ? 0.26
            : fight
              ? f.mode === 'jump'
                ? 0.22 // one bows to a fish in the air
                : 0.55 + (f.mode === 'run' ? -0.12 : 0.05)
              : s === 'drift' && strikeT < 0.75
                ? 0.16
                : 0.3,
      s === 'fly' ? 420 : 90,
      s === 'fly' ? 30 : 15,
      min(dt, 0.033)
    )
    spring(az, fight ? day.lean * 0.62 : s === 'land' ? 1.2 : 0, 60, 13, min(dt, 0.033))
    put(
      hand,
      0.21 + 0.08 * load + az.v * 0.16,
      -0.25 + 0.16 * load + 0.03 * sin(S.time * 1.1) * 0.25,
      0.56 - 0.22 * load + 0.07 * cast
    )
    const aimAt = (e, w) =>
      dir
        .copy(fwd)
        .multiplyScalar(cos(e) * cos(w))
        .addScaledVector(right, cos(e) * sin(w) + slant)
        .addScaledVector(UP, sin(e))
        .normalize()
    slant += ((s === 'drift' ? 0.1 : fight ? 0.02 : -0.27) - slant) * (1 - exp(-4 * dt))
    let e = el.v + view.pitch * 0.55 * 0.5,
      w = az.v
    aimAt(e, w)
    if (s !== 'load' && s !== 'fly' && s !== 'land') {
      // the tip stays in the picture, and under the words at its top
      for (let i = 0; i < 14 && seen(b.copy(hand).addScaledVector(dir, 2.5), c).y > 0.6; i++) aimAt((e -= 0.045), w)
      for (let i = 0; i < 12 && abs(seen(b.copy(hand).addScaledVector(dir, 2.5), c).x) > 0.84; i++)
        aimAt(e, (w -= 0.05 * Math.sign(c.x)))
    }
    // where the line ends
    const tip = rod.tip
    if (s === 'drift') {
      end.copy(at(l.o, l.f))
      const dip = nibT < 0.28 ? sin((nibT / 0.28) * PI) * 0.06 : 0,
        gone = day.bite?.hit ? min(1, strikeT * 9) : 0
      end.y = Y + 0.012 + 0.008 * sin(S.time * 3.1) - dip - gone * 0.13
      if (gone && ghost) end.lerp(a.set(ghost.x, end.y, ghost.z), min(1, strikeT * 2))
      hang.copy(end)
      hangV.set(0, 0, 0)
    } else if (s === 'fly') {
      const k = clamp((t - 0.13) / (day.time - 0.13), 0, 1)
      if (k <= 0) from.copy(hangAt(dt, tip))
      b.copy(at(day.to.o, day.to.f))
      end.copy(from).lerp(b, k)
      end.y += (1.1 + 0.06 * hypot(day.to.o, day.to.f)) * 4 * k * (1 - k) * (1 - 0.35 * k)
    } else if (s === 'back') {
      end.copy(at(l.o, l.f, Y + 0.02))
      const d = hypot(l.o, l.f)
      if (d < 5) end.lerp(c.copy(tip).addScaledVector(UP, -0.5), ease((5 - d) / 2.8))
      else if ((wakeT -= dt) < 0) {
        wakeT = 0.13
        water.ring(end.x, end.z, 0.35, 0.8, 0.7)
      }
      hang.copy(end)
      hangV.set(0, 0, 0)
    } else if (fight) swim(dt)
    else if (s === 'land') end.copy(fish.position)
    else end.copy(hangAt(dt, tip))
    // how the line bends it
    c.copy(end).sub(tip)
    const far = c.length()
    c.normalize()
    let pull = 0.05
    if (s === 'drift') pull = 0.07 + (nibT < 0.3 ? 0.3 * sin((nibT / 0.3) * PI) : 0) + (day.bite?.hit ? 0.85 : 0)
    else if (fight) pull = 0.18 + 1.45 * min(1.05, day.tension)
    else if (s === 'back') pull = 0.16
    else if (s === 'load') (c.copy(fwd).addScaledVector(UP, -1).multiplyScalar(1), (pull = 0.1 + 0.55 * load))
    c.multiplyScalar(pull)
    // the tip lags behind a quick hand
    b.copy(hand).addScaledVector(dir, 2.5)
    if (dt > 0 && old.lengthSq())
      c.addScaledVector(
        old
          .sub(b)
          .multiplyScalar(1 / max(dt, 0.008))
          .clampLength(0, 14),
        0.055
      )
    old.copy(b)
    if (fight) c.multiplyScalar(1 + 0.05 * sin(S.time * 31) * day.tension)
    const h = min(dt, 0.033)
    for (let i = 0; i < 2; i++) {
      bendV.addScaledVector(a.copy(c).sub(bend), (210 * h) / 2).multiplyScalar(exp((-13 * h) / 2))
      bend.addScaledVector(bendV, h / 2)
    }
    bend.clampLength(0, 1.75)
    rod.shape(hand, dir, bend)
    if (fight || s === 'back' || (s === 'drift' && day.held > 0.1)) {
      const turn = fight ? (day.reeling ? 11 : 0) : 13
      rod.crank.rotation.x -= turn * dt
      rod.spool.rotation.z += (turn * 2.4 + (fight && day.out > 0.5 ? 26 : 0)) * dt
    }
    rod.group.updateMatrixWorld(true)
    if (hands && s !== 'land') {
      face.copy(right).negate().addScaledVector(UP, 0.12).addScaledVector(dir, -face.dot(dir)).normalize()
      b.copy(dir).applyAxisAngle(a.copy(right), -0.72).addScaledVector(face, -b.dot(face)).normalize()
      hands.right(a.copy(hand).addScaledVector(UP, -0.004), b, face, 0.93, c.copy(right).addScaledVector(UP, -1.1), 0.9)
      // the left hand holds the knob of the crank
      a.set(-0.062, 0.055, 0)
      rod.crank.localToWorld(a)
      face.copy(right).addScaledVector(UP, -0.35).normalize()
      b.copy(dir).multiplyScalar(0.9).addScaledVector(UP, 0.15).addScaledVector(right, 0.25)
      b.addScaledVector(face, -b.dot(face)).normalize()
      hands.left(
        a.addScaledVector(face, 0.012).addScaledVector(b, 0.045),
        b,
        face,
        0.72,
        c.copy(right).multiplyScalar(-0.8).addScaledVector(UP, -1),
        0.9
      )
    }
    // the line itself
    const sag = fight
      ? 1.5 * (1 - min(1, day.tension * 1.5)) ** 2 + 0.01
      : s === 'drift'
        ? day.bite?.hit
          ? 0.05
          : 0.5 + far * 0.03
        : s === 'fly'
          ? 0.25
          : 0.01
    line.shape(
      tip,
      end,
      sag,
      s === 'ready' || s === 'load' ? -99 : Y + 0.012,
      camera.position,
      camera.fov / 60,
      fight ? 0.08 * clamp((day.tension - 0.6) / 0.35, 0, 1) : 0
    )
    float.position.copy(end)
    // still to be seen at twenty metres
    float.scale.setScalar(clamp(camera.position.distanceTo(end) * 0.2, 1, 3))
    float.rotation.set(0.25 * sin(S.time * 2.3), 0, 0.2 * sin(S.time * 1.7))
    if (fight) float.visible = false
  }
  // the float swings below the tip
  function hangAt(dt, tip) {
    a.copy(tip).addScaledVector(UP, -0.62)
    if (hang.distanceTo(a) > 3) hang.copy(a)
    hangV.addScaledVector(b.copy(a).sub(hang), 42 * min(dt, 0.033)).multiplyScalar(exp(-1.9 * dt))
    hang.addScaledVector(hangV, min(dt, 0.033))
    b.copy(hang).sub(tip).setLength(0.62)
    return hang.copy(tip).add(b)
  }
  // on the hook: a shadow when it is deep, its back in the surface when it runs or comes near, all of it in the air when it jumps
  function swim(dt) {
    const f = day.fish,
      L = f.joke ? 0.25 : f.cm / 100,
      p = at(f.r * cos(f.a), f.r * sin(f.a)),
      tired = f.wind < 0.3,
      shows = f.mode === 'run' ? 1 : f.mode === 'sulk' ? 0 : max(ease((7 - f.r) / 3), ease(sin(S.time * 1.3) * 2 - 0.6))
    p.y = Y - (f.joke ? 0.06 : (0.34 - 0.31 * shows) * L) + f.up * (0.72 + L * 1.1)
    // far away it is drawn a little larger than it is, or nobody would see the jump
    const big = f.joke ? 1 : L * (1 + 0.4 * ease((f.r - 3.5) / 5))
    fish.scale.setScalar(big)
    if (fish.past) {
      c.copy(p).sub(fish.past)
      if (c.length() > 0.001 && !f.joke) {
        // it looks where it goes, and mostly away from the line
        const goal = Math.atan2(
          -(FLOW.z * f.side * 1.2 + OUT.z * (day.out > 0.5 ? 1 : -0.35)),
          FLOW.x * f.side * 1.2 + OUT.x * (day.out > 0.5 ? 1 : -0.35)
        )
        let d = goal - fish.head
        d -= Math.round(d / (2 * PI)) * 2 * PI
        fish.head += d * (1 - exp(-7 * dt))
      }
    }
    ;(fish.past ||= new V()).copy(p)
    fish.position.copy(p)
    const jump = f.mode === 'jump',
      k = min(1, f.m / f.len)
    fish.rotation.set(0, 0, 0)
    fish.rotation.order = 'YZX'
    fish.rotation.y = fish.head
    fish.rotation.z = jump ? cos(k * PI) * 1.05 : 0
    fish.rotation.x = jump
      ? 0.15 + sin(f.m * 11) * 0.45 // its flank stays in sight
      : tired
        ? 0.9 * max(0, sin(S.time * 1.7))
        : 0.15 * sin(S.time * 3)
    if (f.joke) fish.rotation.set(0.5 * sin(S.time), S.time * 0.4, 0.9)
    else {
      hold.beat(
        fish,
        f.mode === 'run' ? 0.3 : jump ? 0.2 : f.mode === 'sulk' ? 0.05 : 0.16,
        f.mode === 'run' ? 19 : jump ? 24 : 9,
        dt
      )
      fish.life.set(0, 0.2, jump ? 0.55 : 0.2)
    }
    end.copy(p)
    if (!f.joke) end.add(c.set(0.48 * big, -0.01 * big, 0).applyQuaternion(q.setFromEuler(fish.rotation)))
  }

  // Ice grows along the banks in winter (water.js). Where people fish it is kept open: the map of the banks says that the bank is far.
  // The map belongs to the whole city, so what was there comes back as soon as it is not winter or nobody is near.
  let wait = 1,
    hole = null
  const away = () => hypot(S.p.x - X0, S.p.z - Z0) > 150
  function freeze() {
    if (!hole) return
    clearInterval(hole.watch)
    const { t, places, were } = hole
    hole = null
    for (let i = 0; i < places.length; i++) t.image.data[places[i]] = were[i]
    t.needsUpdate = true
  }
  function thaw() {
    const t = U.tBank.value
    if (hole && (hole.t !== t || !S.snow)) freeze()
    if (!t || hole || !S.snow || away()) return
    const { data, width: w, height: h } = t.image,
      k = U.uBk.value,
      R = 11,
      mid = at(3.5, -1.5),
      found = new Map()
    for (let z = mid.z - R; z < mid.z + R; z += 0.5 / k.w / h)
      for (let x = mid.x - R; x < mid.x + R; x += 0.5 / k.z / w) {
        const i = Math.floor((x - k.x) * k.z * w),
          j = Math.floor((z - k.y) * k.w * h)
        if (i < 0 || j < 0 || i >= w || j >= h || found.has(j * w + i)) continue
        const u = (x - mid.x) * OUT.x + (z - mid.z) * OUT.z,
          v = (x - mid.x) * FLOW.x + (z - mid.z) * FLOW.z,
          open = ease((hypot(u / 7.5, v / 8.5) - 0.55) / 0.45)
        if (open < 1) found.set(j * w + i, data[j * w + i] * open)
      }
    hole = { t, places: [...found.keys()], were: [...found.keys()].map((i) => data[i]) }
    for (const [i, v] of found) data[i] = v
    t.needsUpdate = true
    // a journey by the map leaves no last call of idle, so somebody has to look
    hole.watch = setInterval(() => (away() || !S.snow || U.tBank.value !== hole?.t) && freeze(), 1000)
  }

  return {
    begin,
    update,
    end: stop,
    look(x, y) {
      if (!day) return
      still = 0
      const k = (0.0021 * (camera.fov || 62)) / 62
      view.yaw = clamp(view.yaw - x * k, YAW - ARC - 0.12, YAW + ARC + 0.12)
      view.pitch = clamp(view.pitch - y * k, -0.62, 0.3)
    },
    key(code) {
      if (day?.state !== 'show' || (code !== 'KeyE' && code !== 'Space')) return false
      choose(code === 'Space' || !!day.fish.joke)
      return true
    },
    camera(cam, dt) {
      if (!day) return false
      const s = day.state,
        f = day.fish
      let fov = 60,
        quick = 3.5
      // the eyes help: to the fish, to the hands, to the bucket
      const to = (yaw, pitch, k) => {
        view.yaw += (yaw - view.yaw) * (1 - exp(-k * dt))
        view.pitch += (pitch - view.pitch) * (1 - exp(-k * dt))
      }
      if (s === 'fight') {
        const air = f.mode === 'jump' && !!fish,
          d = max(2.5, hypot(f.r, 1))
        fov = clamp((2 * Math.atan(2.1 / d) * 180) / PI, 36, 58)
        if (air) {
          // big on the screen for the moment that counts
          fov = clamp((2 * Math.atan(0.82 / d) * 180) / PI, 10, 42)
          quick = 7
          to(YAW - f.a, Math.atan2(fish.position.y - 0.12 - eye.y, f.r), 7)
        } else if (still > 0.7) {
          const p = Math.atan2(Y - eye.y, f.r) + (0.24 * fov) / 60
          to(YAW - f.a * 0.94, clamp(p, -0.5, 0), 2.6)
        }
      } else if (s === 'drift') {
        const d = hypot(day.lure.o, day.lure.f)
        fov = 60 - 15 * ease((d - 7) / 13) * ease(day.t / 1.5)
        // the eye goes closer when something comes
        if (day.bite) {
          fov = clamp((2 * Math.atan(1.9 / d) * 180) / PI, 20, 50)
          quick = 1.6
          if (still > 0.5) to(YAW - Math.atan2(day.lure.f, day.lure.o), Math.atan2(Y - eye.y, d) + 0.05, 1.8)
        }
      } else if (s === 'land') {
        to(clamp(view.yaw, YAW - 0.35, YAW + 0.35), -0.74, 5)
        fov = 58
      } else if (s === 'show') {
        to(clamp(view.yaw, YAW - 0.35, YAW + 0.35), day.t < 0.35 ? -0.5 : -0.24, 4)
        fov = 53
      } else if (s === 'free') {
        to(clamp(view.yaw, YAW - 0.35, YAW + 0.35), -0.74, 3)
        fov = 50 - 4 * day.strength
      } else if (s === 'after') {
        const keep = day.last.keep || day.last.fish.joke
        if (day.t > 2.55) to(YAW, -0.13, 4)
        else if (keep) to(YAW - 1.25, -0.72, 4.2)
        else if (day.t > 0.2) to(clamp(view.yaw, YAW - 0.35, YAW + 0.35), day.t < 1.1 ? -0.55 : -0.24, 2.2)
      } else if (s === 'load') fov = 60 - 5 * day.power
      for (const j of Object.values(jolt)) spring(j, 0, 190, 17, min(dt, 0.033))
      const n = shake * 0.006
      cam.position.copy(eye)
      cam.position.y += 0.006 * sin(S.time * 1.1)
      cam.rotation.set(
        view.pitch + jolt.p.v + n * sin(S.time * 41),
        view.yaw + jolt.y.v + n * sin(S.time * 37),
        jolt.r.v,
        'YXZ'
      )
      S.yaw = view.yaw
      S.pitch = view.pitch
      if (abs(cam.fov - fov) > 0.03) {
        cam.fov += (fov - cam.fov) * (1 - exp(-quick * dt))
        cam.updateProjectionMatrix()
      }
    },
    idle(dt, d) {
      root.visible = d < 150
      if (!root.visible) return
      if (ring === 0) {
        ring = 1
        lay()
      }
      night.update(renderer.toneMappingExposure)
      thaw()
      // something feeds out there, for those who pass
      if (d < 60 && (wait -= dt) < 0) {
        wait = 5 + Math.random() * 6
        const p = at(8 + Math.random() * 8, Math.random() * 9 - 5)
        water.splash(p.x, p.z, 1.2)
        water.ring(p.x, p.z, 2, 3.2, 0.8)
      }
      if (d < 60) water.update(dt)
    },
    // for tests
    get day() {
      return day
    },
    view,
    makeNoise,
    get fish() {
      return fish
    }
  }
}
