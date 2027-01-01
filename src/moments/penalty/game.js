import { Vector3 } from 'three'
import './penalty.css'
import { readJSON, write } from '../../store.js'
import { warm } from '../../warm.js'
import { AIM, Duel, GOAL, REACH, WHO, goesOn, judge, more, plan } from './duel.js'
import { bench, keeper, shooter } from './pose.js'
import { Noises } from './noises.js'
import { screens } from './screens.js'
import { stage as build } from './stage.js'
import * as talk from './talk.js'

// The contest in the arena. The match is put aside as it is, clock, score, puck and men, and a small one stands in its place: the player,
// the goalkeeper of the other team and two officials. duel.js decides what happens, here it is shown: cameras, light, sound, words.
const cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => ((t = cl(t, 0, 1)), t * t * (3 - 2 * t)),
  ARENA = 'Nokia Arena',
  KEY = 'tre-penalty', // the longest row of goals
  NS = 'http://www.w3.org/2000/svg',
  WALK = 6.2, // seconds from the gate to the centre of the ice
  // the way there: out between the benches, round to the puck
  WAY = [
    [0.2, 11.4],
    [-0.6, 5.2],
    [-7.5, 0.4],
    [-1, 0]
  ],
  way = (t) => {
    const u = 1 - t,
      f = (i) => u * u * u * WAY[0][i] + 3 * u * u * t * WAY[1][i] + 3 * u * t * t * WAY[2][i] + t * t * t * WAY[3][i],
      g = (i) =>
        3 * u * u * (WAY[1][i] - WAY[0][i]) + 6 * u * t * (WAY[2][i] - WAY[1][i]) + 3 * t * t * (WAY[3][i] - WAY[2][i])
    return [f(0), f(1), g(0), g(1)]
  }

export function make(ctx, fx, speech) {
  const { S, K, ui, act, tr } = ctx
  let A = null, // the arena
    X = null, // what stage.js adds to it
    nz = null, // the sounds close by
    kept = null, // what was there before
    from = null, // the place on the street, when one came from there
    M,
    me,
    goalie,
    refs,
    mine = null, // the bench of the shooter
    fixed = false, // the team was chosen at its bench
    d = null,
    habits,
    log,
    n = 0,
    seat = 12,
    row = 7,
    team = 0,
    best = 0,
    pendingHint = null,
    phase = 'ready', // walk, ready, live, after, replay, party, over
    t = 0,
    now = 0, // seconds of everything
    slow = 1,
    armed = false, // a press from before the whistle is no shot
    aim = [0, 0.45],
    keys = [0, 0], // speed of the sights from the arrow keys
    still = 9, // seconds since the mouse was moved
    moved = false,
    behind = false, // the other camera: over his shoulder
    film = [],
    shown = null,
    cut = true,
    shake = 0,
    kick = 0,
    flash = 0, // light of a goal
    shots = 0, // the flashes of cameras
    dark = 0, // the last shot: only two spotlights
    beat = 0,
    air = 0,
    bangs = 0,
    left = 0,
    netT = -1,
    flyT = -1,
    rites = [],
    carved = 0,
    creaked = false,
    sight,
    dot,
    clock,
    again
  const own = { x: 0, z: 0, a: 0, v: 0 }, // where his eyes are: after the shot they stay with the goal, the body of the duel turns away
    lag = { a: 0, roll: 0, x: 0, dip: 0 },
    eye = new Vector3(),
    look = new Vector3(),
    e0 = new Vector3(),
    l0 = new Vector3(),
    v = new Vector3(),
    w = new Vector3(),
    last4 = () => n >= 4, // the shots that count twice in the nerves
    ok = () => A?.sound2.ok && nz

  // ---- in and out
  async function enter() {
    const { hall } = ctx
    if (hall.in && hall.at.id === ARENA) return hall.h
    const k = hall.P.findIndex((q) => q.id === ARENA),
      at = { p: S.p.clone(), yaw: S.yaw, pitch: S.pitch, cam: S.cam },
      wait = document.createElement('p'),
      said = hall.P[k].said
    wait.className = 'pen-wait'
    wait.textContent = tr('To the arena…', 'Areenalle…')
    hall.P[k].said = 1 // his first visit on foot is the time for the words of the place, not now
    const show = setTimeout(() => ui.black.append(wait), 500)
    hall.busy = 1
    try {
      await hall.through(0, true, k)
    } finally {
      hall.busy = 0
      hall.P[k].said = said
      clearTimeout(show)
      wait.remove()
    }
    if (!hall.in) throw new Error('the arena is closed')
    from = at
    return hall.h
  }
  async function take() {
    kept = {
      match: A.match,
      all: A.all,
      goalBy: A.goalBy,
      goalWho: A.goalWho,
      goalT: A.goalT,
      goalS: A.goalS,
      T: A.T,
      uK: A.u.uK.value,
      ex: A.sound2.ex,
      up: A.sound2.up,
      tq: A.tq && { ...A.tq },
      bench: A.bench.map((m) => ({ ...m }))
    }
    const lp = A.lp
    fixed = !from && lp.z > 0 && lp.z < 18 && Math.abs(lp.x) > 2
    team = fixed ? (lp.x < -2 ? 1 : 0) : Math.random() < 0.5 ? 1 : 0 // from the bench of Ilves one shoots for Ilves
    dress()
    X = build(A)
    me.draw = X.drawStick
    await warm(ctx.renderer, ctx.scene, ctx.camera, A.g, 4000)
  }
  /** the men of this contest, for the team of the shooter */
  function dress() {
    const R = kept.match,
      man = (r, o) => ({ r, vx: 0, vz: 0, v: 0, w: 0, h: 0, x: 0, z: 0, hand: 1, sk: 1, act: '', at: 0, ...o })
    me = man('C', { t: team, no: row, pose: shooter, draw: X?.drawStick })
    goalie = man('G', {
      t: 1 - team,
      no: R.men.find((m) => m.r === 'G' && m.t !== team).no,
      sk: team ? 0.94 : 1.12,
      pose: keeper
    })
    refs = [
      man('', { ref: 1, t: 2, i: 0, x: -0.4, z: -4.3, h: Math.PI / 2, no: 0, sk: 0.98 }),
      man('', { ref: 1, t: 2, i: 1, x: 27.3, z: -5.2, h: -1.1, no: 0 })
    ]
    // only what arena.js and its sound and crowd ask of a match; it has the score and the clock of the real one, and both stand still
    M = {
      men: [me, goalie],
      refs,
      puck: { x: 0, y: 0.013, z: 0, vx: 0, vy: 0, vz: 0, own: null },
      score: R.score,
      shots: R.shots,
      period: R.period,
      clock: R.clock,
      state: 'contest',
      st: 0,
      step() {},
      dir: () => 1
    }
    A.match = M
    A.all = [me, goalie, ...refs, ...A.bench]
    mine = A.bench.filter((m) => m.t === team)
    for (const m of A.bench) Object.assign(m, { sit: 1, bang: false, up: 0, pose: m.t === team ? bench : undefined })
    A.goalBy = A.goalWho = -1
    A.goalT = -99
    A.cs = Math.ceil(M.clock) // or the first picture draws the score over our marks
    d = new Duel() // pictures are drawn while the shaders are on their way
    place(snap())
  }
  function put() {
    if (!kept) return
    const k = kept
    kept = null
    X?.free()
    X = null
    A.match = k.match
    A.all = k.all
    A.bench.forEach((m, i) => {
      delete m.pose
      Object.assign(m, k.bench[i])
    })
    A.goalBy = k.goalBy
    A.goalWho = k.goalWho
    A.goalS = k.goalS
    A.goalT = k.goalT + (A.T - k.T)
    A.u.uK.value = k.uK
    A.sound2.ex = k.ex
    A.sound2.up = k.up
    A.tq = k.tq
    A.led(k.goalBy >= 0 && A.T - A.goalT < 7.5 ? k.goalBy : -1)
    A.board()
  }

  // ---- words: one thing at a time, and nothing at all while he skates
  const row5 = () =>
      n > 4
        ? run()
          ? tr(`${run()} in a row`, `Putki ${run()}`)
          : tr('Extra shot', 'Lisälaukaus')
        : [0, 1, 2, 3, 4].map((i) => (log[i]?.result === 'goal' ? '●' : log[i] ? '✕' : '○')).join(' '),
    run = () => {
      let k = 0
      while (k < log.length && log[log.length - 1 - k].result === 'goal') k++
      return k
    },
    board = (o = {}, bands = true) =>
      screens(A, { r: log.map((q) => q.result), n, seat, row, team, run: run(), best, ...o }, bands),
    mouse = () => (ctx.input.touch ? tr('Drag', 'Vedä') : tr('Mouse', 'Hiiri'))
  /** the one key that is needed now, in the first shots */
  function teach() {
    let l = []
    if (phase === 'ready' && !n) l = [[mouse(), tr('moves the puck and aims', 'kuljettaa kiekkoa ja tähtää')]]
    if (phase === 'live' && d.phase === 'skate') {
      const D = GOAL - d.p.x
      if (!n) l = d.s.v < 3 ? [['W', tr('skate', 'luistele')]] : D < 13 ? [['Space', tr('shoot', 'laukaise')]] : []
      else if (habits[n] === 'far' && n < 4 && D < 14)
        l = [[mouse(), tr('quickly from side to side, and he goes', 'nopeasti laidalta laidalle, niin hän lähtee')]]
      else if (n === 1 && D < 15) l = [['Space', tr('hold it for a harder shot', 'pohjassa pitäen kovempi laukaus')]]
    }
    ui.keys(l)
  }

  // ---- one shot after the other
  function announce(label, caption, spoken = caption) {
    ui.say(label, caption === spoken ? '' : caption.slice(0, -spoken.length).trim())
    pendingHint = null
    speech.say('F5', spoken, { label: tr('Announcer', 'Kuuluttaja') })
  }
  function next(intro = false) {
    if (n > 4 && !habits[n]) habits[n] = more(habits[n - 1])
    d = new Duel({ n, habit: habits[n], last: d?.memory, who: WHO[1 - team] })
    phase = 'ready'
    t = 0
    armed = false
    shown = null
    film = []
    slow = 1
    netT = flyT = -1
    bangs = 0
    for (const m of mine) m.bang = false
    me.act = refs[0].act = refs[1].act = ''
    me.at = me.slide = 0
    me.heel = undefined
    goalie.mood = ''
    // something to do for a goalkeeper who waits, in another order every time
    rites = ['posts', 'drink', 'back', 'hop'].sort(() => Math.random() - 0.5)
    if (last4()) rites = n === 4 ? ['posts', 'back'] : ['hop']
    aim = [0, 0.45]
    Object.assign(own, { x: d.s.x, z: 0, a: 0, v: 0 })
    A.goalBy = -1 // the crowd sits down again
    refs[0].h = Math.PI / 2
    X.calm()
    board()
    const word = n > 4 ? talk.extra(n > 5 ? run() : 0) : n === 4 ? talk.last() : n ? talk.order(n) : ''
    pendingHint = null
    if (!intro) announce(row5(), word || talk.hint(habits[0]))
    if (n === 4 && ok()) nz.clunk()
    again.hidden = true
    place(snap())
    cut = true
  }
  /** what one picture needs of a duel; the same numbers make the replay */
  const snap = (ev) => ({
    s: { ...d.s },
    p: [d.p.x, d.p.y, d.p.z, d.p.blade],
    held: !!d.p.held,
    k: { ...d.k, legs: [...d.k.legs], glove: [...d.k.glove], block: [...d.k.block] },
    fly: d.phase !== 'skate' && !d.result,
    net: d.mesh && { ...d.mesh },
    netT,
    flyT,
    ev
  })
  /** eyes: one looks through those of the shooter */
  function place(f, eyes = !behind) {
    const { s, p, k } = f,
      body = eyes ? own : s
    Object.assign(me, {
      me: s,
      own: eyes,
      x: body.x,
      z: body.z,
      v: body.v,
      vx: Math.cos(body.a) * body.v,
      vz: Math.sin(body.a) * body.v,
      w: -s.w,
      acc: s.acc,
      ph: s.ph,
      push: s.push,
      act: s.joy && !eyes ? 'joy' : s.act,
      at: s.at,
      look: [GOAL, 0]
    })
    me.h = Math.PI / 2 - body.a - 0.3 * ease(s.load)
    M.puck.own = p[3] ? me : null
    M.puck.x = p[0]
    M.puck.y = f.held ? -1 : p[1] // closed in the glove
    M.puck.z = p[2]
    if (f.net && f.netT >= 0 && f.netT < 0.5)
      M.puck.x += 0.26 * f.net.v * Math.exp(-f.netT * 7) * Math.min(1, f.netT * 40) // the mesh gives with it
    Object.assign(goalie, { x: k.x, z: k.z, duel: k, drop: k.drop, look: [p[0], p[2]] })
    const to = Math.atan2(p[0] - k.x, p[2] - k.z) + Math.PI / 2
    goalie.h = -Math.PI / 2 + cl(to - Math.round(to / 6.2832) * 6.2832, -0.25, 0.25)
    refs[1].look = refs[0].look = [p[0], p[2]]
    me.fx = f
  }
  function end() {
    const r = d.result,
      goal = r === 'goal'
    log.push({ result: r, hole: d.hole, iron: d.iron, habit: habits[n], short: d.short })
    left += goal ? d.clock : 0
    phase = 'after'
    t = 0
    ui.say()
    ui.keys()
    clock.hidden = true
    const call = goal
      ? talk.hole(d.hole, d.iron)
      : r === 'save'
        ? talk.saved(d.part)
        : talk.missed(r, r === 'post' && Math.abs(d.p.z) < 0.85)
    speech.say('F5', call, { label: tr('Announcer', 'Kuuluttaja') })
    ui.flash(
      goal ? tr('Goal', 'Maali') : r === 'save' ? tr('Save', 'Torjunta') : tr('Miss', 'Ohi'),
      goal ? 'good' : 'bad',
      1300
    )
    const s2 = A.sound2,
      big = last4()
    goalie.mood = goal ? 'sad' : r === 'save' ? 'joy' : ''
    goalie.moodT = goal ? 0 : -0.35
    if (goal) {
      A.goalT = A.T
      A.goalS = 1
      A.goalBy = A.goalWho = team
      A.led(team)
      s2.horn(big ? 3 : 1.7)
      s2.cheer(big ? 1 : 0.8)
      if (big) setTimeout(() => A && phase !== 'ready' && s2.cheer(0.8), 1100)
      refs[1].act = 'arm'
      flash = 1
      shots = big ? 1 : 0.5
      if (ok()) nz.shutters(big ? 40 : 14, big ? 2.6 : 1.4)
      for (const m of mine) m.bang = true
      slow = big ? 0.3 : 0.6
      shake = Math.max(shake, big ? 0.9 : 0.5)
    } else if (r === 'time') s2.whistle()
    else {
      s2.up = Math.max(s2.up || 0, big ? 0.5 : 0.3)
      if (ok()) nz.groan(r === 'post' || big ? 1 : d.short < 0.1 ? 0.8 : 0.5, s2.cb)
      if (r === 'save') {
        slow = big ? 0.3 : 0.7
        shake = 0.5
      }
    }
    board({}, !goal) // at a goal the bands say MAALI
  }
  /** sounds and snow for what happened in the duel. rate: below 1 in the replay, quieter */
  function happen(ev, rate = 1) {
    const s2 = A.sound2,
      on = ok(),
      s = d.s,
      k = d.k,
      c = Math.cos(s.a),
      q = Math.sin(s.a),
      live = rate === 1
    for (const [e, x] of ev) {
      if (e === 'touch' && on && live) nz.touch(x)
      if (e === 'go' && on) nz.carve(0.9)
      if (e === 'cut') {
        if (on && live) nz.carve(x)
        X.spray(
          12 + 16 * x,
          s.x - c * 0.1,
          0.03,
          s.z - q * 0.1 - Math.sign(s.w) * 0.15,
          c * 1.5,
          1.1,
          q * 1.5 - Math.sign(s.w) * 2.2 * x,
          0.9
        )
      }
      if (e === 'shot') {
        if (on) nz.crack(x * rate)
        X.spray(10 + 16 * x, d.p.x - 0.1, 0.02, d.p.z, 3.5 * x, 0.8, 0, 0.9, 0.8)
        if (live) {
          shake = 0.25 + x * 0.6
          kick = 1
        }
      }
      if (e === 'post') {
        if (on) nz.ping()
        if (live) {
          shake = 0.9
          slow = 0.14
        }
        if (d.p.y > 1.05 && flyT < 0) flyT = 0
      }
      if (e === 'board' && on) s2.board(x, true)
      if (e === 'bite') {
        if (on && live) nz.carve(1.3)
        X.spray(34, k.x - 0.1, 0.04, k.z + x * 0.5, -1.0, 1.3, x * 2.8, 1.1)
      }
      if (e === 'net') {
        netT = 0
        if (on) nz.net(x * rate)
        if (d.shot?.y > 0.72 && flyT < 0) {
          flyT = 0
          if (on && live) nz.bottle()
          X.spray(22, 26.3, 1.45, 0.3, 1.2, 3.2, 0.5, 1.3, 0.7)
        }
      }
      if (e === 'save') {
        if (on && live) x === 'glove' ? nz.glove() : x === 'poke' || x === 'stick' ? s2.stick(0.9) : nz.pad()
        X.spray(16, d.p.x, d.p.y + 0.02, d.p.z, -1.4, 0.8, 0, 1, 0.8)
      }
    }
  }
  /** hard bends throw snow */
  function cuts(dt) {
    carved -= dt
    const s = d.s
    if (d.phase === 'skate' && Math.abs(s.w) > 1.6 && s.v > 3 && carved < 0) {
      carved = 0.34
      d.say('cut', cl(s.v / 8, 0.4, 1))
    }
  }
  function steer(dt) {
    still += dt
    // the arrow keys move the sights, with a little weight; with A and D alone the shot goes where he leans
    const kx = (K.ArrowRight ? 1 : 0) - (K.ArrowLeft ? 1 : 0),
      ky = (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0),
      x = cl((K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0) + (ctx.input.x || 0), -1, 1),
      y = cl((K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) - (ctx.input.y || 0), -1, 1),
      k = Math.min(1, dt * 11)
    if (kx || ky) moved = true
    keys[0] += (kx * 4.6 - keys[0]) * k
    keys[1] += (ky * 2.2 - keys[1]) * k
    aim[0] = cl(aim[0] + keys[0] * dt, -AIM.z, AIM.z)
    aim[1] = cl(aim[1] + keys[1] * dt, AIM.y0, AIM.y1)
    if (!moved && still > 3 && x) aim[0] += (x * 0.7 - aim[0]) * Math.min(1, dt * 5)
    return { x, y }
  }
  /** his eyes go with him while he has the puck, and glide on by themselves after the shot */
  function glide(dt) {
    if (d.phase === 'skate') return Object.assign(own, { x: d.s.x, z: d.s.z, a: d.s.a, v: d.s.v })
    own.v = Math.min(Math.max(0, own.v - dt * 4.5), Math.max(0, (22.3 - own.x) * 2.4))
    own.a += (Math.atan2(-own.z * 0.3, GOAL - own.x) - own.a) * Math.min(1, dt * 3)
    own.x += Math.cos(own.a) * own.v * dt - Math.max(0, own.x - 22.5) * 1.6 * dt // off the goalkeeper again
    own.z += Math.sin(own.a) * own.v * dt
  }
  function advance(h, i) {
    for (let k = h; k > 1e-5; k -= 1 / 120) d.step(Math.min(k, 1 / 120), i)
    glide(h)
    cuts(h)
    if (netT >= 0) netT += h
    if (flyT >= 0) flyT += h
    const ev = d.events.splice(0)
    happen(ev)
    place(snap())
    film.push([h, snap(ev)])
    if (film.length > 300) film.shift()
  }

  return {
    async begin(more) {
      A = await enter()
      best = readJSON(KEY, {}).run || 0
      seat = 1 + ((Math.random() * 24) | 0)
      row = 3 + ((Math.random() * 17) | 0)
      if (!kept) await take()
      else {
        if (!fixed) team = 1 - team // the other goalkeeper
        dress()
      }
      nz = A.sound2.bus ? new Noises(A.sound2.s.x, A.sound2.bus, A.sound2.s.b, fx) : null
      habits = plan()
      log = []
      n = left = dark = flash = shots = shake = kick = 0
      still = 9
      moved = false
      d = null
      const box = document.createElement('div')
      box.className = 'pen'
      const svg = (sight = document.createElementNS(NS, 'svg')),
        ring = () => svg.appendChild(document.createElementNS(NS, 'circle'))
      dot = [ring(), ring()]
      dot[1].setAttribute('r', 1.4)
      clock = document.createElement('div')
      clock.className = 'clock'
      clock.hidden = true
      again = document.createElement('div')
      again.className = 'again'
      again.textContent = tr('Replay', 'Hidastus')
      box.append(svg, clock, again)
      ui.stage.append(box)
      next(!more)
      if (more) return
      // the first time one comes out through the gate
      phase = 'walk'
      cut = true
      board({ intro: 1 })
      announce('', talk.first(seat, row, 1 - team), talk.keeper(1 - team))
    },
    update(dt) {
      t += dt
      const s2 = A.sound2,
        nerve = last4() && (phase === 'ready' || phase === 'live')
      // a hall that holds its breath: the sound of the crowd sinks while one skates
      const hush = nerve ? -0.96 : -0.62
      s2.ex =
        phase === 'live' || nerve
          ? Math.max(hush, (s2.ex || 0) - dt * (nerve ? 1.6 : 1.1))
          : Math.max(s2.ex || 0, -0.25)
      if (nerve) s2.up = Math.max(0, (s2.up || 0) - dt)
      if (phase === 'walk') {
        walk(dt)
        return
      }
      teach()
      if (nerve) nerves(dt)
      if (phase === 'ready') {
        const wait = n === 4 ? 5.4 : n > 4 ? 3.4 : n ? 2.6 : 2.2,
          i = steer(dt)
        d.carry(dt, { ...i, aim })
        d.stride(dt)
        const ev = d.events.splice(0)
        happen(ev)
        glide(dt)
        place(snap())
        const u = (t - 0.35) / ((wait - 0.9) / rites.length)
        rite(u >= 0 && u < rites.length ? [rites[u | 0], u % 1] : null)
        if (!act.hold) armed = true
        if (n && n < 4 && t > 1.1 && !habits['said' + n]) {
          habits['said' + n] = 1
          pendingHint = [row5(), talk.hint(habits[n])]
        }
        if (n === 4 && t > 1.9 && !habits.said4) {
          habits.said4 = 1
          pendingHint = ['', talk.hint('calm')]
        }
        // Let the announcer finish the shot number before giving a hint.
        if (pendingHint && !speech.remaining && t < wait - 0.35) announce(...pendingHint)
        if (n === 4 && t > 3.9) ui.say()
        if ((act.tap && t > 0.6) || t > wait) {
          phase = 'live'
          t = 0
          armed = false
          rite(null)
          refs[0].act = ''
          s2.whistle()
          ui.say()
        } else if (t > wait - 0.7) refs[0].act = 'arm'
        return
      }
      if (phase === 'live') {
        if (!act.hold && !act.up) armed = true
        const D = GOAL - d.p.x,
          // the last moment of a close one: time nearly stands still
          tight = d.phase === 'shot' && d.tight < (n === 4 ? 0.3 : 0.13),
          // and in the last shots it stretches when he comes near and draws back
          long = nerve && d.phase === 'skate' && ((d.s.hold > 0 && D < 10) || D < 6.8)
        if (tight && slow > 0.3 && ok()) nz.tone(0.5, 62, 0.5, { to: 40 })
        slow = tight ? 0.17 : slow + ((long ? 0.48 : 1) - slow) * Math.min(1, dt * (long ? 9 : 4))
        if (d.s.hold > 0.28 && !creaked && ok()) nz.creak(1)
        creaked = d.s.hold > 0.28
        const i = steer(dt * slow)
        advance(dt * slow, { ...i, aim, hold: armed && act.hold, up: armed && act.up })
        act.up = false
        clock.hidden = d.phase !== 'skate' || d.clock > 3
        if (!clock.hidden) clock.textContent = d.clock.toFixed(1)
        if (d.result) end()
        return
      }
      if (phase === 'after') {
        slow = Math.min(1, slow + dt * 1.6)
        advance(dt * slow, { x: 0, y: 0, aim })
        beatBoards(dt)
        if (!act.hold) armed = true
        const r = d.result,
          stay = r === 'goal' ? (last4() ? 2.4 : 1.6) : last4() ? 2.3 : 1.6
        if (t > stay || (armed && act.tap && t > 0.4)) {
          // only what is worth a second look
          if (r === 'goal' || r === 'post' || (r === 'save' && d.part !== 'poke') || d.short < 0.15) replay()
          else onward()
        }
        return
      }
      if (phase === 'replay') {
        // from a little before the shot, slower than it was
        const near = shown.t > shown.hit - 0.28 && shown.t < shown.hit + (last4() ? 0.45 : 0.14),
          h = dt * (near ? 0.26 : 0.75)
        shown.t += h
        while (shown.i < film.length - 1 && shown.at + film[shown.i][0] < shown.t) {
          shown.at += film[shown.i++][0]
          const f = film[shown.i][1]
          if (f.ev.length) happen(f.ev, 0.4)
        }
        place(film[shown.i][1], false)
        beatBoards(dt)
        if (!act.hold) armed = true
        if (shown.i >= film.length - 1 || t > (last4() ? 4.6 : 3.2) || (armed && act.tap)) onward()
        return
      }
      if (phase === 'party') {
        beatBoards(dt)
        if (t > 2.1 || (act.tap && t > 0.5)) finish()
      }
    },
    look(x, y) {
      if (Math.abs(x) + Math.abs(y) > 0.5) {
        still = 0
        moved = true
      }
      aim[0] = cl(aim[0] + x * 0.0046, -AIM.z, AIM.z)
      aim[1] = cl(aim[1] - y * 0.0038, AIM.y0, AIM.y1)
    },
    key(c) {
      if (c !== 'KeyV') return c.startsWith('Arrow')
      behind = !behind
      cut = true
      return true
    },
    camera(C, dt) {
      if (!A || !d || !X) return false
      if (S.moments.state === 'pause') dt = 0
      now += dt
      let fov = view(dt)
      shake = Math.max(0, shake - dt * 3)
      kick = Math.max(0, kick - dt * 5)
      const g = A.g.matrixWorld,
        j = shake * shake * 0.03
      v.copy(eye).applyMatrix4(g)
      v.y += Math.sin(now * 71) * j
      w.copy(look).applyMatrix4(g)
      w.x += Math.sin(now * 57) * j * 3
      C.position.copy(v)
      C.up.set(0, 1, 0)
      C.lookAt(w)
      if (lag.roll) C.rotateZ(lag.roll)
      if (Math.abs(C.fov - fov) > 0.02) {
        C.fov = fov
        C.updateProjectionMatrix()
      }
      C.updateMatrixWorld(true)
      effects(C, dt)
      sights(C)
      return true
    },
    end(why) {
      sight = null
      if (!A) return
      if (why === 'again') {
        A.goalBy = -1
        return
      }
      put()
      const { hall } = ctx
      if (from && why !== 'travel' && hall.in) {
        // back to the ring on the street
        hall.h.leave()
        hall.in = false
        ctx.tp(from.p.x, from.p.z, from.yaw)
        S.p.copy(from.p)
        Object.assign(S, { yaw: from.yaw, pitch: from.pitch, cam: from.cam, speed: 0 })
      }
      from = A = d = M = me = goalie = refs = shown = mine = nz = null
      film = []
    },
    // for the test that plays it
    get now() {
      return {
        phase,
        n,
        habit: habits?.[n],
        duel: d,
        log,
        results: log?.map((q) => q.result),
        aim,
        shown,
        slow,
        dark,
        team,
        Noises,
        jump
      }
    }
  }

  // for a test: on to shot k with these results behind one
  function jump(k, l, h) {
    log = l
    if (h) habits[k] = h
    n = k
    next()
  }
  function walk(dt) {
    const u = cl(t / WALK, 0, 1),
      k = u < 0.5 ? 0.06 * u + 1.88 * u * u : 1 - (1 - u) * (0.06 + 1.88 * (1 - u) * (1 - 0)), // soft at both ends
      [x, z, gx, gz] = way(cl(k, 0, 1)),
      speed = dt ? Math.hypot(x - own.x, z - own.z) / dt : 0
    d.s.acc = (speed - own.v) / (dt || 1)
    Object.assign(own, { x, z, a: Math.atan2(gz, gx), v: Math.min(7, speed) })
    d.s.v = own.v
    d.stride(dt)
    d.s.v = 0
    d.s.rel = -1
    const f = snap()
    f.p = [-1 + REACH, 0.013, 0, false]
    Object.assign(f.s, { x, z, a: own.a, v: own.v })
    place(f, true)
    me.own = false
    if (ok() && own.v > 1.5 && (carved -= dt) < 0) {
      carved = 0.52
      nz.carve(0.35)
    }
    if (t > WALK || (act.tap && t > 0.5)) {
      next()
      cut = false
    }
  }
  /** the heart and the breath in a silent hall */
  function nerves(dt) {
    const D = phase === 'live' ? GOAL - d.p.x : 30
    if (!ok() || d.phase !== 'skate') return
    if ((beat -= dt) < 0) {
      beat = mix(0.48, 0.86, cl((D - 6) / 22, 0, 1))
      nz.heart(mix(1, 0.6, cl((D - 6) / 22, 0, 1)))
      kick = Math.max(kick, 0.06)
    }
    if ((air -= dt) < 0) {
      lag.out = !lag.out
      air = lag.out ? 0.85 : 0.7
      nz.breath(phase === 'live' ? 1 : 0.7, lag.out)
    }
  }
  function beatBoards(dt) {
    if (!mine[0]?.bang) return
    if ((bangs -= dt) < 0) {
      bangs = 0.42
      if (ok()) nz.bang(0.55)
    }
  }
  function rite(r) {
    if (r && r[0] === 'posts' && goalie.rite) {
      const a = Math.floor(goalie.rite[1] * 8),
        b = Math.floor(r[1] * 8)
      if (a !== b && (b === 2 || b === 6) && ok()) nz.tone(0.05, 1168, 0.3)
    }
    goalie.rite = r
  }

  // ---- where one looks from: { eye, look } in metres of the arena, and how wide
  function view(dt) {
    const p = M.puck,
      k9 = (r) => (cut ? 1 : Math.min(1, dt * r))
    let fov = 50
    lag.roll *= Math.max(0, 1 - dt * 9)
    if (phase === 'over' || phase === 'party') return party(dt)
    if (phase === 'replay') {
      const won = d.result === 'goal',
        u = ease(t / 3.4)
      if (won) {
        // through the net, past the goalkeeper to the one who shot; the last one from lower and nearer
        const s = p.z > 0 ? 1 : -1
        if (last4()) {
          eye.set(mix(28.9, 28.1, u), mix(1.0, 1.35, u), s * mix(-1.5, -1.15, u))
          look.set(mix(p.x, 24, 0.5), mix(0.9, 1.0, u), d.p.z * 0.35)
          fov = 56
        } else {
          eye.set(mix(28.5, 28.0, u), 2.0, s * 1.5)
          look.set(mix(p.x, 22.5, 0.7), 0.55, p.z * 0.3)
          fov = 62
        }
      } else {
        const side = goalie.z > 0 || (d.result === 'wide' && p.z > 0) ? -1 : 1
        shown.side ||= side
        eye.set(mix(21.6, 22.3, u), 0.75, shown.side * mix(4.2, 3.6, u))
        look.set(mix(25, cl(p.x, 17, 27), 0.4), 0.7, cl(p.z, -1.5, 1.5) * 0.4)
        fov = 46
      }
      cut = true
      return fov
    }
    const s = behind ? me : own,
      f = me.fx.s,
      c = Math.cos(s.a ?? own.a),
      q = Math.sin(s.a ?? own.a),
      toGoal = Math.atan2(-s.z, GOAL - s.x)
    if (phase === 'walk') {
      // low in the gate behind him: his back, the cube with his seat on it, the whole hall
      const u = ease((t - 3) / 2.4),
        C = Math.cos(own.a),
        Q = Math.sin(own.a)
      eye.set(0.75, 0.5, 13.5 - t * 0.12)
      look.set(0.15, 5.0, 6)
      e0.set(own.x - C * 2.55 + Q * 1.05, 2, own.z - Q * 2.55 - C * 1.05)
      l0.set(own.x + C * 6, 0.62, own.z + Q * 6)
      eye.lerp(e0, u)
      look.lerp(l0, u)
      lag.a = own.a
      return mix(66, 52, u)
    }
    if (behind) {
      // over the left shoulder, the side of his stick: he stands on the right, puck and goalkeeper are free
      if (d.phase === 'skate' || cut) {
        const a = toGoal,
          C = Math.cos(a),
          Q = Math.sin(a),
          near = ease((s.x - 13) / 7), // nearer at the end
          D = mix(2.55, 2.25, near),
          o = mix(1.05, 1.35, near)
        e0.set(s.x - C * D + Q * o, mix(2.0, 2.1, near) - ease(f.load) * 0.18, s.z - Q * D - C * o)
        l0.set(s.x + C * 6, mix(0.62, 0.5, near), s.z + Q * 6 - 0.15 * C)
      } else {
        // he turns away, it stays and watches
        e0.x += 0.5 * dt
        l0.lerp(w.set(GOAL, 0.7, cl(p.z, -1.4, 1.4) * 0.5), Math.min(1, dt * 3))
      }
      eye.lerp(e0, k9(14))
      look.lerp(l0, k9(14))
      cut = false
      lag.roll += (cl(-f.w * 0.014 * ease(f.v / 4), -0.04, 0.04) - lag.roll) * k9(9)
      return 52 - (1 - slow) * 6 + ease((f.v - 3) / 6) * 4
    }
    // his own eyes: wide and low enough for the puck on the blade, the goalkeeper above it. The head follows, leans and takes the knocks
    lag.a += (mix(own.a, toGoal, 0.65) - lag.a) * k9(10)
    lag.x += ((f.off || 0) * 0.1 - lag.x) * k9(8)
    lag.dip += (ease(f.load) * 0.11 - lag.dip) * k9(16)
    const a = lag.a,
      C = Math.cos(a),
      Q = Math.sin(a),
      bob = own.v > 0.5 ? Math.sin(f.ph * 12.566) * 0.014 * f.push : 0,
      side = own.v > 0.5 ? Math.sin(f.ph * 6.283) * 0.035 * f.push : 0,
      fast = ease((own.v - 2) / 6)
    eye.set(
      own.x - C * 0.3 - Q * (lag.x + side),
      1.68 - lag.dip + bob - 0.05 * fast,
      own.z - Q * 0.3 + C * (lag.x + side)
    )
    let pitch = 0.43 + kick * 0.03 + lag.dip * 0.7,
      yaw = a + lag.x * 0.25
    fov = 70 + fast * 3
    if (d.phase !== 'skate') {
      // after the puck, and up to the hall
      const u = phase === 'after' ? ease(t / 0.9) : 0
      pitch = mix(pitch, 0.13, u)
      yaw += Math.atan2(cl(p.z, -1.4, 1.4) - own.z, GOAL - own.x + 1) * 0.35 - a * 0.35
      fov = mix(fov, 54, u)
    } else if (phase === 'ready') {
      const u = ease((t - 0.2) / 1.1)
      pitch = mix(0.2, pitch, n ? u : 1)
      fov = mix(56, fov, n ? u : 1)
    }
    fov -= (1 - slow) * 7
    lag.roll +=
      (cl(-f.w * 0.02 * ease(own.v / 4) - lag.x * 0.22, -0.07, 0.07) * (d.phase === 'skate' ? 1 : 0) - lag.roll) * k9(9)
    look.set(eye.x + Math.cos(yaw) * Math.cos(pitch), eye.y - Math.sin(pitch), eye.z + Math.sin(yaw) * Math.cos(pitch))
    cut = false
    return fov
  }
  /** the picture beside the stars: on his knees before his own bench, or the goalkeeper who has had a good evening */
  function party(dt) {
    shown.p += dt
    const u = shown.p,
      bx = team ? 7.9 : -7.9
    lag.roll = 0
    if (shown.won) {
      const go = 1 - Math.exp(-u * 1.5),
        x = bx + 6.5 - go * 6.5
      Object.assign(me, {
        x,
        z: 10.7,
        h: -Math.PI / 2 - 0.3,
        own: false,
        act: 'joy',
        slide: 1,
        v: 0,
        vx: 0,
        vz: 0,
        push: 0,
        look: null
      })
      if (dt && go < 0.93) {
        X.spray(4, x - 0.1, 0.03, 10.7, -2.5 * (1 - go), 0.9, 0, 0.9)
        X.spray(2, x + 0.3, 0.03, 10.4, 1.5 * (1 - go), 0.7, -1, 0.9)
      }
      eye.set(x - 1.6 + go * 0.5, 0.62 + 0.1 * go, 6.9 + 0.25 * go)
      look.set(x - 1.5 * ease(u - 1.0) * Math.min(1, ctx.camera.aspect / 1.6), 1.05, 11)
      return 46
    }
    eye.set(20.2, 1.15, 2.3)
    look.set(24.2, 0.95, 0.35 - 2.3 * ease(u - 1.0) * Math.min(1, ctx.camera.aspect / 1.6)) // he makes room for the card
    return 48
  }
  /** light, snow, net, bottle: for the picture that is shown now */
  function effects(C, dt) {
    const f = me.fx,
      want = last4() && (phase === 'ready' || phase === 'live') ? 1 : 0
    dark = want ? Math.min(1, dark + dt * 1.4) : Math.max(0, dark - dt * (d.result === 'goal' ? 9 : 0.9))
    flash = Math.max(0, flash - dt * 1.9)
    shots = Math.max(0, shots - dt * 0.36)
    goalie.moodT = (goalie.moodT || 0) + dt
    const e = ease(dark)
    A.u.uK.value = kept.uK * (1 - 0.86 * e) * (1 + 0.55 * flash * flash)
    X.lights(
      e,
      { x: own.x, z: own.z, a: own.a },
      goalie,
      now,
      Math.max(shots, e * (d.s.hold > 0 || d.phase === 'shot' ? 0.35 : 0.06))
    )
    X.ripple(f.net, f.netT)
    X.water(goalie.hand, f.flyT)
    v.copy(C.position).applyMatrix4(A.im)
    X.trail(M.puck, f.fly && dt > 0, v)
    X.tick(dt, (innerHeight * Math.min(2, ctx.renderer.getPixelRatio())) / (2 * Math.tan((C.fov * Math.PI) / 360)))
  }
  function onward() {
    n++
    again.hidden = true
    if (goesOn(log)) next()
    else done()
  }
  function replay() {
    // the moment that matters, and one second before it
    let all = 0,
      hit = 0
    for (const [h, f] of film) {
      all += h
      if (!hit && !f.p[3] && (d.result !== 'goal' ? f.p[0] > f.k.x - 0.6 : f.p[0] > GOAL)) hit = all
    }
    hit ||= all - 1
    const begin = Math.max(0, hit - 0.95)
    shown = { i: 0, at: 0, t: 0, hit, side: 0 }
    while (shown.i < film.length - 1 && shown.at + film[shown.i][0] < begin) shown.at += film[shown.i++][0]
    shown.t = shown.at
    phase = 'replay'
    t = 0
    armed = false
    slow = 1
    flash = shake = 0
    dark = 0
    X.calm()
    again.hidden = false
  }
  function done() {
    const r = judge(log)
    n-- // the lights and screens stay with the last shot
    phase = 'party'
    t = 0
    slow = 1
    again.hidden = true
    shown = { p: 0, won: r.stars > 1, r }
    M.puck.own = null
    M.puck.y = -1
    for (const m of mine) m.bang = shown.won
    X.calm()
    if (shown.won) {
      A.goalT = A.T
      A.goalBy = A.goalWho = team
      A.led(team)
      A.sound2.cheer(0.9)
      shots = 1
      if (ok()) {
        nz.shutters(30, 2.5)
        nz.carve(1.3)
      }
    } else {
      // he has the ice for himself
      Object.assign(me, { x: 12, z: -6, h: -1.9, own: false, act: '', v: 0, push: 0, look: null, slide: 0 })
      Object.assign(d.k, { drop: 0, legs: [0.4, 0.4], lean: 0, glove: [0.4, 0.6], block: [-0.4, 0.5] })
      Object.assign(goalie, {
        x: 24.3,
        z: 0.3,
        h: -Math.PI / 2 - 0.35,
        mood: 'joy',
        moodT: 0,
        drop: 0,
        look: null,
        rite: null
      })
    }
    cut = true
  }
  function finish() {
    phase = 'over'
    const { r } = shown,
      fresh = r.run > best && r.run > 1,
      lines = r.lines.map(([k, ...a]) => talk.line[k](...a))
    best = Math.max(best, r.run)
    write(KEY, JSON.stringify({ run: best }))
    if (r.run > 1) lines.splice(1, 0, talk.line.run(r.run, best, fresh))
    ctx.finish({ stars: r.stars, score: r.goals * 100 + Math.round(Math.min(99, left)), lines })
  }
  // a thin ring in the goal: where the puck goes, as wide as it may stray
  function sights(C) {
    if (!sight) return
    const on = (phase === 'live' && d.phase === 'skate') || (phase === 'ready' && t > 0.8)
    sight.style.display = on && ui.box.hidden ? '' : 'none'
    if (!on) return
    const h = d.s.hold,
      tremble = h > 1.05 ? Math.sin(now * 43) * 0.02 : 0,
      to = (y, z) => v.set(GOAL, y, z).applyMatrix4(A.g.matrixWorld).project(C),
      x = (to(aim[1], aim[0] + tremble).x * 0.5 + 0.5) * innerWidth,
      y = (0.5 - v.y * 0.5) * innerHeight,
      r = Math.max(6, Math.abs((to(aim[1] + d.scatter, aim[0]).y - to(aim[1], aim[0]).y) * 0.5 * innerHeight))
    sight.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
    dot[0].setAttribute('r', r.toFixed(1))
    dot[0].setAttribute('stroke-width', 2)
    sight.classList.toggle('hot', h > 1.05)
  }
}
