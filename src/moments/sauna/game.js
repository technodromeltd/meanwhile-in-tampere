import * as T from 'three'
import { U } from '../../shared.js'
import { readJSON, write } from '../../store.js'
import { starsOf } from '../score.js'
import { Steam, Dip, LIMITS, LAG, THROW, plan, points, missed, reach, swing as needle } from './rules.js'
import { GREETINGS, STORY, SEASON, SAY, SOAK, ASKED, DIP, DEPTH, DRY, LADLE, NEXT, LEAK } from './lines.js'
import {
  makeRoom,
  puffs,
  SEATS,
  STOVE,
  HEAP,
  HALF,
  BULGE,
  BRICKS,
  RAIL,
  PAIL,
  REACH,
  WIN,
  DOOR,
  X0,
  X1,
  Z0,
  LAYER,
  DROPS,
  LONG,
  WIDE
} from './room.js'
import { loadBathers } from './bathers.js'
import { Company } from './company.js'
import { Reflect } from '../../reflect.js'
import { makeJetty, makeExtras, railCurve, DECK, YAW } from './jetty.js'
import { makeHands, grip } from './hands.js'
import { RIM, MOUTH, FULL } from './beer.js'
import { Fog, airColour } from './fog.js'
import { Sounds } from './sounds.js'
import { Voices } from './voices.js'
import { Hud } from './hud.js'

// Löyly and a dip: first the steam of a real sauna, which answers late, then cold water and a calm breath. rules.js counts, room.js and
// jetty.js are the two places, hands.js the arms, bathers.js and company.js the people, hud.js what lies over the picture, and this file
// moves the eye between them. The window of the sauna shows the real harbour: while one sits inside, the camera of the city stands on
// the quay, so that everything out there is as near and as fine as it should be; draw() takes its picture and then sits down.
// The parts: steam, go (to the door), deck (boards and steps), swim, rest (the bench with the towel and a beer, beer.js).
const KEY = 'tre-sauna', // how many rounds, and the best of them
  DEEP = -320, // the room lies so far below the jetty
  RUN = 0.17, // seconds in which the ladle empties
  BASE = 0.16, // the eye rests between the window and the stones
  QUAY = [-84, 3.2, 438], // from where the window looks out: x, metres over the water, z
  OUTLOOK = 4.25, // and where to: the chimneys behind the water
  PANE = [1280, 672],
  NEAR = 0.05, // at the end a glass comes to the mouth: what is nearer than this is not drawn
  NERVE = 0.6, // the step on which everybody stops
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ease = (t) => t * t * (3 - 2 * t),
  part = (t, a, b) => ease(clamp((t - a) / (b - a))),
  rnd = (a, b) => a + Math.random() * (b - a),
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  EYE = 1.62

export async function make(ctx, fx, speech) {
  const { S, scene, camera, renderer, sound, ui, act, tr } = ctx,
    jetty = makeJetty(ctx),
    extra = makeExtras(),
    [hands, cast] = await Promise.all([makeHands(), loadBathers()]),
    sounds = new Sounds(sound, fx, {
      stove: V(STOVE[0], HEAP, STOVE[2]),
      door: V((DOOR[0] + DOOR[1]) / 2, DOOR[2] / 2, -2.9),
      pail: V(...PAIL)
    }),
    air = {
      uAir: { value: new T.Color() },
      uSea: { value: 0 },
      uK: { value: 1 },
      uHot: { value: 0 },
      uT: U.uTime,
      uFog: { value: 0 },
      uDoor: { value: 0 },
      uWetS: { value: 0 },
      uSky: { value: V() },
      uEye: { value: V() }
    },
    breath = puffs(64, air, false),
    vapour = new Fog(breath),
    eye = V(),
    look = { x: 0, y: 0, yaw: 0, pitch: 0 }
  // built in the dark before the first game: the work of a tenth of a second, which nobody should feel who only walks by
  let room, fog, skinIn, company, view, mirror
  function build() {
    room = makeRoom()
    fog = new Fog(room.steam)
    room.g.position.set(jetty.g.position.x, DEEP, jetty.g.position.z)
    room.g.updateMatrixWorld(true)
    room.u.uRoom.value.copy(room.g.matrixWorld).invert()
    skinIn = room.skin(hands.mat)
    company = new Company(
      cast((m) => room.skin(m, [0.98, 1.16, 1.26], true)),
      room
    )
    scene.add(room.g)
    view = new T.WebGLRenderTarget(...PANE, { type: T.HalfFloatType, samples: 4 })
    view.depthTexture = new T.DepthTexture(...PANE, T.UnsignedIntType)
    room.u.tView.value = view.texture
    mirror = new Reflect(camera)
    mirror.size(...PANE)
  }
  breath.visible = hands.body.visible = false
  scene.add(breath, extra.rings, hands.body)
  jetty.g.add(extra.towel, extra.hold)
  extra.towel.position.set(-1.05, 1.085, 1.0)

  let phase = 'off',
    t = 0, // seconds in this phase
    ago = -1, // the same one picture earlier
    steam,
    dip,
    voices,
    hud,
    winter = false,
    fov = 62,
    near = 0.2,
    story,
    greeting,
    visit = -1,
    chat = [],
    chatAt = 0,
    press = 0, // a tap on W or S shorter than one picture counts too
    held = false, // W or S is still down from the last step
    filling = false, // the ladle is in the pail
    loaded = false, // it is full enough and waits
    aiming = -1, // seconds since one began to swing it
    power = 0, // and how hard the swing would be now
    shots = 0, // pictures until the next one of the harbour
    lent = 0, // the camera stands on the quay: its usual shape
    glance = 0, // the head turns a little to whatever happens
    letgo = 0, // the hand has left the ladle to somebody else
    missedAt = -9,
    swing = null, // the throw under way
    pour = null, // and its water
    beads = [],
    cues = [], // what comes a little later: [seconds of this phase, what]
    lean = 0,
    aim = 0, // the eye goes with the throw
    gaze = BASE, // where one looks (0: at the window wall, more: to the left), and so where the water goes
    past = false, // one was told to look at the stones
    oops = null, // what the last miss has met
    mist = 0,
    bow = 0, // the head goes down under the heat
    kick = 0,
    kickV = 0,
    splash = { x: 0, z: 0, v: 0 },
    wet = { floor: 0, wall: 0 },
    wishTold = -9,
    benchTold = 0,
    hazeIn = 0,
    leak = 0,
    breathIn = 0,
    fire = 1,
    brim = false,
    depth = 0,
    deepest = 0,
    nerve = 0, // 0: not there yet, 1: one stands and thinks, 2: now
    stood = 0,
    away = 0, // how far one swam from the steps
    up = 0,
    heart = 0,
    beat = 0,
    mine = 1, // the disc of one's own breath
    shown = 0, // the ring
    still = 0, // the reward: everything is quiet
    rate = 1,
    good = 0,
    calmTold = false,
    births = 0,
    next = null, // what comes after the veil
    over = false
  const said = {}

  // ------------------------------------------------------------------ places and changes between them
  const night = () => U.uNight.value
  const told = (at) => t >= at && ago < at // once, in the picture that passes this second
  const cue = (after, f) => cues.push([t + after, f])
  function enter(name) {
    phase = name
    t = 0
    ago = -1
    cues = []
    look.x = look.y = 0
    const inside = name === 'steam'
    room.g.visible = inside
    camera.layers.set(0)
    if (lent) camera.aspect = lent
    lent = 0
    hands.skin.layers.set(inside ? LAYER : 0)
    hands.skin.material = inside ? skinIn : hands.mat
    hands.stand(inside ? room.g.position : jetty.g.position)
    hands.body.visible = true
    hands.left.hide()
    hands.right.hide()
    breath.visible = !inside
    ui.keys()
    hud.bar(false)
    hud.way()
    hud.fog(0)
    hud.cold(0)
    hud.breathe({ v: 0 })
    voices.hush()
    vapour.clear()
    sounds.hush()
    extra.towel.visible = extra.hold.visible = name === 'rest'
    extra.rings.visible = false
    sounds.muffle(0)
    sounds.city(inside ? 0.1 : 1, 0.9)
    if (inside) for (let i = 0; i < 16; i++) haze(true)
  }
  /** through a veil of light to the next part: a seconds until it is closed, b until it is open again */
  function change(name, a, b, colour) {
    if (next) return
    next = { name, t: 0, a, b, colour, done: false }
    ui.keys()
    hud.way()
  }
  const daylight = () => (night() > 0.5 ? '#0a121c' : winter ? '#eef4fa' : '#e6eef2')
  function passing(dt) {
    next.t += dt
    const { a, b } = next
    hud.cover(next.done ? 1 - ease(clamp((next.t - a - 0.12) / b)) : ease(clamp(next.t / a)), next.colour)
    if (!next.done && next.t > a) {
      next.done = true
      enter(next.name)
    } else if (next.t > a + b + 0.12) {
      next = null
      hud.cover(0)
    }
  }

  // ------------------------------------------------------------------ act 1
  const now = { g: V(), b: V(), gv: V(), bv: V(), roll: 0, rv: 0 },
    want = { g: V(), b: V(), roll: 0 },
    tmp = V(),
    tmp2 = V(),
    dir = V(),
    axis = V(),
    face = V(),
    arm = { shoulder: V(), palm: V(), dir: V(), face: V(), out: V(), curl: 0.9, thumb: 0.9 }
  function haze(first) {
    const k = clamp(steam.air * 1.6)
    fog.add({
      x: rnd(-2.3, 3),
      y: rnd(1.6, 2.6),
      z: rnd(-2.5, 0.7),
      vx: rnd(-0.06, 0.06),
      vy: 0,
      vz: 0.05,
      size: rnd(0.6, 1.1),
      grow: 0.04,
      a: 0.06 + 0.3 * k,
      life: rnd(7, 12),
      soft: 3,
      age: first ? 2 : 0
    })
  }
  function burst(p) {
    const x0 = STOVE[0] + splash.x,
      z0 = STOVE[2] + splash.z
    // the first white jet out of the stones
    for (let i = 0; i < 8 + 16 * p; i++) {
      const a = rnd(0, 6.283),
        q = Math.random()
      fog.add({
        x: x0 + 0.1 * Math.cos(a),
        y: HEAP - 0.02,
        z: z0 + 0.1 * Math.sin(a),
        vx: rnd(0.2, 1) * Math.cos(a),
        vy: 2.4 + 2.2 * q * (0.5 + p),
        vz: rnd(0.2, 0.9) * Math.sin(a),
        rx: Math.cos(a) * 0.5 - 0.3,
        rz: 0.3 + 0.5 * q,
        top: 2.7,
        drag: 1.6,
        size: 0.05 + 0.06 * q,
        grow: 0.7 + 0.3 * q,
        a: 0.55 + 0.4 * p,
        life: 1.1 + 0.9 * q,
        soft: 24,
        wait: i * 0.006
      })
    }
    // the steam itself: up, and what reaches the ceiling goes on along it, most of it to the benches
    const n = Math.round(12 + 40 * p)
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283),
        q = Math.random()
      fog.add({
        x: x0 + 0.12 * Math.cos(a),
        y: HEAP + 0.02,
        z: z0 + 0.12 * Math.sin(a),
        vx: 0.35 * Math.cos(a),
        vy: 1.9 + 1.5 * q,
        vz: 0.3 * Math.sin(a) + 0.1,
        rx: Math.cos(a) * 0.55 - 0.3,
        rz: 0.5 + 0.9 * Math.random(),
        top: 2.7,
        drag: 0.25,
        size: 0.1 + 0.1 * q,
        grow: 0.4 + 0.2 * q,
        a: (0.42 + 0.42 * p) * (0.7 + 0.5 * q),
        life: rnd(3.4, 6.4),
        sink: 0.07,
        soft: 14,
        wait: 0.05 + i * 0.02 * (0.6 + p)
      })
    }
    // the front that rolls under the ceiling and comes down over the eyes when the heat does
    for (let i = 0; i < 44 * p; i++) {
      const q = Math.random()
      fog.add({
        x: rnd(-1.9, 2.4),
        y: 2.55 - 0.3 * q,
        z: -0.9 + 0.7 * q,
        vx: rnd(-0.15, 0.15),
        vy: -0.12 - 0.34 * Math.random(),
        vz: 0.75 + 0.5 * q,
        drag: 0.35,
        size: 0.36 + 0.24 * q,
        grow: 0.3,
        a: 0.72 * (0.4 + 0.6 * p),
        life: rnd(2.6, 4),
        sink: 0.13,
        soft: 5,
        wait: LAG - 0.55 + rnd(0, 0.9)
      })
    }
  }
  const spring = (p, v, to, k, d, dt) => {
    // in small steps, so that a slow picture cannot throw it about
    const n = Math.max(1, Math.ceil(dt / 0.009)),
      h = dt / n
    for (let i = 0; i < n; i++) {
      v.addScaledVector(tmp2.copy(to).sub(p), k * h).multiplyScalar(Math.exp(-d * h))
      p.addScaledVector(v, h)
    }
  }
  const at = (x, y, z, o) => {
    const c = Math.cos(BASE + look.yaw),
      s = Math.sin(BASE + look.yaw)
    return o.set(eye.x + x * c + z * s, eye.y + y, eye.z - x * s + z * c)
  }
  function ladle(dt) {
    const lesson = company.lesson,
      seat = SEATS[Math.round(steam.level)].eye[2]
    let k = 150,
      d = 17
    // at rest the ladle lies across the knees, low in the picture
    // and on the way to the door it is put down
    const low = phase === 'go' ? 1.1 * part(t, 0, 0.5) : 0,
      level = lesson ? lesson.water : steam.water
    at(0.26, -0.4 - low + 0.004 * Math.sin(S.time * 1.7), -0.5, want.g)
    at(-0.02, -0.35 - low, -1.12, want.b)
    want.roll = 0
    letgo = clamp(letgo + (lesson && lesson.t > 0.3 ? dt * 2.6 : -dt * 1.8))
    if (lesson) {
      want.g.copy(lesson.g)
      want.b.copy(lesson.b)
      want.roll = lesson.roll
      k = lesson.k
      d = lesson.d
    } else if (letgo > 0.05) {
      // back in the pail: the hand comes and takes it
      want.b.set(PAIL[0], PAIL[1] - 0.03, PAIL[2])
      want.g.set(PAIL[0] + 0.14, PAIL[1] + 0.45, PAIL[2] + 0.55)
    } else if (swing) {
      swing.t += dt
      const q = swing.t
      k = 460
      d = 27
      give(swing.to)
      want.roll = -2.3 * part(q, 0.1, 0.3)
      if (q > 0.13 && !swing.out) {
        swing.out = true
        empty()
      }
      if (q > 0.85) swing = null
    } else if (aiming >= 0) {
      // the harder the throw will be, the further back it goes: one feels the needle in the arm
      const p = power
      at(0.24, -0.25 - 0.06 * p, -0.56 + 0.2 * p, want.g)
      at(0.12, -0.27 - 0.19 * p, -1.27 + 0.27 * p, want.b)
      k = 260
      d = 24
    } else if (loaded) {
      at(0.25, -0.33 + 0.003 * Math.sin(S.time * 1.7), -0.53, want.g)
      at(0.03, -0.29, -1.21, want.b)
    } else if (filling) {
      // the bowl goes down into the pail and comes up full
      const w = steam.water
      want.b.set(PAIL[0], PAIL[1] + 0.03 - 0.06 * Math.sin(Math.PI * clamp(w * 1.15)) + 0.06 * part(w, 0.8, 1), PAIL[2])
      want.g.set(PAIL[0] + 0.19, PAIL[1] + 0.42, PAIL[2] + 0.55)
      want.roll = 0.55 * (1 - w)
      k = 240
      d = 24
    }
    spring(now.g, now.gv, want.g, k, d, dt)
    spring(now.b, now.bv, want.b, k, d, dt)
    now.rv += (want.roll - now.roll) * 420 * dt
    now.rv *= Math.exp(-28 * dt)
    now.roll += now.rv * dt
    dir.copy(now.b).sub(now.g).normalize()
    const { tool } = room,
      { water } = tool.userData
    tool.position.copy(now.g)
    // lookAt of an object turns its +z to the point, and the ladle lies along -z
    tool.matrix.lookAt(now.g, tmp.copy(now.g).add(dir), tool.up)
    tool.quaternion.setFromRotationMatrix(tool.matrix)
    tool.rotateZ(now.roll)
    water.visible = level > 0.03 && !swing?.out
    water.position.y = -0.02 + 0.036 * level + 0.002 * Math.sin(S.time * 11)
    water.scale.set(0.6 + 0.4 * level, 1, 0.6 + 0.4 * level)
    water.position.z = -REACH * (1 - water.scale.z)
    // the arm comes from the shoulder beside the eye; when it is too short one leans forward (measured from where one sits)
    const busy = lesson ? lesson.t < 0.3 : swing ? swing.t < 0.5 : filling || letgo > 0.05
    at(0.24, -0.24, 0.06, arm.shoulder)
    const far = busy
      ? Math.max(
          0,
          tmp
            .copy(want.g)
            .sub(tmp2.copy(arm.shoulder).setZ(seat + 0.06))
            .length() -
            hands.right.reach +
            0.08
        )
      : 0
    lean += (far - lean) * Math.min(1, dt * 9)
    at(0.24, -0.24, 0.06, arm.shoulder).add(room.g.position)
    // the palm lies against the handle from the right, and the wrist turns with it
    face.set(-1, -0.2, 0).applyAxisAngle(dir, now.roll * 0.72)
    face.addScaledVector(dir, -face.dot(dir))
    grip(arm, tmp.copy(now.g).add(room.g.position), dir, face.normalize(), -0.002, 0.5, 1)
    arm.out.set(0.8, -0.6, 0.15)
    arm.curl = arm.thumb = 0.93
    // somebody else has it: the hand goes down and waits
    if (letgo > 0) arm.palm.lerp(at(0.3, -0.85, -0.2, tmp).add(room.g.position), ease(letgo))
    if (letgo < 1) hands.right(arm)
    else hands.right.hide()
  }
  /** where a throw would go now: to this point, as far away as the stones are, and so many metres past their middle */
  function target() {
    const x = STOVE[0] - eye.x,
      z = STOVE[2] - eye.z,
      a = -Math.sin(gaze),
      b = -Math.cos(gaze),
      far = Math.hypot(x, z)
    return { yaw: gaze, x: eye.x + a * far, z: eye.z + b * far, side: Math.abs(x * b - z * a) }
  }
  /** the end of a swing: low on the right, so that one sees the water fly, and the ladle points where one looks */
  function give({ yaw, x, z }) {
    const y = Math.max(eye.y - 0.16, HEAP + 0.34),
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      // as far as the arm goes, but not over the timber before the stones, nor over whoever sits beside
      f = Math.min(1.36, (eye.z - 0.08) / Math.max(0.5, c)) * (1 - 0.3 * clamp((yaw - 0.5) / 0.6)) - REACH * 0.95
    want.g.set(eye.x + 0.27 * c - f * s, y - 0.13, eye.z - 0.27 * s - f * c)
    tmp.set(x, 0, z).sub(tmp2.copy(want.g).setY(0)).normalize()
    want.b.copy(want.g).addScaledVector(tmp, REACH * 0.98)
    want.b.y = y
  }
  /** Space: hold to fill, let go when there is enough; hold again to swing, let go to throw */
  function handle(dt) {
    if (aiming >= 0) {
      aiming += dt
      power = needle(aiming, steam.period)
      if (act.hold) return
      // a touch is not a throw yet: whoever does not know it is told
      if (aiming < 0.11) hud.way(tr('Hold it down, let go on the stones', 'Pidä pohjassa, päästä kiukaan kohdalla'))
      else {
        swing = { t: 0, out: false, power, to: target() }
        sounds.whoosh(0.3 + power)
        loaded = false
      }
      aiming = -1
    } else if (loaded) {
      if (act.tap && !swing) {
        aiming = 0
        power = 0
        hud.way()
      }
    } else if (act.tap) {
      if (swing && !swing.out) empty()
      swing = null
      filling = true
      brim = false
      sounds.scoop()
      hud.way()
    } else if (filling && !act.hold) {
      filling = false
      if (steam.water > 0.06) {
        loaded = true
        sounds.tap()
      } else {
        steam.water = 0
        hud.way(tr('Hold it down', 'Pidä pohjassa'))
      }
    }
    if (filling && steam.water >= 1 && !brim) {
      brim = true
      sounds.brim()
    }
  }
  /** the wrist has turned: the water leaves the ladle */
  function empty() {
    const n = steam.water,
      got = steam.throw(swing.power, swing.to.side)
    if (!got) return
    launch(n, got, swing.to)
    const p = got.steam
    cues = []
    if (got.where !== 'stones') {
      missedAt = S.time
      return
    }
    // a good one: nobody says a word until it has passed
    if (p > 0.4 || steam.shut) voices.still = 4.7
    felt(p)
  }
  function felt(p) {
    cue(2.8 + p, () => sounds.nose(0.5 + 0.6 * p))
    cue(3.6 + p * 0.5, () => {
      if (steam.fits && p > 0.25) sounds.sigh(steam.throws)
      if (steam.shut && p > 0.25) {
        sounds.sigh(steam.throws + 1, 0.35, 0.8)
        sounds.sigh(steam.throws + 2, 0.8, 0.9)
      }
    })
    for (const at of [4.6, 5.9]) cue(at, () => p > 0.25 && sounds.tick())
  }
  /** what flying water meets: 'stones', 'front', 'rail', 'floor', 'wall' (the bricks), 'glass', 'panel', 'bench', somebody, or nothing
      yet */
  function meets(p) {
    const a = p.x - STOVE[0],
      b = p.z - STOVE[2]
    if (p.y < 0.02) return 'floor'
    if (p.z < BRICKS + 0.012 && Math.abs(a) < 0.7) return 'wall'
    if (p.z < Z0 + 0.01) return p.x > WIN[0] && p.x < WIN[1] && p.y > WIN[2] && p.y < WIN[3] ? 'glass' : 'panel'
    if (p.x < X0 + 0.04 || p.x > X1 - 0.01) return 'panel'
    if (p.x < -1.4 && p.y < (p.x < -2 ? 0.84 : 0.42)) return 'bench'
    for (const o of company.list)
      if (
        o.group.visible &&
        p.y < o.at.y + 0.12 &&
        (p.y > o.at.y - 0.22
          ? Math.hypot(p.x - o.at.x, p.z - o.at.z) < 0.16
          : p.y > o.place.top && Math.hypot(p.x - o.x, p.z - o.z) < 0.22)
      )
        return o
    if (Math.abs(a) < HALF[0] && Math.abs(b) < HALF[1] && p.y < HEAP + 0.02 - (a * a + b * b) * BULGE)
      return b > HALF[1] - 0.06 && p.y < 0.95 ? 'front' : 'stones'
    return Math.abs(p.z - RAIL) < 0.045 && p.y < 0.87 && Math.abs(a) < 0.9 ? 'rail' : null
  }
  /** n: how much water, got: what rules.js made of the throw, to: where one looked */
  function launch(n, got, to = { x: STOVE[0], z: STOVE[2] }) {
    const start = now.b.clone().add(tmp.set(0.02, 0.03, -0.03)),
      line = V(to.x - start.x, 0, to.z - start.z),
      far = line.length()
    line.divideScalar(far)
    // the rules measure from the middle of the stones, wherever one sits. Beside the stones a hard throw flies on through the room
    const more = got.d - THROW.middle,
      end = V(to.x, HEAP - 0.02, to.z)
        .addScaledVector(
          line,
          got.where === 'wall' ? more * 1.9 : got.where === 'side' ? more + 1.4 * Math.max(0, more - 0.3) : more
        )
        .add(tmp.set(rnd(-0.08, 0.06), 0, 0)),
      fly = 0.25 + 0.085 * far + 0.05 * more
    const v = V((end.x - start.x) / fly, (end.y - start.y) / fly + 4.9 * fly, (end.z - start.z) / fly),
      p = start.clone(),
      u = v.clone()
    let time = 0,
      kind = null
    for (; time < 1.4 && !kind; time += 0.004) {
      u.y -= 9.8 * 0.004
      p.addScaledVector(u, 0.004)
      kind = meets(p)
    }
    oops = kind
    pour = { t: 0, n, got, from: start, v, end: time, at: p, kind, hit: false }
    for (let i = 0; i < 10 + 26 * n; i++)
      beads.push({
        p: start.clone().add(tmp.set(rnd(-0.04, 0.04), rnd(-0.01, 0.03), rnd(-0.04, 0.04))),
        v: v.clone().add(tmp.set(rnd(-0.34, 0.34), rnd(-0.3, 0.45), rnd(-0.34, 0.34))),
        t: -rnd(0, RUN),
        end: 1.3,
        s: rnd(0.0035, 0.0095),
        fresh: true
      })
  }
  /** the water lands: the sound at once, the heat later */
  function landed() {
    const { got, at: p, n, kind } = pour,
      q = got.steam,
      hot = got.where === 'stones',
      body = typeof kind === 'object' && kind,
      // a wall across the line of sight: it shows where it is wet
      upright = !hot && (kind === 'wall' || kind === 'glass' || (kind === 'panel' && p.z < Z0 + 0.02))
    splash.x = p.x - STOVE[0]
    splash.z = clamp(p.z - STOVE[2], -HALF[1], HALF[1])
    if (got.where === 'stones') sounds.stones(n, p)
    if (q > 0.02) {
      sounds.hiss(q)
      burst(q)
      splash.v = clamp(0.4 + q)
    }
    kickV += 0.3 + 0.9 * q
    if (upright || (body && !hot)) sounds.splat(n, true, V(p.x, p.y, p.z))
    else if (!hot)
      sounds.splat(n, false, V(p.x, 0, kind === 'rail' || kind === 'front' ? Math.max(p.z, RAIL + 0.12) : p.z))
    if (upright) {
      room.u.uWall.value.set(p.x, p.y, (wet.wall = 0.5 + 0.5 * n), 0)
      room.u.uAt.value = kind === 'wall' ? BRICKS : Z0
    }
    if (upright && kind === 'wall') {
      // the bricks behind the stones are warm, but no more than that
      for (let i = 0; i < 9; i++)
        fog.add({
          x: p.x + rnd(-0.2, 0.2),
          y: p.y + rnd(-0.2, 0.1),
          z: BRICKS + 0.06,
          vx: 0,
          vy: rnd(0.25, 0.6),
          vz: 0.12,
          size: 0.08,
          grow: 0.2,
          a: 0.16,
          life: rnd(1, 2),
          soft: 8,
          wait: rnd(0.3, 1.2)
        })
    } else if (!hot && !upright) {
      const before = kind === 'rail' || kind === 'front'
      room.u.uFlo.value.set(p.x, before ? Math.max(p.z, RAIL + 0.12) : p.z, (wet.floor = 0.5 + 0.5 * n))
    }
    if (body && !hot) {
      // a whole ladle from the bucket is colder than one thinks
      body.ducks = Math.max(body.ducks, 0.68)
      if (body.id !== 'quiet') sounds.growl(body.id.length, 0.08)
    }
    // some of it jumps off again
    for (let i = 0; i < 8 + (hot ? 20 * q : 40 * n); i++) {
      const a = rnd(0, 6.283),
        r = rnd(0.02, 0.16),
        b = V(p.x + r * Math.cos(a), p.y + 0.03, p.z + r * Math.sin(a)),
        v = V(rnd(0.1, 0.9) * Math.cos(a), rnd(0.7, 2.1), rnd(0.1, 0.9) * Math.sin(a))
      if (upright) {
        b.set(p.x + r * Math.cos(a), p.y + r * Math.sin(a), p.z + 0.03)
        v.set(rnd(-0.9, 0.9), rnd(-0.4, 1.1), rnd(0.3, 1.3))
      }
      beads.push({ p: b, v, t: hot ? -rnd(0, 0.5) * q : -rnd(0, 0.05), end: rnd(0.14, 0.4), s: rnd(0.002, 0.0052) })
    }
  }
  const m4 = new T.Matrix4(),
    quat = new T.Quaternion(),
    size = V(),
    Z = V(0, 0, 1)
  function water(dt) {
    // drops
    let n = 0
    beads = beads.filter((b) => {
      b.t += dt
      if (b.t < 0) return true
      b.v.y -= 9.8 * dt
      b.p.addScaledVector(b.v, dt)
      if (b.t > b.end || n >= DROPS || (b.fresh && meets(b.p))) return false
      const v = b.v.length(),
        k = b.s * Math.min(1, (b.end - b.t) * 30)
      quat.setFromUnitVectors(Z, tmp.copy(b.v).divideScalar(v || 1))
      room.spray.setMatrixAt(n++, m4.compose(b.p, quat, size.set(k, k, k * (1 + v * 0.34))))
      return true
    })
    room.spray.count = n
    room.spray.instanceMatrix.needsUpdate = true
    room.spray.visible = n > 0 || t < 0.3
    // the sheet between ladle and stones
    const { sheet } = room,
      P = sheet.geometry.attributes.position,
      A = sheet.geometry.attributes.aA
    sheet.visible = !!pour || t < 0.3
    if (!pour) {
      if (sheet.visible) P.array.fill(0)
      return
    }
    pour.t += dt
    const FLY = pour.end
    dir.set(pour.v.z, 0, -pour.v.x).normalize()
    for (let j = 0; j < LONG; j++) {
      const q = j / (LONG - 1),
        raw = pour.t - q * RUN,
        a = clamp(raw, 0, FLY),
        w = (0.03 + 0.17 * Math.min(1.2, a / 0.34)) * (0.5 + 0.5 * pour.n) * (1 - 0.35 * q)
      for (let i = 0; i < WIDE; i++) {
        const x = (i / (WIDE - 1)) * 2 - 1,
          b = j * WIDE + i
        tmp
          .copy(pour.from)
          .addScaledVector(pour.v, a)
          .addScaledVector(dir, x * w)
        P.setXYZ(b, tmp.x, tmp.y - 4.9 * a * a - 0.03 * x * x * (a / FLY) + 0.01 * Math.sin(x * 4 + q * 9), tmp.z)
        A.setX(
          b,
          raw <= 0 || raw >= FLY
            ? 0
            : (1 - 0.45 * (a / FLY)) * clamp(raw / 0.03) * clamp((FLY - raw) / 0.03) * (0.5 + 0.5 * pour.n)
        )
      }
    }
    P.needsUpdate = A.needsUpdate = true
    sheet.geometry.computeVertexNormals()
    sheet.material.uniforms.uRun.value = pour.t * 3
    if (!pour.hit && pour.t > FLY) {
      pour.hit = true
      landed()
    }
    if (pour.t > FLY + RUN) pour = null
  }
  const pick = (k) => {
    // only who is still there
    const l = SAY[k].filter((e) => e.every(([who]) => company.here(who)))
    // the silent one always begins with the same words, the others anywhere
    said[k] = k === 'guest' ? steam.guests - 1 : (said[k] ?? Math.floor(Math.random() * l.length)) + 1
    return l[said[k] % l.length]
  }
  const MUTE = { wait: 1, hush: 1, big: 1 }
  function steaming(dt) {
    if (t === 0) voices.say(greeting)
    const y = press || (Math.abs(act.y) > 0.5 ? Math.sign(act.y) : 0),
      last = steam.wish?.id === 'last'
    press = 0
    if (y && !held && steam.move(y)) {
      sounds.bench()
      kickV -= 0.25 * y
      benchTold = 99
    }
    held = !!y
    look.x -= act.x * dt * 1.15
    if (!steam.shut && !steam.guest && !next && letgo < 0.05) handle(dt)
    else {
      filling = loaded = false
      aiming = -1
    }
    for (const e of steam.update(dt, filling && act.hold)) {
      if (MUTE[e]) continue
      const asked = e.startsWith('ask:'),
        loud = asked || /^(met:|last:|peek|flee|left)/.test(e)
      if (asked) wishTold = t
      if (e === 'hot' || e === 'ask:boast') benchTold = Math.max(benchTold, 0.01)
      if (e === 'ask:door' || e === 'peek' || e === 'left') sounds.door()
      if (e === 'ask:door') company.enter()
      else if (e === 'peek') company.peek()
      else if (e === 'flee') company.flee()
      else if (e === 'left') company.gone()
      if (/^(short|wall|side)/.test(e)) {
        // when it has landed, and everybody has looked at it
        const soaked = SOAK[oops?.id]
        cue(0.75, () => voices.say(soaked ? [soaked] : pick(oops === 'glass' ? 'glass' : e), true))
        continue
      }
      if (e === 'guest') {
        cue(0.9, lesson)
        continue
      }
      if (e === 'met:last') {
        // the best thing in a sauna: nothing
        voices.hush(2.6)
        voices.say(pick(e))
      } else if (loud || (!voices.busy && !(e === 'good' && chat.length))) voices.say(pick(e), loud)
      if (e.startsWith('met:')) {
        sounds.sigh(steam.met.length, 0.1, 0.9)
        good = 1
      }
      if (e === 'last:strong') for (const i of [0, 1, 2]) cue(0.3 + i * 0.5, () => sounds.bench(1.3))
    }
    if (steam.door > 0 && steam.door - dt <= 0) sounds.door(true)
    if (act.hold && act.tap) missedAt = -9
    // the two regulars go on where nothing else is going on
    const coming = (steam.wishes[steam.next]?.at ?? 0) + steam.late
    if (
      chat.length &&
      !steam.wish &&
      !steam.final &&
      !steam.guest &&
      !(steam.door > 0) &&
      steam.peek - steam.t + steam.late > 4 &&
      !voices.busy &&
      voices.idle > 0.8 &&
      t > chatAt &&
      coming - steam.t > 5
    ) {
      voices.say(chat.shift())
      chatAt = t + 8
    }
    ladle(dt)
    water(dt)
    if ((hazeIn -= dt) < 0) {
      hazeIn = 0.8
      haze()
    }
    if (steam.door > 0 && (leak -= dt) < 0) {
      // the warm air goes out under the ceiling, and a cool breath comes in along the floor
      leak = 0.045
      const up = Math.random() < 0.6
      fog.add({
        x: rnd(2, 3),
        y: up ? rnd(1.6, 2.3) : rnd(0.05, 0.3),
        z: up ? rnd(-2.4, -1.2) : -2.9,
        vx: up ? 0.35 : rnd(-0.5, 0.2),
        vy: up ? -0.12 : 0.02,
        vz: up ? -1.5 : rnd(0.5, 1.1),
        size: rnd(0.12, 0.24),
        grow: 0.3,
        a: (up ? 0.2 + 0.5 * clamp(steam.air * 2) : winter ? 0.34 : 0.14) * 0.8,
        life: up ? 0.9 : 2,
        soft: 6
      })
    }
    fog.update(dt)
    // what comes through the air is felt: the picture goes soft, the ears close, the head bows by itself
    const wave = steam.coming.reduce((s, [at, v]) => s + v * clamp(1 - Math.abs(steam.t - at - 2.2) / 1.4), 0),
      over = Math.max(0, steam.heat - steam.to)
    mist += (clamp(wave * 1.9 + over * 1.3, 0, 0.9) - mist) * Math.min(1, dt * 2.4)
    bow += (ease(clamp((wave - 0.12) / 0.3)) - bow) * Math.min(1, dt * 2.6)
    hud.fog(mist)
    hud.sweat(dt, clamp((steam.heat - 0.28) * 1.5))
    sounds.muffle(mist * 0.38)
    fire += ((voices.still > 0 || steam.final ? 0.35 : 1) - fire) * Math.min(1, dt * 1.5)
    sounds.fire(dt, fire)
    company.update(dt, {
      steam,
      voices,
      eye,
      wave,
      now,
      sounds,
      busy: !!swing || !!pour || S.time - missedAt < 0.7,
      missed: S.time - missedAt < 4 ? 1 : 0
    })
    if (wave > 0.12) heartbeat(dt, 84 + 60 * wave, 0.35 + wave)
    // one hears oneself breathe, the more the hotter it is
    if ((breathIn -= dt) < 0) {
      breathIn = 4.6 - 1.8 * steam.heat
      if (wave < 0.1 && t > 3) sounds.nose(0.1 + 0.3 * steam.heat)
    }
    const u = room.u
    u.uHot.value += (0.3 + 0.7 * steam.stones - u.uHot.value) * Math.min(1, dt * 2)
    u.uFog.value += (0.1 + 0.9 * steam.air + 0.6 * wave - u.uFog.value) * Math.min(1, dt * 1.6)
    u.uWetS.value = clamp(steam.throws / 9)
    splash.v = Math.max(0, splash.v - dt * 0.13)
    u.uSpl.value.set(splash.x, splash.z, splash.v)
    drying(dt)
    doorTo(steam.door > 0 ? 1 : 0, dt)
    // the small bar only confirms what one feels: light is what is still on its way
    const { heat, from, to, fits } = steam
    good = Math.max(0, good - dt * 0.6)
    hud.bar(
      !steam.final && t > 1.2,
      heat,
      steam.shut ? heat : heat + steam.pending * 1.02 + steam.hope,
      from,
      to,
      fits ? 'good' : heat > to ? 'bad' : '',
      steam.door > 0 ? LEAK : steam.wish && (t - wishTold < 7 || last) ? ASKED[steam.wish.id] : ''
    )
    // a key is named when it is needed, and then no more
    if (benchTold > 0 && benchTold < 7) benchTold += dt
    const free = !steam.shut && !steam.guest && !next,
      learning = steam.throws < 2 || steam.misses > 0 || (last && !act.hold),
      zone = reach(steam.water, target().side),
      astray = free && !zone && !swing && (aiming >= 0 || (loaded && learning))
    if (astray) hud.way(tr('Look at the stones', 'Katso kiuasta'))
    else if (past) hud.way()
    past = astray
    hud.ladle(
      !free ? '' : aiming >= 0 ? 'aim' : filling ? 'fill' : loaded ? 'full' : '',
      aiming >= 0 ? power : steam.water,
      zone
    )
    ui.keys(
      !free
        ? []
        : learning
          ? [
              [
                'Space',
                aiming >= 0
                  ? tr('let go on the stones', 'päästä kiukaan kohdalla')
                  : loaded
                    ? tr('hold: swing', 'pidä pohjassa: ota vauhtia')
                    : filling
                      ? tr('let go when there is enough', 'päästä, kun vettä on sopivasti')
                      : tr('hold: fill the ladle', 'pidä pohjassa: täytä kauha')
              ]
            ]
          : benchTold > 0 && benchTold < 7
            ? [['W S', tr('a bench up, down', 'laudetta ylös, alas')]]
            : []
    )
    if (steam.done) {
      phase = 'go'
      t = 0
      ago = -1
      cues = []
      ui.keys()
      voices.hush(1)
      hud.bar(false)
      hud.ladle('')
      cue(0.45, () => sounds.door())
      for (const at of [0.9, 1.45]) cue(at, () => sounds.step(false))
      cue(1.1, () => change('deck', 1.1, 1.5, daylight()))
    }
  }
  /** the silent one has seen enough */
  function lesson() {
    swing = null
    company.teach({
      say: () => voices.say(pick('guest'), true),
      pour() {
        const q = steam.show()
        launch(0.8, { d: THROW.middle, where: 'stones', share: 1, steam: q })
        voices.still = 1.6
        felt(q)
      },
      word: () => voices.say(pick('taught'), true),
      done() {
        steam.back()
        missedAt = -9
      }
    })
  }
  /** what missed the stones dries, and on the bricks it runs down first */
  function drying(dt) {
    const { uFlo, uWall } = room.u
    uFlo.value.z = wet.floor = Math.max(0, wet.floor - dt * 0.03)
    uWall.value.z = wet.wall = Math.max(0, wet.wall - dt * 0.045)
    uWall.value.w = Math.min(1.1, uWall.value.w + dt * 0.34 * Math.max(0.15, 1 - uWall.value.w))
  }
  function doorTo(v, dt) {
    const u = room.u.uDoor
    u.value += (v - u.value) * Math.min(1, dt * 4)
    room.door.rotation.y = -1.25 * ease(clamp(u.value))
    room.door.userData.back.visible = u.value > 0.02
  }
  /** up from the bench and to the door, where the light is */
  function going(dt) {
    ladle(dt)
    water(dt)
    fog.update(dt)
    mist *= Math.exp(-dt * 2)
    bow *= Math.exp(-dt * 3)
    hud.fog(mist)
    hud.sweat(dt, 0.5)
    sounds.fire(dt, 0.5)
    sounds.city(0.1 + 0.5 * part(t, 0.5, 2), 0.3)
    if (t > 0.5) {
      room.tool.visible = false
      hands.right.hide()
    }
    doorTo(t > 0.45 ? 2.6 : 0, dt)
    drying(dt)
    company.update(dt, { steam, voices, eye, wave: 0, now, sounds, busy: false, missed: 0 })
    room.u.uFog.value *= Math.exp(-dt * 0.25)
  }

  // ------------------------------------------------------------------ act 2
  const cool = () => airColour(air.uAir.value, night(), renderer.toneMappingExposure)
  /** steam from the skin and breath, near the eye and a little before it */
  function warm(dt, much, out) {
    cool()
    air.uSea.value = jetty.g.position.y + (phase === 'rest' ? DECK : 0) + 0.01
    if (much && (rate -= dt * much) < 0) {
      rate = 0.13
      const a = camera.rotation.y + rnd(-0.75, 0.75),
        d = rnd(0.5, 1.15)
      vapour.add({
        x: camera.position.x - Math.sin(a) * d,
        y: camera.position.y - rnd(0.5, 0.64),
        z: camera.position.z - Math.cos(a) * d,
        vx: 0.05,
        vy: rnd(0.22, 0.4),
        vz: 0.02,
        drag: 0.1,
        size: rnd(0.06, 0.13),
        grow: 0.14,
        a: winter ? 0.26 : 0.19,
        life: 2.6,
        soft: 3
      })
    }
    // in July nobody sees his own breath
    if (out && winter) {
      const s = Math.sin(camera.rotation.y),
        c = Math.cos(camera.rotation.y)
      vapour.add({
        x: camera.position.x - s * 0.42,
        y: camera.position.y - 0.13,
        z: camera.position.z - c * 0.42,
        vx: -s * 0.5 + rnd(-0.05, 0.05),
        vy: 0.05,
        vz: -c * 0.5 + rnd(-0.05, 0.05),
        drag: 1.3,
        size: 0.035,
        grow: 0.17,
        a: 0.15,
        life: 1.9,
        soft: 5
      })
    }
    vapour.update(dt)
  }
  function heartbeat(dt, bpm, v) {
    beat *= Math.exp(-dt * 9)
    if ((heart -= dt) < 0) {
      heart = 60 / bpm
      beat = 1
      sounds.heart(v)
    }
  }
  const birds = () => !winter && night() < 0.35
  const WALK = 4.3,
    PACE = 0.56
  function onDeck(dt) {
    warm(dt, 1.5 * (1 - 0.6 * depth))
    sounds.lap(dt, winter, birds())
    hud.sweat(dt, 0)
    if (t < WALK) {
      if (Math.floor(ago / PACE) !== Math.floor(t / PACE)) sounds.step(winter)
      if (t > 1.3 && !said.hello) {
        said.hello = 1
        voices.say(winter ? DIP.ice : DIP.hello)
      }
      heartbeat(dt, 96, 0.25)
      press = 0
      return
    }
    const thinking = nerve === 1
    heartbeat(dt, 100 + 30 * depth + (thinking ? Math.min(40, stood * 14) : 0), 0.3 + 0.6 * depth)
    if (nerve < 2) {
      // W goes down the steps, S up again, and at the stomach everybody stops
      const v = act.y > 0.3 ? 1 : act.y < -0.3 && depth > 0 ? -1 : 0
      depth = clamp(depth + v * dt * (depth < 0.3 ? 0.27 : 0.2), 0, NERVE)
      if (thinking && depth < NERVE - 0.04) nerve = 0
    }
    for (const [i, d] of [0.28, 0.45, NERVE].entries())
      if (depth >= d - 0.001 && deepest < d - 0.001) {
        ui.flash(DEPTH[i], '', 1200)
        sounds.splash(0.3 + i * 0.2)
        if (i) sounds.gasp(0.5 + 0.3 * i)
        kickV -= 0.3 + 0.3 * i
        extra.u.uB.value[births++ % 6] = U.uTime.value
      }
    deepest = Math.max(deepest, depth)
    extra.rings.visible = !winter && depth > 0.2
    if (nerve === 0 && depth >= NERVE) {
      nerve = 1
      stood = 0
      press = 0
      held = true
    }
    if (nerve === 1) {
      stood += dt
      if (stood > 5 && !said.nerve) {
        said.nerve = 1
        voices.say(DIP.nerve[births % DIP.nerve.length])
      }
      if (stood > 0.55 && (act.tap || press > 0)) {
        nerve = 2
        sounds.gasp(0.9)
      }
    } else if (nerve === 2) depth += dt * (0.35 + 2.6 * (depth - NERVE + 0.05) * 4)
    press = 0
    if (depth === 0) up += dt
    hud.cold(deepest > 0.28 ? 0.55 * depth : 0)
    hud.way(nerve === 1 && stood > 0.55 ? tr('Now.', 'Nyt.') : '')
    ui.keys(
      nerve === 2
        ? []
        : nerve === 1
          ? stood > 0.55
            ? [['Space', tr('in', 'sisään')]]
            : []
          : [
              ['W', tr('down the steps', 'portaat alas')],
              ...(up > 8 && depth === 0 ? [['E', tr('stay dry today', 'jää tänään kuivaksi')]] : [])
            ]
    )
    if (up > 15 && !said.wait) {
      said.wait = 1
      voices.say(DIP.wait)
    }
    if (up > 34) dryOff()
    if (depth >= 0.95) plunge()
  }
  const dryOff = () => change('rest', 0.8, 1.1, daylight())
  const UNDER = 0.95
  function plunge() {
    phase = 'swim'
    t = 0
    ago = -1
    depth = 1
    cues = []
    dip = new Dip(winter)
    mine = 1
    voices.hush()
    ui.keys()
    hud.way()
    sounds.splash(1.2)
    sounds.under()
    hud.bubbles(34)
    // behind the swimmer already, so that nothing has to be made ready in front of his eyes
    extra.towel.visible = extra.hold.visible = true
  }
  function swimming(dt) {
    sounds.lap(dt, winter && t > UNDER, birds() && t > 4)
    hud.draw(dt)
    extra.rings.visible = !winter && t > UNDER
    if (t < UNDER + 0.9) {
      // the first second: white, then dark and far away, then up into the noise and the light with no air at all
      const [top, mid, low] = night() > 0.5 ? ['#123848', '#05202c', '#010a10'] : ['#a5dcd8', '#1d707a', '#07303b'],
        dark = `radial-gradient(ellipse at 50% -12%, ${top}, ${mid} 42%, ${low} 92%)`,
        white = t < 0.09
      hud.cover(white ? 0.9 : t < UNDER ? 1 : 1 - part(t, UNDER, UNDER + 0.28), white ? '#e9f7ff' : dark)
      hud.cold(1)
      if (told(UNDER)) {
        sounds.muffle(0, 0.05)
        sounds.city(1, 0.05)
        sounds.splash(0.8)
        sounds.gasp(1.5)
        hud.rain(30)
        kickV += 1.6
        for (const i of [0, 1]) extra.u.uB.value[births++ % 6] = U.uTime.value - i * 0.5
      }
      heartbeat(dt, 148, 1)
      warm(dt, 0)
      press = 0
      return
    }
    hud.cover(0)
    heartbeat(dt, 146 - 84 * dip.calm, 0.95 - 0.6 * dip.calm)
    warm(dt, 0.5, dip.out && act.hold && Math.random() < dt * 24)
    const was = dip.out,
      before = dip.ring,
      word = dip.update(dt, act.hold)
    if (dip.out !== was) {
      if (dip.out) extra.u.uB.value[births++ % 6] = U.uTime.value
      // the cold still breathes for you now and then
      if (!dip.out && dip.calm < 0.3) sounds.gasp(0.55)
    }
    const settled = dip.kept >= dip.need && dip.calm > 0.8
    still = clamp(still + (settled ? dt * 0.3 : -dt * 0.5))
    sounds.calm(clamp((Math.abs(dip.ring - before) / Math.max(dt, 0.004)) * 1.5), dip.out, still)
    if (word === 'calm') {
      good = 1
      if (dip.kept === 2 && !calmTold) {
        calmTold = true
        voices.say(DIP.calm)
      }
    } else if (word === 'short' && dip.breaths < 5) ui.flash(tr('Longer', 'Pidempään'), '', 900)
    else if (word === 'enough') voices.say(DIP.enough, true)
    good = Math.max(0, good - dt * 1.4)
    // one's own disc grows and shrinks at the speed of the ring, so one sees how well they fit
    mine = clamp(mine + (act.hold ? -dt / dip.long(true) : dt / dip.long(false)))
    shown += (1 - 0.72 * still - shown) * Math.min(1, dt * 2.5)
    hud.breathe({
      ring: dip.ring,
      mine: ease(mine),
      out: dip.out,
      held: act.hold,
      rough: clamp(1.15 * (1 - dip.calm)) ** 1.3,
      time: S.time,
      v: shown,
      good,
      beat
    })
    hud.way(
      dip.breaths < 2 && !next
        ? dip.out
          ? tr('Out: hold', 'Ulos: pidä pohjassa')
          : tr('In: let go', 'Sisään: päästä')
        : ''
    )
    // the cold creeps in again from the edges when one stays too long
    hud.cold(
      (0.75 * (1 - dip.calm) + 0.9 * clamp((dip.cold - 0.66) * 3)) * (1 - 0.6 * still * (dip.cold < dip.to ? 1 : 0))
    )
    away += ((winter ? 0 : 1) - away) * Math.min(1, dt * 0.2)
    ui.keys(dip.ready || t > 16 ? [['S', tr('come up', 'nouse ylös')]] : [])
    if (press < 0 || act.y < -0.5 || dip.over) leaveWater()
    press = 0
  }
  function leaveWater() {
    if (phase !== 'swim' || next || t < UNDER + 1) return
    sounds.splash(0.9)
    change('rest', 0.7, 1.3, daylight())
  }
  function resting(dt) {
    warm(dt, winter ? 2.2 : 1.6, Math.random() < dt * 3)
    sounds.lap(dt, false, birds())
    hud.draw(dt)
    heartbeat(dt, 72 - 2 * Math.min(6, t), 0.3)
    for (const [at] of SIPS) {
      for (const k of GULPS) if (told(at + k)) sounds.gulp()
      if (told(at + 3.7)) sounds.aah()
    }
    if (over) return
    if (told(5.9)) winter ? sounds.bell() : sounds.horn()
    if (told(6.2)) voices.say([['quiet', dip ? story.word : DRY]])
    if (told(8.6)) result()
  }
  function result() {
    over = true
    const score = points(steam, dip),
      stars = starsOf(score, LIMITS),
      old = readJSON(KEY, {}),
      best = Math.max(old.best || 0, score),
      why = dip ? missed(steam, dip) : 'dry'
    write(KEY, JSON.stringify({ n: (old.n || 0) + 1, best }))
    ctx.finish({
      stars,
      score,
      lines: [
        LADLE[steam.final || 'none'],
        old.best
          ? tr(`${score} points, your best is ${best}`, `${score} pistettä, paras ${best}`)
          : tr(`${score} points out of 100`, `${score} pistettä sadasta`),
        NEXT[(stars === 3 && score > 97) || !why ? 'none' : why]
      ]
    })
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
    if (over) {
      resting(dt) // the steam goes on behind the result
      ago = t
      t += dt
    }
    const k = 1 - Math.exp(-dt * 14),
      wide = phase === 'steam' ? [0.95, 0.5] : [1.15, 0.5]
    look.x = clamp(look.x, -wide[0], wide[0])
    look.y = clamp(look.y, -wide[1], wide[1])
    look.yaw += (look.x - look.yaw) * k
    look.pitch += (look.y - look.pitch) * k
    // a knock that swings out: water on the stones, a cold step, the surface
    const h = Math.min(dt, 0.04)
    kickV += -kick * 210 * h
    kickV *= Math.exp(-13 * h)
    kick += kickV * h
    const b = Math.sin(S.time * 1.5),
      jerk = kick * 0.5
    let f = 62
    if (phase === 'steam' || phase === 'go') {
      const l = Math.min(1, Math.floor(steam.level)),
        q = ease(steam.level - l),
        A = SEATS[l].eye,
        B = SEATS[l + 1].eye,
        g = phase === 'go' ? ease(clamp(t / 2.5)) : 0
      aim += ((swing && swing.t < 0.8 ? 1 : 0) - aim) * Math.min(1, dt * 7)
      eye.set(A[0], A[1] + (B[1] - A[1]) * q + 0.004 * b - 0.05 * bow, A[2] + (B[2] - A[2]) * q - lean + jerk * 0.4)
      eye.y -= 0.24 * Math.max(0, lean - 0.25)
      let yaw = BASE
      if (g) {
        // round the stones and to the door
        const a = tmp.copy(eye),
          m = 1 - g
        eye.set(
          m * m * a.x + 2 * m * g * 2.75 + g * g * 2.78,
          1.58 + (a.y - 1.58) * m + 0.02 * Math.sin(t * 9),
          m * m * a.z + 2 * m * g * 0.7 - g * g * 2.05
        )
        yaw += (Math.atan2(eye.x - OUTSIDE[0], eye.z - OUTSIDE[1]) - BASE) * part(t, 0.1, 1.1)
      }
      const turned = company.lesson ? 0.12 : steam.door > 0 && phase === 'steam' && aiming < 0 ? -0.24 : 0
      glance += (turned - glance) * Math.min(1, dt * 2.2)
      gaze = BASE + glance + look.yaw
      room.u.uEye.value.copy(eye)
      pose.p.copy(eye).add(room.g.position)
      pose.r.set(
        (-0.16 - 0.05 * steam.level) * (1 - g) + look.pitch - 0.3 * bow + jerk - 0.02 * aim,
        yaw + glance * (1 - g) + look.yaw * (1 - g),
        0.003 * b + 0.012 * aim,
        'YXZ'
      )
      sounds.listen(eye, pose.r.y)
      pose.f = 64 - 3 * aim
      outlook(cam)
      return true
    } else if (phase === 'deck') {
      const w = clamp(t / WALK),
        q = part(t, 0, WALK),
        bob = Math.abs(Math.sin((t / PACE) * Math.PI)) * 0.032 * (w < 1 ? Math.sin(Math.PI * w) ** 0.5 : 0),
        d = depth,
        shake = nerve === 1 ? 0.0035 * Math.min(1, stood) : 0
      // the boards first, then the lake. Down the steps: forward and down at the same slope, until the eye is just above the water
      stand(
        0.3 * (1 - q) + 0.012 * Math.sin((t / PACE) * Math.PI) * (1 - q),
        DECK + EYE + bob - ease(d) * 1.9 + 0.006 * b + (nerve === 1 ? 0.025 * part(stood, 0, 0.5) : 0) + jerk * 0.3,
        1.95 - 3.3 * q - 2.3 * d,
        0.1 * (1 - q),
        -0.1 -
          0.34 * (1 - part(t, 0.9, 3)) -
          0.12 * q * (1 - d) -
          0.16 * Math.sin(Math.PI * Math.min(1, d * 1.1)) +
          jerk
      )
      cam.rotation.x += shake * Math.sin(S.time * 47)
      cam.rotation.z = shake * Math.sin(S.time * 39)
      rails(d, 0)
    } else if (phase === 'swim') {
      const s = 0.018 * Math.sin(S.time * 1.1),
        rough = (1 - dip.calm) * (0.3 + 0.7 * Math.exp(-t / 8)),
        rise = part(t, UNDER - 0.3, UNDER + 0.25),
        n = S.time
      stand(
        0.5 * away,
        0.25 - (winter ? 0.1 : 0.55) * (1 - rise) + s - 0.05 * dip.ring * 0.4 + jerk * 0.5,
        -3.62 - 5.5 * away,
        -0.05 * away,
        0.035 + 0.3 * s + jerk + (0.03 + 0.09 * night()) * still
      )
      cam.rotation.x += rough * 0.0055 * (Math.sin(n * 43) + Math.sin(n * 31.7))
      cam.rotation.y += rough * 0.004 * Math.sin(n * 37.3)
      cam.rotation.z = 0.25 * s + rough * 0.005 * Math.sin(n * 29)
      rails(1, away)
      extra.rings.position.set(cam.position.x, jetty.Y + 0.025, cam.position.z)
      f = 62 - 3 * still + 5 * (1 - part(t, UNDER, UNDER + 1.4))
    } else {
      const q = part(t, 0.6, 2.4)
      knees()
      // the head goes back with the glass, which comes nearer than anything else in the city
      stand(-1.05, 1.68 + 0.006 * b, 1.58 + 0.02 * sipping, -0.06 - 0.1 * (1 - q), -0.5 + 0.17 * q + 0.3 * sipping)
      f = 58
      if (cam.near > NEAR) {
        cam.near = NEAR
        cam.updateProjectionMatrix()
      }
    }
    if (extra.rings.visible) {
      if (phase === 'deck') jetty.at(0, 0.025, -3.3 - 1.2 * depth, extra.rings.position)
      extra.u.uC.value.copy(air.uAir.value).multiplyScalar(0.8)
      extra.u.uA.value = phase === 'deck' ? 0.5 : clamp(0.7 + 0.3 * still)
    }
    if (Math.abs(cam.fov - f) > 0.01) {
      cam.fov = f
      cam.updateProjectionMatrix()
    }
    cam.updateMatrixWorld()
    return true
  }
  const OUTSIDE = [(DOOR[0] + DOOR[1]) / 2, -4.2],
    pose = { p: V(), r: new T.Euler(0, 0, 0, 'YXZ'), f: 64 },
    corner = V(),
    turnIn = new T.Matrix4()
  let turnOut = 0,
    sea = 0
  /** the camera stands on the quay and looks at just as much as the window shows from where one sits */
  function outlook(cam) {
    // from the top bench one would see nothing but water: there the window is looked through from a little lower
    const from = room.u.uSee.value.copy(eye)
    if (eye.y > 1.6) from.y = 1.6 + (eye.y - 1.6) * 0.25
    const x = (WIN[0] + WIN[1]) / 2,
      y = (WIN[2] + WIN[3]) / 2,
      Z = -3.03,
      mid = Math.atan2(eye.x - x, Math.max(0.4, eye.z - Z)),
      up = Math.atan2(y - from.y, Math.max(0.6, Math.hypot(x - eye.x, eye.z - Z)))
    // the room is turned so that the middle of the window, seen from the seat, looks at the chimneys
    turnOut = OUTLOOK - 0.34
    if (!lent) lent = cam.aspect
    cam.layers.set(0)
    cam.position.set(QUAY[0], sea + QUAY[1] + (eye.y - 1.6) * 0.5, QUAY[2])
    cam.rotation.set(up, turnOut + mid, 0)
    cam.updateMatrixWorld()
    let w = 0,
      h = 0
    for (let i = 0; i < 4; i++) {
      corner.set(WIN[i & 1], WIN[2 + (i >> 1)], Z).sub(from)
      corner.applyMatrix4(turnIn.makeRotationY(turnOut)).applyQuaternion(quat.copy(cam.quaternion).invert())
      const n = Math.max(0.15, -corner.z)
      w = Math.max(w, Math.abs(corner.x) / n)
      h = Math.max(h, Math.abs(corner.y) / n)
    }
    cam.aspect = PANE[0] / PANE[1]
    cam.fov = Math.min(95, 2 * Math.atan(Math.max(h, w / cam.aspect) * 1.07) * T.MathUtils.RAD2DEG)
    cam.updateProjectionMatrix()
  }
  /** just before the picture: first the harbour for the window, in every third one, then the eye sits down in the room */
  function draw() {
    if (phase !== 'steam' && phase !== 'go') return
    if (!lent) return
    if (--shots < 0) {
      shots = 2
      const target = renderer.getRenderTarget()
      mirror.begin()
      renderer.setRenderTarget(view)
      renderer.clear()
      renderer.render(scene, camera)
      renderer.setRenderTarget(target)
      mirror.end(renderer, view.texture, view.depthTexture)
      // from a direction in the room to a place in this picture
      room.u.uVP.value
        .copy(camera.matrixWorldInverse)
        .setPosition(0, 0, 0)
        .premultiply(camera.projectionMatrix)
        .multiply(turnIn.makeRotationY(turnOut))
      room.u.uOut.value = 1
    }
    // the room has no sun
    renderer.shadowMap.needsUpdate = false
    camera.aspect = lent
    lent = 0
    camera.layers.set(LAYER)
    camera.position.copy(pose.p)
    camera.rotation.copy(pose.r)
    camera.fov = pose.f
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  const curve = railCurve(),
    turn = (v) => v.applyQuaternion(jetty.g.quaternion)
  /** both hands on the rails of the steps. gone: 0..1 how far one has swum from them */
  function rails(d, gone) {
    const on = d > 0.02 && gone < 0.06 && !(phase === 'swim' && t < UNDER && !winter)
    for (const s of [1, -1]) {
      const pose = s > 0 ? hands.right : hands.left
      if (!on) {
        pose.hide()
        continue
      }
      // a little before the eye: the place on the rail is found by halving, it only runs outwards there
      jetty.g.worldToLocal(tmp.copy(camera.position))
      const reach = 0.3 + 0.2 * part(d, 0.02, 0.3),
        z = Math.max(-4.36, Math.min(-2.02, tmp.z - reach - 0.14 * d * d - 0.03 * s * Math.sin(d * 14)))
      let u = 0.2,
        u1 = 0.8
      for (let i = 0; i < 12; i++) {
        const m = (u + u1) / 2
        curve.getPointAt(m, from).z > z ? (u = m) : (u1 = m)
      }
      curve.getPointAt(u, from)
      curve.getTangentAt(u, to)
      from.x *= s
      turn(axis.copy(to))
      turn(face.set(s * 0.45, -1, 0))
      jetty.g.localToWorld(from)
      grip(arm, from, axis, face, 0.019, 0.62, s)
      jetty.g.localToWorld(arm.shoulder.set(tmp.x + s * 0.27, tmp.y - 0.25, tmp.z - 0.05))
      turn(arm.out.set(s * 0.8, -0.7, 0.5))
      arm.curl = 0.8
      arm.thumb = 0.55
      pose(arm)
    }
  }
  /** the end: a cold beer. The glass tips just so far that the beer reaches the lip, the less there is the further */
  const SIPS = [
      [1.5, FULL, 0.014],
      [17, 0.014, -0.02],
      [33, -0.02, -0.046]
    ],
    GULPS = [1.2, 1.75, 2.3],
    // thumb and fingers on this very glass: measured, so that they touch it and do not go in
    PINT = [
      [0.817, 0.69, -0.299],
      [0.944, 0.099, 0.161],
      [0.995, 0.099, 0.1],
      [0.897, 0.095, 0.097],
      [0.615, 0.097, 0.098]
    ],
    UP = V(0, 1, 0),
    lean2 = V(),
    lip = V()
  let sipping = 0
  function knees() {
    let level = FULL,
      q = 0
    for (const [at, a, b] of SIPS) {
      const k = t - at
      if (k < 0) break
      q = part(k, 0, 1.15) * (1 - part(k, 2.95, 4.1))
      level = a + ((b - a) * (part(k, 1.15, 1.6) + part(k, 1.7, 2.15) + part(k, 2.25, 2.7))) / 3
    }
    sipping = q
    const o = extra.hold,
      tip = 0.05 + (Math.atan((RIM - level) / MOUTH) + 0.03) * q ** 2.5,
      c = Math.cos(tip),
      s = Math.sin(tip)
    // over the lip to the mouth, which is a little below the eye
    lean2.set(-0.1, 0, 1).normalize()
    lip
      .set(-1.04, 1.598, 1.487)
      .addScaledVector(UP, -RIM * c + MOUTH * s)
      .addScaledVector(lean2, -RIM * s - MOUTH * c)
    o.position
      .set(-0.895, 1.325 + 0.003 * Math.sin(S.time * 1.5), 1.1)
      .lerp(lip, q)
      .addScaledVector(lean2, -0.16 * q * (1 - q))
    o.quaternion.setFromUnitVectors(UP, axis.copy(UP).multiplyScalar(c).addScaledVector(lean2, s))
    o.updateMatrixWorld(true)
    axis.set(0, 1, 0).transformDirection(o.matrixWorld)
    o.getWorldPosition(from)
    const { uLev, uFoam } = extra.beer.u
    uLev.value = from.y + axis.y * level
    uFoam.value = 0.006 + 0.011 * Math.exp(-t / 9)
    hands.stand(jetty.g.position)
    // the palm lies on the right of the glass, the thumb on the near side and the fingers round the far one
    const round = -0.22 + 0.67 * q
    turn(face.set(-Math.cos(round), 0, Math.sin(round)))
    grip(arm, from, axis, face, 0.0475, 1.505, 1)
    arm.palm.addScaledVector(arm.dir, 0.034)
    jetty.g.localToWorld(arm.shoulder.set(-0.8, 1.42, 1.55))
    turn(arm.out.set(0.9, -0.9, 0.2))
    arm.bend = PINT
    hands.right(arm)
    arm.bend = undefined
    // flat on the thigh
    jetty.g.localToWorld(arm.palm.set(-1.2, 1.178, 1.12))
    turn(arm.dir.set(0.24, -0.06, -1)).normalize()
    turn(arm.face.set(0.1, -1, 0.06))
    arm.face.addScaledVector(arm.dir, -arm.face.dot(arm.dir)).normalize()
    jetty.g.localToWorld(arm.shoulder.set(-1.27, 1.41, 1.66))
    turn(arm.out.set(-1, -0.6, 0.3))
    arm.curl = 0.17
    arm.thumb = 0.1
    arm.spread = 0.09
    hands.left(arm)
    arm.spread = 0
  }

  function begin() {
    if (!room) build()
    winter = !!S.snow
    fov = camera.fov
    near = camera.near
    steam = new Steam(plan())
    dip = swing = pour = next = null
    filling = loaded = false
    aiming = -1
    shots = lent = glance = letgo = power = wet.floor = wet.wall = 0
    missedAt = -9
    sea = ctx.W.water(QUAY[0], QUAY[2])
    company.begin()
    beads = []
    cues = []
    held = over = brim = calmTold = false
    press = lean = aim = mist = bow = kick = kickV = depth = deepest = nerve = stood = away = up = heart = beat = 0
    shown = still = good = benchTold = 0
    fire = 1
    wishTold = -9
    chatAt = 8.5
    splash.v = 0
    extra.u.uB.value.fill(-99)
    for (const k of ['wait', 'hello', 'nerve']) delete said[k]
    look.yaw = look.pitch = 0
    gaze = BASE
    past = false
    oops = null
    // the argument goes on where it was last time; in one of its pauses somebody remembers the season
    const { n = 0 } = readJSON(KEY, {})
    // A restart before the score screen also gets a fresh opening.
    visit = Math.max(visit + 1, n)
    greeting = GREETINGS[visit % GREETINGS.length]
    story = STORY[visit % STORY.length]
    chat = [...story.parts]
    if (visit % 4 === 1) chat.splice(1, 1, SEASON[winter ? 'winter' : 'summer'])
    voices = new Voices(ui.stage, speech)
    // Each bather keeps a live head vector in room coordinates. The city listener is outside the window.
    voices.output = (who) =>
      phase === 'steam' && company.people[who] ? sounds.spot('voice-' + who, company.people[who].at) : sounds.to
    hud = new Hud(voices.box)
    jetty.season(winter)
    const low = 0.45 + 0.55 * clamp(1 - Math.abs(S.hour - (winter ? 15 : 20.5)) / 4)
    room.outside(night(), low, winter ? 1 : 0)
    room.u.uDoor.value = 0
    doorTo(0, 1)
    fog.clear()
    sounds.begin()
    ctx.freeze = true
    enter('steam')
    room.tool.visible = true
    steam.update(0.001)
    eye.set(...SEATS[1].eye)
    at(0.26, -0.4, -0.5, now.g)
    at(-0.02, -0.35, -1.12, now.b)
    room.u.uWall.value.set(0, 0, 0, 0)
    room.u.uFlo.value.set(0, 0, 0)
    now.gv.set(0, 0, 0)
    now.bv.set(0, 0, 0)
    now.roll = now.rv = 0
  }
  function end(why) {
    phase = 'off'
    next = null
    breath.visible = extra.rings.visible = extra.towel.visible = extra.hold.visible = hands.body.visible = false
    camera.layers.set(0)
    if (lent) camera.aspect = lent
    lent = 0
    camera.fov = fov
    camera.near = near
    camera.rotation.z = 0
    camera.updateProjectionMatrix()
    ctx.freeze = false
    voices?.box.remove()
    sounds.end()
    if (!room) return
    room.g.visible = false
    // the graphics card forgets the room; it comes back from memory when somebody wants it again
    if (why !== 'again') {
      const drop = (o) => o.geometry?.dispose()
      room.g.traverse(drop)
      company.dispose()
      view.dispose()
      mirror.rt.dispose()
      for (const o of [hands.skin, extra.towel, extra.rings, ...extra.beer.parts]) drop(o)
      for (const x of [room.u.tC.value, room.u.tNm.value, hands.mat.map, hands.mat.normalMap, extra.towel.material.map])
        x.dispose()
    }
  }

  return {
    begin,
    end,
    update(dt) {
      voices.update(dt)
      if (next) passing(dt)
      if (phase === 'steam') steaming(dt)
      else if (phase === 'go') going(dt)
      else if (phase === 'deck') onDeck(dt)
      else if (phase === 'swim') swimming(dt)
      else if (phase === 'rest') resting(dt)
      ago = t
      t += dt
      const due = cues.filter(([at]) => at <= t)
      if (due.length) {
        cues = cues.filter(([at]) => at > t)
        for (const [, f] of due) f()
      }
    },
    camera: camera_,
    draw,
    look(x, y) {
      look.x -= x * 0.0022
      look.y -= y * 0.0022
    },
    key(c) {
      press = c === 'KeyW' || c === 'ArrowUp' ? 1 : c === 'KeyS' || c === 'ArrowDown' ? -1 : press
      if (c !== 'KeyE' || next) return false
      if (phase === 'swim') leaveWater()
      else if (phase === 'deck' && depth === 0 && up > 8) dryOff()
      return true
    },
    idle() {
      jetty.season(!!S.snow)
    },
    // for tests: what goes on, and a jump to a part
    get state() {
      return {
        phase,
        t,
        steam,
        dip,
        depth,
        nerve,
        still,
        over,
        sounds,
        hands,
        extra,
        room,
        company,
        aiming,
        power,
        loaded,
        filling,
        letgo,
        target: room && target(),
        met: oops?.id ?? oops,
        score: steam && points(steam, dip)
      }
    },
    skip(name) {
      next = null
      hud.cover(0)
      enter(name)
    }
  }
}
