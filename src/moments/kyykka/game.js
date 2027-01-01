import * as T from 'three'
import { U } from '../../shared.js'
import { night } from './glow.js'
import { figure } from './figure.js'
import { Knocks } from './knock.js'
import { NAMES, line } from './lines.js'
import * as M from './match.js'
import { Props } from './props.js'
import { Screen } from './screen.js'

// Kyykkä on the lawn of Koskipuisto. match.js knows the rules and physics.js how bat and pins move; here they get a body, a voice
// and a camera. All places are metres on the field: x to the right, the thrower at z = 0 and the far square at z = -8 to -13.
const MIDDLE = [148.66, 9.23],
  TURN = (15 * Math.PI) / 8,
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  // where the students stand when they do not throw, and what each of them looks at from there
  PLACES = [
    [-3.75, -6.4],
    [3.95, -7.1],
    [4.6, -5.9],
    [-3.2, 0.9]
  ],
  [IIDA, OSKARI, VEETI, AINO] = [0, 1, 2, 3],
  WIND = 0.16 // seconds from letting go of the key until the bat leaves the hand

export async function make(ctx) {
  const { S, W, scene, sound, act, ui, tr, finish } = ctx,
    root = new T.Group(),
    knocks = new Knocks(sound),
    cos = Math.cos(TURN),
    sin = Math.sin(TURN),
    ground = (x, z) => W.height(MIDDLE[0] + x * cos + z * sin, MIDDLE[1] - x * sin + z * cos)
  root.name = 'kyykka'
  root.position.set(MIDDLE[0], 0, MIDDLE[1])
  root.rotation.y = TURN
  const props = new Props(root, ground)
  props.crate.position.set(3.15, ground(3.15, 0.3), 0.3)
  props.crate.rotation.y = 0.35
  scene.add(root)
  // where the throw goes: a lane on the grass for the flat one, a ring where the steep one comes down
  const soft = {
      color: 0xffc24a,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    },
    lane = new T.Mesh(new T.PlaneGeometry(0.85, 1, 1, 16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial(soft)),
    spot = new T.Mesh(new T.RingGeometry(0.4, 0.47, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial(soft))
  {
    // the lane fades in from the feet
    const p = lane.geometry.attributes.position,
      c = new Float32Array(p.count * 4)
    for (let i = 0; i < p.count; i++) c.set([1, 1, 1, clamp(0.5 - p.getZ(i)) ** 1.4 * 0.9 + 0.02], i * 4)
    lane.geometry.setAttribute('color', new T.BufferAttribute(c, 4))
    lane.material.vertexColors = true
  }
  for (const o of [lane, spot]) {
    o.visible = false
    o.renderOrder = 3
    o.frustumCulled = false
    root.add(o)
  }

  // ---- people: they come a little later than the field
  const cast = []
  let me = null,
    asked = false
  const stand = (f, [x, z], tx = 0, tz = -8) => {
    f.group.position.set(x, ground(x, z), z)
    f.group.rotation.y = Math.atan2(tx - x, tz - z)
  }
  async function people() {
    asked = true
    const list = await Promise.all([
      figure('f17', { color: '#8a2a2c', seed: 11, clip: 'idle2', hat: '#8a2f35', bat: () => props.held(false) }),
      figure('m02', {
        color: '#24385a',
        seed: 5,
        clip: 'idle',
        cap: true,
        hat: '#2c3e57',
        bat: () => props.held(false)
      }),
      figure('m20', { color: '#8a2a2c', seed: 23, clip: 'idle2', hat: '#6f7f58' }),
      figure('f14', { color: '#8d6e25', seed: 31, clip: 'idle', hat: '#b9a06a' }),
      figure('m07', { seed: 3, clip: 'idle', bat: () => props.held(true), hat: '#40464d' })
    ])
    me = list.pop()
    me.group.visible = false
    root.add(me.group)
    list.forEach((f, i) => {
      cast.push(f)
      root.add(f.group)
      stand(f, PLACES[i])
      f.bat && (f.bat.visible = false)
      f.until = 0
    })
    snow = undefined
  }
  const act_ = (i, pose, time = 1.8) => {
    const f = cast[i]
    if (!f) return
    f.pose = pose
    f.until = clock + time
  }
  const team = (pose, time) => [IIDA, OSKARI, VEETI].forEach((i) => act_(i, pose, time))

  // ---- the state of the match
  let clock = 0,
    snow,
    near, // the field the player throws at
    theirs, // the field of the students, seen from their side
    old = [[], []], // bats that lie about: of the player, of the students
    phase = 'idle',
    t = 0, // seconds in this phase
    round = 0,
    used = [0, 0],
    aim = 0,
    sway = 0,
    type = 'sweep',
    armed = false, // W and S act once a press
    hold = 0,
    lazy = 0, // seconds without any sign of the player
    helped = 0, // throws that somebody else made
    pressed = '', // the phase in which the key went down: what skips a pause does not start a throw
    power = 0,
    slow = 1,
    slip = false,
    plan = null, // the next throw of the students, being thought out
    look_ = null, // what the throw in the air will do
    before = 0,
    struck = 0, // when the bat first met a pin
    drop = 0, // the pins are being set up
    thrower = OSKARI,
    taught = new Set(),
    screen = null,
    view = 0, // what the camera did before
    frame = 0,
    seed = 1,
    throws = 0
  const eye = V(),
    at = V(),
    eye1 = V(),
    at1 = V(),
    batAt = V(),
    v_ = V()
  const go = (p) => {
    phase = p
    t = 0
  }
  const world = (x, y, z, o = V()) =>
    o.set(MIDDLE[0] + x * cos + z * sin, ground(x, z) + y, MIDDLE[1] - x * sin + z * cos)
  const say = (who, kind, time) => screen?.say(NAMES[who], line(kind), time)
  const fresh = (r) => {
    near = M.field(r, S.snow)
    theirs = r ? M.field(r, S.snow) : null
    old = [[], []]
    used = [0, 0]
    drop = 1.35
  }
  const left = () => M.points(near)
  const bats = () => M.ROUNDS[round].bats - used[0]

  function score() {
    if (!round)
      return ui.say(
        tr('Warm-up', 'Lämmittely'),
        tr(`Bat ${Math.min(3, used[0] + 1)} of 3`, `Karttu ${Math.min(3, used[0] + 1)}/3`)
      )
    const n = M.ROUNDS[1].bats
    ui.say(
      tr(`You ${left()}, students ${M.points(theirs)}`, `Sinä ${left()}, opiskelijat ${M.points(theirs)}`),
      tr(
        `Points left in the square. Bat ${Math.min(n, used[0] + 1)} of ${n}`,
        `Pisteitä neliössä. Karttu ${Math.min(n, used[0] + 1)}/${n}`
      )
    )
  }
  const keys = () =>
    ui.keys([
      ['A D', tr('aim', 'tähtää')],
      ['Space', tr('hold, let go', 'pidä, päästä')],
      ['W S', tr('steep, flat', 'kaari, matala')]
    ])
  function ready() {
    go('aim')
    hold = power = 0
    me.throwing = true
    me.bat.visible = true
    me.shot.u = -1
    me.shot.type = type
    screen.prices([])
    score()
    keys()
    if (!round && !taught.has('green')) {
      taught.add('green')
      say(AINO, 'green', 5)
    } else if (!taught.has('lob') && used[0] && near.pins.some((p) => M.cost(p) && p.z < M.FRONT - 0.9)) {
      taught.add('lob')
      say(AINO, 'lob', 5)
    } else if (round && bats() === 1) {
      const need = M.points(theirs)
      ui.flash(
        left() <= need
          ? tr('Last bat. You are ahead', 'Viimeinen karttu. Olet johdossa')
          : tr(`Last bat. Leave ${need} or less`, `Viimeinen karttu. Jätä enintään ${need}`),
        '',
        2400
      )
      say(AINO, 'last')
    }
  }
  // the students think while the player is busy
  function think() {
    if (!round || !theirs || !M.points(theirs) || used[1] >= M.ROUNDS[1].bats) return (plan = null)
    const n = M.ROUNDS[1].bats,
      whole = theirs.pins.length * 2
    plan = { go: M.planning(theirs, seed * 97 + used[1] * 13, M.pace(used[1], n, whole, left())), out: undefined }
  }
  function ponder(budget = 3) {
    for (const p of [plan, look_]) {
      if (!p || p.out !== undefined) continue
      const t0 = performance.now()
      do {
        const r = p.go.next()
        if (r.done) {
          p.out = r.value ?? null
          break
        }
      } while (performance.now() - t0 < budget)
    }
  }
  const result = (p) => {
    if (p && p.out === undefined) p.out = M.all(p.go) ?? null
    return p?.out
  }
  function away(body, w, who) {
    w.throw(body)
    w.hits.length = 0
    struck = 0
    slow = 1
    used[who]++
    throws++
    before = M.points(w)
    const c = w.clone()
    look_ = { go: M.ahead(c), out: undefined }
    knocks.whoosh(who ? 0.16 : 0.34)
  }
  // the bat that has done its work stays where it is
  function landed(w, who) {
    w.finish(5)
    const gain = before - M.points(w),
      out = M.tidy(w)
    old[who].push(w.bat)
    w.bat = null
    slow = 1
    return { gain, out }
  }
  function verdictOf(w, who, { gain, out }, body) {
    const priest = w.pins.some((p) => M.cost(p) === 1)
    if (!who) {
      if (out) ui.flash(out === 1 ? tr('One out', 'Yksi ulos') : tr(`${out} out`, `${out} ulos`), 'good')
      if (slip) {
        act_(AINO, 'oops', 2)
        say(AINO, 'slip')
      } else if (out >= 4) {
        act_(AINO, 'cheer', 2.2)
        act_(VEETI, 'clap', 2)
        act_(OSKARI, 'oops', 1.6)
        knocks.claps(0.3)
        say(IIDA, 'many')
      } else if (out >= 2) {
        act_(AINO, 'clap', 1.6)
        say(throws % 2 ? VEETI : AINO, 'some')
      } else if (priest && !taught.has('pappi')) {
        taught.add('pappi')
        say(OSKARI, 'pappi')
      } else if (out) say(VEETI, 'one')
      else {
        act_(AINO, 'oops', 1.5)
        say(
          throws % 2 ? IIDA : OSKARI,
          gain ? 'one' : body.z < M.BACK - 1.5 ? 'over' : body.z > M.FRONT ? 'short' : 'none'
        )
      }
      return
    }
    if (out) ui.flash(tr(`Students: ${out} out`, `Opiskelijat: ${out} ulos`))
    else ui.flash(tr('Students: nothing', 'Opiskelijat: ei mitään'))
    act_(thrower, out > 1 ? 'cheer' : out ? '' : 'oops', 1.4)
    act_(VEETI, out > 1 ? 'clap' : 'oops', 1.4)
    if (out > 2) knocks.claps(0.16, 1)
    if (throws % 2 || !out) say(thrower, out > 1 ? 'theirsGood' : out ? 'theirsBad' : 'theirsBad', 2.2)
  }
  function next() {
    const n = M.ROUNDS[round].bats
    if (!round) {
      if (left() && used[0] < n) return ready()
      round = 1
      type = 'sweep'
      fresh(1)
      think()
      aside()
      view = 0
      score()
      ui.keys()
      say(OSKARI, 'duel', 3)
      ui.flash(tr('The match', 'Ottelu'), '', 1700)
      return go('set')
    }
    if (!left() || used[0] >= n) return over()
    // turns: the students first, so that the last bat is the player's
    if (used[1] <= used[0] && M.points(theirs)) return theirTurn()
    ready()
  }
  // the player waits beside the square
  function aside() {
    me.throwing = false
    me.bat.visible = false
    stand(me, [-3.1, 2.2], 0, -1)
  }
  function theirTurn() {
    thrower = used[1] % 2 ? IIDA : OSKARI
    const f = cast[thrower]
    stand(f, [0.6, M.FRONT + 0.32], 0.6, 0)
    f.pose = ''
    f.throwing = true
    f.bat.visible = true
    f.shot.u = -1
    f.shot.power = 0
    aside()
    screen.swing()
    ui.keys()
    score()
    const n = M.ROUNDS[1].bats
    ui.say(
      tr(`You ${left()}, students ${M.points(theirs)}`, `Sinä ${left()}, opiskelijat ${M.points(theirs)}`),
      tr(
        `${NAMES[thrower]} throws. Bat ${used[1] + 1} of ${n}`,
        `${NAMES[thrower]} heittää. Karttu ${used[1] + 1}/${n}`
      )
    )
    view = 0
    go('their')
  }
  function back() {
    const f = cast[thrower]
    f.throwing = false
    f.bat.visible = false
    stand(f, PLACES[thrower])
    view = 0
  }
  function over() {
    const all = near.pins.length * 2,
      r = M.verdict({
        left: left(),
        all,
        theirs: M.points(theirs),
        bats: bats(),
        theirBats: M.ROUNDS[1].bats - used[1]
      })
    if (helped > 4) r.stars = 0 // that was not the player
    r.text = [
      left()
        ? tr(`${left()} of ${all} points left in the square`, `Neliöön jäi ${left()}/${all} pistettä`)
        : bats()
          ? tr(
              `Square cleared, ${bats()} ${bats() === 1 ? 'bat' : 'bats'} to spare`,
              `Neliö tyhjä, ${bats()} karttua säästyi`
            )
          : tr('Square cleared with the last bat', 'Neliö tyhjeni viimeisellä kartulla'),
      r.won
        ? tr(
            `You beat the students, who left ${M.points(theirs)}`,
            `Voitit opiskelijat, joille jäi ${M.points(theirs)}`
          )
        : r.even
          ? tr('A draw with the students', 'Tasapeli opiskelijoiden kanssa')
          : tr(
              `The students won with ${M.points(theirs)} left`,
              `Opiskelijat voittivat, heille jäi ${M.points(theirs)}`
            ),
      helped > 4 && tr('Somebody else threw your bats', 'Joku muu heitti karttusi'),
      helped <= 4 &&
        r.stars < 3 &&
        !r.clear &&
        tr('Clear the square for the third star', 'Kolmas tähti tulee tyhjästä neliöstä')
    ].filter(Boolean)
    end_ = r
    screen.swing()
    screen.prices([])
    ui.keys()
    me.throwing = false
    me.bat.visible = false
    stand(me, [-0.6, -2.2], 0, -5)
    stand(cast[AINO], [-1.7, -2.5], -0.3, -5)
    stand(cast[OSKARI], [0.9, -5.2], -0.6, -2.6)
    stand(cast[IIDA], [-0.3, -5.5], -0.5, -2.6)
    stand(cast[VEETI], [1.9, -4.5], -0.3, -2.6)
    const kind = r.won ? 'won' : r.even ? 'even' : 'lost'
    if (r.won) {
      act_(AINO, 'cheer', 5)
      team('clap', 4)
      act_(VEETI, 'oops', 2)
    } else team('cheer', 4)
    knocks.claps(0.3, 3)
    say(OSKARI, kind, 5)
    ui.flash(
      r.won
        ? tr('You won', 'Voitit')
        : r.even
          ? tr('A draw', 'Tasapeli')
          : tr('The students won', 'Opiskelijat voittivat'),
      r.won ? 'good' : '',
      2600
    )
    view = 0
    go('over')
  }
  let end_ = null

  // ---- one picture
  const step = (w, dt) => {
    w.run(dt * slow)
    if (w.hits.length) {
      if (!struck && w.hits.some((h) => h.wood)) struck = w.t
      knocks.hits(w.hits, w === theirs ? 0.25 : phase === 'idle' ? clamp((idle_ - 6) / 40, 0.1, 1) : 0.12, slow)
      w.hits.length = 0
    }
  }
  let idle_ = 0
  const mark = () => {
    const a = aim + sway,
      show = phase === 'aim' || phase === 'hold'
    lane.visible = show && type === 'sweep'
    spot.visible = show && type === 'lob'
    if (!show) return
    if (lane.visible) {
      const p = lane.geometry.attributes.position,
        s = Math.sin(a),
        c = Math.cos(a)
      for (let i = 0; i < p.count; i++) {
        const k = (i >> 1) / 16,
          far = 8.6 - k * 6.4, // rows run from far to near
          side = i % 2 ? 0.43 : -0.43,
          x = s * far + c * side,
          z = -c * far + s * side
        p.setXYZ(i, x, ground(x, z) + 0.03, z)
      }
      p.needsUpdate = true
    } else {
      const far = M.landing(power),
        x = Math.sin(a) * far,
        z = -Math.cos(a) * far
      spot.position.set(x, ground(x, z) + 0.06, z)
      spot.material.opacity = phase === 'hold' ? 0.85 : 0.35
    }
  }
  function draw() {
    // pins that were knocked out stay where they lie
    ;[near, theirs].forEach((w, far) => {
      const m = props.pins[far],
        n = w ? w.pins.length : 0
      for (let i = 0; i < n; i++) {
        // being set up: they come down one after the other
        const u = clamp((1.35 - drop - i * 0.055) / 0.22)
        props.lay(m, i, w.pins[i], far, drop > 0 ? (1 - u) * (1 - u) * 0.3 : 0)
      }
      props.done(m, n)
      const b = props.bats[far]
      let k = 0
      for (const q of old[far].slice(-9)) props.lay(b, k++, q, far)
      // what the player has left lies ready beside the crate
      if (!far && phase !== 'idle')
        for (let i = 1; i < bats() + (near.bat ? 1 : 0); i++) props.lay(b, k++, M.ready(1.1 + i * 0.13), 0)
      if (w?.bat) props.lay(b, k++, w.bat, far)
      props.done(b, k)
    })
  }
  const setting = (dt) => {
    if (drop <= 0) return
    const n = near.pins.length,
      i0 = Math.floor((1.35 - drop - 0.22) / 0.055)
    drop -= dt
    const i1 = Math.floor((1.35 - drop - 0.22) / 0.055)
    if (i1 > i0 && i1 >= 0 && i1 < n && idle_ < 40)
      knocks.play('pin', 0.16 * clamp(1 - idle_ / 40), 0.95 + 0.2 * (i1 % 2) + 0.05 * Math.random())
  }
  const w_ = () => (phase === 'their' || phase === 'theirs' || phase === 'shown' ? theirs : near)
  function crowd(dt) {
    const w = w_(),
      b = w?.bat,
      far = w === theirs
    if (b) batAt.set(far ? -b.x : b.x, b.y, far ? M.FRONT - b.z : b.z)
    else batAt.set(0, 0.2, far ? 0 : M.FRONT - 0.5)
    world(batAt.x, batAt.y, batAt.z, v_)
    for (const f of me ? [...cast, me] : cast) {
      if (f.until && clock > f.until) {
        f.pose = ''
        f.until = 0
      }
      f.at = phase === 'over' && f !== me ? world(me.group.position.x, 1.6, me.group.position.z, V()) : v_
      // who sees a bat come duck, and nobody is ever hit
      if (b && !b.sleep && b.y > 0.25 && f !== me && !f.throwing) {
        const dx = f.group.position.x - batAt.x,
          dz = f.group.position.z - batAt.z,
          vx = far ? -b.vx : b.vx,
          vz = far ? -b.vz : b.vz
        if (Math.hypot(dx, dz) < 2.9 && dx * vx + dz * vz > 0) {
          f.pose = 'duck'
          f.until = clock + 1.1
        }
      }
      f.update(dt)
    }
  }
  function season() {
    night(U.uNight.value)
    if (snow === S.snow) return
    snow = S.snow
    props.season(snow)
    for (const o of [lane, spot]) o.material.color.set(snow ? 0xd96a00 : 0xffc24a)
    for (const f of me ? [...cast, me] : cast) f.season(snow)
  }
  function turnMe() {
    // the thrower turns about the place where the bat leaves the hand
    const a = aim + sway * 0.6,
      x = -Math.cos(a) * 0.62 - Math.sin(a) * 0.04,
      z = -Math.sin(a) * 0.62 + Math.cos(a) * 0.04
    me.group.position.set(x, ground(x, z), z)
    me.group.rotation.y = Math.PI - a
  }

  const begin = async () => {
    if (!asked) await people()
    while (!me) await new Promise((r) => setTimeout(r, 50))
    for (const f of [...cast, me]) {
      f.calm()
      f.group.visible = true
      f.until = 0
      if (f.bat) f.bat.visible = false
    }
    cast.forEach((f, i) => stand(f, PLACES[i]))
    cam0 ??= S.cam
    S.cam = 0 // the player is drawn by the game
    ctx.freeze = true
    screen = new Screen(ui.stage)
    seed = ((Math.random() * 1e6) | 0) + 1
    round = 0
    aim = sway = power = 0
    pressed = ''
    type = 'sweep'
    plan = look_ = end_ = null
    slip = false
    slow = 1
    idle_ = 0
    taught.clear()
    throws = lazy = helped = 0
    fresh(0)
    season()
    turnMe()
    me.throwing = true
    me.bat.visible = true
    view = 0
    score()
    say(IIDA, 'welcome', 3)
    go('hello')
  }
  let cam0 = null
  function update(dt) {
    clock += dt
    t += dt
    frame = performance.now()
    season()
    ponder()
    setting(dt)
    screen.update(dt)
    sway = (0.005 * Math.sin(clock * 1.25) + 0.0035 * Math.sin(clock * 2.3 + 1)) * (round ? 1 : 0.5)
    if (act.tap) pressed = phase
    if (act.hold || act.x || act.y || phase !== 'aim') lazy = act.hold || act.x || act.y ? 0 : lazy
    else if ((lazy += dt) > patience[helped ? 1 : 0]) return help()
    if (phase === 'hello') {
      if (t > 3.1 || (act.tap && t > 0.4)) ready()
    } else if (phase === 'set') {
      if (t > 2.4 || (act.tap && t > 0.8)) next()
    } else if (phase === 'aim' || phase === 'hold') {
      // the keys start softly, for small corrections
      hurry = act.x ? Math.min(1, hurry + dt * 1.6) : 0
      aim = clamp(aim + act.x * dt * (0.05 + 0.3 * hurry), -0.36, 0.36)
      if (Math.abs(act.y) < 0.4) armed = true
      else if (armed && Math.abs(act.y) > 0.6 && phase === 'aim') {
        choose(act.y > 0 ? 'lob' : 'sweep')
        armed = false
      }
      if (phase === 'aim' && act.hold && pressed === 'aim' && t > 0.12) {
        hold = 0
        go('hold')
      }
      if (phase === 'hold') {
        hold += dt
        power = M.swing(hold, round ? 1 : 1.25)
        if (!act.hold) {
          if (hold < 0.14) {
            power = 0
            go('aim') // a touch of the key is no throw
          } else {
            me.shot.u = 0
            go('release')
          }
        } else if (hold > M.TIRED) {
          slip = true
          go('release')
        }
      }
      me.shot.power = power
      screen.swing(power, type)
      turnMe()
    } else if (phase === 'release') {
      me.shot.u = clamp(t / WIND) * 0.5
      if (slip || t >= WIND) {
        const r = M.dice(seed + throws * 7),
          rnd = () => (r() + r() - 1) * 0.35
        me.bat.visible = false
        screen.left = Math.min(screen.left, 0.01)
        screen.swing()
        ui.keys()
        away(slip ? M.slip(r) : M.launch({ type, aim: aim + sway, power, off: [rnd(), rnd(), rnd()] }), near, 0)
        if (slip) act_(AINO, 'duck', 1.5)
        go('fly')
      }
    } else if (phase === 'fly') {
      me.shot.u = 0.5 + 0.5 * clamp(t / 0.28)
      // time holds its breath when many pins fly
      const gain = struck ? before - (result(look_) ?? before) : 0,
        since = near.t - struck,
        want = struck && gain >= 5 && since < 0.22 ? 0.2 : 1
      slow += (want - slow) * (1 - Math.exp(-dt * (want < slow ? 40 : 5)))
      step(near, dt)
      if (near.still || near.t > 4.2 || (near.t > 1.2 && act.tap)) {
        const body = near.bat
        verdictOf(near, 0, landed(near, 0), body)
        slip = false
        score()
        think()
        go('show')
      }
    } else if (phase === 'show') {
      me.throwing = t < 0.3
      prices()
      if (t > 2.1 || (act.tap && t > 0.5)) {
        screen.prices([])
        view = 0
        next()
        if (phase === 'aim') turnMe()
      }
    } else if (phase === 'their') {
      const shot = result(t > 0.5 ? plan : plan?.out !== undefined ? plan : null)?.shot,
        f = cast[thrower]
      if (shot) {
        f.shot.type = shot.type
        f.shot.power = shot.power * ease(t / 0.85)
        if (t > 0.95) f.shot.u = clamp((t - 0.95) / WIND) * 0.5
        if (t > 0.95 + WIND) {
          f.bat.visible = false
          away(M.launch(shot), theirs, 1)
          go('theirs')
        }
      } else if (t > 1.5) {
        back()
        ready()
      }
    } else if (phase === 'theirs') {
      cast[thrower].shot.u = 0.5 + 0.5 * clamp(t / 0.28)
      cast[thrower].throwing = t < 0.9
      step(theirs, dt)
      if (theirs.still || theirs.t > 2.6) {
        verdictOf(theirs, 1, landed(theirs, 1))
        plan = null
        score()
        go('shown')
      }
    } else if (phase === 'shown') {
      if (t > 1.5 || (act.tap && t > 0.4)) {
        back()
        ready()
        turnMe()
      }
    } else if (phase === 'over') {
      if ((t > 4.2 || (act.tap && t > 1)) && end_) {
        const r = end_
        end_ = null
        screen.talk.classList.remove('on')
        finish({ stars: r.stars, score: r.score, lines: r.text })
      }
    }
    mark()
    draw()
    crowd(dt * (phase === 'fly' ? Math.max(slow, 0.3) : 1))
  }
  let hurry = 0
  // nobody at the keys: a friend throws, so that the match comes to an end
  const patience = [45, 9]
  function choose(k) {
    type = me.shot.type = k
    // the steep throw has no green: the first time, say what to look at
    if (k !== 'lob' || taught.has('ring')) return
    taught.add('ring')
    say(AINO, 'ring', 5)
  }
  function help() {
    const shot = M.attempt(near, M.dice(seed + throws), 0)
    if (!shot) return
    if (!helped++) say(AINO, 'help')
    lazy = 0
    ;({ type, aim, power } = shot)
    sway = 0
    me.shot.type = type
    me.shot.power = power
    turnMe()
    screen.swing(power, type)
    go('release')
  }
  function prices() {
    const w = innerWidth / 2,
      h = innerHeight / 2
    // one price for a stack
    const piles = []
    for (const p of near.pins) {
      const c = M.cost(p)
      if (!c) continue
      const q = piles.find((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.06)
      if (q) {
        q.c += c
        q.y = Math.max(q.y, p.y)
      } else piles.push({ x: p.x, y: p.y, z: p.z, c, line: c === 1 })
    }
    screen.prices(
      piles.map((p) => {
        world(p.x, p.y + 0.05, p.z, v_).project(ctx.camera)
        return [w + v_.x * w, h - v_.y * h, p.c, p.line]
      })
    )
  }
  function camera(cam, dt) {
    if (!screen) return false
    // while a card is open nobody calls update(), but people breathe
    if (performance.now() - frame > 60) {
      clock += dt
      crowd(dt)
    }
    let fov = 40,
      soft = 9
    const a = aim + sway * 0.5,
      c = Math.cos(a),
      s = Math.sin(a),
      turn = (x, y, z, o) => o.set(x * c - z * s, y, x * s + z * c)
    if (phase === 'hello') {
      const k = ease(t / 3)
      eye1.set(3.6 - 3.1 * k, 1.5 + 0.45 * k, -3.2 + 5.5 * k)
      at1.set(-0.2 * k, 0.5, -8.6 - 0.4 * k)
      soft = 30
    } else if (phase === 'set') {
      const k = ease(t / 2.4)
      eye1.set(1.7 + 0.8 * k, 1.15 - 0.2 * k, 2.9 + 1.2 * k)
      at1.set(-0.25, 0.3 + 0.32 * k, -1.8 - 1.7 * k)
    } else if (phase === 'aim' || phase === 'hold' || phase === 'release') {
      const back = phase === 'hold' ? 0.12 * power : 0
      turn(0.52, 1.93, 2.35 + back, eye1)
      turn(0.02, 0.1, -9.4, at1)
      soft = view === 0 ? 30 : 14
    } else if (phase === 'fly') {
      const b = near.bat
      if (b && b.vz > 0.5 && near.t < 1.4) {
        // after the bat that slipped, past the one who ducks
        eye1.set(1.5, 1.65, -3.1)
        at1.set(b.x * 0.5 - 1.3, 0.6 + b.y * 0.45, 1.6)
        fov = 52
      } else {
        const z = Math.max(-4.9, Math.min(1.9, (b?.z ?? -9) + 2.6))
        turn(0.34, 1.35 + 0.5 * clamp((near.t - 0.9) / 1.4), z, eye1)
        turn(0, 0.15, Math.min(-7.6, Math.max(-10, (b?.z ?? -9) - 3)), at1)
      }
      soft = 7
      fov = 43
    } else if (phase === 'show') {
      const k = ease(t / 1.2)
      eye1.set(0.9 * (1 - k), 1.9 + 1.5 * k, -4.9)
      at1.set(0, 0, -10.1)
      fov = 50
      soft = 5
    } else if (phase === 'their' || phase === 'theirs' || phase === 'shown') {
      eye1.set(2.5, 0.95, 4.1)
      at1.set(-0.25, 0.62, -3.5)
      fov = 42
      if (phase === 'shown') {
        eye1.set(1.5, 1.9, 4.6)
        at1.set(0, 0.1, 0.9)
        fov = 50
        soft = 3.5
      }
    } else if (phase === 'over') {
      const k = t * 0.16
      eye1.set(3.9 - k * 0.5, 1.5, -1.5 - k)
      at1.set(-0.2, 1.0, -3.7)
      fov = 46
    }
    if (!view) {
      eye.copy(eye1)
      at.copy(at1)
      cam.fov = fov
      view = 1
    }
    const k = 1 - Math.exp(-dt * soft)
    eye.lerp(eye1, k)
    at.lerp(at1, k)
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 5))
    world(eye.x, eye.y, eye.z, cam.position)
    cam.up.set(0, 1, 0)
    cam.lookAt(world(at.x, at.y, at.z, v_))
    cam.updateProjectionMatrix()
  }

  // ---- between the games the students throw by themselves
  let rest = 2,
    turn_ = 0
  function rehearse() {
    lane.visible = spot.visible = false
    if (me) {
      me.group.visible = false
      me.calm()
    }
    cast.forEach((f, i) => {
      f.calm()
      stand(f, PLACES[i])
      if (f.bat) f.bat.visible = false
    })
    phase = 'idle'
    theirs = null
    round = 1
    fresh(1)
    theirs = null
    drop = 0
    rest = 2.5
    plan = look_ = null
    slow = 1
    stand(cast[OSKARI] || blank, [-0.62, 0.05])
  }
  const blank = { group: new T.Group() }
  function idle(dt, d) {
    idle_ = d
    root.visible = d < 170
    if (!root.visible) return
    clock += dt
    if (d < 120 && !asked)
      people()
        .then(rehearse)
        .catch((e) => {
          asked = false
          console.warn('kyykka', e)
        })
    season()
    for (const f of cast) f.group.visible = d < 125
    if (!near) rehearse()
    if (d > 75) {
      // nobody sees pins from here: the field waits
      draw()
      return
    }
    setting(dt)
    ponder(1.5)
    const f = cast[OSKARI]
    if (f) {
      if (near.bat) {
        f.shot.u = clamp(f.shot.u + dt / 0.5)
        if (f.shot.u >= 1) f.throwing = false
        step(near, dt)
        if (near.still || near.t > 4) {
          near.finish(5)
          old[1].push(near.bat)
          near.bat = null
          const out = M.tidy(near)
          act_([AINO, VEETI, IIDA][turn_ % 3], out > 1 ? 'cheer' : out ? 'clap' : 'oops', 1.8)
          rest = 3.5 + 3 * Math.random()
        }
      } else if (drop <= 0 && (rest -= dt) < 0) {
        if (M.points(near) < 7 || old[1].length > 6) {
          fresh(1)
          theirs = null
          rest = 3
        } else if (!f.throwing) {
          const shot = M.attempt(near, M.dice(++turn_ * 31), 0.72)
          f.next = shot
          f.throwing = true
          f.bat.visible = true
          f.shot.type = shot.type
          f.shot.u = -1
          wind = 0
        } else {
          wind += dt
          f.shot.power = f.next.power * ease(wind / 0.9)
          if (wind > 1) f.shot.u = clamp((wind - 1) / WIND) * 0.5
          if (wind > 1 + WIND) {
            f.bat.visible = false
            near.throw(M.launch(f.next))
            near.hits.length = 0
            struck = 0
            knocks.whoosh(0.2 * clamp(1 - d / 40))
          }
        }
      }
    }
    draw()
    crowd(dt)
  }
  let wind = 0
  return {
    begin,
    update,
    camera,
    idle,
    // a short press counts too; the stick and held keys come through act.y
    key(c) {
      const k = { KeyW: 'lob', ArrowUp: 'lob', KeyS: 'sweep', ArrowDown: 'sweep' }[c]
      if (k && phase === 'aim') choose(k)
      return false
    },
    look(x) {
      if (phase !== 'aim' && phase !== 'hold') return
      aim = clamp(aim + x * 0.00062, -0.36, 0.36)
      if (x) lazy = 0
    },
    end() {
      if (cam0 !== null) S.cam = cam0
      cam0 = null
      ctx.freeze = false
      screen?.root.remove()
      screen = null
      rehearse()
    },
    patience,
    // for tests: the numbers of the match, and a hand that aims by itself
    peek: () => ({
      phase,
      round,
      used: [...used],
      left: near ? left() : 0,
      theirs: theirs ? M.points(theirs) : 0,
      aim: aim + sway,
      power,
      type,
      slow,
      green: M.GREEN,
      best: near && M.best(near),
      landing: M.landing
    })
  }
}
