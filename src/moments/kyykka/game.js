import * as T from 'three'
import { U } from '../../shared.js'
import { readJSON, write } from '../../store.js'
import { figure } from './figure.js'
import { Knocks } from './knock.js'
import { dark, lawnLight, shine } from './light.js'
import { CAST, NAMES, line } from './lines.js'
import * as M from './match.js'
import { PATCHES, award, paint, won } from './patches.js'
import { BAT, PIN } from './physics.js'
import { Props } from './props.js'
import { Screen } from './screen.js'

// Kyykkä on the lawn of Koskipuisto. match.js knows the rules and physics.js how bat and pins move; here they get a body, a voice
// and a camera. All places are metres on the field: x to the right, the thrower at z = 0 and the far square at z = -8 to -13.
const MIDDLE = [148.66, 9.23],
  TURN = (15 * Math.PI) / 8,
  V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  // where the students stand when they do not throw: two behind the pins, where a crash can be seen in their faces, two beside the lane
  PLACES = [
    [-3.45, -11.1],
    [3.3, -11.7],
    [2.95, -3.95],
    [3.15, -5.25]
  ],
  CRATE = [2.25, -3.3],
  [IIDA, OSKARI, VEETI, AINO] = [0, 1, 2, 3],
  WIND = 0.2, // seconds from letting go of the key until the bat leaves the hand
  // where the thrower stands so that the bat leaves the hand in the middle of the line, and where the camera looks past him from
  STANCE = { sweep: [-1.05, 0.5], lob: [-0.72, 0.5], back: [0.05, 0.5] },
  OVER = { sweep: 0.05, lob: 0.25, back: 1.0 },
  BEST = 'tre-kyykka-hit' // most pins with one bat, ever

export async function make(ctx, fx, speech) {
  const { S, W, scene, sound, act, ui, tr, finish } = ctx,
    root = new T.Group(),
    knocks = new Knocks(sound, fx),
    cos = Math.cos(TURN),
    sin = Math.sin(TURN),
    ground = (x, z) => W.height(MIDDLE[0] + x * cos + z * sin, MIDDLE[1] - x * sin + z * cos)
  root.name = 'kyykka'
  root.position.set(MIDDLE[0], 0, MIDDLE[1])
  root.rotation.y = TURN
  const props = new Props(root, ground, CRATE),
    lawn = lawnLight(ground)
  root.add(lawn)
  scene.add(root)
  // where the throw strikes: a bar as long as the bat that runs out over the grass while the arm goes back, and a faint lane to it
  const soft = (opacity) =>
      new T.MeshBasicMaterial({
        color: 0xffc24a,
        transparent: true,
        opacity,
        vertexColors: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      }),
    flat = (w, d, nx, nz, alpha) => {
      const g = new T.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2),
        p = g.attributes.position,
        c = new Float32Array(p.count * 4)
      for (let i = 0; i < p.count; i++) c.set([1, 1, 1, alpha(p.getX(i), p.getZ(i))], i * 4)
      g.setAttribute('color', new T.BufferAttribute(c, 4))
      g.userData.flat = p.array.slice()
      return g
    },
    lane = new T.Mesh(
      flat(0.1, 1, 1, 60, (x, z) => ((Math.round((z + 0.5) * 60) >> 1) % 2 ? 1 : 0)),
      soft(0.4)
    ),
    bar = new T.Mesh(
      flat(1.06, 0.2, 10, 4, (x, z) => (Math.abs(z) > 0.09 || Math.abs(x) > 0.5 ? 1 : 0.5)),
      soft(0.9)
    )
  for (const o of [lane, bar]) {
    o.visible = false
    o.renderOrder = 3
    o.frustumCulled = false
    root.add(o)
  }

  // ---- people: they come a little later than the field
  let cast = [],
    me = null,
    asked = false,
    dressed // the season they are dressed for
  const stand = (f, [x, z], tx = 0, tz = -8) => {
    f.group.position.set(x, ground(x, z), z)
    f.group.rotation.y = Math.atan2(tx - x, tz - z)
  }
  const place = (i) => stand(cast[i], PLACES[i], i === AINO ? -1 : 0, [-8.5, -8.5, -6, -6][i])
  async function people() {
    asked = true
    const cold = !!S.snow,
      ours = '#b3232a', // one colour for every guild
      list = await Promise.all([
        figure(cold ? 'f07' : 'f17', {
          color: ours,
          seed: 11,
          clip: 'idle2',
          hat: '#e7dfcf',
          bat: () => props.held(false)
        }),
        figure('m02', {
          color: '#17366f',
          seed: 5,
          clip: 'idle',
          cap: true,
          hat: '#1f2c44',
          bat: () => props.held(false)
        }),
        figure(cold ? 'm13' : 'm20', {
          color: ours,
          seed: 23,
          clip: 'idle2',
          hat: '#7c8a5c',
          mug: props.mug('#2d6a8c')
        }),
        figure('f14', {
          color: '#e3a11b',
          seed: 31,
          waist: 1.1,
          clip: 'idle',
          hat: '#b9473a',
          mug: props.mug('#e8e2d2')
        }),
        figure('m07', { seed: 3, clip: 'idle', bat: () => props.held(true), hat: '#39424f', cap: 'later' })
      ])
    dressed = cold
    me = list.pop()
    me.group.visible = false
    root.add(me.group)
    cast = list
    list.forEach((f, i) => {
      root.add(f.group)
      place(i)
      f.bat && (f.bat.visible = false)
      f.until = 0
      f.mind = 1 + i * 1.3
      f.rest = ['', 'fold', 'mug', 'mug'][i]
    })
    sew()
    snow = undefined
  }
  function unload() {
    for (const f of me ? [...cast, me] : cast) f.free()
    cast = []
    me = null
    asked = false
  }
  // what was won is sewn to the back of the player's jacket, and that is what he sees all the time
  let sewn = null
  function sew() {
    sewn?.traverse((o) => {
      o.geometry?.dispose()
      o.material?.map.dispose()
      o.material?.dispose()
    })
    sewn?.removeFromParent()
    sewn = new T.Group()
    won().forEach((n, i) => {
      const x = ((i % 3) - 1) * 0.105,
        y = 1.4 - ((i / 3) | 0) * 0.115 - (i % 3 === 1 ? 0 : 0.012),
        map = new T.CanvasTexture(paint(n)),
        geo = new T.CircleGeometry(0.047, 24, 0, 7),
        p = geo.attributes.position
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 4
      // every point lies on the cloth
      for (let k = 0; k < p.count; k++) {
        const px = x - p.getX(k),
          py = y + p.getY(k)
        p.setXYZ(k, px, py, me.back(px, py) - 0.006)
      }
      geo.computeVertexNormals()
      sewn.add(new T.Mesh(geo, me.cloth({ map, roughness: 0.9 })))
    })
    me.wear('Spine2', sewn)
  }
  const act_ = (i, pose, time = 1.8, wait = 0) => {
    const f = cast[i]
    if (f) f.todo = [clock + wait, pose, time]
  }
  // small lives: the cup, the crossed arms, a word to the neighbour. Each has its own time, so they never move together
  function mind(f, i) {
    if (f.todo && clock >= f.todo[0]) {
      f.pose = f.todo[1]
      f.until = clock + f.todo[2]
      f.todo = null
    }
    if (f.until) {
      if (clock < f.until) return
      f.until = 0
      f.pose = f.rest || ''
    }
    if (f.throwing || f.pose === 'wear' || f.pose === 'drum' || clock < f.mind) return
    f.mind = clock + 3.2 + Math.random() * 4.5
    const r = Math.random()
    if (f.rest === 'mug' && r < 0.6) {
      f.pose = 'sip'
      f.until = clock + 1.3
    } else if (r < 0.4) {
      f.rest = f.mug ? 'mug' : ['', 'fold', ''][(Math.random() * 3) | 0]
      f.pose = f.rest
    } else {
      f.loop(Math.random() < 0.5 ? 'idle' : 'idle2')
      if (Math.random() < 0.6) {
        f.pose = 'chat'
        f.until = clock + 1.8
      }
      f.aside = clock + 1.8 // looks at somebody else
      f.to = (i + 1 + ((Math.random() * 3) | 0)) % 4
    }
  }

  // ---- the state of the match
  let clock = 0,
    snow,
    near, // the field the player throws at
    theirs, // the field of the students, seen from their side
    old = [[], []], // bats that lie about: of the player, of the students
    phase = 'idle',
    t = 0, // seconds in this phase
    round = 0,
    set = 'warm',
    lastSet = '',
    used = [0, 0],
    aim = 0,
    sway = 0,
    type = 'sweep',
    dare = false, // this bat is thrown backhand
    daring = 2, // the bat of the challenge
    rests = false, // the students miss a turn
    armed = false, // W and S act once a press
    hold = 0,
    lazy = 0, // seconds without any sign of the player
    helped = 0, // throws that somebody else made
    pressed = '', // the phase in which the key went down: what skips a pause does not start a throw
    power = 0,
    on = false, // the bar is where it should be
    slow = 1,
    slip = false,
    plan = null, // the next throw of the students, being thought out
    hands = null, // three ways the throw could leave the hand, with what each of them does
    tale = null, // what the throw in the air will do
    before = 0,
    struck = 0, // seconds since the bat met a pin, as the player sees them
    drop = 0, // the pins are being set up
    dropped = -1,
    thrower = OSKARI,
    taught = new Set(),
    screen = null,
    view = 0, // 0: the camera jumps
    frame = 0,
    seed = 1,
    throws = 0,
    most = 0, // pins with one bat in this match
    jolt = 0,
    beat = 0,
    hushed = false,
    tagged = -1, // the pin with a word beside it
    fresh_ = undefined, // the patch of this win
    end_ = null
  const eye = V(),
    at = V(),
    eye1 = V(),
    at1 = V(),
    batAt = V(),
    v_ = V(),
    q_ = new T.Quaternion(),
    tail = [] // where the bat was
  const go = (p) => {
    phase = p
    t = 0
  }
  const world = (x, y, z, o = V()) =>
    o.set(MIDDLE[0] + x * cos + z * sin, ground(x, z) + y, MIDDLE[1] - x * sin + z * cos)
  const say = (who, kind, time) => {
    if (!screen) return
    const text = line(kind)
    speech.say(CAST[who], text, {
      label: NAMES[who],
      position: () => {
        const { x, y, z } = cast[who].group.position
        return [MIDDLE[0] + x * cos + z * sin, y + 1.6, MIDDLE[1] - x * sin + z * cos]
      }
    })
  }
  const fresh = (name) => {
    set = name
    near = M.field(name, S.snow)
    theirs = round ? M.field(name, S.snow) : null
    old = [[], []]
    used = [0, 0]
    drop = 1.35
    dropped = -1
    tail.length = 0
  }
  const left = () => M.points(near)
  const bats = () => M.ROUNDS[round].bats - used[0]
  const last = () => round === 1 && bats() === 1
  /** the recordings of the city step back for a moment */
  function hush(v, deep = false) {
    screen?.root.classList.toggle('hush', v && deep)
    if (hushed === v) return
    hushed = v
    if (sound.rec) sound.set(sound.rec.gain, v ? 0.45 : 1.7, v ? 0.35 : 0.8)
  }

  function score() {
    const n = bats()
    if (!round) return ui.say(tr('Warm-up', 'Lämmittely'))
    ui.say(
      tr(`You ${left()}, students ${M.points(theirs)}`, `Sinä ${left()}, opiskelijat ${M.points(theirs)}`),
      n > 1
        ? tr(`Fewest wins. ${n} bats left`, `Vähiten voittaa. ${n} karttua jäljellä`)
        : n
          ? tr('Last bat', 'Viimeinen karttu')
          : ''
    )
  }
  const keys = () =>
    ui.keys(
      [
        ['A D', tr('aim', 'tähtää')],
        ['Space', tr('hold, let go', 'pidä, päästä')],
        taught.has('lob') && !dare && ['W S', type === 'lob' ? tr('flat: S', 'matala: S') : tr('steep: W', 'kaari: W')]
      ].filter(Boolean)
    )
  function ready() {
    dare =
      round === 1 &&
      used[0] === daring &&
      M.points(theirs) > 0 &&
      M.ROUNDS[1].bats - used[1] > 0 &&
      left() > 5 &&
      !deep()
    if (dare) type = 'sweep'
    hold = power = 0
    on = false
    me.group.visible = true
    me.throwing = true
    me.bat.visible = true
    me.shot.u = -1
    me.shot.power = 0
    me.shot.type = dare ? 'back' : type
    tail.length = 0
    hands = tale = null
    view = 0
    go('aim')
    turnMe()
    score()
    if (!taught.has('hold')) {
      taught.add('hold')
      say(AINO, 'hold', 6)
    } else if (!dare && !taught.has('lob') && round && deep()) {
      taught.add('lob')
      say(AINO, 'lob', 5)
    } else if (dare) {
      say(OSKARI, 'dare', 4.5)
      act_(OSKARI, 'point', 1.8)
    } else if (last()) {
      const need = M.points(theirs) - 1,
        now = left()
      hush(true, true)
      beat = 0
      cast[VEETI].rest = cast[VEETI].pose = 'drum'
      cast[VEETI].until = 0
      cast[VEETI].todo = null
      ui.flash(
        now <= need
          ? tr('Last bat. You lead', 'Viimeinen karttu. Johdat')
          : need < 0
            ? tr('Last bat. Clear it for a draw', 'Viimeinen karttu. Tyhjennä, niin tulee tasapeli')
            : tr(`Last bat. ${need} or less wins`, `Viimeinen karttu. ${need} tai alle voittaa`),
        '',
        2200
      )
    }
    keys()
  }
  // only pins behind the front row are left
  const deep = () => {
    const b = M.best(near)
    return b && b.z < M.FRONT - 0.95
  }
  // the students think while the player is busy
  function think() {
    if (!round || !theirs || !M.points(theirs) || used[1] >= M.ROUNDS[1].bats) return (plan = null)
    const n = M.ROUNDS[1].bats,
      whole = theirs.pins.length * 2
    plan = { go: M.planning(theirs, seed * 97 + used[1] * 13, M.pace(used[1], n, whole, left())), out: undefined }
  }
  function ponder(budget = 3) {
    for (const p of [...(hands || []), plan]) {
      if (!p || p.out !== undefined) continue
      const t0 = performance.now()
      do {
        const r = p.go.next()
        if (r.done) {
          p.out = r.value ?? null
          break
        }
      } while (performance.now() - t0 < budget)
      return
    }
  }
  const result = (p) => {
    if (p && p.out === undefined) p.out = M.all(p.go) ?? null
    return p?.out
  }
  // No hand lets go twice in the same way. Of three ways the kindest is taken, and a pin that cannot make up its mind counts as kind
  function dice() {
    const r = M.dice(seed + throws * 7),
      rnd = () => (r() + r() - 1) * 0.35,
      shot = { type, aim: aim + sway, power, back: dare }
    hands = (type === 'sweep' ? [0, 1, 2] : [0, 1]).map(() => {
      const s = { ...shot, off: [rnd(), rnd(), rnd()] },
        c = near.clone()
      c.throw(M.launch(s))
      return { shot: s, go: M.story(c), out: undefined }
    })
  }
  function kindest() {
    let best = null
    for (const h of hands) {
      if (h.out === undefined && best) continue // a slow computer: what is ready must do
      const o = result(h),
        v = -o.left + (o.last ? (o.last.cost === 1 ? 1.5 : 2) : 0)
      if (!best || v > best.v) best = { v, o, shot: h.shot }
    }
    return best
  }
  function away(body, w, who) {
    w.throw(body)
    w.hits.length = 0
    struck = 0
    slow = 1
    tail.length = 0
    used[who]++
    throws++
    before = M.points(w)
  }
  // the bat that has done its work stays where it is
  function landed(w, who) {
    if (!w?.bat) return
    w.finish(5)
    M.tidy(w)
    old[who].push(w.bat)
    w.bat = null
    slow = 1
  }
  /** nothing that counts can change any more: who is out and runs on may do so */
  const settled = (w) =>
    w.still ||
    (w.t > 0.9 &&
      w.pins.every((p) => p.gone || p.sleep || (M.edge(p) > 0.35 && !M.cost(p))) &&
      (w.bat.sleep || M.edge(w.bat) > 0.5))
  function verdictOf(body) {
    const { out, last: tail_, left: rest } = tale,
      priest = near.pins.findIndex((p) => M.cost(p) === 1)
    most = Math.max(most, out)
    if (slip) {
      act_(AINO, 'oops', 2)
      return say(AINO, 'slip')
    }
    if (dare) rests = out >= 2
    if (tail_) return // that had its own moment
    if (out)
      ui.flash(
        !rest ? tr('All out', 'Kaikki ulos') : out === 1 ? tr('One out', 'Yksi ulos') : tr(`${out} out`, `${out} ulos`),
        'good',
        1300
      )
    if (out >= 4 || (!rest && out)) {
      cheer(out >= 6 || !rest ? 2.4 : 1.6)
      say(IIDA, rest ? 'many' : 'strike')
    } else if (out >= 2) {
      act_(AINO, 'clap', 1.5, 0.1)
      if (throws % 2) say(VEETI, 'some')
    } else if (!out) {
      act_(throws % 2 ? IIDA : AINO, 'oops', 1.3)
      say(throws % 2 ? IIDA : OSKARI, body.z < M.BACK - 1.5 ? 'over' : body.z > M.FRONT ? 'short' : 'none')
    } else if (!taught.has('pappi') && priest < 0) say(VEETI, 'one')
    if (priest >= 0 && !taught.has('pappi') && !dare) {
      taught.add('pappi')
      tagged = priest
      if (out < 4) say(OSKARI, 'pappi')
    }
    if (dare) say(OSKARI, rests ? 'dared' : 'coward')
  }
  /** they shout and jump, each a moment after the other; the captain of the other side holds his head */
  function cheer(time = 1.8) {
    act_(AINO, 'cheer', time, 0.05)
    act_(IIDA, 'cheer', time * 0.9, 0.16)
    act_(VEETI, 'cheer', time * 0.8, 0.28)
    act_(OSKARI, 'oops', time, 0.12)
    knocks.shout('jee', 0.34, [0, 2, 3])
    knocks.claps(0.13, time)
  }
  function next() {
    const n = M.ROUNDS[round].bats
    tagged = -1
    hush(false)
    if (cast[VEETI].rest === 'drum') cast[VEETI].rest = cast[VEETI].pose = 'mug'
    if (!round) {
      if (left() && used[0] < n) return ready()
      round = 1
      type = 'sweep'
      // not the order of the last match
      const open = Object.keys(M.SETS).filter((s) => s !== 'warm' && s !== lastSet)
      fresh((lastSet = open[seed % open.length]))
      think()
      aside()
      view = 0
      score()
      ui.keys()
      say(OSKARI, 'duel', 2.6)
      ui.flash(tr('The match', 'Ottelu'), '', 1500)
      return go('set')
    }
    if (!left() || used[0] >= n) return over()
    // turns: the students first, so that the last bat is the player's
    if (used[1] <= used[0] && M.points(theirs) && used[1] < n) {
      if (!rests) return theirTurn()
      used[1]++ // they gave their word
      rests = false
    }
    ready()
  }
  // the player waits behind the camera
  function aside() {
    me.throwing = false
    me.bat.visible = false
    me.group.visible = false
  }
  function theirTurn() {
    thrower = used[1] % 2 ? IIDA : OSKARI
    const f = cast[thrower]
    stand(f, [-STANCE.sweep[0], M.FRONT - 0.5], -STANCE.sweep[0], 0)
    f.pose = ''
    f.todo = null
    f.until = 0
    f.throwing = true
    f.bat.visible = true
    f.shot.u = -1
    f.shot.power = 0
    aside()
    ui.keys()
    score()
    view = 0
    go('their')
  }
  function back() {
    const f = cast[thrower]
    f.throwing = false
    f.bat.visible = false
    place(thrower)
  }
  function over() {
    const all = near.pins.length * 2,
      spare = bats(),
      they = M.points(theirs),
      r = M.verdict({ left: left(), all, theirs: they, bats: spare, theirBats: M.ROUNDS[1].bats - used[1] })
    if (helped > 3) r.stars = 0 // that was not the player
    const best = +readJSON(BEST, 0) || 0
    if (most > best && helped <= 3) write(BEST, String(most))
    const why =
      helped > 3
        ? tr('Somebody else threw your bats', 'Joku muu heitti karttusi')
        : r.stars === 3
          ? ''
          : !r.stars
            ? tr(
                `${Math.floor(all * 0.4)} points or fewer in the square earns a star`,
                `Tähden saa, kun neliöön jää enintään ${Math.floor(all * 0.4)} pistettä`
              )
            : !r.won && !r.even
              ? left() - they < 2
                ? tr('One more pin out would have won it', 'Yksi kyykkä lisää ulos olisi riittänyt voittoon')
                : tr(
                    `${Math.ceil((left() - they + 1) / 2)} more pins out would have won it`,
                    `${Math.ceil((left() - they + 1) / 2)} kyykkää lisää ulos olisi riittänyt voittoon`
                  )
              : r.clear
                ? tr('Win by a clear square for the third star', 'Kolmas tähti tulee voitosta ja tyhjästä neliöstä')
                : left() <= 2
                  ? tr('One pin stood between you and three stars', 'Yksi kyykkä jäi kolmannen tähden tielle')
                  : tr('Clear the square for the third star', 'Kolmas tähti tulee tyhjästä neliöstä')
    r.text = [
      tr(
        `You left ${left()} ${left() === 1 ? 'point' : 'points'}, the students ${they}`,
        `Sinulle jäi ${left()} ${left() === 1 ? 'piste' : 'pistettä'}, opiskelijoille ${they}`
      ) + (left() || !spare ? '' : tr(`, ${spare} ${spare > 1 ? 'bats' : 'bat'} unused`, `, ${spare} karttua säästyi`)),
      most > 1 &&
        (most > best
          ? tr(`Your biggest hit ever: ${most} pins with one bat`, `Ennätysheittosi: ${most} kyykkää yhdellä kartulla`)
          : tr(
              `Biggest hit ${most} pins, your record is ${best}`,
              `Paras heitto ${most} kyykkää, ennätyksesi on ${best}`
            )),
      why
    ].filter(Boolean)
    end_ = r
    hush(false)
    ui.keys()
    ui.say()
    me.throwing = false
    me.bat.visible = false
    me.group.visible = true
    for (const f of cast) {
      f.todo = null
      f.until = 0
      f.rest = ''
    }
    // the two side by side across the picture, the others behind the gaps
    stand(me, [0.23, -4.31], 0.2, -3.6)
    stand(cast[OSKARI], [-0.13, -3.79], 0.35, -4.2)
    stand(cast[AINO], [-1.24, -3.35], 1, -3.6)
    stand(cast[IIDA], [0.3, -5.4], 0.9, -3.6)
    stand(cast[VEETI], [-1.05, -5.1], 1, -3.6)
    fresh_ = undefined
    if (r.won) {
      fresh_ = helped > 3 ? undefined : award()
      if (left()) knocks.shout('jee', 0.3, [0, 2, 3])
      act_(AINO, 'cheer', 9)
      act_(IIDA, 'cheer', 3, 0.2)
      act_(VEETI, 'clap', 9, 0.1)
      cast[OSKARI].pose = 'wear'
      cast[OSKARI].raise = 0
      cast[OSKARI].until = clock + 2.75
      me.pose = ''
      knocks.claps(0.15, 3.4)
    } else {
      stand(cast[OSKARI], [-0.35, -3.5], 1.2, -3.3)
      stand(me, [0.28, -4.4], 1.1, -3.1)
      act_(OSKARI, r.even ? 'clap' : 'cheer', 2.2)
      act_(IIDA, r.even ? 'clap' : 'cheer', 2, 0.15)
      act_(VEETI, 'clap', 3, 0.1)
      act_(AINO, 'clap', 3, 0.4)
      me.pose = r.even ? 'clap' : 'oops'
      me.until = clock + 1.7
      knocks.shout(r.even ? 'ooh' : 'jee', 0.22, [0, 1, 2])
    }
    say(OSKARI, r.won ? 'won' : r.even ? 'even' : 'lost', 5)
    ui.flash(
      r.won
        ? tr('You won', 'Voitit')
        : r.even
          ? tr('A draw', 'Tasapeli')
          : tr('The students won', 'Opiskelijat voittivat'),
      r.won ? 'good' : '',
      1900
    )
    view = 0
    go('over')
  }

  // ---- one picture
  let idle_ = 0
  const step = (w, dt) => {
    const b = w.bat
    if (b && !b.sleep && Math.hypot(b.vx, b.vz) > 5) {
      tail.unshift([b.x, b.y, b.z, [...b.q], w.t])
      while (tail.length > 2 && w.t - tail[tail.length - 2][4] > 0.05) tail.pop()
    } else if (tail.length) tail.pop()
    w.run(dt * slow)
    if (!w.hits.length) return
    const far = phase === 'idle' ? clamp((idle_ - 6) / 40, 0.1, 1) : w === theirs ? 0.1 : 0.06,
      side = w === theirs ? -1 : 1
    for (const h of w.hits) {
      const x = side * h.x,
        z = w === theirs ? M.FRONT - h.z : h.z
      if (h.wood && h.bat) {
        if (!struck) {
          struck = 1e-4
          jolt = Math.max(jolt, clamp(h.v / 16, 0.15))
          for (const f of cast) f.wince = clock + 0.3
        }
        if (h.v > 4) props.bits.burst(5, x, 0.14, z, 0, 1.6, side * b.vz * 0.16, true)
        props.bits.burst(Math.min(16, 3 + h.v), x, 0.02, z, side * b.vx * 0.2, 1.9, side * b.vz * 0.2)
      } else if (!h.wood && h.v > 0.6) {
        props.bits.burst(
          Math.min(26, h.bat ? 8 + h.v * 7 : h.v * 2),
          x,
          0.01,
          z,
          side * b.vx * 0.22,
          1.2 + h.v * 0.3,
          side * b.vz * 0.22
        )
        if (h.bat) jolt = Math.max(jolt, 0.18)
      }
    }
    if (idle_ < 60) knocks.hits(w.hits, far, slow)
    w.hits.length = 0
  }
  const mark = () => {
    const a = aim + sway,
      show = phase === 'aim' || phase === 'hold'
    lane.visible = show
    bar.visible = show && phase === 'hold'
    if (!show) return
    const far = phase === 'hold' ? M.landing(power, type) : 7.9,
      s = Math.sin(a),
      c = Math.cos(a),
      pop = 1 + 0.35 * Math.exp(-popped * 9) * (on ? 1 : 0),
      lay = (o, f) => {
        const p = o.geometry.attributes.position,
          q = o.geometry.userData.flat
        for (let i = 0; i < p.count; i++) {
          const [lx, lz] = f(q[i * 3], q[i * 3 + 2]),
            x = s * -lz + c * lx,
            z = c * lz + s * lx
          p.setXYZ(i, x, ground(x, z) + 0.028, z)
        }
        p.needsUpdate = true
      }
    lay(lane, (x, z) => [x, mix(-1.6, -far + 0.16, 0.5 - z)])
    if (bar.visible) lay(bar, (x, z) => [x * pop, z * pop * (type === 'lob' ? 1.3 : 1) - far])
    const col = on ? 0x6df2a8 : snow ? 0xd96a00 : 0xffc24a
    bar.material.color.set(col)
    lane.material.color.set(snow ? 0xd96a00 : 0xffc24a)
    lane.material.opacity = phase === 'hold' ? 0.3 : 0.5
  }
  let popped = 1
  function draw() {
    // pins that were knocked out stay where they lie
    ;[near, theirs].forEach((w, far) => {
      const m = props.pins[far],
        n = w ? w.pins.length : 0
      for (let i = 0; i < n; i++) {
        // being set up: they come down one after the other
        const u = clamp((1.35 - drop - i * 0.055) / 0.22)
        props.lay(m, i, w.pins[i], far, drop > 0 ? (1 - u) * (1 - u) * 0.35 : 0)
      }
      props.done(m, n)
      const b = props.bats[far]
      let k = 0
      for (const q of old[far].slice(-7)) props.lay(b, k++, q, far)
      // what the player has left lies ready beside the crate
      if (!far && phase !== 'idle' && phase !== 'over')
        for (let i = 1; i < bats() + (near.bat ? 1 : 0); i++) props.lay(b, k++, M.ready(1.75 + i * 0.15, -2.1), 0)
      if (w?.bat) props.lay(b, k++, w.bat, far)
      props.done(b, k)
    })
    // the blur: where the bat was a few milliseconds ago, the same in slow motion and at full speed
    const w = w_(),
      ghosts = []
    if (w?.bat && tail.length > 1)
      for (let i = 1, k = 0; i < 6; i++) {
        const t = w.t - i * 0.008
        while (k < tail.length && tail[k][4] > t) k++
        if (k >= tail.length) break
        const b = k ? tail[k - 1] : [w.bat.x, w.bat.y, w.bat.z, w.bat.q, w.t],
          a = tail[k],
          u = clamp((t - a[4]) / Math.max(1e-5, b[4] - a[4])),
          turn = a[3].reduce((n, v, j) => n + v * b[3][j], 0) < 0 ? -1 : 1,
          q = a[3].map((v, j) => mix(v * turn, b[3][j], u)),
          long = Math.hypot(...q)
        ghosts.push([mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u), q.map((v) => v / long)])
      }
    props.trail(ghosts, w === theirs)
  }
  const setting = (dt) => {
    if (drop <= 0) return
    drop -= dt
    const i = Math.min(near.pins.length - 1, Math.floor((1.35 - drop - 0.22) / 0.055))
    if (i > dropped) {
      dropped = i
      if (idle_ < 40) knocks.play('pin', 0.13 * clamp(1 - idle_ / 40), 0.95 + 0.25 * near.pins[i].y)
    }
  }
  const w_ = () => (phase === 'their' || phase === 'theirs' || phase === 'shown' ? theirs : near)
  const things = []
  function crowd(dt) {
    const w = w_(),
      b = w?.bat,
      far = w === theirs
    if (b) batAt.set(far ? -b.x : b.x, b.y, far ? M.FRONT - b.z : b.z)
    else batAt.set(0, 0.2, far ? 0 : M.FRONT - 0.5)
    world(batAt.x, batAt.y, batAt.z, v_)
    things.length = 0
    cast.forEach((f, i) => mind(f, i))
    for (const f of me ? [...cast, me] : cast) {
      if (f === me && f.until && clock > f.until) {
        f.pose = ''
        f.until = 0
      }
      f.at = v_
      if (phase === 'over') f.at = f === me ? (end_?.won ? cast[OSKARI].head(V()) : null) : me.head(V())
      else if (f.aside > clock && !(b && !b.sleep)) f.at = (cast[f.to] === f ? me : cast[f.to])?.head(V()) || v_
      // who sees a bat come ducks, and nobody is ever hit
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
      if (f.group.visible) {
        f.update(dt)
        const p = f.group.position
        things.push([p.x, p.z, 0.17, 0, 1.75])
      }
    }
  }
  function light(camera) {
    const u = U.uNight.value,
      p = clamp((u - 0.15) / 0.6)
    lawn.visible = p > 0
    props.glass.emissiveIntensity = p * 5
    if (p) {
      const w = w_()
      if (w?.bat)
        for (const s of [-0.5, -0.1, 0.1, 0.3]) {
          const q = w.bat,
            x = q.x + q.a[0] * s,
            z = q.z + q.a[2] * s,
            y = q.y + q.a[1] * s
          things.push([
            w === theirs ? -x : x,
            w === theirs ? M.FRONT - z : z,
            s < -0.2 ? 0.03 : 0.07,
            y - 0.05,
            y + 0.05
          ])
        }
      for (const q of w?.pins || []) {
        const h = PIN.r + (PIN.h / 2 - PIN.r) * Math.abs(q.a[1])
        things.push([w === theirs ? -q.x : q.x, w === theirs ? M.FRONT - q.z : q.z, PIN.r, q.y - h, q.y + h])
      }
    }
    shine(
      root,
      props.lamps,
      p,
      [1, 1.7].map((k) => 1 + 0.05 * Math.sin(clock * 7.3 * k) + 0.04 * Math.sin(clock * 12.1 * k + 1)),
      camera,
      things,
      ground
    )
  }
  function season() {
    if (snow === S.snow) return
    snow = S.snow
    props.season(snow)
    for (const f of me ? [...cast, me] : cast) f.season(snow)
  }
  // a and the camera turn about the place where the bat leaves the hand
  const turned = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]
  function turnMe() {
    const a = aim + sway * 0.6,
      [x, z] = turned(...STANCE[dare ? 'back' : type], a)
    me.group.position.set(x, ground(x, z), z)
    me.group.rotation.y = Math.PI - a
  }

  const begin = async () => {
    if (asked && me && dressed !== !!S.snow) unload()
    if (!asked) await people()
    while (!me) await new Promise((r) => setTimeout(r, 50))
    for (const f of [...cast, me]) {
      f.calm()
      f.capped(false)
      f.group.visible = true
      f.until = 0
      f.todo = null
      if (f.bat) f.bat.visible = false
    }
    cast.forEach((f, i) => {
      place(i)
      f.rest = ['', 'fold', 'mug', 'mug'][i]
      f.pose = f.rest
    })
    sew()
    knocks.ok() // the sounds are made while the screen is dark
    cam0 ??= S.cam
    S.cam = 0 // the player is drawn by the game
    ctx.freeze = true
    screen = new Screen(ui.stage)
    seed = ((Math.random() * 1e6) | 0) + 1
    round = 0
    aim = sway = power = 0
    pressed = ''
    type = 'sweep'
    dare = rests = slip = false
    daring = 1 + (seed % 3)
    plan = hands = tale = end_ = null
    slow = 1
    idle_ = jolt = most = 0
    tagged = -1
    taught.clear()
    throws = lazy = helped = 0
    props.bits.clear()
    fresh('warm')
    season()
    turnMe()
    me.throwing = true
    me.bat.visible = true
    me.shot.type = type
    view = 0
    score()
    say(IIDA, 'welcome', 1.6)
    go('hello')
  }
  let cam0 = null
  function update(dt) {
    clock += dt
    t += dt
    popped += dt
    frame = performance.now()
    season()
    ponder()
    setting(dt)
    sway = (0.005 * Math.sin(clock * 1.25) + 0.0035 * Math.sin(clock * 2.3 + 1)) * (round ? 1 : 0.5)
    if (act.tap) pressed = phase
    if (act.hold || act.x || act.y || phase !== 'aim') lazy = act.hold || act.x || act.y ? 0 : lazy
    else if ((lazy += dt) > patience[helped ? 1 : 0]) return help()
    if (phase === 'hello') {
      if (t > 1.9 || (act.tap && t > 0.3)) ready()
    } else if (phase === 'set') {
      if (t > 2 || (act.tap && t > 0.5)) next()
    } else if (phase === 'aim' || phase === 'hold') aiming(dt)
    else if (phase === 'release') {
      me.shot.u = clamp(t / WIND) * 0.5
      if (slip || t >= WIND) leave()
    } else if (phase === 'fly') flying(dt)
    else if (phase === 'show') {
      me.throwing = t < 0.3
      if (near.bat && !near.still) step(near, dt)
      const long = tale?.out >= 4 ? 2.1 : 1.45
      if (t > long || (act.tap && t > 0.3)) {
        landed(near, 0)
        slip = false
        screen.word()
        next()
      }
    } else if (phase === 'their') {
      const shot = result(t > 0.45 ? plan : plan?.out !== undefined ? plan : null)?.shot,
        f = cast[thrower]
      if (shot) {
        f.shot.type = shot.type
        f.shot.power = ease(t / 0.75)
        if (t > 0.9) f.shot.u = clamp((t - 0.9) / WIND) * 0.5
        if (t > 0.9 + WIND) {
          f.bat.visible = false
          away(M.launch(shot), theirs, 1)
          const c = theirs.clone()
          hands = [{ go: M.story(c), out: undefined }]
          knocks.whoosh(0.12)
          knocks.play('huh', 0.12, thrower === IIDA ? 1.7 : 1, { cut: 1800 })
          go('theirs')
        }
      } else if (t > 1.2) {
        back()
        ready()
      }
    } else if (phase === 'theirs') {
      cast[thrower].shot.u = 0.5 + 0.5 * clamp(t / 0.3)
      cast[thrower].throwing = t < 0.9
      if (struck) struck += dt
      const big = struck && result(hands?.[0])?.out >= 3
      slow += ((big && struck < 0.32 ? 0.16 : 1) - slow) * (1 - Math.exp(-dt * (big && struck < 0.32 ? 60 : 6)))
      step(theirs, dt)
      if (settled(theirs) || theirs.t > 2.6) {
        const { out } = result(hands?.[0]) || { out: 0 }
        landed(theirs, 1)
        ui.flash(
          out
            ? tr(`Students: ${out} out`, `Opiskelijat: ${out} ulos`)
            : tr('Students: nothing', 'Opiskelijat: ei mitään'),
          '',
          1100
        )
        act_(thrower, out > 1 ? 'cheer' : out ? '' : 'oops', 1.2)
        if (out > 2) {
          knocks.shout('jee', 0.2, [thrower, VEETI])
          knocks.claps(0.1, 0.9)
        } else if (!out) knocks.shout('ooh', 0.16, [thrower, VEETI])
        if (used[1] % 2) say(thrower, out > 1 ? 'theirsGood' : 'theirsBad', 1.9)
        hands = null
        plan = null
        score()
        go('shown')
      }
    } else if (phase === 'shown') {
      if (t > 1.05 || (act.tap && t > 0.3)) {
        back()
        ready()
      }
    } else if (phase === 'over') ending()
    jolt *= Math.exp(-dt * 7)
    mark()
    draw()
    crowd(dt * (phase === 'fly' || phase === 'theirs' ? Math.max(slow, 0.25) : 1))
  }
  function aiming(dt) {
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
      knocks.play('tick', 0.05, 0.6)
    }
    if (last()) drums(dt)
    if (phase === 'hold') {
      hold += dt
      power = M.swing(hold, dare ? 0.86 : round ? 1 : 1.25)
      // the bar has reached the pins: seen, and heard as one small knock
      const a = aim + sway,
        far = M.landing(power, type),
        was = on
      on =
        type === 'sweep'
          ? power > M.GREEN[0] && power < M.GREEN[1]
          : near.pins.some((p) => M.cost(p) && Math.hypot(p.x - Math.sin(a) * far, p.z + Math.cos(a) * far) < 0.42)
      if (on && !was) {
        popped = 0
        knocks.play('tick', 0.16)
      }
      if (!act.hold) {
        if (hold < 0.14) {
          power = 0
          me.shot.power = 0
          go('aim') // a touch of the key is no throw
        } else letGo()
      } else if (hold > M.TIRED) {
        slip = true
        letGo()
      }
    }
    me.shot.power = power
    turnMe()
  }
  function letGo() {
    me.shot.u = 0
    hush(true, last()) // a breath of silence, until wood meets wood
    if (!slip) dice()
    // the click of a throw that left the hand at the right moment
    if (on && type === 'sweep' && Math.abs(power - 0.71) < 0.035) {
      knocks.play('tick', 0.3, 1.34)
      knocks.play('tick', 0.22, 2, { at: 0.05 })
      jolt = 0.25
    }
    go('release')
  }
  function leave() {
    me.bat.visible = false
    ui.keys()
    if (slip) {
      away(M.slip(M.dice(seed + throws * 7)), near, 0)
      tale = M.all(M.story(near.clone()))
      me.throwing = false
      me.pose = 'duck'
      me.until = clock + 1.5
      knocks.shout('oi', 0.3, [0, 1, 3])
    } else {
      const k = kindest()
      away(M.launch(k.shot), near, 0)
      tale = k.o
      knocks.play('huh', 0.16 + 0.2 * power)
    }
    hands = null
    knocks.whoosh(0.2 + 0.25 * power, type === 'lob' ? 2 : 3)
    go('fly')
  }
  const tense = () => tale?.last && near.t > tale.last.t0 && near.t < tale.last.t1
  function flying(dt) {
    me.shot.u = 0.5 + 0.5 * clamp(t / 0.3)
    me.throwing = t < 1.2 && !slip
    if (struck) {
      if (struck < 0.001) hush(false)
      struck += dt
    }
    // time holds its breath when many pins fly, and again when one of them cannot decide
    const big = tale.out >= 3,
      stop = struck && struck < (big ? 0.55 : 0.12),
      edge_ = tense()
    if (edge_) hush(true, true)
    const want = stop ? (big ? 0.09 : 0.25) : edge_ ? 0.34 : struck || slip || type === 'lob' ? 1 : 0.8
    slow += (want - slow) * (1 - Math.exp(-dt * (want < slow ? 60 : 7)))
    step(near, dt)
    if (tale.last && near.t >= tale.last.t1 && !told) {
      told = true
      hush(false)
      const c = tale.last.cost
      if (!c) {
        ui.flash(tr('Out', 'Ulos'), 'good', 1300)
        cheer(1.6)
        say(throws % 2 ? VEETI : AINO, 'tailOut')
      } else {
        if (c === 1) {
          tagged = tale.last.i
          taught.add('pappi')
        }
        knocks.shout('ooh', 0.32)
        act_(AINO, 'oops', 1.5)
        act_(IIDA, 'oops', 1.4, 0.15)
        act_(OSKARI, 'cheer', 1, 0.3)
        say(OSKARI, c === 1 && !lined ? 'pappi' : 'tailIn')
        lined ||= c === 1
      }
    }
    if ((settled(near) && (!tale.last || told)) || near.t > 4.4 || (near.t > 1.2 && act.tap)) {
      hush(false)
      verdictOf(near.bat)
      told = false
      score()
      think()
      go('show')
    }
  }
  let told = false,
    lined = false
  // the last bat: one drums on the crate with both hands, faster while the arm goes back, and a heart under it
  function drums(dt) {
    const f = cast[VEETI],
      v = phase === 'hold' ? 0.16 + 0.16 * power : 0.11
    beat += dt * (phase === 'hold' ? 3.2 + 4.2 * power : 2.6)
    f.drum = beat
    if (Math.floor(beat) === Math.floor(beat - dt * 2)) return
    const n = Math.floor(beat)
    if (n === counted) return
    counted = n
    knocks.play('crate', v * (n % 2 ? 0.7 : 1), n % 2 ? 1.12 : 1, { pan: 0.4 })
    if (n % 4 < 2) knocks.play('boom', v * (n % 4 ? 0.7 : 1), 0.8)
  }
  let counted = -1
  function ending() {
    const o = cast[OSKARI]
    if (end_?.won) {
      // the captain puts his white cap on the head of who beat him
      o.raise = ease((t - 0.7) / 0.9) - 0.1 * ease((t - 1.75) / 0.4)
      const held = t < 2.25
      me.capped(!held)
      hat.visible = held
      if (held) {
        o.cap?.(hat)
      } else if (!hat.done) {
        hat.done = true
        knocks.play('turf', 0.12, 2.2)
        knocks.shout('jee', 0.38)
        me.pose = 'cheer'
        me.until = 0
        o.until = 0
        o.todo = null
        act_(OSKARI, 'clap', 6, 0.25)
        act_(IIDA, 'cheer', 4, 0.1)
      }
    }
    if ((t > (end_?.won ? 4.3 : 3.2) || (act.tap && t > 1)) && end_) {
      const r = end_
      end_ = null
      if (r.won) me.capped(true)
      hat.visible = false
      screen.patches(fresh_)
      if (fresh_ !== undefined) {
        setTimeout(() => knocks.play('crate', 0.3, 1.5), 640)
        r.text[1] = tr(`New patch: ${PATCHES[fresh_][1]}`, `Uusi haalarimerkki: ${PATCHES[fresh_][1]}`)
      }
      finish({ stars: r.stars, score: r.score, lines: r.text })
    }
  }
  const hat = new T.Group()
  hat.visible = false
  root.add(hat)
  let hurry = 0
  // nobody at the keys: a friend throws, so that the match comes to an end
  const patience = [45, 9]
  function choose(k) {
    if (dare) return
    type = me.shot.type = k
    knocks.play('tick', 0.08, k === 'lob' ? 1.2 : 0.8)
    if (k === 'lob') {
      if (!taught.has('ring')) say(AINO, 'ring', 5)
      taught.add('ring')
      taught.add('lob')
    }
    keys()
  }
  function help() {
    const shot = M.attempt(near, M.dice(seed + throws), 0)
    if (!shot) return
    if (!helped++) say(AINO, 'help')
    lazy = 0
    ;({ type, aim, power } = shot)
    if (dare) type = 'sweep'
    sway = 0
    me.shot.type = dare ? 'back' : type
    me.shot.power = power
    turnMe()
    letGo()
  }
  // where the camera wants to be: eye1, at1. Gives [fov, how fast it goes there]
  const LOOK = {
    hello() {
      // along the grass past the pins, up to the thrower
      const k = ease(t / 1.9)
      eye1.set(mix(1.5, OVER.sweep, k), mix(0.35, 1.5, k), mix(-5.9, 2.35, k * k))
      at1.set(mix(-0.1, 0.05, k), mix(0.2, 0.25, k), -8.6)
      return [mix(44, 34, k), 30]
    },
    set() {
      const k = ease(t / 2)
      eye1.set(mix(1.6, 1.1, k), mix(0.5, 0.3, k), mix(-5.6, -6.3, k))
      at1.set(0, 0.16, -8.4)
      return [44, 30]
    },
    aim() {
      const a = aim + sway * 0.5,
        h = phase === 'aim' ? 0 : ease(power),
        k = last() ? 0.5 : 0
      let [x, z] = turned(OVER[dare ? 'back' : type], 2.95 + 0.2 * h - k, a)
      eye1.set(x, 1.52 - 0.14 * h, z)
      ;[x, z] = turned(0.12, -9, a)
      at1.set(x, 0.34, z)
      if (phase === 'release') {
        eye1.z -= 0.5 * clamp(t / WIND) ** 2
        eye1.y -= 0.2 * clamp(t / WIND) ** 2
      }
      return [(last() ? 31 : 33) - 2 * h, phase === 'release' ? 40 : 11]
    },
    fly() {
      const b = near.bat,
        a = tale?.aim ?? aim
      if (slip) {
        // after the bat that slipped, past the one who ducks
        eye1.set(1.5, 1.65, -3.1)
        at1.set((b?.x ?? 0) * 0.5 - 1.3, 0.6 + (b?.y ?? 0) * 0.45, 1.6)
        return [52, 9]
      }
      if (tense() || (told && phase === 'fly')) {
        // down to the one that still moves, with the line between it and us
        const p = near.pins[tale.last.i],
          side = Math.abs(p.x) > Math.abs(p.z + 10.5) ? Math.sign(p.x) : 0
        eye1.set(side ? p.x - side * 0.5 : p.x * 0.8, 0.3, side ? p.z + 1.15 : Math.max(p.z + 1.3, -7.3))
        at1.set(p.x, 0.07, p.z)
        return [40, 7]
      }
      const far = b ? clamp(-(b.z + 0.5) / 7.5) : 1
      if (type === 'lob' && !struck && near.t < 2) {
        const [x, z] = turned(0.35, mix(2.3, -6.6, ease(far)), a)
        eye1.set(x, mix(1.5, 1.25, far), z)
        at1.set(b.x, mix(0.5, 0.15, far) + b.y * 0.55 * (1 - far), Math.min(-4, b.z - 1.5))
        return [42, 20]
      }
      const rise = ease((struck - 0.95) / 0.9) * (struck ? 1 : 0) + (struck ? 0 : ease((near.t - 0.75) / 0.8)),
        [x, z] = turned(
          mix(OVER[dare ? 'back' : type], 0.12, ease(far * 1.5)),
          mix(2.3, -6.55, far ** 0.85) - 0.3 * clamp(struck / 0.6),
          a
        )
      eye1.set(mix(x, x * 0.6, rise), mix(mix(1.4, 0.3, ease(far * 1.5)), 1.5, rise), mix(z, -6.1, rise))
      const [lx, lz] = turned(0, -9.4, a)
      at1.set(mix(lx, 0, rise), mix(mix(0.3, 0.42, far), 0, rise), mix(lz, -9.3, rise))
      return [mix(mix(36, 46, far), 48, rise), struck || rise ? 12 : 26]
    },
    show() {
      if (tagged >= 0) {
        const p = near.pins[tagged]
        eye1.set(p.x * 0.7, 0.75, Math.max(p.z + 2, -7))
        at1.set(p.x, 0.05, p.z)
        return [44, 5]
      }
      // over what is left, close enough that it fills the picture
      const b = left() ? M.best(near) : null
      eye1.set((b?.x ?? 0) * 0.35, left() ? 1.25 : 1.5, -5.75)
      at1.set((b?.x ?? 0) * 0.45, left() ? 0.05 : 0.75, left() ? -9 : -11.4)
      return [48, 3.2]
    },
    their() {
      // low behind their pins: the bat comes at us
      eye1.set(0.95, 0.42, 2.75 - 0.2 * clamp(t))
      at1.set(0.1, 0.62, -3.5)
      return [36, 30]
    },
    theirs() {
      eye1.set(0.95, 0.42, 2.55)
      at1.set(0.1, 0.4, -2)
      return [mix(36, 46, clamp(struck * 4)), 9]
    },
    shown() {
      eye1.set(0.9, 1.35, 3.2)
      at1.set(0, 0, 0)
      return [46, 4]
    },
    over() {
      const k = ease(t / 4)
      // from the side, so that the hands, the cap and both faces are seen
      eye1.set(mix(2.5, 2.05, k), mix(1.35, 1.5, k), mix(-2.3, -2.75, k))
      at1.set(0.05, 1.58, -4.05)
      return [mix(46, 40, k), 30]
    }
  }
  LOOK.hold = LOOK.release = LOOK.aim
  function camera(cam, dt) {
    if (!screen) return false
    // while a card is open nobody calls update(), but people breathe
    if (performance.now() - frame > 60) {
      clock += dt
      if (phase === 'over') t += dt
      jolt = 0
      crowd(dt)
    }
    let [fov, soft_] = LOOK[phase]?.() || [45, 9]
    if (ctx.camera.aspect < 1) fov = Math.min(68, fov * 1.5)
    if (!view) {
      eye.copy(eye1)
      at.copy(at1)
      cam.fov = fov
      view = 1
    }
    const k = 1 - Math.exp(-dt * soft_)
    eye.lerp(eye1, k)
    at.lerp(at1, k)
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 9))
    // a knock goes through the ground to the camera; the heart of the last bat too, hardly seen
    const n = performance.now() / 1000,
      j = jolt * jolt * 0.16 + (hushed && phase === 'hold' ? 0.0025 * power : 0)
    world(eye.x + j * Math.sin(n * 71), Math.max(0.16, eye.y + j * Math.sin(n * 89 + 1)), eye.z, cam.position)
    cam.up.set(j * Math.sin(n * 53) * 0.5, 1, 0)
    cam.lookAt(world(at.x + j * 2 * Math.sin(n * 63), at.y, at.z, v_))
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    light(cam)
    props.bits.update(Math.min(dt, 0.05) * (phase === 'fly' || phase === 'theirs' ? slow : 1), look4(cam))
    const p = phase === 'show' || phase === 'fly' ? near.pins[tagged] : null
    if (p) {
      world(p.x, p.y + 0.06, p.z, v_).project(cam)
      screen.word(
        tr('pappi: on the line, 1 point', 'pappi: viivalla, 1 piste'),
        (v_.x * 0.5 + 0.5) * innerWidth,
        (0.5 - v_.y * 0.5) * innerHeight
      )
    } else screen.word()
  }
  // the turn of the camera in the space of the field, for powder that always faces us
  const rootTurn = root.quaternion.clone().invert(),
    look4 = (cam) => q_.copy(rootTurn).multiply(cam.quaternion)

  // ---- between the games the students throw by themselves
  let rest = 2,
    turn_ = 0
  function rehearse() {
    lane.visible = bar.visible = hat.visible = false
    if (me) {
      me.group.visible = false
      me.capped(false)
      me.calm()
    }
    cast.forEach((f, i) => {
      f.calm()
      place(i)
      f.until = 0
      f.todo = null
      f.rest = ['', 'fold', 'mug', 'mug'][i]
      f.pose = f.rest
      if (f.bat) f.bat.visible = false
    })
    phase = 'idle'
    round = 1
    fresh('pairs')
    theirs = null
    drop = 0
    rest = 2.5
    plan = hands = tale = null
    slow = 1
    props.bits.clear()
    if (cast[OSKARI]) stand(cast[OSKARI], [STANCE.sweep[0], 0.5], STANCE.sweep[0])
  }
  function idle(dt, d) {
    idle_ = d
    root.visible = d < 170
    if (!root.visible) return dark()
    clock += dt
    if (asked && me && dressed !== !!S.snow) unload()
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
      light(ctx.camera)
      draw()
      return
    }
    setting(dt)
    const f = cast[OSKARI]
    if (f) {
      if (near.bat) {
        f.shot.u = clamp(f.shot.u + dt / 0.55)
        if (f.shot.u >= 1) f.throwing = false
        step(near, dt)
        if (near.still || near.t > 4) {
          const n = near.pins.filter((p) => !p.gone).length
          landed(near, 0)
          old[1].push(...old[0].splice(0))
          const out = n - near.pins.filter((p) => !p.gone).length
          act_([AINO, VEETI, IIDA][turn_ % 3], out > 1 ? 'cheer' : out ? 'clap' : 'oops', 1.8)
          rest = 3.5 + 3 * Math.random()
        }
      } else if (drop <= 0 && (rest -= dt) < 0) {
        if (M.points(near) < 7 || old[1].length > 6) {
          fresh('pairs')
          theirs = null
          rest = 3
        } else if (!f.throwing) {
          f.next = M.attempt(near, M.dice(++turn_ * 31), 0.72)
          f.pose = ''
          f.todo = null
          f.throwing = true
          f.bat.visible = true
          f.shot.type = f.next.type
          f.shot.u = -1
          wind = 0
        } else {
          wind += dt
          f.shot.power = ease(wind / 0.9)
          if (wind > 1) f.shot.u = clamp((wind - 1) / WIND) * 0.5
          if (wind > 1 + WIND) {
            f.bat.visible = false
            near.throw(M.launch(f.next))
            near.hits.length = 0
            struck = 0
            tail.length = 0
            knocks.whoosh(0.16 * clamp(1 - d / 40))
          }
        }
      }
    }
    draw()
    crowd(dt)
    light(ctx.camera)
    props.bits.update(dt, look4(ctx.camera))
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
      if (k && k !== type && phase === 'aim') choose(k)
      return false
    },
    look(x) {
      if (phase !== 'aim' && phase !== 'hold') return
      aim = clamp(aim + x * 0.00062, -0.36, 0.36)
      if (x) lazy = 0
    },
    end() {
      hush(false)
      if (cam0 !== null) S.cam = cam0
      cam0 = null
      ctx.freeze = false
      screen?.root.remove()
      screen = null
      told = false
      rehearse()
    },
    patience,
    // for tests: the numbers of the match
    peek: () => ({
      phase,
      round,
      set,
      used: [...used],
      near,
      left: near ? left() : 0,
      theirs: theirs ? M.points(theirs) : 0,
      aim: aim + sway,
      power,
      type,
      dare,
      slow,
      struck,
      tale,
      best: near && M.best(near),
      powerFor: M.powerFor,
      knocks
    })
  }
}
