import * as T from 'three'
import { U } from '../../shared.js'
import { starsOf } from '../score.js'
import { Steam, Dip, LIMITS, WISHES, points } from './rules.js'
import { HELLO, CHAT, WINTER, SAY, ASKED, DIP, DEPTH, REST } from './lines.js'
import { makeRoom, puffs, SEATS, STOVE, HEAP, PAIL, REACH, FORE, UPPER, LAYER } from './room.js'
import { makeJetty, makeExtras, railCurve, DECK, YAW } from './jetty.js'
import { Fog, airColour } from './fog.js'
import { Sounds } from './sounds.js'
import { Voices } from './voices.js'

// Löyly and a dip: first the steam of a real sauna, which answers late, then cold water and a calm breath. rules.js counts, room.js and
// jetty.js are the two places, and this file moves the eye, the hand and the steam between them.
const DEEP = -320, // the room lies so far below the jetty
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ease = (t) => t * t * (3 - 2 * t),
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  EYE = 1.62
const CHATS_AT = [12, 33, 53, 71]

export async function make(ctx) {
  const { S, scene, camera, renderer, sound, ui, act, tr } = ctx,
    jetty = makeJetty(ctx),
    extra = makeExtras(),
    sounds = new Sounds(sound),
    air = {
      uAir: { value: new T.Color() },
      uK: { value: 1 },
      uHot: { value: 0 },
      uT: U.uTime,
      uFog: { value: 0 },
      uDoor: { value: 0 },
      uWetS: { value: 0 },
      uSky: { value: V() },
      uEye: { value: V() }
    },
    breath = puffs(40, air, false),
    vapour = new Fog(breath),
    eye = V(),
    look = { x: 0, y: 0, yaw: 0, pitch: 0 }
  // built in the dark before the first game: the work of a tenth of a second, which nobody should feel who only walks by
  let room, fog, flying
  function build() {
    room = makeRoom()
    fog = new Fog(room.steam)
    room.g.position.set(jetty.g.position.x, DEEP, jetty.g.position.z)
    room.g.updateMatrixWorld(true)
    room.u.uRoom.value.copy(room.g.matrixWorld).invert()
    scene.add(room.g)
    flying = room.spray.children.map(() => ({ t: 9, v: V() }))
  }
  breath.visible = false
  scene.add(breath, extra.rings)
  jetty.g.add(extra.towel)
  extra.towel.position.set(-1.05, 1.05, 1.02)

  let phase = 'off',
    t = 0, // seconds in this phase
    steam,
    dip,
    voices,
    lens,
    ring,
    winter = false,
    fov = 62,
    chat = [],
    press = 0, // a tap on W or S shorter than one picture counts too
    held = false, // W or S is still down from the last step
    swing = null, // the throw under way
    lean = 0,
    mist = 0, // on the lens
    splash = { x: 0, z: 0, v: 0 },
    hiss = 0,
    depth = 0,
    deepest = 0,
    away = 0, // how far one swam from the steps
    up = 0,
    heart = 0,
    mine = 1, // the disc of one's own breath
    rate = 1,
    low = false,
    next = null, // what comes after the dark
    last = 0,
    over = false
  const said = {}

  // ------------------------------------------------------------------ places and changes between them
  function enter(name) {
    phase = name
    t = 0
    last = 0
    look.x = look.y = 0
    const inside = name === 'steam'
    room.g.visible = inside
    camera.layers.set(inside ? LAYER : 0)
    breath.visible = !inside
    ui.bar('heat')
    ui.bar('cold')
    ui.say()
    ui.keys()
    voices.hush()
    ring.box.classList.remove('on')
    vapour.clear()
    lens.style.opacity = 0
    lens.classList.toggle('cold', !inside)
    extra.towel.visible = name === 'rest'
    for (const a of jetty.arms) a.visible = false
    if (inside) {
      sounds.city(0.1)
      for (let i = 0; i < 14; i++) haze(true)
    } else {
      sounds.city(1)
      sounds.muffle(0)
    }
  }
  /** through the dark to the next part. Time only runs while the game is not paused */
  function change(name) {
    if (next) return
    next = { name, t: 0, done: false }
    ui.dark(true)
    ui.keys()
  }
  function passing(dt) {
    next.t += dt
    if (!next.done && next.t > 0.45) {
      next.done = true
      enter(next.name)
      if (next.name === 'deck') {
        sounds.door()
        voices.say(winter ? DIP.ice : DIP.hello)
      }
    } else if (next.done && next.t > 0.75) {
      next = null
      ui.dark(false)
    }
  }

  // ------------------------------------------------------------------ act 1
  const rest = { g: V(), b: V(), roll: 0 },
    now = { g: V(0.3, 1.1, 0.4), b: V(0.1, 1.1, -0.3), roll: 0 },
    want = { g: V(), b: V(), roll: 0 },
    tmp = V(),
    tmp2 = V(),
    dir = V(),
    Z = V(0, 0, 1),
    quat = new T.Quaternion(),
    shoulder = V(),
    elbow = V(),
    wrist = V()
  function haze(first) {
    const k = clamp(steam.air * 1.6)
    fog.add({
      x: -2 + Math.random() * 4,
      y: 1.5 + Math.random() * 0.9,
      z: -1.9 + Math.random() * 2.4,
      vx: 0.06 - Math.random() * 0.12,
      vy: 0,
      vz: 0.05,
      size: 0.6 + Math.random() * 0.5,
      grow: 0.04,
      a: 0.07 + 0.3 * k,
      life: 7 + Math.random() * 5,
      soft: 3,
      age: first ? 2 : 0
    })
  }
  function burst(p) {
    const n = Math.round(14 + 42 * p)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        q = Math.random()
      fog.add({
        x: STOVE[0] + splash.x + 0.12 * Math.cos(a),
        y: HEAP + 0.02,
        z: STOVE[2] + splash.z + 0.12 * Math.sin(a),
        vx: 0.35 * Math.cos(a),
        vy: 1.9 + 1.5 * q,
        vz: 0.3 * Math.sin(a) + 0.1,
        // what reaches the ceiling goes on along it, most of it to the benches
        rx: Math.cos(a) * 0.55 - 0.3,
        rz: 0.45 + 0.75 * Math.random(),
        top: 2.5,
        drag: 0.25,
        size: 0.1 + 0.1 * q,
        grow: 0.4 + 0.2 * q,
        a: (0.42 + 0.4 * p) * (0.7 + 0.5 * q),
        life: 3.4 + 3 * Math.random(),
        sink: 0.07,
        soft: 14,
        wait: i * 0.018
      })
    }
  }
  function arm(dt) {
    const bench = SEATS[Math.round(steam.level)],
      cy = Math.cos(look.yaw),
      sy = Math.sin(look.yaw)
    // at rest the ladle lies across the knees, low in the picture
    const local = (x, y, z, o) => o.set(eye.x + x * cy + z * sy, eye.y + y, eye.z - x * sy + z * cy)
    local(0.3, -0.37 + 0.004 * Math.sin(S.time * 1.7), -0.56, rest.g)
    local(0.03, -0.34, -1.2, rest.b)
    const from = bench.eye[2]
    if (swing) {
      swing.t += dt
      const k = clamp(swing.t / 0.34)
      tmp.set(STOVE[0] - 0.16, HEAP + 0.2, STOVE[2] + 0.3)
      want.b.copy(tmp)
      want.b.y += 0.22 * Math.sin(k * Math.PI)
      want.g.set(0.42, HEAP + 0.28, STOVE[2] + 0.3 + REACH * 0.8)
      want.roll = -2.1 * ease(clamp((k - 0.45) / 0.55))
      if (k > 0.75 && !swing.out) {
        swing.out = true
        pour()
      }
      if (swing.t > 0.72) swing = null
    } else if (act.hold && !next) {
      // the bowl goes down into the pail and comes up full
      want.b.set(PAIL[0], PAIL[1] + 0.02 - 0.05 * Math.sin(Math.PI * clamp(steam.water * 1.2)), PAIL[2])
      want.g.set(PAIL[0] + 0.17, PAIL[1] + 0.4, PAIL[2] + 0.56)
      want.roll = 0.5 * (1 - steam.water)
    } else {
      want.g.copy(rest.g)
      want.b.copy(rest.b)
      want.roll = 0
    }
    const k = 1 - Math.exp(-dt * (swing ? 17 : 10))
    now.g.lerp(want.g, k)
    now.b.lerp(want.b, k)
    now.roll += (want.roll - now.roll) * k
    dir.copy(now.b).sub(now.g).normalize()
    const { tool, fore, arm } = room
    tool.position.copy(now.g)
    tmp.copy(now.g).sub(dir)
    tool.up.set(0, 1, 0)
    // lookAt of an object turns its +z to the point, and the ladle lies along -z
    tool.matrix.lookAt(now.g, tmp2.copy(now.g).add(dir), tool.up)
    tool.quaternion.setFromRotationMatrix(tool.matrix)
    tool.rotateZ(now.roll)
    tool.userData.water.visible = steam.water > 0.03 && !(swing && swing.out)
    tool.userData.water.position.y = -0.02 + 0.036 * steam.water
    tool.userData.water.scale.set(0.6 + 0.4 * steam.water, 1, 0.6 + 0.4 * steam.water)
    tool.userData.water.position.z = -REACH * (1 - tool.userData.water.scale.z)
    // the arm comes from the shoulder beside the eye; when it is too short one leans forward
    local(0.3, -0.5, 0.06, shoulder)
    wrist.set(0.04, 0.02, 0.075).applyQuaternion(tool.quaternion).add(now.g)
    const max = FORE + UPPER - 0.02,
      busy = swing ? swing.t < 0.5 : act.hold && !next
    // (measured from where one sits, not from where one leans to)
    const far = busy
      ? Math.max(
          0,
          tmp
            .copy(want.g)
            .sub(tmp2.copy(shoulder).setZ(from + 0.06))
            .length() - max
        )
      : 0
    lean += (far - lean) * Math.min(1, dt * 9)
    local(0.3, -0.5, 0.06, shoulder)
    tmp.copy(wrist).sub(shoulder)
    const l = Math.min(tmp.length(), max * 0.999)
    tmp.normalize()
    // two lengths and the distance give the elbow; it hangs down and out
    const a = (UPPER * UPPER - FORE * FORE + l * l) / (2 * l),
      h = Math.sqrt(Math.max(0, UPPER * UPPER - a * a))
    tmp2
      .set(0.45, -1, 0.1)
      .addScaledVector(tmp, -tmp2.set(0.45, -1, 0.1).dot(tmp))
      .normalize()
    elbow
      .copy(wrist)
      .addScaledVector(tmp, -(l - a))
      .addScaledVector(tmp2, h)
    fore.position.copy(wrist)
    fore.quaternion.copy(quat.setFromUnitVectors(Z, tmp.copy(elbow).sub(wrist).normalize()))
    arm.position.copy(elbow)
    arm.quaternion.copy(quat.setFromUnitVectors(Z, tmp.copy(shoulder).sub(elbow).normalize()))
    arm.scale.setScalar(1)
  }
  function pour() {
    const n = steam.water
    splash = { x: (Math.random() - 0.6) * 0.2, z: (Math.random() - 0.3) * 0.16, v: splash.v }
    flying.forEach((f, i) => {
      if (i > 5 + n * 9) return
      f.t = -i * 0.008
      f.p = now.b.clone().add(tmp.set((Math.random() - 0.5) * 0.05, 0.02, (Math.random() - 0.5) * 0.05))
      const T0 = 0.2
      f.v.set(
        (STOVE[0] + splash.x + (Math.random() - 0.5) * 0.2 - f.p.x) / T0,
        (HEAP - f.p.y) / T0 + 4.9 * T0,
        (STOVE[2] + splash.z + (Math.random() - 0.5) * 0.2 - f.p.z) / T0
      )
    })
    const power = steam.throw()
    hiss = power === null ? 0 : power
    swing.power = power
    swing.w = n
  }
  function water(dt) {
    flying.forEach((f, i) => {
      const o = room.spray.children[i]
      f.t += dt
      o.visible = f.t > 0 && f.t < 0.2
      if (o.visible) o.position.set(f.p.x + f.v.x * f.t, f.p.y + f.v.y * f.t - 4.9 * f.t * f.t, f.p.z + f.v.z * f.t)
    })
    if (hiss && flying[0].t > 0.17) {
      // the water lands: the sound first, the heat later
      sounds.hiss(hiss)
      burst(hiss)
      splash.v = clamp(0.35 + hiss)
      hiss = 0
    }
    splash.v = Math.max(0, splash.v - dt * 0.13)
  }
  const pick = (k) => {
    const l = SAY[k]
    said[k] = (said[k] ?? Math.floor(Math.random() * l.length)) + 1
    return l[said[k] % l.length]
  }
  function steaming(dt) {
    if (t === 0) voices.say(HELLO)
    const y = press || (Math.abs(act.y) > 0.5 ? Math.sign(act.y) : 0)
    press = 0
    if (y && !held && steam.move(y)) sounds.bench()
    held = !!y
    if (act.tap) {
      sounds.scoop()
      if (swing && !swing.out) pour()
      swing = null
    }
    if (act.up && steam.water > 0.06) {
      swing = { t: 0, out: false }
      sounds.tap()
    } else if (act.up && steam.throws === 0)
      ui.flash(tr('Hold to fill the ladle', 'Pidä pohjassa, niin kauha täyttyy'), '', 1600)
    for (const e of steam.update(dt, act.hold && !swing)) {
      if (e === 'wait') continue
      const asked = e.startsWith('ask:'),
        met = e.startsWith('met:')
      if (asked || met || !voices.busy) voices.say(pick(e), asked || met)
      if (e === 'ask:door') sounds.door()
      if (met) ui.flash(tr('A happy bench', 'Laude kiittää'), 'good', 1300)
    }
    if (steam.door > 0 && steam.door - dt <= 0) sounds.door()
    if (chat.length && steam.t > CHATS_AT[4 - chat.length] && !voices.busy) voices.say(chat.shift())
    arm(dt)
    water(dt)
    if ((last -= dt) < 0) {
      last = 0.9
      haze()
    }
    fog.update(dt)
    // what comes through the air is felt: the picture fogs up and the ears close
    const soon = steam.coming.reduce((s, [at, v]) => s + v * clamp(1 - Math.abs(steam.t - at - 2.1) / 1.3), 0)
    mist += (clamp(soon * 2.1 + Math.max(0, steam.heat - steam.to) * 1.1, 0, 0.85) - mist) * Math.min(1, dt * 2.6)
    lens.style.opacity = mist.toFixed(3)
    sounds.muffle(mist * 0.95)
    sounds.fire(dt)
    const u = room.u
    u.uHot.value += (0.3 + 0.7 * steam.stones - u.uHot.value) * Math.min(1, dt * 2)
    u.uFog.value += (0.1 + 0.9 * steam.air - u.uFog.value) * Math.min(1, dt)
    u.uWetS.value = clamp(steam.throws / 9)
    u.uSpl.value.set(splash.x, splash.z, splash.v)
    u.uDoor.value += ((steam.door > 0 ? 1 : 0) - u.uDoor.value) * Math.min(1, dt * 5)
    room.door.rotation.y = -1.25 * ease(clamp(u.uDoor.value))
    room.door.userData.back.visible = u.uDoor.value > 0.02
    // the strip only says what one can feel
    const { heat, from, to, pending, stones, fits } = steam
    ui.say(
      steam.wish ? ASKED[steam.wish.id] : tr('Löyly', 'Löyly'),
      steam.throws === 0 && steam.t < 20
        ? tr('The bench would like some steam.', 'Lauteilla kaivataan löylyä.')
        : pending > 0.09
          ? tr('The steam is on its way.', 'Löyly on tulossa.')
          : heat > to
            ? tr('Too hot for them. Wait, or come down a bench.', 'Liian kuuma. Odota tai tule laudetta alemmas.')
            : stones < 0.45
              ? tr('The stones are wet. Let them dry.', 'Kivet ovat märät. Anna niiden kuivua.')
              : fits
                ? tr('Just right.', 'Juuri sopiva.')
                : tr('A little more would be good.', 'Vähän lisää olisi hyvä.')
    )
    ui.bar('heat', tr('Heat on the bench', 'Lämpö lauteilla'), heat, {
      from,
      to,
      tone: fits ? 'good' : heat > to ? 'bad' : ''
    })
    ui.keys([
      [
        'Space',
        act.hold
          ? tr('let go to throw', 'päästä, niin löyly lähtee')
          : tr('hold: fill the ladle', 'pidä pohjassa: täytä kauha')
      ],
      ['W S', tr('a bench up, down', 'laudetta ylös, alas')]
    ])
    if (steam.done) change('deck')
  }

  // ------------------------------------------------------------------ act 2
  const cool = () => airColour(air.uAir.value, U.uNight.value, renderer.toneMappingExposure)
  /** steam from the skin and breath, near the eye and a little before it */
  function warm(dt, much, out) {
    cool()
    if ((rate -= dt * much) < 0) {
      rate = 0.16
      const a = camera.rotation.y + (Math.random() - 0.5) * 1.5,
        d = 0.55 + Math.random() * 0.7
      vapour.add({
        x: camera.position.x - Math.sin(a) * d,
        y: camera.position.y - 0.62 + Math.random() * 0.1,
        z: camera.position.z - Math.cos(a) * d,
        vx: 0.05,
        vy: 0.22 + 0.16 * Math.random(),
        vz: 0.02,
        drag: 0.1,
        size: 0.06 + 0.07 * Math.random(),
        grow: 0.13,
        a: 0.17,
        life: 2.6,
        soft: 3
      })
    }
    if (out) {
      const s = Math.sin(camera.rotation.y),
        c = Math.cos(camera.rotation.y)
      vapour.add({
        x: camera.position.x - s * 0.42,
        y: camera.position.y - 0.13,
        z: camera.position.z - c * 0.42,
        vx: -s * 0.5 + (Math.random() - 0.5) * 0.1,
        vy: 0.05,
        vz: -c * 0.5 + (Math.random() - 0.5) * 0.1,
        drag: 1.3,
        size: 0.035,
        grow: 0.17,
        a: winter ? 0.26 : 0.06,
        life: 1.9,
        soft: 5
      })
    }
    vapour.update(dt)
  }
  function heartbeat(dt, bpm, v) {
    if ((heart -= dt) < 0) {
      heart = 60 / bpm
      sounds.heart(v)
    }
  }
  function onDeck(dt) {
    warm(dt, 1)
    sounds.lap(dt, winter)
    heartbeat(dt, 104, 0.5)
    const on = clamp(t / 3.2)
    if (on < 1) {
      if ((last -= dt) < 0) {
        last = 0.56
        sounds.step(true)
      }
      return
    }
    // W goes down the steps, S up again
    const v = act.y > 0.3 ? 1 : act.y < -0.3 && depth > 0 ? -1 : 0
    depth = clamp(depth + v * dt * (depth < 0.5 ? 0.27 : 0.21))
    for (const [i, d] of [0.3, 0.55, 0.8].entries())
      if (depth >= d && deepest < d) {
        ui.flash(DEPTH[i], '', 1700)
        sounds.splash(0.35 + i * 0.3)
        if (i) sounds.gasp()
      }
    deepest = Math.max(deepest, depth)
    if (depth === 0) up += dt
    lens.style.opacity = (deepest > 0.3 ? 0.4 * depth : 0).toFixed(3)
    ui.say(
      winter ? tr('The opening in the ice', 'Avanto') : tr('The lake', 'Järvi'),
      depth > 0.25
        ? tr('The body protests. That is its job.', 'Keho panee vastaan. Se on sen tehtävä.')
        : winter
          ? tr('The water is one degree.', 'Vesi on yhden asteen.')
          : tr('The water is nineteen degrees.', 'Vesi on yhdeksäntoista asteista.')
    )
    ui.keys([
      ['W', tr('down the steps', 'portaat alas')],
      ...(up > 8 && depth === 0 ? [['E', tr('stay dry today', 'jää tänään kuivaksi')]] : [])
    ])
    if (up > 15 && !said.wait) {
      said.wait = 1
      voices.say(DIP.wait)
    }
    if (up > 34) change('rest')
    if (depth >= 1) {
      press = 0
      phase = 'swim'
      t = 0
      dip = new Dip(winter)
      mine = 1
      ring.box.classList.add('on')
      sounds.splash(1)
      sounds.gasp()
      ui.flash(tr('Breathe', 'Hengitä'), '', 1500)
      extra.rings.visible = !winter
    }
  }
  function swimming(dt) {
    warm(dt, 0.5, dip.out && act.hold && Math.random() < dt * 24)
    sounds.lap(dt, winter)
    heartbeat(dt, 112 - 46 * dip.calm, 0.75 - 0.25 * dip.calm)
    const was = dip.out,
      said1 = dip.update(dt, act.hold)
    if (dip.out !== was) sounds.breath(dip.out, dip.long(dip.out))
    if (said1 === 'calm') {
      ui.flash(tr('Calm', 'Rauhassa'), 'good', 1100)
      if (dip.kept === 2) voices.say(DIP.calm)
    } else if (said1 === 'short' && dip.breaths < 4) ui.flash(tr('Longer out', 'Pidempi ulos'), '', 1100)
    else if (said1 === 'enough') voices.say(DIP.enough, true)
    if (dip.ready && !low) {
      low = true
      voices.say(DIP.ready)
    }
    // one's own disc grows and shrinks at the speed of the ring, so one sees how well they fit
    const k = act.hold ? -dt / dip.long(true) : dt / dip.long(false)
    mine = clamp(mine + k)
    const size = (v) => `scale(${(0.34 + 0.66 * ease(v)).toFixed(3)})`
    ring.ring.style.transform = `scale(${(0.34 + 0.66 * dip.ring).toFixed(3)})`
    ring.mine.style.transform = size(mine)
    ring.box.classList.toggle('out', dip.out)
    ring.box.classList.toggle('held', act.hold)
    ring.word.textContent =
      dip.breaths < 3 ? (dip.out ? tr('Out: hold', 'Ulos: pidä pohjassa') : tr('In: let go', 'Sisään: päästä')) : ''
    ring.dots.forEach((e, i) => e.classList.toggle('full', i < dip.kept))
    lens.style.opacity = (0.15 + 0.6 * dip.cold * (1 - 0.5 * dip.calm)).toFixed(3)
    away += ((winter ? 0 : 1) - away) * Math.min(1, dt * 0.22)
    const d = dip
    ui.say(
      winter ? tr('The opening in the ice', 'Avanto') : tr('The lake', 'Järvi'),
      d.ready
        ? d.cold > d.to
          ? tr('Time for the towel.', 'Nyt pyyhkeen luo.')
          : tr('A good moment to come up.', 'Hyvä hetki nousta.')
        : tr('Breathe out as the ring gets smaller.', 'Hengitä ulos, kun rengas pienenee.')
    )
    ui.bar('cold', tr('Cold', 'Kylmä'), d.cold, {
      from: d.from,
      to: d.to,
      tone: d.cold > d.to ? 'bad' : d.ready ? 'good' : ''
    })
    ui.keys([
      ['Space', tr('breathe out', 'hengitä ulos')],
      ['S', tr('come up', 'nouse ylös')]
    ])
    if (press < 0 || act.y < -0.5 || d.over) leaveWater()
    press = 0
  }
  function leaveWater() {
    if (phase !== 'swim' || next) return
    ring.box.classList.remove('on')
    ui.bar('cold')
    sounds.splash(0.8)
    change('rest')
  }
  function resting(dt) {
    warm(dt, winter ? 2.2 : 1.3, Math.random() < dt * 3)
    sounds.lap(dt, false)
    heartbeat(dt, 74 - 2 * Math.min(6, t), 0.35)
    if (over) return
    if (last === 0) {
      last = 1
      ui.say()
      ui.keys()
      extra.rings.visible = false
    } else if (last === 1 && t > 2) {
      last = 2
      winter ? sounds.bell() : sounds.horn()
      voices.say([[null, dip ? REST[winter ? 'winter' : 'summer'] : REST.dry]])
    } else if (t > 8.5) {
      over = true
      const score = points(steam, dip),
        part = Math.round((100 * steam.good) / Math.max(1, steam.time))
      ctx.finish({
        stars: starsOf(score, LIMITS),
        score,
        lines: [
          tr(`Good steam for ${part}% of the time`, `Löyly oli hyvä ${part} % ajasta`),
          tr(
            `${steam.met.length} of ${WISHES.length} wishes from the bench met`,
            `Lauteiden toiveista täyttyi ${steam.met.length}/${WISHES.length}`
          ),
          !dip
            ? tr('You stayed dry, and that is fine too', 'Jäit kuivaksi, ja sekin on ihan hyvä')
            : tr(`${dip.kept} calm breaths, `, `${dip.kept} rauhallista hengitystä, `) +
              (dip.timing === 1
                ? tr('up at a good moment', 'nousit hyvään aikaan')
                : dip.cold < dip.from
                  ? tr('up a little early', 'nousit vähän aikaisin')
                  : tr('up rather cold', 'nousit aika kylmissäsi'))
        ]
      })
    }
  }

  // ------------------------------------------------------------------ the eye
  const from = V(),
    to = V()
  /** yaw here is the turn from the view straight over the lake */
  const stand = (x, y, z, yaw, pitch) => {
    jetty.at(x, y, z, camera.position)
    camera.rotation.set(pitch + look.pitch, YAW + yaw + look.yaw, 0)
  }
  function camera_(cam, dt) {
    if (phase === 'off') return false
    if (over) resting(dt) // the steam goes on behind the result
    const k = 1 - Math.exp(-dt * 14),
      wide = phase === 'steam' ? [0.75, 0.42] : [1.15, 0.5]
    look.x = clamp(look.x, -wide[0], wide[0])
    look.y = clamp(look.y, -wide[1], wide[1])
    look.yaw += (look.x - look.yaw) * k
    look.pitch += (look.y - look.pitch) * k
    const b = Math.sin(S.time * 1.5)
    let f = 62
    if (phase === 'steam') {
      const l = Math.min(1, Math.floor(steam.level)),
        q = ease(steam.level - l),
        A = SEATS[l].eye,
        B = SEATS[l + 1].eye
      eye.set(A[0], A[1] + (B[1] - A[1]) * q + 0.004 * b, A[2] + (B[2] - A[2]) * q - lean)
      room.u.uEye.value.copy(eye)
      cam.position.copy(eye).add(room.g.position)
      cam.rotation.set(-0.16 - 0.05 * steam.level + look.pitch, 0.02 + look.yaw, 0.003 * b)
      f = 64
    } else if (phase === 'deck') {
      const w = ease(clamp(t / 3.2)),
        bob = Math.abs(Math.sin(t * 5.6)) * 0.03 * (w < 1 ? 1 : 0)
      const z = 1.4 - 2.75 * w,
        d = depth
      // down the steps: forward and down at the same slope, and then the eye is just above the water
      stand(
        0.35 * (1 - w),
        DECK + EYE + bob - ease(d) * 1.9 + 0.006 * b,
        z - 2.3 * d,
        0,
        -0.1 - 0.12 * w * (1 - d) - 0.16 * Math.sin(Math.PI * Math.min(1, d * 1.1))
      )
      hands(d)
    } else if (phase === 'swim') {
      const s = 0.02 * Math.sin(S.time * 1.1)
      stand(0.5 * away, 0.22 + s + 0.05 * (1 - dip.ring) * -1 + 0.02, -3.65 - 5.5 * away, -0.05 * away, 0.035 + 0.3 * s)
      cam.rotation.z = 0.25 * s
      hands(1, away)
      extra.rings.position.set(cam.position.x, jetty.Y + 0.025, cam.position.z)
      extra.u.uC.value.copy(air.uAir.value).multiplyScalar(0.62)
      extra.u.uA.value = clamp(t * 0.7)
    } else {
      stand(-1.05, 1.66 + 0.006 * b, 1.6, -0.1, -0.25)
      f = 58
    }
    if (Math.abs(cam.fov - f) > 0.01) {
      cam.fov = f
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
    return true
  }
  const curve = railCurve()
  function hands(d, gone = 0) {
    for (const a of jetty.arms) {
      const s = a.userData.side,
        { hand, fore } = a.userData
      a.visible = d > 0.04 && gone < 0.12
      if (!a.visible) continue
      // a little before the eye: the place on the rail is found by halving, it only runs outwards there
      jetty.g.worldToLocal(tmp.copy(camera.position))
      const z = Math.max(-4.36, Math.min(-2.16, tmp.z - 0.46 - 0.2 * d * d - gone * 9))
      let u = 0.2,
        u1 = 0.8
      for (let i = 0; i < 12; i++) {
        const m = (u + u1) / 2
        curve.getPointAt(m, from).z > z ? (u = m) : (u1 = m)
      }
      curve.getPointAt(u, from)
      curve.getTangentAt(u, to)
      hand.position.set(from.x * s, from.y, from.z + gone * 2)
      tmp.copy(hand.position).add(to)
      hand.matrix.lookAt(hand.position, tmp, V(0, 1, 0))
      hand.quaternion.setFromRotationMatrix(hand.matrix)
      wrist
        .set(0.032 * s, 0.03, 0.06)
        .applyQuaternion(hand.quaternion)
        .add(hand.position)
      fore.position.copy(wrist)
      // towards the elbows, beside and below the eye
      jetty.g.worldToLocal(tmp.copy(camera.position))
      tmp.x = s * 0.4
      tmp.y -= 0.42
      tmp.z += 0.12
      fore.quaternion.setFromUnitVectors(Z, tmp.sub(wrist).normalize())
    }
  }

  function begin() {
    if (!room) build()
    winter = !!S.snow
    fov = camera.fov
    steam = new Steam()
    dip = null
    swing = null
    held = false
    press = 0
    over = low = false
    lean = mist = hiss = depth = deepest = away = up = heart = 0
    splash.v = 0
    next = null
    delete said.wait
    look.yaw = look.pitch = 0
    now.g.set(0.35, 1.1, 0.5)
    now.b.set(0.08, 1.1, -0.2)
    chat = [...CHAT, ...(winter ? [WINTER, WINTER] : [])]
      .sort(() => Math.random() - 0.5)
      .filter((c, i, a) => a.indexOf(c) === i)
      .slice(0, 4)
    voices = new Voices(ui.stage)
    lens = document.createElement('div')
    lens.className = 'lens'
    voices.box.prepend(lens)
    const box = document.createElement('div'),
      el = (c, n = 'i') => {
        const e = document.createElement(n)
        e.className = c
        box.append(e)
        return e
      }
    box.className = 'breath'
    ring = { box, far: el('far'), mine: el('mine'), ring: el('ring'), word: el('', 'b'), dots: [] }
    const row = el('dots', 'div')
    for (let i = 0; i < new Dip(winter).need; i++) {
      const e = document.createElement('u')
      row.append(e)
      ring.dots.push(e)
    }
    voices.box.append(box)
    jetty.season(winter)
    const low1 = 0.45 + 0.55 * clamp(1 - Math.abs(S.hour - (winter ? 15 : 20.5)) / 4)
    room.outside(U.uNight.value, low1, winter ? 1 : 0)
    fog.clear()
    sounds.begin()
    ctx.freeze = true
    enter('steam')
    steam.update(0.001)
    eye.set(...SEATS[1].eye)
  }
  function end() {
    phase = 'off'
    next = null
    if (room) room.g.visible = false
    breath.visible = extra.rings.visible = extra.towel.visible = false
    for (const a of jetty.arms) a.visible = false
    camera.layers.set(0)
    camera.fov = fov
    camera.rotation.z = 0
    camera.updateProjectionMatrix()
    ctx.freeze = false
    voices?.box.remove()
    sounds.end()
  }

  return {
    begin,
    end,
    update(dt) {
      voices.update(dt)
      if (next) passing(dt)
      if (phase === 'steam') steaming(next ? 0 : dt)
      else if (phase === 'deck') onDeck(dt)
      else if (phase === 'swim') swimming(dt)
      else if (phase === 'rest') resting(dt)
      t += dt
    },
    camera: camera_,
    look(x, y) {
      look.x -= x * 0.0022
      look.y -= y * 0.0022
    },
    key(c) {
      press = c === 'KeyW' || c === 'ArrowUp' ? 1 : c === 'KeyS' || c === 'ArrowDown' ? -1 : press
      if (c !== 'KeyE' || next) return false
      if (phase === 'swim' && t > 1) leaveWater()
      else if (phase === 'deck' && depth === 0 && up > 8) change('rest')
      return true
    },
    idle() {
      jetty.season(!!S.snow)
    },
    // for tests: what goes on, and a jump to a part
    get state() {
      return { phase, t, steam, dip, depth, over }
    },
    skip(name) {
      steam.t = name === 'steam' ? 0 : 99
      enter(name)
    }
  }
}
