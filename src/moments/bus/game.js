import './bus.css'
import { Matrix4 } from 'three'
import { mat4 } from '../../vehicles3d.js'
import { readJSON, write } from '../../store.js'
import { tr } from '../../words.js'
import { WAIT, STORY, GIFTS, HANDS, OWNERS, RADIO, cast, pick, shuffle } from './cast.js'
import { euros, label, PLACES, THINGS } from './cargo.js'
import { Doors, FRONT, MIDDLE } from './doors.js'
import { Mayhem } from './mayhem.js'
import { Mirror } from './mirror.js'
import { Paint } from './paint.js'
import { Props } from './props.js'
import { FLOOR, Riders } from './riders.js'
import { GIVE, HALTS, LINE } from './route.js'
import {
  aim,
  Comfort,
  Pedals,
  at,
  clamp,
  exact,
  find,
  halt,
  lateAt,
  lay,
  missing,
  result,
  timetable,
  along,
  word,
  wrap
} from './rules.js'
import { GAIN, kit, note, sounds } from './sounds.js'
import { View } from './view.js'

// Bus shift: one short round from Keskustori. The bus is an ordinary one of the game and drives as always (transport.js, driving.js);
// this file adds the stops, the doors, the timetable and the order of things. Who rides and what they say is in cast.js, how they move
// in riders.js, what breaks and who falls in mayhem.js, the mirror over the windscreen in mirror.js, the eye in view.js, rules in rules.js and the line in route.js.
const GIVE_UP = 95, // seconds after the time of a stop when another driver takes over
  KEY = 'tre-bus', // best result, number of rounds, what lies on the dashboard
  DOOR = FRONT + 0.26, // people go through the front half of the doorway
  BACK = MIDDLE + 0.26,
  DESK = [0.42, -5.62], // where one stands beside the driver, and looks at him
  FACE = 1.97,
  FAR = 25 // metres behind the front door where the late one comes round the corner
const NAMES = {
  keskustori: 'Keskustori',
  silta: 'Hämeensilta',
  koski: 'Koskipuisto',
  teatteri: tr('Theatre', 'Teatteri'),
  loppu: 'Keskustori'
}

export async function make(ctx, fx, speech) {
  const { S, W, scene, sound, solids, traffic, ui, act } = ctx,
    line = lay(LINE)
  const halts = along(line, HALTS),
    times = timetable(halts),
    last = halts.length - 1
  // the buses and the map of solid things come a little after the start
  for (let i = 0; i < 120 && !(ctx.crowd?.cars?.bus && solids.state === 'ready'); i++)
    await new Promise((r) => setTimeout(r, 250))
  if (!ctx.crowd?.cars?.bus) throw new Error('no bus')

  const paint = new Paint(scene, W, line),
    doors = new Doors(scene),
    riders = new Riders(() => ctx.crowd.folk, W),
    props = new Props(scene, riders),
    view = new View(ctx),
    sfx = sounds(sound, fx),
    m16 = new Float32Array(16),
    M = new Matrix4(),
    saved = { n: 0, best: 0, bill: 0, gifts: [], ...readJSON(KEY, {}) }
  let mirror = null // made with the first shift

  // ---- the bus that waits: one of the buses parked at the platforms, a few metres further
  const home = at(line, halts[0].s),
    pose = (s) => {
      // place, height and slope of a bus on the line
      const [x, z, a] = at(line, s),
        sn = Math.sin(a),
        c = Math.cos(a),
        y0 = W.ground(x, z, S.car?.kt?.bus && playing ? S.car.y + 1 : undefined),
        f = W.ground(x - sn * 4, z - c * 4, y0 + 0.5),
        b = W.ground(x + sn * 4, z + c * 4, y0 + 0.5)
      return { x, y: (f + b) / 2, z, a: wrap(a), p: Math.atan2(f - b, 8), r: 0 }
    }
  let playing = false,
    look = 0,
    rest_ = null // where the waiting bus stands, or nothing
  const free = (r) => r.k === 'bus' && r.P && !r.borrowed && !r.hide,
    placeOf = (r) => r.P.items.bus[r.i]
  let ref = (solids.rides || [])
    .filter(free)
    .map((r) => ({ r, d: Math.hypot(placeOf(r)[9] - home[0], placeOf(r)[11] - home[1]) }))
    .filter((q) => q.d < 45)
    .sort((a, b) => a.d - b.d)[0]?.r
  const mine = () => !!ref && ctx.transport.slot === ref && !!ctx.crowd.cars.me?.kt?.bus
  function wait() {
    const q = pose(halts[0].s)
    if (mine()) Object.assign(S.car, q, { lk: null })
    else if (ref && !ref.borrowed) {
      // the parked model looks the other way round than the one that drives (places.js)
      mat4(m16, q.x, q.y, q.z, q.a + Math.PI, -q.p, 0)
      solids.parkRide(ref, m16, S.snow)
      if (traffic.left) traffic.left = traffic.left.filter((c) => c.ref !== ref)
      traffic.dirty = true
    } else return (rest_ = null)
    rest_ = q
    doors.want = doors.k = 1
    mat4(M.elements, q.x, q.y, q.z, q.a, q.p, 0)
    doors.update(0, M)
  }
  wait()

  // ---- one shift
  let k, // the stop that comes next, or where the doors are open
    today, // who rides
    open,
    clock,
    s,
    off,
    turn,
    comfort,
    late,
    neat,
    missed,
    runAt, // the stop with somebody late
    runner, // '', 'waves', 'runs', 'there', 'in', 'left'
    runs,
    chased, // who is in the picture of the look back
    seated, // did the old one get to her seat before the bus went?
    queue,
    gap,
    coming, // on the way to the driver
    going, // on the way out past the driver
    served,
    first, // the doors have not been opened yet
    left, // the doors are shut and the bus has not gone yet
    still,
    lost,
    held,
    beep,
    over,
    moved,
    lastA,
    lastV,
    ahead_, // pull of the bus, m/s²: forward and to the right
    right_,
    shown,
    hitAt,
    rest, // seconds until somebody complains again
    hard,
    plays, // the guitar: 0 no, 1 yes, less than 0 a pause
    played,
    beat,
    tick,
    tock,
    steps,
    kneel = 0,
    bowed = null,
    camWas = null, // the view before the look back
    yields = false,
    letBy = 0,
    later = [],
    beats = [],
    best_,
    gift,
    dropped = 1,
    placed = false, // the present stands on the dashboard
    top = null,
    talkT = 0,
    chat = 0, // seconds until the ride itself is a subject again
    slow = 0, // seconds of slow motion left
    slowed = 0, // and until there may be more of it
    called = null, // what the traffic office has said already
    sheet = null // the bill on the screen

  // things that come in a moment, in the time of the game, so that a pause holds them too
  const after = (t, f) => later.push({ t, f })
  const say = (text, { radio = false, ms = 3600, who = null, quiet = false } = {}) => {
    if (!top || !text) return
    talkT = Math.max(ms, 1100 + text.length * 48) / 1000
    if (radio) sfx.play('radio')
    if (who && !quiet) who.talks = Math.min(2.6, 0.5 + text.length * 0.04)
    const pan = radio ? -0.25 : who?.on ? clamp(-who.b.x * 0.5, -0.55, 0.55) : 0.35
    speech.say(radio ? 'F5' : who?.av?.f ? 'F2' : 'M3', text, {
      pan,
      speaker: radio ? 'radio' : who || 'passenger',
      label: radio ? tr('Dispatch', 'Liikennetoimisto') : tr('Passenger', 'Matkustaja'),
      radio,
      level: quiet ? 0.48 : 0.76,
      rate: who ? (who.old_ ? 0.94 : 0.97) + who.seed * 0.07 : 1,
      duration: (seconds) => {
        talkT = Math.max(talkT, seconds + 0.12)
        if (who && !quiet) who.talks = seconds
      }
    })
  }
  const spot = (x, z, y) => view.spot(x, z, y),
    inside = (x, z) => spot(x, z, S.car.y + FLOOR),
    name = (i) => NAMES[halts[i].id],
    aboard = () => riders.aboard,
    kindOf = (kind) => riders.l.find((c) => c.who.kind === kind && c.on),
    somebody = (not) => {
      const l = aboard().filter((c) => c !== not && !c.path.length && !c.who.asleep)
      return l[Math.floor(Math.random() * l.length)]
    }

  // ---- what bad driving does (mayhem.js), in words, sounds and euros
  /** a remark about the ride: only when nobody talks and not too often */
  const remark = (k, who, { wait = 0.5, gap_ = 5, sure = false } = {}) => {
    if (!sure && chat > 0) return
    chat = gap_
    after(wait, () => {
      const c = typeof who === 'function' ? who() : who
      if (c && (sure || talkT < 0.4)) say(pick(k), { who: c, ms: 2400 })
    })
  }
  const office = (k, wait) => {
      if (called.has(k)) return
      called.add(k)
      after(wait, () => say(RADIO[k], { radio: true, ms: 4200 }))
    },
    /** time runs slower for t seconds: only for what is worth it */
    linger = (t, k = 0.32, sure = false) => {
      if ((slowed > 0 && !sure) || open) return false
      slow = t
      slowed = 11
      S.slow = k
      sfx.play('whoosh')
      return true
    }
  const mayhem = new Mayhem(ctx, riders, {
    fall(c) {
      comfort.hit(0.03)
      view.kick(0.4)
      sfx.play('yelp', c.av?.f ? 1 : 0, clamp(c.b.x * 0.5, -0.6, 0.6))
      remark('fall', c, { wait: 1.5, gap_: 6 })
      if (mayhem.falls === 1) {
        linger(0.7, 0.4)
        big(2.6)
      }
      if (mayhem.wild > 2.4)
        remark('calm', () => kindOf('old'), { wait: 2.6, gap_: 9, sure: !called.has('old') && called.add('old') })
    },
    flown(c) {
      comfort.hit(0.12)
      if (linger(1.5, 0.32, mayhem.flown < 2)) view.street_(c)
      big(3)
      remark('fly', () => somebody(), { wait: 1.9, gap_: 6, sure: true })
      office('flown', 7)
    },
    landed(c) {
      // on the street again: a wave after the bus, and home on foot
      const a = Math.atan2(c.x - S.car.x, c.z - S.car.z)
      c.hello = { start: S.time, end: S.time + 2.2, facing: a }
      c.a = a
      if (Math.hypot(c.x - S.car.x, c.z - S.car.z) < 60) say(pick('flown'), { who: c, ms: 2400 })
      const n = Math.sin(S.car.a),
        m = Math.cos(S.car.a),
        go = (u, v) => [c.x + u * m + v * n, undefined, c.z - u * n + v * m]
      after(2.2, () => riders.l.includes(c) && riders.go(c, [go(4, 3), go(5, 26)], riders.remove.bind(riders)))
    },
    broke(c, kind) {
      comfort.hit(0.05)
      big(2.4)
      if (kind === 'wedding') linger(1, 0.35)
      const text = kind === 'cake' ? c.who.jolt : OWNERS[kind].broke
      chat = Math.max(chat, 3.5)
      after(0.55, () => say(text, { who: c.on ? c : somebody(), ms: 2600 }))
    },
    saved(c) {
      say(OWNERS.fish.saved, { who: c?.on ? c : somebody(), ms: 3000 })
      sfx.play('chime', 0.4)
    },
    window() {
      view.kick(0.7)
      // a real window, recorded; else the one of sounds.js
      const real = ctx.dv.crash?.wreck?.noise?.play('crash_glass', 1.1, S.car, { ref: 14 })
      if (!real) sfx.play('glass')
      remark('window', () => somebody(), { wait: 1.8, gap_: 6 })
      office('glass', 4.5)
    },
    face(c) {
      remark('cream', c, { wait: 1.1, gap_: 7, sure: Math.random() < 0.6 })
    },
    cost(o, price) {
      billed(o, price)
      if (mayhem.bill.sum > 2400) office('bill', 6)
    },
    sound: (name, ...a) => sfx.play(name, ...a),
    kick: (v) => view.kick(v)
  })
  /** the mirror comes close for a moment */
  let bigFor = 0
  function big(t) {
    if (!top || open || view.held) return
    bigFor = Math.max(bigFor, t)
    mirror.big = true
    top.classList.add('big')
  }
  // the bill grows line by line; the same thing again only counts up
  function billed(o, price) {
    if (!sheet) return
    sheet.classList.add('on')
    sheet.querySelector('b').textContent = euros(mayhem.bill.sum)
    const ul = sheet.querySelector('ul')
    let li = [...ul.children].find((q) => q.dataset.k === o.key)
    if (!li) {
      li = document.createElement('li')
      li.dataset.k = o.key
      ul.append(li)
      if (ul.children.length > 5) ul.firstChild.remove()
    }
    li.replaceChildren(Object.assign(document.createElement('span'), { textContent: label(o) }), euros(o.sum))
    if (price > 20) {
      sheet.classList.remove('hit')
      void sheet.offsetWidth
      sheet.classList.add('hit')
    }
  }
  /** the whole bill, for the walk through the saloon */
  function billing() {
    const ul = sheet.querySelector('ul')
    sheet.classList.add('on', 'all')
    ul.replaceChildren(
      ...mayhem.bill.top.slice(0, 9).map((o, i) => {
        const li = document.createElement('li')
        li.style.animationDelay = 0.35 + i * 0.32 + 's'
        li.append(Object.assign(document.createElement('span'), { textContent: label(o) }), euros(o.sum))
        return li
      })
    )
    const em = document.createElement('em')
    em.textContent = mayhem.bill.rank
    sheet.append(em)
    sfx.play('sigh')
  }

  // ---- in and out
  function gather(i) {
    // who waits at a stop: beside the place of the front door, looking at the street
    const h = halts[i],
      [x, z, a] = at(line, h.s),
      sn = Math.sin(a),
      c = Math.cos(a),
      stand = (u, v, turn_, o) => {
        const X = x + u * c + v * sn,
          Z = z - u * sn + v * c,
          g = W.ground(X, Z, W.ground(x, z) + 0.6),
          q = solids.stand(X, Z, g, 0.3, 0, 2.5) || [X, g, Z]
        const p = riders.add(q[0], q[1], q[2], a + Math.PI / 2 + turn_, o)
        p.for = i
        mayhem.bring(p)
        return p
      }
    today.who
      .filter((w) => w.on === i)
      .forEach((w, j) =>
        queue.push(stand([3.3, 3.9, 3.3, 4.3][j], [-6.5, -5.2, -4, -2.6][j], [0.2, -0.15, 0.1, -0.3][j], w))
      )
    if (today.who.some((w) => w.kind === 'flowers' && w.off === i)) {
      h.date = stand(5.4, -6.6, 0, { kind: 'date' })
      h.date.clip = 'wait'
    }
  }
  function board(p) {
    coming++
    riders.go(p, [spot(2.1, DOOR), inside(1.2, DOOR), inside(0.95, DOOR)], () => greet(p))
  }
  function greet(p) {
    riders.enter(p, 0.95, DOOR, wrap(p.a - S.car.a))
    riders.go(p, [DESK], () => {
      p.b.to = FACE
      served++
      sfx.play('card')
      const text = p.who.board
      if (text) gap = 1.2
      if (text) say(text, { who: p })
      else if (talkT <= 0.3) say(pick('hello'), { who: p, ms: 1300 })
      p.smile = true
      after(p.old_ ? 0.9 : 0.6, () => {
        coming--
        p.smile = false
        if (p.old_) seated = null
        const sit = () =>
            riders.settle(p, p.who.stand, () => {
              if (!p.old_ || seated === false) return
              seated = true
              say(pick('seated'), { who: p, ms: 2400 })
            }),
          place = PLACES[p.who.place]
        // who carries something heavy puts it down first
        if (place && p.load)
          riders.go(p, [[0.3, -4.35], place.stand], () => {
            p.b.to = Math.atan2(p.b.x - place.at[0], p.b.z - place.at[2])
            after(0.35, () => {
              mayhem.setDown(p)
              after(0.3, () => !p.rag && p.on && !p.path.length && sit())
            })
          })
        else sit()
      })
    })
  }
  const away = (p, door) => {
    const side = 3.4 + Math.random() * 1.4
    riders.go(
      p,
      [spot(side, door + 1.5), spot(side, door + 12), spot(side + 0.6, door + 24)],
      riders.remove.bind(riders)
    )
  }
  function stepOut(p, door, then) {
    riders.leave(p, ...inside(p.b.x, p.b.z), p.b.a + S.car.a)
    riders.go(p, [inside(1.2, door), spot(2.3, door)], () => (then ? then(p) : away(p, door)))
  }
  /** past the driver, with a word */
  function thank(p, wait_, ahead) {
    going++
    p.behind = ahead
    const place = p.load && !p.load.broke && PLACES[p.who.place]
    after(wait_, () => {
      const front = [[0.3, -4.35], DESK],
        out = [...(Math.abs(p.b.x) > 0.5 ? [[0.1, p.b.z - 0.1]] : [])]
      if (place)
        // and takes it along again
        riders.go(p, [...out, place.stand], () => {
          mayhem.collect(p)
          riders.go(p, front, pays)
        })
      else {
        mayhem.collect(p)
        riders.go(p, [...out, ...front], pays)
      }
    })
    const pays = () => {
      const soft = p.load ? !p.load.broke : comfort.level >= 0.6,
        text = soft ? p.who.good : p.who.bad,
        gives = p === best_ && today.gift && comfort.level > 0.35
      p.b.to = FACE
      p.smile = soft
      p.spot = null
      say(gives ? HANDS[today.gift] : text || pick('thanks'), { who: p, ms: text ? 2200 : 1100 })
      if (gives) leaveGift()
      after(gives ? 2.6 : text ? 1.35 : 0.42, () => {
        const date = p.who.kind === 'flowers' && halts[k]?.date
        stepOut(p, DOOR, date ? meet : null)
        if (!date) after(0.45, () => going--)
      })
    }
  }
  function meet(p) {
    // the one with the flowers and the one who waited
    const d = halts.find((h) => h.date)?.date
    const a = Math.atan2(p.x - d.x, p.z - d.z)
    d.hello = { start: S.time, end: S.time + 2, facing: a }
    d.a = a
    riders.go(p, [[d.x + Math.sin(-a) * -0.95, undefined, d.z - Math.cos(a) * -0.95]], () => {
      p.to = Math.atan2(p.x - d.x, p.z - d.z)
      p.a = p.to
      p.clip = 'chat'
      d.clip = 'chat'
      d.a = wrap(p.a + Math.PI)
      after(1.9, () => going--)
      say(d.who.late?.[0] || STORY.flowers.late[0], { who: d, ms: 1700 })
      sfx.play('chime', 0.5)
    })
  }
  function leaveGift() {
    gift = today.gift
    const list = [...saved.gifts.filter((g) => g !== gift), gift].slice(-3)
    after(0.9, () => {
      saved.gifts = list
      props.gifts(list, mirror.room)
      dropped = 0
      placed = true
      sfx.play('gift')
    })
  }
  function openDoors() {
    const h = halts[k]
    open = true
    first = false
    left = false
    gap = 0.75
    still = 0
    S.v = 0
    ctx.freeze = true
    doors.want = 1
    top?.classList.remove('stop')
    sfx.play('open')
    sfx.play('kneel')
    if (runs) {
      if (runner === 'there') jumpIn()
      return
    }
    if (h.done) return
    h.done = true
    const off_ = aboard().filter((c) => c.who.off <= k || h.last)
    if (h.last) {
      // from the front to the back, and the one with the present last
      // whoever is on board and has something to give
      const gives = { bun: 'old', slice: 'cake', flower: 'runner' }
      if (!kindOf(gives[today.gift])) today.gift = Object.keys(gives).find((g) => kindOf(gives[g]))
      best_ = today.gift ? kindOf(gives[today.gift]) : off_.at(-1)
      off_.sort((a, b) => (a === best_) - (b === best_) || a.b.z - b.b.z)
      off_.forEach((c, i) => thank(c, 0.5 + i * 1.75, off_[i - 1]))
      S.cam = 0
      return
    }
    let i = 0
    for (const c of off_)
      if (c.who.kind) thank(c, 0.35 + i++ * 1.9)
      else {
        coming++
        riders.go(
          c,
          [
            [0.1, c.b.z - 0.1],
            [0.15, BACK + 0.25],
            [0.6, BACK]
          ],
          () => {
            coming--
            stepOut(c, BACK)
          }
        )
      }
  }
  function closeDoors() {
    if (queue.length || coming || going || (runs && runner !== 'left')) {
      sfx.play('nope')
      return say(RADIO.wait, { radio: true, ms: 1800 })
    }
    open = false
    left = true
    ctx.freeze = false
    ui.keys()
    doors.want = 0
    sfx.play('close')
    after(0.7, () => sfx.play('rise'))
    paint.stop(halts[k + 1].s, S.car.y)
    moved = [S.car.x, S.car.z]
    if (!k) say(RADIO.go, { radio: true, ms: 4200 })
    if (k === runAt && !runner) after(0.95, somebodyRuns)
  }

  // ---- the one who is late
  // the pavement behind the bus: the first lane without a post or a wall, and as far back as it is free
  function lane() {
    const street = at(line, halts[k].s)[2],
      spot = (x, z) => view.spot(x, z, S.car.y, street),
      // a bus that stands crooked has its tail over the pavement
      tail = Math.max(0, 6.6 * Math.sin(S.car.a - street))
    let most = null
    for (const q of [2.75, 3.1, 2.45, 3.5, 3.9, 4.4]) {
      const u = q + tail
      let v = DOOR + 1
      for (; v < DOOR + FAR; v += 0.45) {
        const [x, , z] = spot(u, v),
          g = W.ground(x, z, S.car.y + 0.7)
        if (Math.abs(g - S.car.y) > 1.3 || W.inside(x, z, g + 0.5) || solids.within(x, z, g, 1.6, 0.26)) break
      }
      // and nothing may hide the start of it from the eye beside the front door
      let hidden = 0
      for (let t = 0.1; t < 0.96; t += 0.02) {
        const [x, , z] = spot(u + 0.2 * (1 - t), -8.7 + (v + 8.2) * t),
          g = W.ground(x, z, S.car.y + 0.7)
        if (solids.within(x, z, g + 0.9, 0.5, 0.18)) hidden = 9
      }
      const worth = v - hidden
      if (!most || worth > most[2] + 2) most = [u, v, worth]
      if (worth >= DOOR + FAR - 4) break
    }
    return most
  }
  function somebodyRuns() {
    if (!left || runs || over) return
    const [u, v] = lane(),
      street = at(line, halts[k].s)[2],
      [x, , z] = view.spot(u, v - 0.5, 0, street)
    runner = 'waves'
    chased = runs = riders.add(x, W.ground(x, z, S.car.y + 0.7), z, S.car.a, today.runner)
    if (runs.w4 && runs.items) {
      runs.w4[1][0] &= ~(512 | 32768)
      runs.e_[1][2] &= ~1024
    }
    const face = S.car.a
    runs.hello = { start: S.time - 0.3, end: S.time + 1.3, facing: face }
    runs.a = face
    steps = 0
    // the town holds its breath
    sfx.hush(0.1, 0.18)
    plays = Math.min(plays, 0)
    camWas = S.cam
    S.cam = 1
    view.hold(true, street, u + 0.2)
    after(0.35, () => runs && say(WAIT, { who: runs, ms: 1100 }))
    after(1.25, () => {
      if (runner !== 'waves') return
      runner = 'runs'
      riders.go(
        runs,
        [view.spot(u, DOOR + 2.4, undefined, street), spot(Math.min(u, 2.2), DOOR + 0.1)],
        () => {
          if (runner !== 'runs') return
          runner = 'there'
          runs.to = wrap(S.car.a + Math.PI / 2)
          if (open) return jumpIn()
          sfx.play('knock')
          runs.hello = { start: S.time + 0.3, end: S.time + 2.6, facing: S.car.a + Math.PI / 2 }
        },
        'jog'
      )
      runs.fast = runs.av?.f ? 1.62 : 1.45
    })
  }
  function backAgain(back) {
    // the look back ends: the eye goes where it was before
    if (camWas === null) return
    S.cam = camWas
    camWas = chased = null
    view.hold(false)
    S.yaw = S.car.a - (back || S.cam ? 0 : 0.86)
    S.pitch = S.cam ? -0.17 : back ? -0.13 : 0.03
    S.idle = 5
  }
  function jumpIn() {
    const p = runs
    if (!p || runner === 'in') return
    runner = 'in'
    runs = null
    coming++
    p.hello = null
    p.to = undefined
    after(doors.k > 0.6 ? 0 : 0.45, () =>
      riders.go(
        p,
        [inside(1.3, DOOR), inside(0.95, DOOR)],
        () => {
          backAgain()
          riders.enter(p, 0.95, DOOR, wrap(p.a - S.car.a))
          riders.go(p, [DESK], () => {
            p.b.to = FACE
            served++
            riders.look = [DESK[0], DESK[1]]
            // nobody says a word; one only hears somebody breathe
            sfx.play('pant', 3)
            p.pants = 3.4
            after(0.9, () => say(p.who.board, { who: p, ms: 2600 }))
            after(2.5, warm)
            after(3.1, () => {
              coming--
              riders.settle(p, true)
            })
          })
        },
        'walk2'
      )
    )
  }
  function warm() {
    sfx.play('warm')
    sfx.hush(1, 0.9)
    mirror.big = true
    top.classList.add('big')
    riders.glad = 4.2
    comfort.level = Math.min(comfort.top, comfort.level + 0.08)
    after(0.9, () => say(pick('saved'), { who: somebody(), ms: 2600, quiet: true }))
    after(3.6, () => {
      riders.look = null
      small()
    })
  }
  function small() {
    if (!mirror) return
    mirror.big = false
    top?.classList.remove('big')
  }
  function leftBehind() {
    // the eye stays on the pavement while the bus pulls out: a few more steps, then hands on the hips
    const p = runs
    runs = null
    runner = 'left'
    view.stay()
    p.hello = null
    riders.go(p, [spot(2.5, DOOR + 1.5), spot(2.5, DOOR - 6)], () => tired(p), 'jog')
    p.fast = 1.45
    after(0.7, () => (p.fast = 1))
    after(1.05, () => {
      p.path = []
      tired(p)
      sfx.play('sigh')
    })
    after(2.5, () => {
      backAgain(true)
      sfx.hush(1, 1.6)
      // and nobody in the bus says anything for a moment
      riders.look = [0, 14]
    })
    after(3.5, () => say(pick('left'), { who: somebody(), ms: 2600 }))
    after(5.6, () => (riders.look = null))
  }
  function tired(p) {
    p.clip = 'hip'
    p.a = S.car.a
    const F = ctx.crowd.folk
    // the figure leans forward and its whole chest goes up and down
    p.mx = (c, m) => {
      c.mx = null
      F.put(c, c.x, c.y, c.z, c.a)
      c.mx = p.mx_
      const f = 0.2 + 0.035 * Math.sin(S.time * 7)
      m[4] = -Math.sin(c.a) * f * c.s
      m[6] = -Math.cos(c.a) * f * c.s
    }
    p.mx_ = p.mx
  }
  function depart() {
    // the bus has left its stop
    left = false
    late.push(clock - times[k])
    if (runs) leftBehind()
    next()
  }
  function next() {
    k++
    if (k > last) return
    paint.stop(halts[k].s, S.car.y)
    const [x, z] = at(line, halts[k].s)
    ctx.goal(x, z, name(k))
    // what will be said on this leg, and where
    beats = []
    for (const c of riders.l)
      for (const [leg, t, text, who] of c.who.beats || [])
        if (leg === k || (c.who.kind === 'runner' && k === runAt + 1)) beats.push({ t, text, c, who })
    if (k === 2) beats.push({ t: 0.13, text: 'bridge' })
    if (k === last) beats.push({ t: 0.3, text: 'stand' })
    beats.sort((a, b) => a.t - b.t)
  }
  function story(done) {
    const b = beats[0]
    if (!b || b.t > done || talkT > 0 || coming || runs) return
    beats.shift()
    if (done > b.t + 0.3) return // too late for that one
    const who = b.who === 'other' ? somebody(b.c) : b.c || somebody()
    if (b.text === 'stand') {
      // they get up for the last corner: now it counts
      comfort.care = 1.45
      say(pick('stand'), { who: kindOf('old') || who })
      return
    }
    if (!who?.on || (b.c && !b.c.on)) return
    const text =
      b.text === 'bridge' ? pick('bridge') : b.text.soft ? (comfort.level > 0.6 ? b.text.soft : b.text.hard) : b.text
    say(text, { who })
  }
  function onLine(at_) {
    Object.assign(S.car, pose(at_), { lk: null })
    S.v = S.steer = S.speed = 0
    S.p.set(S.car.x, S.car.y, S.car.z)
    S.yaw = S.car.a
    ctx.dv.reset()
    mayhem.v = mayhem.w = 0
    lastA = S.car.a
    lastV = ahead_ = right_ = 0
    s = at_
    off = turn = 0
    still = lost = 0
    traffic.dirty = true
  }
  async function back() {
    // put back on the line, a little before the place where it was lost
    if (held) return
    held = true
    await ui.dark(true)
    if (playing) {
      let d = clamp(s, 0, halts[k].s - 9)
      for (const t of [0, -9, 9, -18, 18]) {
        const [x, z] = at(line, clamp(s + t, 0, halts[k].s - 9))
        if (![...traffic.cars].some((c) => c.e && Math.hypot((c.mx ?? c.x) - x, (c.mz ?? c.z) - z) < 11)) {
          d = clamp(s + t, 0, halts[k].s - 9)
          break
        }
      }
      onLine(d)
      clock += 6
    }
    setTimeout(() => ui.dark(false), 90)
    held = false
  }
  // a tram or a car that stands in front: the timetable waits too, it is nobody's fault
  function jam() {
    if (Math.abs(S.v) > 2.5) return ''
    const c = S.car,
      sn = Math.sin(c.a),
      q = Math.cos(c.a),
      near = (x, z, r) => {
        const dx = x - c.x,
          dz = z - c.z,
          f = -(dx * sn + dz * q)
        return f > 6 && f < 20 + r && Math.abs(dx * q - dz * sn) < 2.3
      }
    for (const t of traffic.trams)
      if (t.m && Math.hypot(t.hx - c.x, t.hz - c.z) < 60)
        for (const b of t.m) if (b.position && near(b.position.x, b.position.z, 4)) return 'tram'
    for (const t of traffic.cars) if (t.e && near(t.mx ?? t.x, t.mz ?? t.z, 2.5)) return 'car'
    for (const p of ctx.dv.crash.people?.p || []) if (near(p.x, p.z, -4)) return 'people'
    return ''
  }
  // The bus shares the rails on Hämeenkatu, and a tram needs a long way to stop: the one behind keeps its distance in time
  const way = new Map()
  function behind() {
    const c = S.car
    for (const t of traffic.trams) {
      if (!t.trail || t.v < 0.1 || t.hx === undefined) continue
      const o = way.get(t) || [t.hx, t.hz, 0, 0]
      const dx = c.x - t.hx,
        dz = c.z - t.hz,
        d = Math.hypot(dx, dz)
      // which way it goes, from where its front was a moment ago
      const l = Math.hypot(t.hx - o[0], t.hz - o[1])
      if (l > 0.4) way.set(t, [t.hx, t.hz, (t.hx - o[0]) / l, (t.hz - o[1]) / l])
      else if (!way.has(t)) way.set(t, o)
      if (d > 62) continue
      const [, , ux, uz] = o,
        f = dx * ux + dz * uz,
        fast = t.v - Math.max(0, S.v) * Math.max(0, -Math.sin(c.a) * ux - Math.cos(c.a) * uz)
      // half of the bus, some air, and the way it needs to slow down to the speed of the bus
      if (f > 0 && Math.abs(dx * uz - dz * ux) < 2.6 && f < 13 + (fast > 0 ? (fast * fast) / 3.6 + fast * 0.5 : 0))
        t.wait = Math.max(t.wait, 0.25)
    }
  }
  // a tram comes from the side to the place where the line crosses its rails
  const give = GIVE.map((g) => ({
    from: find(line, ...g.from, 200, 600).s,
    to: find(line, ...g.to, 200, 600).s,
    at: g.at
  }))
  const seen = new Map()
  function crossing() {
    const g = give.find((g) => s > g.from && s < g.to)
    let soon = false
    for (const t of traffic.trams) {
      if (!g || !t.trail) {
        seen.delete(t)
        continue
      }
      const d = Math.hypot(t.hx - g.at[0], t.hz - g.at[1]),
        was = seen.get(t) ?? d
      seen.set(t, d)
      // on its way here, or its 38 metres still going past
      if ((d < 90 && d < was - 1e-4) || (d < 46 && d >= was && t.v > 0.3) || d < 14) soon = true
    }
    // a moment longer, so that the words do not flicker while a tram slows down
    if (soon) letBy = S.time + 2
    return !!g && (soon || S.time < letBy)
  }
  const delay = (l) => {
    const [w, n] = word(l)
    return w === 'on'
      ? tr('on time', 'ajallaan')
      : w === 'early'
        ? tr(`${n} s early`, `${n} s etuajassa`)
        : tr(`${n} s late`, `${n} s myöhässä`)
  }

  function finish(relief) {
    if (over) return
    over = true
    const q = {
        late,
        stops: last,
        comfort: comfort.level,
        neat,
        missed,
        runner: runner === 'in',
        seated: seated === true
      },
      bill = mayhem.bill,
      cargo = mayhem.cargo,
      r = result(q),
      c = Math.round(comfort.level * 100),
      stars = relief ? Math.min(1, r.stars) : r.stars,
      better = late.length > 0 && r.score > saved.best,
      why = {
        few: tr('Next time: drive the whole round', 'Ens kerralla: aja kierros loppuun'),
        runner: tr(
          'One more star: open the doors for the one who runs',
          'Yksi tähti lisää: avaa ovet sille, joka juoksee'
        ),
        neat: tr('One more star: stop closer to the marks', 'Yksi tähti lisää: pysähdy lähemmäs merkkejä'),
        missed: tr('One more star: do not pass any stop', 'Yksi tähti lisää: älä aja yhdenkään pysäkin ohi'),
        comfort: tr(
          `One more star: softer brakes and bends, ${c} % now`,
          `Yksi tähti lisää: pehmeämmin jarruissa ja mutkissa, nyt ${c} %`
        ),
        time: tr(
          `One more star: on time, now ${r.onTime} of ${last} departures`,
          `Yksi tähti lisää: aikataulussa, nyt ${r.onTime}/${last} lähtöä`
        )
      }[missing(q)],
      lines = [
        relief
          ? tr('Another driver took over', 'Toinen kuski jatkoi vuoron')
          : tr(
              `${r.onTime} of ${last} departures on time, comfort ${c} %`,
              `${r.onTime}/${last} lähtöä ajallaan, mukavuus ${c} %`
            ),
        bill.sum > 0
          ? tr(
              `${bill.rank}: ${euros(bill.sum)}` + (bill.sum > saved.bill ? ', your biggest bill' : ''),
              `${bill.rank}: ${euros(bill.sum)}` + (bill.sum > saved.bill ? ', suurin laskusi' : '')
            )
          : cargo.all
            ? tr(
                `Not a scratch: ${cargo.whole} of ${cargo.all} loads whole`,
                `Ei naarmuakaan: ${cargo.whole}/${cargo.all} lastia ehjänä`
              )
            : gift
              ? GIFTS[gift]
              : runner === 'in'
                ? tr('You waited for the one who ran', 'Odotit sitä, joka juoksi')
                : served
                  ? tr(`${served} passengers`, `${served} matkustajaa`)
                  : tr('Nobody ever got in', 'Kukaan ei päässyt kyytiin'),
        why ||
          (better
            ? tr(`${r.score} points, your best`, `${r.score} pistettä, paras tähän asti`)
            : tr(`${r.score} points, your best is ${saved.best}`, `${r.score} pistettä, ennätyksesi on ${saved.best}`))
      ]
    if (late.length) {
      saved.n++
      saved.best = Math.max(saved.best, r.score)
      saved.bill = Math.max(saved.bill || 0, Math.round(bill.sum))
      write(KEY, JSON.stringify(saved))
    }
    S.v = 0
    ctx.freeze = true
    top?.classList.add('gone')
    sfx.hush(1, 0.5)
    ctx.finish({ stars, score: r.score, lines })
  }

  ctx.dv.crash.on((e) => {
    if (!playing || over || S.mode !== 'drive' || open || (e.a !== S.car && e.b !== S.car)) return
    if (e.what === 'ground') {
      if (e.v > 2.2) comfort.hit(0.02)
      if (e.v > 1) mayhem.blow(0, Math.min(3, e.v * 0.55), 0)
      return
    }
    if (e.what !== 'person' && e.J) {
      // the bus is pushed away from the blow, and everything in it towards it. The way ahead is in the speed already
      const x = (e.x - S.car.x) * Math.cos(S.car.a) - (e.z - S.car.z) * Math.sin(S.car.a)
      mayhem.blow(clamp(x, -1, 1) * Math.min(5, e.J / (S.car.bd?.m || 12000)), Math.min(1.6, e.v * 0.16), 0)
    }
    if (e.v < 0.8 || S.time < hitAt) return
    hitAt = S.time + 1.2
    // pushed from behind: nobody on board blames the driver
    if ((e.x - S.car.x) * Math.sin(S.car.a) + (e.z - S.car.z) * Math.cos(S.car.a) > 5) {
      comfort.hit(0.02)
      knock(0.5)
      return say(pick('behind'), { who: somebody() })
    }
    comfort.hit(e.what === 'person' ? 0.25 : e.what === 'light' ? 0.1 : clamp(0.06 + e.v * 0.04, 0.08, 0.3))
    knock(1)
    say(pick('hit'), { who: somebody() })
  })
  /** everybody on board feels it: seen in the mirror, heard, and felt in the picture */
  function knock(v) {
    sfx.play('jolt', v)
    view.kick(v)
    mirror.shake = v
    top?.classList.remove('hurt')
    void top?.offsetWidth
    top?.classList.add('hurt')
    if (plays > 0) {
      plays = -5
      sfx.play('twang')
      const g = kindOf('guitar')
      if (g) after(1.2, () => talkT <= 0 && say(g.who.twang, { who: g }))
    }
  }

  async function begin() {
    playing = true
    mayhem.clear()
    riders.clear()
    props.clear()
    // the seat of the bus: the player's own car stays where it is
    if (!mine()) {
      if (!ref || ref.borrowed || ref.hide) ref = (solids.rides || []).find(free)
      const cars = ctx.crowd.cars
      ctx.transport.road(
        ref
          ? { ref, kind: 'bus' }
          : { kind: 'bus', car: { k: 13, kt: cars.bus, ...pose(halts[0].s), e_: [new Float32Array([1, 1, 1, 0.15])] } }
      )
    }
    const me = ctx.crowd.cars.me
    if (me?.d?.w) ctx.crowd.cars.wr?.repair(me)
    Object.assign(S, { mode: 'drive', cam: 0, pitch: -0.1, td: null, climb: null, wet: 0, vy: 0, idle: 5 })
    const pedals = new Pedals()
    S.pedals = {
      step: (raw, dt, v) => {
        const w = open || first ? null : aim(line, s, S.car, Math.abs(v), off, turn)
        return pedals.step(first ? { ...raw, throttle: 0 } : raw, dt, v, w === null ? null : clamp(w / 0.7, -1, 1))
      }
    }
    k = 0
    onLine(halts[0].s)
    S.yaw = S.car.a - 0.62
    rest_ = null
    clock = 0
    comfort = new Comfort()
    late = []
    later = []
    beats = []
    queue = []
    neat = missed = coming = going = served = 0
    runner = shown = ''
    runs = chased = gift = best_ = camWas = bowed = null
    seated = null
    gap = 0.75
    talkT = 0
    first = true
    left = held = over = open = false
    beep = hitAt = letBy = rest = hard = plays = played = beat = tick = tock = steps = kneel = 0
    dropped = 1
    placed = false
    view.reset()
    chat = slow = slowed = 0
    called = new Set()
    S.slow = 0
    shuffle()
    today = cast(saved.n)
    runAt = saved.n > 1 && Math.random() < 0.5 ? 2 : 3
    for (const h of halts) h.done = h.met = h.rang = h.date = false
    halts[0].done = true
    halts[0].met = true
    mirror ||= new Mirror(ctx, riders)
    mirror.scene.add(mayhem.stuff.twin)
    mayhem.stuff.prepare(Object.keys(THINGS))
    top = document.createElement('div')
    top.className = 'bus-top'
    const box = document.createElement('div')
    box.className = 'bus-mirror'
    box.innerHTML = '<i class="lamp">STOP</i>'
    const bar = document.createElement('label')
    bar.className = 'bus-ease'
    bar.innerHTML = `<small>${tr('Comfort', 'Mukavuus')}</small><span><i></i></span>`
    top.bar = bar.querySelector('span i')
    top.append(box, bar)
    sheet = document.createElement('div')
    sheet.className = 'bus-bill'
    sheet.innerHTML = `<small>${tr('Damage', 'Vahingot')}</small><b></b><ul></ul>`
    ui.stage.append(top, sheet)
    mirror.hide()
    mirror.show(box)
    document.body.classList.add('bus-shift')
    for (const w of today.who) if (w.on < 0) riders.seat(riders.add(...inside(0, 2), S.car.a, w), false)
    gather(0)
    ctx.freeze = true
    doors.k = doors.want = 0
    doors.set = false
    paint.noStop()
    props.gifts(saved.gifts, mirror.room)
    place()
    riders.B.copy(M)
    riders.pose(S.time, 0, false)
    await mirror.ready()
    after(0.5, () => first && say(RADIO.hello, { radio: true, ms: 5200 }))
  }
  function place() {
    const c = S.car
    mat4(M.elements, c.x, c.y, c.z, c.a, c.p || 0, c.r || 0)
  }
  // the kneeling of the bus is laid over what the wheels say, and taken away again before they work
  function bow(on) {
    const c = S.car
    if (bowed) {
      c.r -= bowed[0]
      c.y -= bowed[1]
      bowed = null
    }
    if (!on || kneel < 0.002) return
    const t = kneel * kneel * (3 - 2 * kneel)
    bowed = [-0.034 * t, -0.055 * t]
    c.r += bowed[0]
    c.y += bowed[1]
  }

  function update(dt) {
    bow(false)
    if (over) return
    const c = S.car,
      h = halts[k]
    dt = Math.min(dt, 0.1)
    if (S.mode !== 'drive') return
    if (slow > 0 && (slow -= dt) <= 0) S.slow = 0
    view.tick(dt)
    slowed -= dt
    if (S.slow) dt *= S.slow
    behind()
    const due = []
    for (const q of later) if ((q.t -= dt) <= 0) due.push(q)
    later = later.filter((q) => !due.includes(q))
    for (const q of due) q.f()
    kneel = clamp(kneel + (open ? dt / 1.3 : -dt / 0.9), 0, 1)
    if (open || first) S.idle = (S.idle ?? 9) + dt
    talkT -= dt
    rest -= dt

    // where on the line
    const f = find(line, c.x, c.z, s - 14, s + 22)
    s = f.s
    off = f.off
    turn = wrap(c.a - f.a)
    const v = Math.abs(S.v),
      rate = dt > 0 ? wrap(c.a - lastA) / dt : 0,
      e = 1 - Math.exp(-dt / 0.13)
    ahead_ += (clamp((S.v - lastV) / Math.max(dt, 0.004), -12, 12) - ahead_) * e
    right_ += (clamp(-S.v * rate, -9, 9) - right_) * e
    lastA = c.a
    lastV = S.v
    riders.update(dt, ahead_, right_)
    chat -= dt
    if (bigFor > 0 && (bigFor -= dt) <= 0 && !riders.look) small()
    place()
    mayhem.step(dt, S.v, rate, c, M)
    guitar(dt)
    // his feet are the only thing one hears
    if (runs && runner === 'runs' && (steps -= dt) < 0) {
      steps = 0.27
      const d = Math.hypot(runs.x - c.x, runs.z - c.z)
      sfx.play('step', clamp(1.15 - d / 26, 0.12, 1), 0.2)
    }
    const crew = ctx.crowd.cars.me?.rd
    if (crew?.length > 1) crew.length = 1 // those on board are ours

    const p = kindOf('old')
    if (p && seated === null && !open && v > 0.7 && (p.path.length || coming)) {
      // whoever pulls away now makes her stumble
      seated = false
      comfort.hit(0.14)
      knock(0.8)
      say(pick('old'), { who: p })
    }
    if (open) boarding(dt, h)
    else if (first) start(dt)
    else drive(dt, h, v, rate)
    if (over) return
    const t = comfort.level
    top.bar.style.transform = `scaleX(${t.toFixed(3)})`
    top.bar.dataset.tone = t > 0.72 ? 'good' : t > 0.45 ? 'warn' : 'bad'
    if (clock - times[Math.min(k, last)] > GIVE_UP && !(open && h.last)) {
      say(RADIO.relief, { radio: true })
      finish(true)
    }
  }
  function start(dt) {
    clock += dt
    ui.say(name(0), tr('They are waiting at the door', 'Ovella odotellaan'))
    ui.keys([['E', tr('open the doors', 'avaa ovet')]])
  }
  function guitar(dt) {
    if (!plays) return
    const g = kindOf('guitar')
    if (!g) return (plays = riders.beat = 0)
    if (plays < 0) {
      riders.beat = 0
      if ((plays += dt) < 0 || runs || coming) return (plays = Math.min(plays, -0.01))
      plays = 1
    }
    riders.beat += dt * 7.1
    if ((beat -= dt) > 0) return
    beat += 0.221
    sfx.play('pluck', note(played++), played % 8 === 1 ? 0.3 : 0.2)
  }

  function boarding(dt, h) {
    clock += dt
    if (queue.length && !going && (gap -= dt) < 0) {
      const p = queue.shift()
      board(p)
      gap = p.who.board ? 9 : 1.15 // whoever has something to say gets the time for it, see greet()
    }
    const all = !queue.length && !coming && !going && !(runs && runner !== 'left'),
      wait = times[k] - clock
    if (act.y > 0.5 && (beep -= dt) < 0) {
      beep = 0.75
      sfx.play('nope')
    }
    if (h.last) {
      ui.say(name(k), tr('Last stop', 'Päätepysäkki'))
      ui.keys()
      if (all && dropped >= 1 && talkT < 1) {
        // a walk through what is left of the saloon, with the bill
        if (mayhem.bill.sum > 0 && view.tour === null) {
          view.tour = 0
          S.cam = 0
          billing()
        } else if (view.tour === null || view.tour > 5.4) finish()
      }
      return
    }
    ui.say(
      name(k),
      !all
        ? tr('People at the door', 'Ovella on väkeä')
        : wait > 1
          ? tr(`Leaves in ${Math.ceil(wait)} s`, `Lähtö ${Math.ceil(wait)} s päästä`)
          : tr('Time to go', 'Nyt mennään')
    )
    ui.keys(all ? [['E', tr('close the doors', 'ovet kiinni')]] : [])
  }

  function drive(dt, h, v, rate) {
    yields = crossing()
    const why = jam() || (yields && v < 2.5 ? 'tram' : ''),
      ahead = h.s - s,
      place_ = halt(ahead, off, turn),
      stands = v < 0.35
    if (!why) clock += dt
    const jolt = comfort.feel(dt, v, rate)
    if (jolt) {
      hard = comfort.hard
      knock(0.35 + hard * 0.5)
      if (rest <= 0) {
        rest = 9
        const g = kindOf('cake')
        if (g && Math.random() < 0.6) say(g.who.jolt, { who: g, ms: 1500 })
        else say(pick(jolt), { who: somebody() })
      }
    } else if (comfort.on && comfort.hard > 0.7 && hard < 0.5) knock((hard = 1))

    // the indicator ticks by itself on the way to a stop and away from it
    const near = ahead < 95 && ahead > -9
    if ((left ? v > 0.3 : ahead < 46 && ahead > -9 && !stands) && !view.held && (tick -= dt) < 0) {
      tick = 0.37
      sfx.play('tick', (tock = 1 - tock))
    }

    if (left) {
      paint.update(s, halts[k + 1].s - 7, S.car.y, S.time)
      // the doors are shut, the bus is still at its stop
      const wait = times[k] - clock,
        gone = Math.hypot(S.car.x - moved[0], S.car.z - moved[1])
      if (view.held && runs && v > 0.45) leftBehind()
      if (gone > 2.5) return depart()
      const p = kindOf('old')
      ui.say(
        name(k),
        runs
          ? wait > 0
            ? tr(`Leaves in ${Math.ceil(wait)} s`, `Lähtö ${Math.ceil(wait)} s päästä`)
            : tr('Time to go', 'Lähtöaika')
          : p && seated === null
            ? tr('Let her sit down first', 'Odota, että mummo istuu')
            : wait > 2
              ? tr(`Leaves in ${Math.ceil(wait)} s`, `Lähtö ${Math.ceil(wait)} s päästä`)
              : tr('Off you go', 'Menoksi')
      )
      ui.keys(
        view.held && !runs
          ? []
          : runs
            ? [
                ['E', tr('open again', 'avaa vielä ovet')],
                ['W', tr('drive off', 'aja pois')]
              ]
            : [['W', tr('drive', 'aja')]]
      )
      return
    }

    // a stop that was driven past is gone, the next one counts
    if (!h.last && ahead < -9) {
      missed++
      say(pick('missed'), { who: aboard().find((c) => c.who.off === k) || somebody() })
      queue = []
      top.classList.remove('stop')
      if (today.who.some((w) => w.old && w.on === k)) seated = false
      return next()
    }
    if (near && !h.met) {
      h.met = true
      gather(k)
    }
    if (ahead < 80 && !h.rang && aboard().some((c) => c.who.off <= k || h.last)) {
      // somebody presses the button
      h.rang = true
      top.classList.add('stop')
      sfx.play('stop')
      const w = aboard().find((c) => c.who.asleep && c.who.off === k)
      if (w) after(0.5, () => (w.who = { ...w.who, asleep: false }))
    }
    for (const p of [...riders.l])
      if (
        !p.on &&
        !p.rag &&
        (p.for === undefined || p.for < k) &&
        p !== runs &&
        Math.hypot(p.x - S.car.x, p.z - S.car.z) > 75
      )
        riders.remove(p)
    if (k === 3 && !plays && comfort.level > 0.55 && !played && s > halts[2].s + 45 && talkT <= 0) {
      const g = kindOf('guitar')
      if (g) {
        say(g.who.play, { who: g })
        plays = -1.6
      }
    }
    if (!h.last || beats.length) story((s - halts[k - 1].s) / (h.s - halts[k - 1].s))

    // lost, or stuck on something
    const away_ = Math.abs(off) > 9 || Math.abs(turn) > 2
    lost = away_ ? lost + dt : 0
    still = stands && !why && !place_ ? still + dt : v > 1.2 ? 0 : still
    const help = still > 25 || lost > 7 || (away_ && still > 5)

    paint.color(place_ === 'good' ? 'good' : '')
    paint.update(s, h.s - 7, S.car.y, S.time)
    const d = Math.max(0, ahead)
    ui.say(
      `${name(k)}, ${d < 30 ? Math.round(d) : Math.round(d / 10) * 10} m`,
      yields && !stands
        ? tr('A tram is coming, let it go first', 'Ratikka tulee, päästä se ensin')
        : why && stands
          ? why === 'tram'
            ? tr('A tram first. The timetable waits', 'Ratikka ensin. Aikataulu odottaa')
            : why === 'people'
              ? tr('People first. The timetable waits', 'Väki ensin. Aikataulu odottaa')
              : tr('Traffic. The timetable waits', 'Ruuhkaa. Aikataulu odottaa')
          : help
            ? tr('Off the route?', 'Eksyksissä?')
            : place_ && stands
              ? tr(
                  `${Math.round(Math.abs(ahead) * 100)} cm from the mark`,
                  `${Math.round(Math.abs(ahead) * 100)} cm merkistä`
                )
              : near && ahead < 20
                ? Math.abs(ahead) <= 6
                  ? tr('Stop here', 'Pysähdy tähän')
                  : ahead < 0
                    ? tr('A bit too far, back up', 'Vähän pitkäksi, peruuta')
                    : tr('Slowly to the mark', 'Hiljaa merkille')
                : delay(lateAt(halts, times, k, s, clock))
    )
    // one thing at a time, when it is needed
    const learn = saved.n < 2
    ui.keys(
      help
        ? [['E', tr('put the bus back on the route', 'bussi takaisin reitille')]]
        : place_ && stands
          ? [['E', tr('open the doors', 'avaa ovet')]]
          : k === 1 && learn
            ? ahead < 26
              ? [['S', tr('brake softly', 'jarruta pehmeästi')]]
              : [['A D', tr('steer along the arrows', 'ohjaa nuolia pitkin')]]
            : k === 2 && s < halts[1].s + (learn ? 90 : 45)
              ? [
                  ['V', tr('change the view', 'vaihda kuvakulmaa')],
                  ['Space', tr('emergency brake', 'hätäjarru')]
                ]
              : []
    )
    const was = shown
    shown = help ? 'help' : place_ && stands ? 'open' : ''
    if (shown === 'open' && was !== 'open' && !h.rated) {
      h.rated = true
      const p = exact(ahead, off)
      if (place_ === 'good') neat++
      sfx.play('chime', place_ === 'good' ? p : 0)
    }
  }

  function key(code) {
    if (code === 'KeyV') {
      // the seat, behind the bus, under the roof of the saloon
      if (view.held || view.tour !== null || view.cut) return true
      if (S.cam) {
        S.cam = 0
        view.room = true
      } else if (view.room) view.room = false
      else S.cam = 1
      S.yaw = S.car.a
      S.pitch = S.cam ? -0.17 : view.room ? -0.2 : -0.13
      S.idle = 5
      return true
    }
    if (view.tour !== null) {
      if (code === 'KeyE') view.tour = 9
      return true
    }
    if (code !== 'KeyE' || over || held) return false
    if (open && halts[k].last) return true
    if (open) closeDoors()
    else if (first) openDoors()
    else if (left) {
      if (Math.abs(S.v) < 0.5) openDoors()
    } else if (shown === 'open' && Math.abs(S.v) < 0.5) openDoors()
    else if (shown === 'help') back()
    else if (Math.abs(S.v) > 0.5 && halts[k].s - s < 20) say(RADIO.shut, { radio: true, ms: 2200 })
    return true
  }

  const atDoor = () => first || queue.length > 0 || coming > 0 || going > 0
  function camera(cam, dt) {
    if (S.mode !== 'drive') return false
    const c = S.car
    bow(true)
    place()
    doors.update(dt, M)
    // the gift at the end draws the eye to the dashboard
    if (dropped < 1) {
      dropped = Math.min(1, dropped + dt / 0.45)
      props.drop(dropped)
    }
    const desk = placed && open
    view.update(cam, dt, {
      open: open || first,
      door: !desk && atDoor(),
      last: halts[Math.min(k, last)].last,
      near: open || left || (S.v < 9 && halts[Math.min(k, last)].s - s < 22),
      ahead: ahead_,
      right: right_,
      look: chased ? [chased.x, chased.y + 1.15, chased.z] : null
    })
    if (!mirror?.on) return true
    top.classList.toggle('door', !S.cam && !desk && (open || first) && atDoor())
    top.classList.toggle('away', view.held || view.tour !== null || !!view.cut)
    top.classList.toggle('room', view.room && !S.cam)
    document.body.classList.toggle('bus-held', view.held)
    const force = Math.hypot(ahead_, right_)
    riders.B.copy(M)
    riders.pose(S.time, force, !!S.cam)
    mayhem.pose()
    const [r, g, b] = mirror.light(c.a)
    props.light(r, g, b)
    mayhem.stuff.light(r, g, b)
    props.update(mirror.scene)
    props.place(M, !S.cam)
    riders.put(cam.position)
    mayhem.draw(M, !!S.cam)
    mirror.shake = (mirror.shake || 0) * Math.exp(-dt * 6)
    mirror.warm += ((riders.glad > 0 ? 1 : 0) - mirror.warm) * Math.min(1, dt * 2.5)
    mirror.render(dt, M, c, S.v)
    return true
  }

  function end(why) {
    bow(false)
    playing = false
    open = first = false
    S.pedals = null
    ctx.freeze = false
    if (camWas !== null) S.cam = camWas
    camWas = null
    later = []
    view.reset()
    sfx.hush(1, 0.3)
    sfx.free()
    mirror?.hide()
    props.clear()
    mayhem.clear()
    S.slow = 0
    document.body.classList.remove('bus-shift', 'bus-held')
    top?.remove()
    sheet?.remove()
    top = sheet = null
    riders.clear()
    paint.hide()
    doors.want = doors.k = 0
    doors.update(0, M)
    const me = ctx.crowd.cars.me
    if (me) me.rk = null // the usual crew comes back
    if (why === 'again' || why === 'travel' || S.mode !== 'drive') return
    // the bus stays where it is, its driver gets out on the side of the pavement
    const c = S.car
    S.v = 0
    ctx.dv.reset()
    ctx.exitTo(c.x, c.y, c.z, c.a, (ctx.crowd.cars.me?.kt?.W || 2.5) / 2, 1)
    // a little away from the side of the bus, or it fills half of the picture
    Object.assign(S, { mode: 'walk', yaw: c.a - 0.45, speed: 0, v: 0, steer: 0, cam: 0, pitch: 0, td: null })
  }

  function idle(dt, d) {
    if ((look -= dt) < 0) {
      look = 1
      const c = mine() ? S.car : ref && !ref.borrowed ? { x: placeOf(ref)[9], z: placeOf(ref)[11] } : null
      if (!c || S.mode === 'drive') rest_ = null
      else if (Math.hypot(c.x - home[0], c.z - home[1]) < 0.6) rest_ ||= pose(halts[0].s)
      else {
        rest_ = null
        // it comes back to its place when nobody is near enough to see it
        if (d > 60 && Math.hypot(S.p.x - c.x, S.p.z - c.z) > 60) wait()
      }
    }
    doors.want = rest_ ? 1 : 0
    if (rest_) {
      doors.k = 1
      mat4(M.elements, rest_.x, rest_.y, rest_.z, rest_.a, rest_.p, 0)
    }
    doors.update(dt, M)
  }
  return {
    begin,
    update,
    end,
    camera,
    key,
    idle,
    // for tests: what a driver sees, in numbers
    get state() {
      if (!riders) return {}
      return {
        k,
        s,
        off,
        turn,
        open,
        left,
        clock,
        ahead: halts[Math.min(k ?? 0, last)].s - s,
        shown,
        runner,
        seat: kindOf('old')?.path.length && !open ? 1 : 0,
        seated,
        onboard: aboard().length,
        first,
        held: view.held,
        gift,
        plays,
        served,
        comfort: comfort?.level,
        late,
        neat,
        missed,
        all: !queue?.length && !coming && !going && !runs,
        time: times[Math.min(k ?? 0, last)],
        jam: playing && !open ? jam() || (yields ? 'tram' : '') : ''
      }
    },
    riders,
    mayhem,
    view,
    kit,
    gain: GAIN,
    get mirror() {
      return mirror
    },
    get saved() {
      return saved
    },
    line,
    halts,
    times
  }
}
