import './bus.css'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { mat4 } from '../../vehicles3d.js'
import { tr } from '../../words.js'
import { Doors, FRONT, MIDDLE } from './doors.js'
import { Paint } from './paint.js'
import { Riders } from './riders.js'
import { GIVE, HALTS, LINE } from './route.js'
import {
  aim,
  Comfort,
  Pedals,
  at,
  clamp,
  find,
  halt,
  lateAt,
  lay,
  result,
  timetable,
  along,
  word,
  wrap
} from './rules.js'
import { sounds } from './sounds.js'
import { NAMES, RADIO, pick } from './talk.js'

// Bus shift: one short round from Keskustori. The bus is an ordinary one of the game and drives as always (transport.js, driving.js);
// this file adds the stops, the doors, the passengers and the words. Rules are in rules.js, the line in route.js.
const FLOOR = 0.34, // metres from the street to the floor of the bus
  SEAT = 4.6, // seconds until the older passenger sits
  GIVE_UP = 95 // seconds after the time of a stop when another driver takes over

export async function make(ctx) {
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
    sfx = sounds(sound),
    m16 = new Float32Array(16),
    M = new Matrix4(),
    vA = new Vector3(),
    vB = new Vector3(),
    qA = new Quaternion(),
    qB = new Quaternion(),
    eu = new Euler(0, 0, 0, 'YXZ')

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
    rest = null // where the waiting bus stands, or nothing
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
    } else return (rest = null)
    rest = q
    doors.want = doors.k = 1
    mat4(M.elements, q.x, q.y, q.z, q.a, q.p, 0)
    doors.update(0, M)
  }
  wait()

  // ---- one shift
  let k, // the stop that comes next, or where the doors are open
    open,
    clock,
    s,
    off,
    turn,
    comfort,
    late,
    neat,
    missed,
    runner, // '', 'runs', 'there', 'in', 'left'
    runs,
    seat,
    seated,
    queue,
    soon, // who steps out in a moment
    gap,
    coming,
    onboard,
    served,
    left, // the doors are shut and the bus has not gone yet
    still,
    lost,
    held,
    beep,
    over,
    moved,
    lastA,
    shown,
    hitAt,
    yields = false,
    letBy = 0,
    view = null, // [metres to the right, metres back] of the camera beside the doors
    side = 0, // 0 the usual camera, 1 beside the doors
    talk,
    talkT = 0,
    said = ''

  const say = (text, radio, ms = 4200) => {
    if (!talk) return
    talk.textContent = radio ? text : tr('“', '”') + text + '”'
    talk.className = 'bus-talk on' + (radio ? ' radio' : '')
    talkT = ms / 1000
    if (radio) sfx.radio()
  }
  const spot = (x, z, y) => {
      // a place beside the bus in its own axes
      const c = S.car,
        sn = Math.sin(c.a),
        q = Math.cos(c.a)
      return [c.x + x * q + z * sn, y, c.z - x * sn + z * q]
    },
    inside = (x, z) => spot(x, z, S.car.y + FLOOR),
    name = (i) => NAMES[halts[i].id]

  function gather(i) {
    // who waits at a stop: beside the place of the front door, looking at the street
    const h = halts[i],
      [x, z, a] = at(line, h.s),
      sn = Math.sin(a),
      c = Math.cos(a)
    for (let j = 0; j < h.on; j++) {
      const u = [3.5, 4.2, 3.4, 4.5][j],
        v = [-6.6, -5.1, -3.6, -2.2][j],
        X = x + u * c + v * sn,
        Z = z - u * sn + v * c,
        g = W.ground(X, Z, W.ground(x, z) + 0.6),
        q = solids.stand(X, Z, g, 0.3, 0, 2.5) || [X, g, Z]
      const p = riders.add(q[0], q[1], q[2], a + Math.PI / 2 + [0.2, -0.15, 0.1, -0.3][j], { old: h.old && j === 1 })
      p.for = i
      queue.push(p)
    }
  }
  function board(p) {
    coming++
    const out = spot(2.15, FRONT)
    riders.go(p, [out, inside(1.15, FRONT), inside(0.35, FRONT + 0.15)], () => {
      riders.remove(p)
      coming--
      onboard++
      served++
      sfx.card()
      if (p.old_) {
        seat = SEAT
        seated = null
      }
      if (p === runs) {
        runner = 'in'
        runs = null
        ui.flash(tr('Phew, thanks!', 'Huh, kiitos!'), 'good')
        say(pick('saved'))
      }
    })
  }
  function alight(n) {
    // through the middle door, one after the other; in the time of the game, so that a pause holds them too
    for (let j = 0; j < n; j++) {
      coming++
      onboard--
      soon.push({ t: 0.7 + j * 0.95, j, n })
    }
  }
  function stepOut({ j, n }) {
    const p = riders.add(...inside(0.5, MIDDLE), S.car.a - Math.PI / 2),
      way = 1 + (j % 3) * 0.12 // towards the back of the bus, out of the picture
    riders.go(p, [inside(1.15, MIDDLE), spot(2.5, MIDDLE + 0.3), spot(3.4 + j * 0.25, MIDDLE + way * 2)], () => {
      coming--
      if (!j) ui.flash(tr('Thanks!', 'Kiitos!'), 'good', 1200)
      else if (j === n - 1) ui.flash(tr('Thank you, bye!', 'Kiitti, moikka!'), 'good', 1200)
      riders.go(p, [spot(4 + j * 0.3, MIDDLE + way * 9), spot(4.6, MIDDLE + way * 17)], riders.remove.bind(riders))
    })
  }
  // where the camera stands beside the bus: the first of these places with no post between it and the doors.
  // At the last stop people stand on the platforms, so it is closer to the bus there
  function clear(end) {
    const c = S.car,
      spots = end
        ? [
            [2.7, -12.5],
            [1.9, -12],
            [3.4, -10.5],
            [1.2, -13]
          ]
        : [
            [5.9, -11],
            [6.6, -8.6],
            [4.6, -12.2],
            [7.2, -6.5],
            [3.6, -11.5]
          ]
    const open = ([u, w]) => {
      for (let t = 0; t < 0.9; t += 0.03) {
        const [x, y, z] = spot(u + (1.8 - u) * t, w + (-3.6 - w) * t, c.y + 1.9 - t * 0.6)
        if (solids.within(x, z, y, 0.4, 0.3)) return false
      }
      return true
    }
    return spots.find(open) || spots[0]
  }
  function openDoors() {
    view = null
    const h = halts[k]
    open = true
    left = false
    gap = 0.9
    still = 0
    S.v = 0
    ctx.freeze = true
    doors.want = 1
    sfx.open()
    sfx.kneel()
    if (runs) {
      queue.push(runs)
      gap = 0.7
      return
    }
    if (h.done) return
    h.done = true
    if (k && halt(h.s - s, off, turn) === 'good') {
      neat++
      if (!h.last) ui.flash(tr('Right at the mark', 'Kohdalleen'), 'good', 1100)
    }
    alight(h.last ? onboard : Math.min(h.off, onboard))
    if (h.last) say(RADIO.end, true)
  }
  function closeDoors() {
    if (queue.length || coming)
      return say(tr('Wait, people are still at the door.', 'Hetki, ovella on vielä väkeä.'), true, 2200)
    open = false
    left = true
    ctx.freeze = false
    ui.keys()
    doors.want = 0
    sfx.close()
    paint.stop(halts[k + 1].s, S.car.y)
    moved = [S.car.x, S.car.z]
    if (!k) say(RADIO.go, true, 6000)
    if (halts[k].runner && !runner) {
      // somebody comes round the corner, seen in front of the bus
      const q = spot(4.3, FRONT - 15, undefined),
        g = W.ground(q[0], q[2], S.car.y + 0.6)
      runner = 'runs'
      runs = riders.add(q[0], g, q[2], S.car.a + Math.PI)
      riders.go(runs, [spot(3.9, FRONT - 8), spot(2.3, FRONT - 0.3)], () => (runner = 'there'), 'jog')
      ui.flash(tr('Wait for me!', 'Oota vielä!'))
    }
  }
  function depart() {
    // the bus has left its stop
    left = false
    late.push(clock - times[k])
    if (runs && runner !== 'in') {
      runner = 'left'
      const r = runs
      runs = null
      r.path = []
      r.clip = 'wait'
      say(pick('left'))
    }
    next()
  }
  function next() {
    k++
    if (k > last) return
    paint.stop(halts[k].s, S.car.y)
    const [x, z] = at(line, halts[k].s)
    ctx.goal(x, z, name(k))
  }
  function onLine(at_) {
    Object.assign(S.car, pose(at_), { lk: null })
    S.v = S.steer = S.speed = 0
    S.p.set(S.car.x, S.car.y, S.car.z)
    S.yaw = S.car.a
    ctx.dv.reset()
    lastA = S.car.a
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
    const r = result({
        late,
        stops: last,
        comfort: comfort.level,
        neat,
        missed,
        runner: runner === 'in',
        seated: seated === true
      }),
      c = Math.round(comfort.level * 100),
      lines = [
        tr(`${r.onTime} of ${last} departures on time`, `${r.onTime}/${last} lähtöä ajallaan`),
        !late.length
          ? tr('The bus never left the square', 'Bussi ei ehtinyt torilta mihinkään')
          : c >= 80
            ? tr(`A gentle ride, comfort ${c} %`, `Pehmeää kyytiä, mukavuus ${c} %`)
            : c >= 50
              ? tr(`A bit jerky, comfort ${c} %`, `Vähän nykivää, mukavuus ${c} %`)
              : tr(`People held on tight, comfort ${c} %`, `Kyydissä sai pitää kiinni, mukavuus ${c} %`),
        runner === 'in' && seated === true
          ? tr('You waited for the runner and let people sit down', 'Odotit juoksijaa ja annoit istuutua rauhassa')
          : runner === 'in'
            ? tr('You opened the doors again for the runner', 'Avasit ovet vielä juoksijalle')
            : missed
              ? tr(
                  `${missed} stop passed by`,
                  missed > 1 ? `${missed} pysäkkiä ajettiin ohi` : 'Yksi pysäkki ajettiin ohi'
                )
              : runner === 'left'
                ? tr(`${served} served, one was left running`, `${served} palveltua, yksi jäi juoksemaan perään`)
                : tr(`${served} passengers served`, `${served} matkustajaa palveltu`)
      ]
    if (relief) lines.splice(2, 1, tr('Another driver took over', 'Toinen kuski jatkoi vuoron'))
    S.v = 0
    ctx.freeze = true
    talk?.classList.remove('on')
    ctx.finish({ stars: relief ? Math.min(1, r.stars) : r.stars, score: r.score, lines })
  }

  ctx.dv.crash.on((e) => {
    if (!playing || over || S.mode !== 'drive' || open || (e.a !== S.car && e.b !== S.car)) return
    if (e.what === 'ground') {
      if (e.v > 2.2) comfort.hit(0.02)
      return
    }
    if (e.v < 0.8 || S.time < hitAt) return
    hitAt = S.time + 1.2
    comfort.hit(e.what === 'person' ? 0.25 : e.what === 'light' ? 0.12 : clamp(0.08 + e.v * 0.045, 0.1, 0.35))
    say(pick('hit'))
  })

  function begin() {
    playing = true
    riders.clear()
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
    Object.assign(S, { mode: 'drive', cam: 1, pitch: -0.2, td: null, climb: null, wet: 0, vy: 0, idle: 5 })
    const pedals = new Pedals()
    S.pedals = {
      step: (raw, dt, v) => {
        const w = open ? null : aim(line, s, S.car, Math.abs(v), off, turn)
        return pedals.step(raw, dt, v, w === null ? null : clamp(w / 0.7, -1, 1))
      }
    }
    k = 0
    onLine(halts[0].s)
    rest = null
    clock = 0
    comfort = new Comfort()
    late = []
    neat = missed = onboard = coming = 0
    served = 3
    runner = said = shown = ''
    runs = null
    seat = 0
    seated = null
    queue = []
    soon = []
    gap = 1.6
    left = held = over = false
    beep = hitAt = letBy = 0
    side = 1
    view = null
    talk = document.createElement('div')
    talk.setAttribute('role', 'status')
    talk.className = 'bus-talk'
    ui.stage.append(talk)
    document.body.classList.add('bus-shift')
    for (const h of halts) h.done = false
    halts[0].done = true
    gather(0)
    // some sit in the bus already and get off on the way
    onboard = 3
    open = true
    ctx.freeze = true
    doors.k = doors.want = 1
    doors.set = false
    paint.noStop()
    say(RADIO.hello, true, 7000)
    place()
  }
  function place() {
    const c = S.car
    mat4(M.elements, c.x, c.y, c.z, c.a, c.p || 0, c.r || 0)
  }

  function update(dt) {
    if (over) return
    const c = S.car,
      h = halts[k]
    dt = Math.min(dt, 0.1)
    if (S.mode !== 'drive') return
    behind()
    riders.update(dt)
    place()
    doors.update(dt, M)
    if (talkT > 0 && (talkT -= dt) <= 0) talk.classList.remove('on')

    // where on the line
    const f = find(line, c.x, c.z, s - 14, s + 22)
    s = f.s
    off = f.off
    turn = wrap(c.a - f.a)
    const v = Math.abs(S.v),
      rate = dt > 0 ? wrap(c.a - lastA) / dt : 0
    lastA = c.a

    if (seat > 0) {
      // she walks to a seat while the doors shut; whoever pulls away now makes her stumble
      if (!open) seat -= dt
      if (!open && v > 0.7) {
        seat = 0
        seated = false
        comfort.hit(0.14)
        say(pick('old'))
      } else if (seat <= 0) {
        seated = true
        say(pick('seated'), false, 3000)
      }
      if (seat > 0 && !open) ui.bar('seat', tr('Sitting down', 'Istuutuu'), 1 - seat / SEAT, { tone: 'warn' })
      else ui.bar('seat')
    }
    if (open) boarding(dt, h)
    else drive(dt, h, v, rate)
    if (over) return
    const t = comfort.level
    ui.bar('comfort', tr('Comfort', 'Mukavuus'), t, { tone: t > 0.75 ? 'good' : t > 0.5 ? 'warn' : 'bad' })
    if (clock - times[Math.min(k, last)] > GIVE_UP && !(open && h.last)) {
      say(RADIO.relief, true)
      finish(true)
    }
  }

  function boarding(dt, h) {
    clock += dt
    if (queue.length && (gap -= dt) < 0) {
      board(queue.shift())
      gap = 1.05
    }
    for (const q of soon) if ((q.t -= dt) <= 0) stepOut(q)
    soon = soon.filter((q) => q.t > 0)
    const all = !queue.length && !coming,
      wait = times[k] - clock
    if (act.y > 0.5 && (beep -= dt) < 0) {
      beep = 0.75
      sfx.beep()
    }
    if (h.last) {
      ui.say(name(k), tr('Last stop, everybody gets off', 'Päätepysäkki, kaikki poistuu'))
      ui.keys()
      if (all) finish()
      return
    }
    const n = queue.length + coming
    ui.say(
      name(k),
      !all
        ? tr(`${n} at the doors, wait for them`, `${n} ovilla, odota heitä`)
        : wait > 2
          ? tr(`Everybody is in. Leaves in ${Math.ceil(wait)} s`, `Kaikki kyydissä. Lähtö ${Math.ceil(wait)} s päästä`)
          : tr('Everybody is in. Time to go', 'Kaikki kyydissä. Nyt mennään')
    )
    ui.bar('go', tr('Departure', 'Lähtö'), clamp(1 - wait / 15, 0, 1), { tone: wait < 2 ? 'good' : '' })
    ui.keys(all ? [['E', tr('close the doors', 'ovet kiinni')]] : [])
  }

  function drive(dt, h, v, rate) {
    yields = crossing()
    const why = jam() || (yields && v < 2.5 ? 'tram' : ''),
      ahead = h.s - s,
      place = halt(ahead, off, turn),
      stands = v < 0.35
    if (!why) clock += dt
    const moan = comfort.feel(dt, v, rate)
    if (moan) say(pick(moan))
    ui.bar('go')

    if (left) {
      paint.update(s, halts[k + 1].s - 7, S.car.y, S.time)
      // the doors are shut, the bus is still at its stop
      const wait = times[k] - clock,
        gone = Math.hypot(S.car.x - moved[0], S.car.z - moved[1])
      if (gone > 2.5) return depart()
      const asks = runner === 'runs' || runner === 'there'
      ui.say(
        name(k),
        asks && runs
          ? tr('Somebody is running for the bus', 'Joku juoksee vielä bussiin')
          : seat > 0
            ? tr('Let the passenger sit down first', 'Anna hänen istuutua ensin')
            : wait > 2
              ? tr(`Leaves in ${Math.ceil(wait)} s`, `Lähtö ${Math.ceil(wait)} s päästä`)
              : tr('Off you go', 'Menoksi')
      )
      ui.keys([
        ['W', tr('drive', 'aja')],
        ['E', asks && runs ? tr('open again', 'avaa vielä ovet') : tr('open the doors', 'ovet auki')]
      ])
      return
    }

    // a stop that was driven past is gone, the next one counts
    if (!h.last && ahead < -9) {
      missed++
      say(pick('missed'))
      queue = []
      if (h.old) seated = false
      return next()
    }
    const near = ahead < 95 && ahead > -9
    if (near && !h.met) {
      h.met = true
      gather(k)
      if (h.last)
        say(tr('Traffic office: park beside the platforms.', 'Liikennetoimisto: aja laiturien viereen.'), true, 4000)
    }
    for (const p of [...riders.l])
      if (p.for !== undefined && p.for < k && Math.hypot(p.x - S.car.x, p.z - S.car.z) > 70) riders.remove(p)
    for (const p of [...riders.l])
      if (p.for === undefined && Math.hypot(p.x - S.car.x, p.z - S.car.z) > 70) riders.remove(p)

    // lost, or stuck on something
    const away = Math.abs(off) > 9 || Math.abs(turn) > 2
    lost = away ? lost + dt : 0
    still = stands && !why && !place ? still + dt : v > 1.2 ? 0 : still
    const help = still > 25 || lost > 7 || (away && still > 5)

    paint.color(place === 'good' ? 'good' : '')
    paint.update(s, h.s - 7, S.car.y, S.time)
    const d = Math.max(0, ahead)
    ui.say(
      `${name(k)}, ${d < 30 ? Math.round(d) : Math.round(d / 10) * 10} m`,
      yields && !stands
        ? tr('A tram is coming, let it go first', 'Ratikka tulee, päästä se ensin')
        : why && stands
          ? why === 'tram'
            ? tr('A tram is in front, the timetable waits', 'Ratikka edessä, aikataulu odottaa')
            : why === 'people'
              ? tr('People are crossing, the timetable waits', 'Väkeä edessä, aikataulu odottaa')
              : tr('Traffic is in front, the timetable waits', 'Ruuhka edessä, aikataulu odottaa')
          : help
            ? tr('Off the route?', 'Eksyksissä?')
            : place && stands
              ? place === 'good'
                ? tr('Right at the mark', 'Juuri kohdallaan')
                : tr('Close enough', 'Menee näinkin')
              : near && ahead < 20
                ? Math.abs(ahead) <= 6
                  ? tr('Stop here', 'Pysähdy tähän')
                  : ahead < 0
                    ? tr('A bit too far, back up', 'Vähän pitkäksi, peruuta')
                    : tr('Slowly to the mark', 'Hiljaa merkille')
                : delay(lateAt(halts, times, k, s, clock))
    )
    ui.keys(
      help
        ? [['E', tr('put the bus back on the route', 'bussi takaisin reitille')]]
        : place && stands
          ? [['E', tr('open the doors', 'ovet auki')]]
          : k === 1 && !late[1]
            ? [
                ['W S', tr('drive, brake', 'kaasu, jarru')],
                ['A D', tr('steer', 'ohjaus')],
                ['V', tr("driver's seat", 'kuskin paikka')]
              ]
            : []
    )
    shown = help ? 'help' : place && stands ? 'open' : ''
  }

  function key(code) {
    if (code !== 'KeyE' || over || held) return false
    if (open) closeDoors()
    else if (left) {
      if (Math.abs(S.v) < 0.5) openDoors()
    } else if (shown === 'open' && Math.abs(S.v) < 0.5) openDoors()
    else if (shown === 'help') back()
    else if (Math.abs(S.v) > 0.5 && halts[k].s - s < 20)
      say(tr('The doors open when the bus stands.', 'Ovet aukeaa vasta kun bussi seisoo.'), true, 2200)
    return true
  }

  // Behind the bus the usual camera is lower than its roof allows: from a little higher one sees the arrows in front of it.
  // While the doors are open the camera steps to the side, to those who come and go.
  function camera(cam, dt) {
    const want = open && S.cam ? 1 : 0
    side = clamp(side + (want ? dt / 1.1 : -dt / 0.9), 0, 1)
    if (!S.cam) return false
    const t = side * side * (3 - 2 * side),
      c = S.car,
      sn = Math.sin(c.a),
      q = Math.cos(c.a)
    ctx.dv.chase(vA, dt)
    vA.y += 2.7
    qA.setFromEuler(eu.set(S.pitch - 0.1, S.yaw, (c.r || 0) * 0.35, 'YXZ'))
    if (S.shake > 0.001) {
      vA.y += (Math.random() - 0.5) * S.shake * 0.4
      S.shake *= Math.exp(-dt * 7)
    }
    if (t > 0) {
      const end = halts[Math.min(k, last)].last
      if (!view) view = clear(end)
      const [u, w] = view
      vB.set(c.x + u * q + w * sn, c.y + (end ? 2.9 : 2.3), c.z - u * sn + w * q)
      const g = W.ground(vB.x, vB.z, c.y + 1) + 0.6
      if (vB.y < g) vB.y = g
      const px = c.x + 1.6 * q - 3.6 * sn,
        pz = c.z - 1.6 * sn - 3.6 * q
      qB.setFromEuler(
        eu.set(
          Math.atan2(c.y + 1.35 - vB.y, Math.hypot(px - vB.x, pz - vB.z)),
          Math.atan2(vB.x - px, vB.z - pz),
          0,
          'YXZ'
        )
      )
    } else {
      vB.copy(vA)
      qB.copy(qA)
    }
    cam.position.lerpVectors(vA, vB, t)
    cam.quaternion.slerpQuaternions(qA, qB, t)
    return true
  }

  function end(why) {
    playing = false
    open = false
    S.pedals = null
    ctx.freeze = false
    side = 0
    document.body.classList.remove('bus-shift')
    talk?.remove()
    talk = null
    riders.clear()
    paint.hide()
    doors.want = doors.k = 0
    doors.update(0, M)
    for (const h of halts) h.met = false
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
      if (!c || S.mode === 'drive') rest = null
      else if (Math.hypot(c.x - home[0], c.z - home[1]) < 0.6) rest ||= pose(halts[0].s)
      else {
        rest = null
        // it comes back to its place when nobody is near enough to see it
        if (d > 60 && Math.hypot(S.p.x - c.x, S.p.z - c.z) > 60) wait()
      }
    }
    doors.want = rest ? 1 : 0
    if (rest) {
      doors.k = 1
      mat4(M.elements, rest.x, rest.y, rest.z, rest.a, rest.p, 0)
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
        seat,
        seated,
        onboard,
        served,
        comfort: comfort?.level,
        late,
        neat,
        missed,
        all: !queue?.length && !coming,
        time: times[Math.min(k ?? 0, last)],
        jam: playing && !open ? jam() || (yields ? 'tram' : '') : ''
      }
    },
    line,
    halts,
    times
  }
}
