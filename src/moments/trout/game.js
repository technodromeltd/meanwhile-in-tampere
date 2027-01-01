import './trout.css'
import * as T from 'three'
import { U } from '../../shared.js'
import { key as named } from '../../keyname.js'
import { Day, ARC, ZONE, castTo } from './rules.js'
import { night } from './kit.js'
import { fishModel, stiff } from './fish.js'
import { makeBell, makeBoot, makeCamp, makeFloat, makeLine, makeRod } from './gear.js'
import { makeWater } from './water.js'
import { makeNoise } from './sound.js'

// Fishing in the middle of the city. rules.js decides what happens, this file shows it: the eye on the bank, the arms, the rod with its
// line, the fish. Places on the water are metres out from the bank (o) and downstream (f).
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
  EYE = 1.6

export async function make(ctx) {
  const { S, W, scene, camera, renderer, sound, act, ui, tr, finish } = ctx,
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
    kept = [],
    plate = null,
    was = null,
    rest = true, // the rod lies on its stick
    taught = false,
    ring = 0,
    wakeT = 0,
    strikeT = 9,
    nibT = 9,
    shake = 0,
    still = 9, // seconds since the player moved the view
    over = false
  const view = { yaw: YAW, pitch: -0.12, low: 0, yawS: YAW },
    el = { v: 0.5, s: 0 }, // how high the rod points, with its speed
    az = { v: 0, s: 0 },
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
    held = new V(),
    face = new V(),
    a = new V(),
    b = new V(),
    c = new V(),
    q = new T.Quaternion(),
    m = new T.Matrix4()
  const spring = (s, goal, k, d, dt) => {
    s.s += ((goal - s.v) * k - s.s * d) * dt
    s.v += s.s * dt
  }

  // ---- what the rules tell
  const hear = {
    fly() {
      noise.whip()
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
    twitch(l) {
      const p = at(l.o, l.f)
      water.ring(p.x, p.z, 0.45, 1, 0.8)
      bendV.addScaledVector(UP, 2.4)
      el.s += 2.2
    },
    nibble(l) {
      nibT = 0
      const p = at(l.o, l.f)
      water.ring(p.x, p.z, 0.5, 1.1, 0.9)
      noise.nibble()
    },
    bite(l) {
      strikeT = 0
      const p = at(l.o, l.f)
      water.splash(p.x, p.z, 1)
      noise.strike()
      if (day.n < 2) ui.flash(tr('Now', 'Nyt'), 'good', 600)
    },
    early: () => ui.flash(tr('Too early', 'Liian aikaisin'), 'bad', 1200),
    late: () => ui.flash(tr('It let go', 'Ehti irrottaa'), 'bad', 1200),
    hook(f) {
      el.s += 7
      noise.splash(0.5)
      fish = f.joke ? jokes[f.id] : fishModel(f.id, f.wild)
      root.add(fish)
      fish.visible = true
      fish.scale.setScalar(f.joke ? 1 : f.cm / 100)
      fish.head = f.a > 0 ? 0 : PI
      fish.past = null
    },
    run() {
      shake = 0.5
    },
    jump(f) {
      const p = at(f.r * cos(f.a), f.r * sin(f.a))
      water.splash(p.x, p.z, 2)
      noise.splash(0.7)
      fish.air = true
    },
    snap() {
      noise.snap()
      bendV.addScaledVector(UP, 9)
      shake = 1
      drop()
      ui.flash(tr('The line broke', 'Siima poikki'), 'bad')
    },
    off() {
      bendV.addScaledVector(UP, 4)
      const p = fish.position
      water.splash(p.x, p.z, 1.2)
      drop()
      ui.flash(tr('It got off', 'Kala pääsi irti'), 'bad')
    },
    show() {
      const p = fish.position
      water.ring(p.x, p.z, 1.1, 1.6, 0.6)
      water.spray(p.x, Y + 0.1, p.z, 18, 2.6, 0.9)
      noise.splash(1)
      from.copy(p)
      q.copy(fish.quaternion)
      rest = true
      offer(day.fish)
      if (day.fish.id === 'bell') setTimeout(() => day?.state === 'show' && sound.bell?.(0.1, [2100, 3150]), 900)
    },
    after() {
      plate.classList.remove('on')
      const { fish: f, keep, right } = day.last
      from.copy(fish.position)
      if (f.joke) return
      if (!right) ui.flash(tr('That fin was whole. Back it goes', 'Evä oli ehjä. Takaisin koskeen'), 'bad', 2400)
      else if (keep) ui.flash(tr('Dinner', 'Illallinen'), 'good')
      else if (f.wild) ui.flash(tr('Off it goes', 'Sinne se ui'), 'good')
      else ui.flash(tr('Free again', 'Vapaana jälleen'), 'good')
    },
    ready() {
      if (rest) {
        rest = false
        el.v = 0.2
      }
      drop()
    },
    done: () => (over = true)
  }
  function drop() {
    if (fish && !fish.joke) fish.visible = false // what was put aside stays there
    fish = null
  }
  const NAME = {
    trout: tr('Brown trout', 'Taimen'),
    rainbow: tr('Rainbow trout', 'Kirjolohi'),
    perch: tr('Perch', 'Ahven'),
    zander: tr('Pike-perch', 'Kuha')
  }
  const size = (f) => f.cm + ' cm, ' + f.kg.toFixed(1).replace('.', tr('.', ',')) + ' kg'
  // ---- the plate under a catch
  function offer(f) {
    const title = plate.querySelector('b'),
      text = plate.querySelector('p'),
      [free, keep] = plate.querySelectorAll('button')
    free.hidden = !!f.joke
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
    if (f.id === 'boot') {
      title.textContent = tr('Rubber boot, left, size 43', 'Kumisaapas, vasen, koko 43')
      text.textContent = tr('Fought well for its weight.', 'Pani hyvin vastaan kokoisekseen.')
    } else if (f.id === 'bell') {
      title.textContent = tr('Bicycle bell', 'Polkupyörän kello')
      text.textContent = tr('It still rings. The bicycle must be near.', 'Soi vielä. Pyörä on varmaan lähellä.')
    } else {
      title.textContent = NAME[f.id] + ', ' + size(f)
      if (f.finned && !taught) {
        taught = true
        text.textContent = tr(
          'Look at the small fin before the tail. Whole: a wild trout, let it go. Clipped off: you may keep it.',
          'Katso rasvaevää, pientä evää ennen pyrstöä. Ehjä: villi taimen, päästä se. Leikattu: saat pitää kalan.'
        )
      }
    }
    setTimeout(() => day?.state === 'show' && plate.classList.add('on'), 750)
  }
  const choose = (keep) => day?.choose(keep)

  function begin() {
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
    bend.set(0, 0, 0)
    bendV.set(0, 0, 0)
    over = taught = rest = false
    strikeT = nibT = still = 9
    shake = 0
    const dusk = S.hour > 18 || S.hour < 7,
      dark = U.uNight.value > 0.5
    day = new Day({
      night: dark,
      luck: (dusk ? 1.3 : 1) * (U.uRain.value > 0.2 ? 1.25 : 1),
      on: (n, x) => hear[n]?.(x)
    })
    plate = document.createElement('div')
    plate.className = 'trout-catch'
    plate.append(document.createElement('b'), document.createElement('p'), document.createElement('div'))
    for (const keep of [false, true]) {
      const e = document.createElement('button')
      e.type = 'button'
      e.onclick = () => choose(keep)
      plate.lastChild.append(e)
    }
    ui.stage.append(plate)
    show(true)
    noise.start()
    pose(1 / 60)
    // shaders are made while the screen is dark, but nobody waits long for them
    return Promise.race([
      renderer.compileAsync?.(root, camera, scene).catch(() => {}),
      new Promise((r) => setTimeout(r, 2500))
    ])
  }
  function clean() {
    for (const k of kept) {
      root.remove(k)
      k.geometry.dispose()
    }
    kept = []
    if (fish) fish.visible = false
    fish = null
    jokes.boot.visible = jokes.bell.visible = false
    jokes.boot.joke = jokes.bell.joke = null
    water.still()
  }
  function stop() {
    clean()
    noise.stop()
    show(false)
    rest = true
    day = null
    lay()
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
  function update(dt) {
    const s = day.state
    input.hold = act.hold
    input.tap = act.tap
    input.lean = act.x
    input.aim = clamp(YAW - view.yaw, -ARC, ARC)
    if (s === 'show' && act.tap) choose(true)
    day.update(dt, input)
    words()
    if (over) return result()
    still += dt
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
    noise.set(
      s === 'fight' ? day.reeling : s === 'back' ? 1 : 0,
      s === 'fight' && day.out > 0.5 ? clamp(day.out / 2.4, 0.2, 1) : 0,
      s === 'fight' ? clamp((T_ - 0.62) / 0.35, 0, 1) : 0
    )
    if (s === 'fight') {
      wakeT -= dt * (f.mode === 'run' ? 2.4 : 1)
      if (wakeT < 0 && f.up <= 0) {
        wakeT = 0.5
        water.ring(fish.position.x, fish.position.z, f.mode === 'run' ? 1.5 : 0.95, 1.6, f.mode === 'run' ? 0.9 : 0.6)
        if (f.mode === 'run' || f.r < 5) water.spray(fish.position.x, Y + 0.03, fish.position.z, 4, 1.5, 0.8)
      }
      if (fish.air && f.mode !== 'jump') {
        fish.air = false
        water.splash(fish.position.x, fish.position.z, 2.4)
        noise.splash(0.9)
      }
      if (T_ > 0.84) shake = max(shake, 0.25)
    }
    shake = max(0, shake - dt * 1.6)
    water.update(dt)
    night.update(renderer.toneMappingExposure)
    thaw()
  }
  function words() {
    const s = day.state,
      left = Math.ceil(day.left),
      time = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'),
      n = day.good,
      head = time + tr(`, ${n} of 3 fish`, `, ${n}/3 kalaa`)
    let text = '',
      keys = []
    if (s === 'ready' || s === 'load') {
      text = day.rise
        ? tr('A ring on the water: a fish is feeding there', 'Rengas vedessä: siinä syö kala')
        : tr(
            'Fish rest behind the stones and where fast water begins',
            'Kalat lepäävät kivien takana ja virran reunassa'
          )
      keys = [
        [
          'Space',
          s === 'load' ? tr('let go to cast', 'päästä irti ja heitä') : tr('hold to cast', 'pidä pohjassa ja heitä')
        ]
      ]
    } else if (s === 'drift' || s === 'fly') {
      text = tr(
        'A small dip is only a nibble. Strike on the hard pull',
        'Pieni nykäys on maistelua. Iske vasta kovaan vetoon'
      )
      keys = [
        ['Space', tr('tap: twitch or strike', 'napauta: nykäise tai iske')],
        ['Space', tr('hold: reel in', 'pidä: kelaa pois')]
      ]
    } else if (s === 'fight') {
      const f = day.fish,
        T_ = day.tension
      text =
        f.mode === 'jump'
          ? tr('It jumps: give it line', 'Hyppää: anna siimaa')
          : T_ > ZONE[1]
            ? tr('Too tight: let go', 'Liian kireällä: päästä')
            : f.mode === 'run' && act.hold
              ? tr('It runs: give it line', 'Ryntää: anna siimaa')
              : T_ < ZONE[0]
                ? tr('Too loose: reel in', 'Liian löysällä: kelaa')
                : f.side > 0
                  ? tr('It pulls right: lean left', 'Vetää oikealle: kallista vasemmalle')
                  : tr('It pulls left: lean right', 'Vetää vasemmalle: kallista oikealle')
      keys = [
        ['Space', tr('hold to reel, let go to give line', 'pidä: kelaa, päästä: anna siimaa')],
        [f.side > 0 ? 'A' : 'D', tr('lean against it', 'kallista vastaan')]
      ]
    } else if (s === 'tie') text = tr('Tying on a new fly', 'Uusi perho solmuun')
    ui.say(head, text)
    ui.keys(keys)
    if (s === 'fight')
      ui.bar('line', tr('Line', 'Siima'), day.tension, {
        from: ZONE[0],
        to: ZONE[1],
        tone: day.tension > ZONE[1] ? 'bad' : day.tension < ZONE[0] ? 'warn' : 'good'
      })
    else ui.bar('line')
  }
  function result() {
    over = false
    const r = day.result(),
      lines = []
    if (r.longest) {
      const f = r.longest,
        what = {
          trout: ['brown trout', 'taimen'],
          rainbow: ['rainbow trout', 'kirjolohi'],
          perch: ['perch', 'ahven'],
          zander: ['pike-perch', 'kuha']
        }[f.id]
      lines.push(tr(`Longest: ${f.cm} cm ${what[0]}`, `Pisin: ${what[1]}, ${f.cm} cm`))
    } else lines.push(tr('No fish today, but a fine river', 'Ei kalaa tänään, mutta komea koski'))
    if (r.wrong) lines.push(tr(`A wild trout nearly went into the bucket`, `Villi taimen oli joutua ämpäriin`))
    else if (r.wildBack)
      lines.push(
        r.wildBack > 1
          ? tr(`${r.wildBack} wild trout let go`, `${r.wildBack} villiä taimenta päästetty takaisin`)
          : tr('1 wild trout let go', '1 villi taimen päästetty takaisin')
      )
    if (r.broken)
      lines.push(
        r.broken > 1
          ? tr(`${r.broken} lines broken`, `${r.broken} siimaa poikki`)
          : tr('1 line broken', '1 siima poikki')
      )
    else if (r.lost)
      lines.push(
        r.lost > 1 ? tr(`${r.lost} fish got off`, `${r.lost} kalaa irtosi`) : tr('1 fish got off', '1 kala irtosi')
      )
    else if (r.n)
      lines.push(
        r.quick === r.n
          ? tr('Every strike was quick', 'Kaikki vastaiskut nopeita')
          : tr(`${r.quick} of ${r.n} strikes were quick`, `Nopeita vastaiskuja ${r.quick}/${r.n}`)
      )
    noise.set(0, 0, 0)
    finish({ stars: r.stars, lines, score: r.score })
  }

  // ---- arms, rod, line and fish
  function pose(dt) {
    const s = day.state,
      t = day.t,
      f = day.fish,
      l = day.lure
    // the body follows the eyes a little later
    view.yawS += (view.yaw - view.yawS) * (1 - exp(-9 * dt))
    const inHand = s === 'show' || s === 'after'
    view.low +=
      ((s === 'after' && !day.last.keep && !day.last.fish.joke && t < 1.5 ? 0.75 : 0) - view.low) * (1 - exp(-5 * dt))
    const yaw = view.yawS,
      pitch = view.pitch * 0.55
    fwd.set(-sin(yaw), 0, -cos(yaw))
    right.set(cos(yaw), 0, -sin(yaw))
    eye.set(X0, G + EYE - view.low, Z0)
    const put = (o, x, y, z) => {
      // a place before the eyes: right, up, forward
      const zz = z * cos(pitch) - y * sin(pitch),
        yy = y * cos(pitch) + z * sin(pitch)
      return o.copy(eye).addScaledVector(right, x).addScaledVector(UP, yy).addScaledVector(fwd, zz)
    }
    if (hands) {
      // while kneeling and turning to the bucket the shoulders come along
      hands.stand(X0 - fwd.x * 0.16, G - view.low, Z0 - fwd.z * 0.16, yaw)
    }
    line.mesh.visible = float.visible = !rest && s !== 'tie'
    if (rest) {
      lay()
      if (inHand) carry(dt, put)
      return
    }
    // where the rod points
    const load = s === 'load' ? ease(day.power * 0.75 + 0.25 * min(1, t * 3)) : 0,
      cast = s === 'fly' ? 1 - ease(t / 0.55) : 0,
      fight = s === 'fight'
    spring(
      el,
      s === 'load'
        ? 0.62 + 1.35 * load
        : s === 'fly'
          ? 0.26
          : fight
            ? 0.5 + (f.mode === 'run' ? -0.1 : 0.05)
            : s === 'drift' && strikeT < 0.75
              ? 0.2
              : 0.3,
      s === 'fly' ? 420 : 90,
      s === 'fly' ? 30 : 15,
      min(dt, 0.033)
    )
    spring(az, fight ? day.lean * 0.62 : 0, 60, 13, min(dt, 0.033))
    put(
      hand,
      0.21 + 0.08 * load + az.v * 0.16,
      -0.25 + 0.16 * load + 0.03 * sin(S.time * 1.1) * 0.25,
      0.56 - 0.22 * load + 0.07 * cast
    )
    const e = el.v + pitch * 0.5,
      w = az.v
    dir
      .copy(fwd)
      .multiplyScalar(cos(e) * cos(w))
      .addScaledVector(right, cos(e) * sin(w) - 0.27)
      .addScaledVector(UP, sin(e))
      .normalize()
    // where the line ends
    const tip = rod.tip
    if (s === 'drift') {
      end.copy(at(l.o, l.f))
      const dip = nibT < 0.28 ? sin((nibT / 0.28) * PI) * 0.055 : 0,
        gone = day.bite?.hit ? min(1, strikeT * 9) * 0.13 : 0
      end.y = Y + 0.012 + 0.008 * sin(S.time * 3.1) - dip - gone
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
    else end.copy(hangAt(dt, tip))
    // how the line bends it
    c.copy(end).sub(tip)
    const far = c.length()
    c.normalize()
    let pull = 0.05
    if (s === 'drift') pull = (0.07 + (nibT < 0.3 ? 0.2 * sin((nibT / 0.3) * PI) : 0)) * 1 + (day.bite?.hit ? 0.62 : 0)
    else if (fight) pull = 0.15 + 1.2 * min(1.05, day.tension)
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
    if (fight) c.multiplyScalar(1 + 0.035 * sin(S.time * 31) * day.tension)
    const h = min(dt, 0.033)
    for (let i = 0; i < 2; i++) {
      bendV.addScaledVector(a.copy(c).sub(bend), (210 * h) / 2).multiplyScalar(exp((-13 * h) / 2))
      bend.addScaledVector(bendV, h / 2)
    }
    bend.clampLength(0, 1.4)
    rod.shape(hand, dir, bend)
    if (fight || s === 'back' || (s === 'drift' && day.held > 0.1)) {
      const turn = fight ? (day.reeling ? 11 : day.out > 0.5 ? 0 : 0) : 13
      rod.crank.rotation.x -= turn * dt
      rod.spool.rotation.z += (turn * 2.4 + (fight && day.out > 0.5 ? 26 : 0)) * dt
    }
    rod.group.updateMatrixWorld(true)
    if (hands) {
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
      fight && day.tension > 0.8 ? 0.05 : 0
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
  // on the hook: deep and hardly seen far out, its back in the surface close to the bank, all of it in the air when it jumps
  function swim(dt) {
    const f = day.fish,
      L = f.joke ? 0.25 : f.cm / 100,
      p = at(f.r * cos(f.a), f.r * sin(f.a)),
      tired = f.wind < 0.3
    const depth = f.joke
      ? 0.06
      : f.mode === 'run'
        ? 0.05 * L
        : (0.09 + 0.25 * ease((f.r - 7) / 9)) * L * (1 + 0.5 * sin(S.time * 1.9))
    p.y = Y - depth + f.up * (0.6 + L * 1.1)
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
    const rise = f.mode === 'jump' ? cos(min(1, f.m / f.len) * PI) * 0.95 : 0
    fish.rotation.set(0, 0, 0)
    fish.rotation.order = 'YZX'
    fish.rotation.y = fish.head
    fish.rotation.z = rise
    fish.rotation.x = f.mode === 'jump' ? sin(f.m * 9) * 0.8 : tired ? 0.9 : 0.15 * sin(S.time * 3)
    if (f.joke) fish.rotation.set(0.5 * sin(S.time), S.time * 0.4, 0.9)
    beat(f.mode === 'run' || f.mode === 'jump' ? 0.34 : 0.16, f.mode === 'run' ? 19 : f.mode === 'jump' ? 26 : 9, dt)
    end.copy(p)
    if (!f.joke) end.add(c.set(0.47 * L, 0, 0).applyQuaternion(q.setFromEuler(fish.rotation)))
  }
  function beat(strength, speed, dt, curve = 0) {
    if (!fish.bend) return
    fish.bend.x += (strength - fish.bend.x) * (1 - exp(-8 * dt))
    fish.bend.y += speed * dt
    fish.bend.z += (curve - fish.bend.z) * (1 - exp(-6 * dt))
  }
  // in both hands, and then into the river or the bucket
  function carry(dt, put) {
    const s = day.state,
      t = day.t,
      f = s === 'show' ? day.fish : day.last.fish,
      keep = s === 'after' && (day.last.keep || f.joke),
      L = f.id === 'boot' ? 0.3 : f.joke ? 0.1 : f.cm / 100,
      away = f.id === 'bell' ? 0.36 : 0.43 + L * 0.3
    put(held, f.id === 'bell' ? 0.03 : 0.01, f.id === 'boot' ? -0.13 : -0.05, away)
    held.y += 0.004 * sin(S.time * 1.4)
    // the head to the left, the back a little towards the eyes
    a.copy(right).negate()
    b.copy(UP).addScaledVector(fwd, -0.16).normalize()
    const turn = f.joke ? 0 : 0.05 * sin(S.time * 0.8)
    a.applyAxisAngle(UP, turn)
    c.crossVectors(a, b)
    q.setFromRotationMatrix(m.makeBasis(a, b, c))
    if (f.id === 'boot') q.multiply(new T.Quaternion().setFromAxisAngle(UP, PI + 0.5 + 0.3 * sin(S.time * 0.7)))
    if (f.id === 'bell') q.multiply(new T.Quaternion().setFromAxisAngle(a.set(1, 0, 0), -0.55))
    let hold = 1 // 0: the hands are empty
    if (s === 'show') {
      const k = ease(t / 0.75)
      fish.position.copy(from).lerp(held, k)
      fish.position.y += sin(k * PI) * 0.35
      t < 0.12 ? fish.quaternion.slerp(q, 0.3) : fish.quaternion.slerp(q, 1 - exp(-9 * dt))
      // it flips now and then and is quiet in between
      const flip = f.joke ? 0 : max(0, sin(t * 1.55 - 0.6)) ** 6
      beat(0.05 + 0.34 * flip + (t < 0.9 ? 0.3 : 0), 7 + 22 * flip, dt, 0.16 * sin(t * 1.3))
      if (t < 3.5 && Math.random() < dt * (9 - 2.3 * t))
        water.spray(
          held.x + right.x * (Math.random() - 0.5) * L,
          held.y - 0.06,
          held.z + right.z * (Math.random() - 0.5) * L,
          1,
          0.1,
          0.05
        )
      if (f.joke && t > 0.5 && t < 2.2) water.spray(held.x, held.y - 0.05, held.z, 1, 0.1, 0.1)
      fish.up = held.y
    } else if (keep) {
      // over to the camp
      const goal =
          f.id === 'boot'
            ? a.copy(campAt).addScaledVector(OUT, 0.34).addScaledVector(FLOW, -0.12)
            : f.id === 'bell'
              ? camp.localToWorld(a.set(-0.03, 0.2, 0.05))
              : a.copy(bucket).setY(bucket.y + 0.42),
        k = ease(t / 0.95),
        fall = ease((t - 0.95) / 0.3)
      if (f.id === 'boot') goal.y = W.ground(goal.x, goal.z) + 0.002
      fish.position.copy(from).lerp(goal, k)
      fish.position.y += sin(k * PI) * 0.12
      held.copy(fish.position)
      if (f.joke) {
        fish.quaternion.slerp(q.setFromAxisAngle(UP, YAW + 0.8), 1 - exp(-6 * dt))
        fish.joke = f.id
      } else {
        // head first
        b.set(0.05, -1, 0.12).normalize()
        q.setFromUnitVectors(c.set(1, 0, 0), b)
        fish.quaternion.slerp(q, 1 - exp(-7 * dt))
        fish.position.y -= fall * (0.42 - L * 0.5 + 0.14)
        beat(0.1, 9, dt, 0.3 * fall)
        if (fall >= 1 && fish.visible) {
          const copy = stiff(fish)
          copy.scale.copy(fish.scale)
          copy.position.copy(fish.position)
          copy.position.x += (kept.length % 2 ? 0.05 : -0.04) * (kept.length ? 1 : 0.5)
          copy.quaternion.setFromUnitVectors(
            c.set(1, 0, 0),
            b.set(0.1 - 0.16 * kept.length, -1, 0.12 - 0.14 * kept.length).normalize()
          )
          copy.rotateX(1.4 + kept.length * 1.1)
          root.add(copy)
          kept.push(copy)
          fish.visible = false
          noise.thump()
          noise.plop(0.7)
        }
      }
      hold = 1 - ease((t - 0.95) / 0.35)
    } else {
      // down to the water; it waits a moment, then a flick
      const k = ease(t / 0.8)
      put(held, 0.02, -0.3, 0.56)
      b.copy(from).lerp(held, k)
      const drop0 = 0.85
      if (t < drop0) {
        fish.position.copy(b)
        fish.quaternion.slerp(q, 1 - exp(-8 * dt))
        beat(0.12, 12, dt)
        fish.fell = false
        held.copy(b)
      } else {
        const g = t - drop0
        if (!fish.fell) {
          if (!fish.v) fish.v = new V()
          if (fish.v.lengthSq() === 0) fish.v.copy(fwd).multiplyScalar(1.9).setY(0.6)
          fish.v.y -= 9.8 * dt
          fish.position.addScaledVector(fish.v, dt)
          q.setFromUnitVectors(c.set(1, 0, 0), b.copy(fish.v).normalize())
          fish.quaternion.slerp(q, 1 - exp(-6 * dt))
          beat(0.22, 16, dt)
          if (fish.position.y < Y - 0.02) {
            fish.fell = g
            water.splash(fish.position.x, fish.position.z, 2.2)
            noise.splash(0.8)
            fish.v.set(0, 0, 0)
            fish.head = view.yawS + PI / 2 - 0.25
          }
        } else {
          // its back shows, a wake, gone
          const h = g - fish.fell,
            v = 0.3 + 2.4 * ease((h - 0.35) / 0.5)
          fish.position.x += cos(fish.head) * v * dt
          fish.position.z -= sin(fish.head) * v * dt
          fish.position.y = Y + 0.01 * L - 0.3 * ease((h - 0.8) / 0.7)
          fish.quaternion.setFromAxisAngle(UP, fish.head)
          fish.head += 0.5 * dt
          beat(0.3, 10 + 14 * ease((h - 0.2) / 0.3), dt)
          if ((wakeT -= dt) < 0 && h < 1.3) {
            wakeT = 0.16
            water.ring(fish.position.x, fish.position.z, 0.7 + h * 0.5, 1.5, 0.8)
            if (h > 0.25 && h < 0.5) {
              water.spray(fish.position.x, Y + 0.05, fish.position.z, 8, 2.2, 1)
              noise.splash(0.35)
            }
          }
        }
      }

      hold = 1 - ease((t - drop0) / 0.3)
    }
    if (t < 0.05 && s === 'after' && fish.v) fish.v.set(0, 0, 0)
    if (!hands) return
    // palms up under tail and breast; the empty hands sink out of sight
    const low = (1 - hold) * 0.4 + (s === 'show' ? 0.3 * (1 - ease(t / 0.75)) : 0),
      tail = f.id === 'bell' ? 0 : 0.3 * L,
      breast = f.id === 'bell' ? 0.2 : 0.17 * L + 0.01,
      g = s === 'show' ? 1 : hold
    const centre = keep || s === 'show' ? held : b.copy(held)
    a.copy(centre)
      .addScaledVector(right, tail)
      .addScaledVector(fwd, f.joke ? 0.02 : 0.05)
    a.y -= (f.joke ? 0.025 : 0.04 * L - 0.014) + low
    if (keep && !f.joke) {
      // by the tail into the bucket, the other hand is free
      a.copy(fish.position).addScaledVector(UP, 0.32 * L * ease(t / 0.5) + 0.12 * (1 - hold))
      dir.copy(fwd).addScaledVector(right, -0.9).addScaledVector(UP, -0.5).normalize()
      face.copy(right).negate().addScaledVector(fwd, -0.9).addScaledVector(UP, -0.1)
      face.addScaledVector(dir, -face.dot(dir)).normalize()
      hands.right(a, dir, face, 0.25 + 0.6 * hold, c.copy(right).addScaledVector(UP, -0.5), 0.8)
      put(a, -0.34, -0.5, 0.3)
      hands.left(a, fwd, dir.copy(UP), 0.3, c.copy(right).negate().addScaledVector(UP, -0.7), 0.3)
      return
    }
    dir.copy(fwd).addScaledVector(right, -0.5).addScaledVector(UP, -0.25).normalize()
    face.copy(UP).addScaledVector(dir, -UP.dot(dir)).normalize()
    hands.right(a, dir, face, 0.22 + 0.2 * g, c.copy(right).addScaledVector(UP, -0.7), 0.5)
    a.copy(centre).addScaledVector(right, -breast).addScaledVector(fwd, 0.05)
    a.y -= (f.id === 'boot' ? 0.02 : 0.088 * L - 0.018) + low + (f.id === 'bell' ? 0.35 : 0)
    dir.copy(fwd).addScaledVector(right, 0.45).addScaledVector(UP, -0.3).normalize()
    face.copy(UP).addScaledVector(dir, -UP.dot(dir)).normalize()
    hands.left(a, dir, face, 0.2, c.copy(right).negate().addScaledVector(UP, -0.7), 0.3)
  }

  let wait = 1,
    hole = null
  // Ice grows along the banks in winter (water.js). Where people fish it is kept open: the map of the banks says that the bank is far.
  function thaw() {
    const t = U.tBank.value
    if (!t || (hole && hole.t === t && hole.snow === S.snow) || (!hole && !S.snow)) return
    const { data, width: w, height: h } = t.image,
      k = U.uBk.value,
      R = 11
    if (hole?.t !== t) hole = { t, was: data.slice() }
    hole.snow = S.snow
    data.set(hole.was)
    const mid = at(3.5, -1.5)
    if (S.snow)
      for (let z = mid.z - R; z < mid.z + R; z += 0.5 / k.w / h)
        for (let x = mid.x - R; x < mid.x + R; x += 0.5 / k.z / w) {
          const i = Math.floor((x - k.x) * k.z * w),
            j = Math.floor((z - k.y) * k.w * h)
          if (i < 0 || j < 0 || i >= w || j >= h) continue
          const u = (x - mid.x) * OUT.x + (z - mid.z) * OUT.z,
            v = (x - mid.x) * FLOW.x + (z - mid.z) * FLOW.z,
            d = hypot(u / 7.5, v / 8.5)
          data[j * w + i] = hole.was[j * w + i] * ease((d - 0.55) / 0.45)
        }
    t.needsUpdate = true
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
      if (code !== 'KeyE' || day?.state !== 'show' || day.fish.joke) return false
      choose(false)
      return true
    },
    camera(cam, dt) {
      if (!day) return false
      const s = day.state
      let fov = 60
      // the eyes help: to the fish, to the hands, to the bucket
      const to = (yaw, pitch, k) => {
        view.yaw += (yaw - view.yaw) * (1 - exp(-k * dt))
        view.pitch += (pitch - view.pitch) * (1 - exp(-k * dt))
      }
      if (s === 'fight') {
        if (still > 0.7) to(YAW - day.fish.a * 0.9, -0.1 - 0.35 * ease((8 - day.fish.r) / 6), 1.7)
        fov = 60 - 20 * ease((day.fish.r - 3.5) / 11)
      } else if (s === 'drift') fov = 60 - 15 * ease((hypot(day.lure.o, day.lure.f) - 7) / 13) * ease(day.t / 1.5)
      else if (s === 'show') {
        to(clamp(view.yaw, YAW - 0.55, YAW + 0.75), -0.2, 5)
        fov = 54
      } else if (s === 'after') {
        const keep = day.last.keep || day.last.fish.joke
        if (day.t > 2.55) to(YAW, -0.13, 4)
        else if (keep) to(YAW - 1.25, -0.72, 4.2)
        else to(clamp(view.yaw, YAW - 0.4, YAW + 0.4), day.t < 1.9 ? -0.56 : -0.3, 4)
      } else if (s === 'load') fov = 60 - 5 * day.power
      const n = shake * 0.006
      cam.position.set(X0, G + EYE - view.low + 0.006 * sin(S.time * 1.1), Z0)
      cam.rotation.set(view.pitch + n * sin(S.time * 41), view.yaw + n * sin(S.time * 37), 0, 'YXZ')
      S.yaw = view.yaw
      S.pitch = view.pitch
      if (abs(cam.fov - fov) > 0.03) {
        cam.fov += (fov - cam.fov) * (1 - exp(-3.5 * dt))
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
    view
  }
}
