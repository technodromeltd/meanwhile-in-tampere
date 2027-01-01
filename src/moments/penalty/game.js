import { Vector3 } from 'three'
import './penalty.css'
import { AIM, Duel, FULL, GOAL, judge, plan } from './duel.js'
import { keeper } from './pose.js'
import { screens } from './screens.js'

// The contest in the arena. The match is put aside as it is, clock, score, puck and men, and a small one stands in its place: the player,
// the goalkeeper of the other team and two officials. duel.js decides what happens, here it is shown: cameras, sound, screens, words.
const cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => ((t = cl(t, 0, 1)), t * t * (3 - 2 * t)),
  ARENA = 'Nokia Arena',
  NS = 'http://www.w3.org/2000/svg',
  NUMBERS = [27, 12, 48, 9, 73, 20, 55]

export function make(ctx) {
  const { S, ui, act, tr, sound } = ctx
  let A = null, // the arena
    kept = null, // what was there before
    from = null, // the place on the street, when one came from there
    M,
    me,
    goalie,
    refs,
    d = null,
    habits,
    results,
    marks,
    n = 0,
    no = 27,
    row = 12,
    team = 0,
    phase = 'ready',
    t = 0,
    slow = 1,
    armed = false, // a press from before the whistle is no shot
    aim = [0, 0.45],
    low = false, // the other camera: close behind him, the puck and the stick in front
    film = [],
    log = [],
    shown = null,
    cut = '',
    shake = 0,
    flash = 0,
    left = 0,
    stage,
    sight,
    dot,
    pow,
    again
  const eye = new Vector3(),
    look = new Vector3(),
    e0 = new Vector3(),
    l0 = new Vector3(),
    v = new Vector3(),
    w = new Vector3()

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
  function take() {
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
      tq: A.tq && { ...A.tq }
    }
    const R = A.match,
      lp = A.lp
    team = lp.z > 0 && lp.z < 18 && lp.x < -2 ? 1 : 0 // from the bench of Ilves one shoots for Ilves
    const man = (r, o) => ({ r, vx: 0, vz: 0, v: 0, w: 0, h: 0, x: 0, z: 0, hand: 1, sk: 1, act: '', at: 0, ...o })
    me = man('C', { t: team, no })
    goalie = man('G', { t: 1 - team, no: R.men.find((m) => m.r === 'G' && m.t !== team).no, pose: keeper })
    refs = [
      man('', { ref: 1, t: 2, i: 0, x: -1.6, z: -2.6, h: Math.PI / 2, no: 0, sk: 0.98 }),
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
    A.goalBy = A.goalWho = -1
    A.goalT = -99
    A.cs = Math.ceil(M.clock) // or the first picture draws the score over our marks
  }
  function put() {
    if (!kept) return
    const k = kept
    kept = null
    A.match = k.match
    A.all = k.all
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

  // ---- words
  const say = () => {
      const row = [0, 1, 2, 3, 4].map((i) => (results[i] === 'goal' ? '●' : results[i] ? '✕' : '○')).join(' '),
        s = phase === 'live' ? (Math.ceil(d.clock * 10) / 10).toFixed(1) + ' s' : ''
      ui.say(`${row}   ${s}`.trim(), said)
    },
    HINT = {
      deep: ['He stays in his net. The corners are open.', 'Hän jää maaliviivalle. Kulmat ovat auki.'],
      far: [
        'He comes far out. Fool him, or go between the legs.',
        'Hän tulee kauas vastaan. Harhauta tai laukaise jaloista läpi.'
      ],
      low: ['He goes down early. Shoot high.', 'Hän menee aikaisin alas. Laukaise ylös.'],
      left: ['He leaves room on the left.', 'Hän jättää tilaa vasemmalle.'],
      right: ['He leaves room on the right.', 'Hän jättää tilaa oikealle.'],
      calm: ['He waits. One fake is not enough.', 'Hän malttaa odottaa. Yksi harhautus ei riitä.']
    },
    HOLE = {
      glove: ['Over the glove', 'Räpylän yli'],
      blocker: ['Over the blocker', 'Kilven yli'],
      left: ['Low in the left corner', 'Vasempaan alakulmaan'],
      right: ['Low in the right corner', 'Oikeaan alakulmaan'],
      five: ['Between the legs', 'Jalkojen välistä'],
      deke: ['He went the wrong way', 'Maalivahti meni harhautukseen']
    },
    SAVED = {
      glove: ['Into the glove', 'Räpylään'],
      blocker: ['Off the blocker', 'Kilpeen'],
      poke: ['He got the puck off your blade', 'Maalivahti tökkäsi kiekon pois'],
      stick: ['Off the stick', 'Mailaan'],
      left: ['A pad was there', 'Patja ehti väliin'],
      right: ['A pad was there', 'Patja ehti väliin'],
      body: ['Straight at him', 'Suoraan päin'],
      mask: ['Off the mask', 'Maskiin']
    }
  let said = ''
  function announce() {
    said = [
      tr(`Number ${no}, from row ${row}.`, `Numero ${no}, riviltä ${row}.`),
      tr('The second shot.', 'Toinen laukaus.'),
      tr('Third shot. The goalkeeper is warm now.', 'Kolmas laukaus. Maalivahti on nyt lämmin.'),
      tr('The fourth.', 'Neljäs.'),
      tr('The last one.', 'Viimeinen.')
    ][n]
  }

  // ---- one shot after the other
  function next() {
    d = new Duel({ n, habit: habits[n], last: d?.memory })
    phase = 'ready'
    t = 0
    armed = false
    shown = null
    film = []
    slow = 1
    me.act = refs[0].act = refs[1].act = ''
    me.at = 0
    aim = [0, 0.45]
    A.goalBy = -1 // the crowd sits down again
    refs[0].h = Math.PI / 2
    screens(A, marks, n, no, team)
    announce()
    say()
    ui.keys()
    ui.keys(
      n < 2
        ? [
            ['W', tr('go', 'vauhtia')],
            ['A D', tr('steer', 'ohjaa')],
            [tr('Mouse', 'Hiiri'), tr('aim', 'tähtää')],
            ['Space', tr('shoot', 'laukaise')]
          ]
        : []
    )
    again.hidden = true
    place(snap(), 0.016)
    cut = 'start'
  }
  /** what one picture needs of a duel; the same numbers make the replay */
  const snap = () => ({
    s: { ...d.s },
    p: [d.p.x, d.p.y, d.p.z, d.p.blade],
    k: { ...d.k, legs: [...d.k.legs], glove: [...d.k.glove], block: [...d.k.block] }
  })
  function place(f, dt) {
    const { s, p, k } = f
    Object.assign(me, {
      x: s.x,
      z: s.z,
      v: s.v,
      vx: Math.cos(s.a) * s.v,
      vz: Math.sin(s.a) * s.v,
      w: -s.w,
      acc: s.acc,
      ph: s.ph,
      push: s.push,
      act: s.joy ? 'joy' : s.act,
      at: s.at,
      look: [GOAL, 0]
    })
    me.turn = mix(me.turn || 0, s.act ? 0.3 : 0, Math.min(1, dt * 12))
    me.h = Math.PI / 2 - s.a - me.turn * me.hand
    M.puck.own = p[3] ? me : null
    M.puck.x = p[0]
    M.puck.y = p[1]
    M.puck.z = p[2]
    Object.assign(goalie, { x: k.x, z: k.z, duel: k, drop: k.drop, look: [p[0], p[2]] })
    const to = Math.atan2(p[0] - k.x, p[2] - k.z) + Math.PI / 2
    goalie.h = -Math.PI / 2 + cl(to - Math.round(to / 6.2832) * 6.2832, -0.25, 0.25)
    refs[1].look = refs[0].look = [p[0], p[2]]
  }
  function end() {
    const r = d.result,
      goal = r === 'goal'
    marks.push(r)
    results.push(r)
    log.push({ result: r, hole: d.hole, iron: d.iron })
    left += goal ? d.clock : 0
    phase = 'after'
    t = 0
    said = goal
      ? (d.iron ? tr('Off the pipe and in. ', 'Tolpan kautta sisään. ') : '') + tr(...HOLE[d.hole]) + '.'
      : r === 'save'
        ? tr(...SAVED[d.part]) + '.'
        : r === 'time'
          ? tr('Seven seconds were up.', 'Seitsemän sekuntia täyttyi.')
          : r === 'post'
            ? tr('So close. You can still hear it.', 'Niin lähellä. Sen kuulee vieläkin.')
            : tr('Past the net.', 'Maalin ohi.')
    say()
    ui.help.classList.remove('on')
    const word = {
      goal: ['Goal', 'Maali'],
      save: ['Saved', 'Torjunta'],
      post: Math.abs(d.p.z) > 0.85 ? ['Off the post', 'Tolppa'] : ['Off the bar', 'Ylärima'],
      wide: ['Wide', 'Ohi'],
      time: ['Time', 'Aika']
    }[r]
    ui.flash(tr(...word), goal ? 'good' : 'bad', 1100)
    const s2 = A.sound2
    if (goal) {
      A.goalT = A.T
      A.goalS = 1
      A.goalBy = A.goalWho = team
      A.led(team)
      s2.horn(1.7)
      s2.cheer(0.9)
      refs[1].act = 'arm'
      flash = 1
    } else if (r === 'time') s2.whistle()
    else {
      s2.ooh(r === 'post' || d.close < 0.02 ? 0.9 : 0.55)
      if (r === 'save') s2.check(0.5)
    }
    screens(A, marks, n, no, team, !goal) // at a goal the bands say MAALI
  }
  function sounds() {
    const s2 = A.sound2
    for (const [e, x] of d.events.splice(0)) {
      if (e === 'go') s2.stick(0.3)
      if (e === 'shot') {
        s2.stick(0.55 + x * 0.6)
        shake = x
      }
      if (e === 'post') {
        s2.post(1.5)
        s2.post(0.8)
        shake = 0.6
      }
      if (e === 'board') s2.board(x, true)
      if (e === 'bite' && s2.ok) s2.burst(0.5, 3200, 0.5, 0.35) // the pads and edges of a man who throws himself aside
    }
  }

  return {
    async begin() {
      A = await enter()
      if (!kept) {
        no = NUMBERS[(Math.random() * NUMBERS.length) | 0]
        row = 3 + ((Math.random() * 17) | 0)
        take()
      }
      habits = plan()
      results = []
      marks = []
      log = []
      n = left = 0
      d = null
      low = false
      stage = document.createElement('div')
      stage.className = 'pen'
      const svg = (sight = document.createElementNS(NS, 'svg')),
        ring = () => svg.appendChild(document.createElementNS(NS, 'circle'))
      dot = [ring(), ring()]
      pow = ring()
      dot[1].setAttribute('r', 1.4)
      pow.setAttribute('class', 'pow')
      again = document.createElement('div')
      again.className = 'again'
      again.textContent = tr('Replay', 'Hidastus')
      again.hidden = true
      stage.append(svg, again)
      ui.stage.append(stage)
      next()
    },
    update(dt) {
      t += dt
      const s2 = A.sound2
      // a hall that holds its breath: the sound of the crowd sinks while one skates
      s2.ex = phase === 'live' ? Math.max(-0.62, (s2.ex || 0) - dt * 1.1) : Math.max(s2.ex || 0, -0.25)
      flash = Math.max(0, flash - dt * 2.2)
      A.u.uK.value = kept.uK * (1 + 0.55 * flash * flash)
      shake = Math.max(0, shake - dt * 3)
      if (phase === 'ready') {
        const wait = n ? 2.3 : 4.4
        d.stride(dt)
        place(snap(), dt)
        if (!act.hold) armed = true
        if ((act.tap && t > 0.6) || t > wait) {
          phase = 'live'
          t = 0
          armed = false
          refs[0].act = ''
          s2.whistle()
          said = tr(...HINT[habits[n]])
        } else if (t > wait - 0.7) refs[0].act = 'arm'
        if (phase === 'ready' && t > (n ? 1 : 2.4)) said = tr(...HINT[habits[n]])
        say()
        return
      }
      if (phase === 'live') {
        if (!act.hold && !act.up) armed = true
        // the last moment of a close one: time nearly stands still
        const tight = d.phase === 'shot' && d.tight < (n === 4 ? 0.3 : 0.13)
        if (tight && slow === 1) sound.x && sound.thump(0.3, 58, 0.3)
        slow = tight ? 0.17 : Math.min(1, slow + dt * 3)
        const h = dt * slow
        for (let k = h; k > 1e-5; k -= 1 / 120)
          d.step(Math.min(k, 1 / 120), { x: act.x, y: act.y, aim, hold: armed && act.hold, up: armed && act.up })
        act.up = false
        place(snap(), dt)
        film.push([h, snap()])
        if (film.length > 260) film.shift()
        sounds()
        say()
        if (d.result) end()
        return
      }
      if (phase === 'after') {
        const k = Math.min(1, slow + dt * 2.5) * dt
        slow = Math.min(1, slow + dt * 2.5)
        for (let h = k; h > 1e-5; h -= 1 / 120) d.step(Math.min(h, 1 / 120), { x: 0, y: 0, aim })
        sounds()
        place(snap(), dt)
        film.push([k, snap()])
        if (!act.hold) armed = true
        if (t > 1.5 || (armed && act.tap && t > 0.4)) replay()
        return
      }
      if (phase === 'replay') {
        // from a little before the shot, slower than it was
        shown.t += dt * (shown.t > shown.hit - 0.28 && shown.t < shown.hit + 0.12 ? 0.3 : 0.75)
        while (shown.i < film.length - 1 && shown.at + film[shown.i][0] < shown.t) shown.at += film[shown.i++][0]
        place(film[shown.i][1], dt)
        if (!act.hold) armed = true
        if (shown.i >= film.length - 1 || t > 3.2 || (armed && act.tap)) {
          if (++n < 5) next()
          else done()
        }
      }
    },
    look(x, y) {
      aim[0] = cl(aim[0] + x * 0.0046, -AIM.z, AIM.z)
      aim[1] = cl(aim[1] - y * 0.0038, AIM.y0, AIM.y1)
    },
    key(c) {
      if (c !== 'KeyV') return false
      low = !low
      return true
    },
    camera(C, dt) {
      if (!A || !d) return false
      const s = me,
        p = M.puck
      let fov = 50
      if (phase === 'over') {
        // the shooter before the full stands, beside the card with the stars
        eye.set(13.2, 1.25, 1.9)
        look.set(8, 1.75, 0.35)
        fov = 46
        cut = 'start'
      } else if (phase === 'replay') {
        const won = results[results.length - 1] === 'goal'
        if (won) {
          // through the net, past the goalkeeper to the one who shot
          eye.set(28.1, 2.0, (p.z > 0 ? 1 : -1) * 1.5)
          look.set(mix(p.x, 22.5, 0.7), 0.55, p.z * 0.3)
          fov = 62
        } else {
          const side = goalie.z > 0 || (results.at(-1) === 'wide' && p.z > 0) ? -1 : 1
          shown.side ||= side
          eye.set(22, 1.3, shown.side * 5)
          look.set(mix(25, cl(p.x, 17, 27), 0.4), 0.7, cl(p.z, -1.5, 1.5) * 0.4)
          fov = 46
        }
        cut = 'start'
      } else {
        const a = Math.atan2(-s.z, GOAL - s.x + 2), // from him to the goal
          c = Math.cos(a),
          q = Math.sin(a),
          live = d.phase === 'skate',
          near = ease((s.x - 15) / 6), // beside him at the end, or he hides the goalkeeper
          D = low ? 1.9 : mix(4.1, 3.7, near),
          H = low ? 1.95 : mix(2.2, 2.5, near),
          off = low ? 0.6 : mix(1.05, 2.05, near)
        if (live || cut === 'start') {
          e0.set(s.x - c * D - q * off, H, s.z - q * D + c * off)
          const far = cl((GOAL - s.x) / 26, 0, 1)
          low ? l0.set(s.x + c * 6, 0.3, s.z + q * 6 + 0.3) : l0.set(GOAL, mix(0.75, 0.25, far), mix(-0.35, -0.5, far))
        } else {
          // after the shot it stays behind and watches the puck
          e0.x += Math.cos(a) * 0.5 * dt
          l0.lerp(w.set(GOAL, 0.7, cl(p.z, -1.4, 1.4) * 0.5), Math.min(1, dt * 3))
        }
        const k = cut === 'start' || low ? 1 : Math.min(1, dt * 9)
        eye.lerp(e0, k)
        look.lerp(l0, k)
        cut = ''
        fov = low ? 66 : mix(36, 41, ease((s.x - 6) / 14))
        if (slow < 1) fov -= (1 - slow) * 6
        if (phase === 'ready' && !n && t < 3) {
          // from high above the seats down to the one who was picked
          const u = ease(t / 3)
          eye.lerp(v.set(-9, 11.5, 17), 1 - u)
          look.lerp(w.set(4, 1, 0), (1 - u) * 0.9)
          fov = mix(40, fov, u)
          cut = 'start'
        }
      }
      const g = A.g.matrixWorld,
        j = shake * shake * 0.03
      v.copy(eye).applyMatrix4(g)
      v.y += Math.sin(t * 71) * j
      w.copy(look).applyMatrix4(g)
      w.x += Math.sin(t * 57) * j * 3
      C.position.copy(v)
      C.up.set(0, 1, 0)
      C.lookAt(w)
      if (Math.abs(C.fov - fov) > 0.02) {
        C.fov = fov
        C.updateProjectionMatrix()
      }
      C.updateMatrixWorld(true)
      sights(C)
      return true
    },
    end(why) {
      if (sight) sight = null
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
      from = A = d = M = me = goalie = refs = shown = null
      film = []
    },
    // for the test that plays it
    get now() {
      return { phase, n, habit: habits?.[n], duel: d, results, aim, low, shown }
    }
  }

  function replay() {
    if (d.result === 'time') {
      if (++n < 5) return next()
      return done()
    }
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
    again.hidden = false
  }
  function done() {
    phase = 'over'
    again.hidden = true
    const r = judge(log),
      say = {
        goals: (q, of) => tr(`${q} of ${of} went in`, `${q}/${of} meni maaliin`),
        deke: (q) => tr(`Fooled him ${times(q)}`, `Harhautit maalivahdin ${kertaa(q)}`),
        five: (q) => tr(`Between the legs ${times(q)}`, `Jalkojen välistä ${kertaa(q)}`),
        top: (q) => tr(`In the top corner ${times(q)}`, `Ylänurkkaan ${kertaa(q)}`),
        iron: (q) => tr(`Hit the pipe ${times(q)}`, `Tolppaan tai rimaan ${kertaa(q)}`),
        low: (q) => tr(`Low in the corner ${times(q)}`, `Alakulmaan ${kertaa(q)}`),
        time: (q) => tr(`Ran out of time ${times(q)}`, `Aika loppui ${kertaa(q)}`),
        saves: (q) => tr(`Saved ${times(q)}`, `Torjuttiin ${kertaa(q)}`)
      }
    Object.assign(me, {
      x: 9.6,
      z: -0.6,
      v: 0,
      vx: 0,
      vz: 0,
      w: 0,
      push: 0,
      h: 0.95,
      act: r.goals > 2 ? 'joy' : '',
      look: null
    })
    M.puck.own = null
    if (r.goals > 2) A.sound2.cheer(0.8)
    ctx.finish({
      stars: r.stars,
      score: r.goals * 100 + Math.round(left),
      lines: r.lines.map(([k, a, b]) => say[k](a, b))
    })
  }
  function times(q) {
    return q === 1 ? 'once' : q === 2 ? 'twice' : q + ' times'
  }
  function kertaa(q) {
    return q === 1 ? 'kerran' : q + ' kertaa'
  }
  // a thin ring in the goal: where the puck goes, as wide as it may stray; round it how hard the shot will be
  function sights(C) {
    if (!sight) return
    const on = (phase === 'live' && d.phase === 'skate') || (phase === 'ready' && t > (n ? 1 : 3.2))
    sight.style.display = on && ui.box.hidden ? '' : 'none'
    if (!on) return
    const to = (y, z) => v.set(GOAL, y, z).applyMatrix4(A.g.matrixWorld).project(C),
      x = (to(aim[1], aim[0]).x * 0.5 + 0.5) * innerWidth,
      y = (0.5 - v.y * 0.5) * innerHeight,
      r = Math.max(8, Math.abs((to(aim[1] + d.scatter, aim[0]).y - to(aim[1], aim[0]).y) * 0.5 * innerHeight)),
      h = d.s.hold,
      R = r + 5,
      c = 2 * Math.PI * R
    sight.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
    dot[0].setAttribute('r', r.toFixed(1))
    dot[0].setAttribute('stroke-width', 2)
    pow.setAttribute('r', R.toFixed(1))
    pow.setAttribute('stroke-width', 3)
    pow.setAttribute('transform', 'rotate(-90)')
    pow.setAttribute('stroke-dasharray', `${(c * cl(h / FULL, 0, 1)).toFixed(1)} ${c.toFixed(1)}`)
    pow.style.display = h > 0.05 ? '' : 'none'
    sight.classList.toggle('hot', h > 1.05)
  }
}
