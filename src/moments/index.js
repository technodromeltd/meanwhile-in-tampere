import { Dialogue } from './dialogue.js'
import { Mesh, MeshBasicMaterial, RingGeometry } from 'three'
import { Foley } from './foley.js'
import { opened } from '../later.js'
import { fault } from '../guard.js'
import { readJSON, write } from '../store.js'
import { euros } from '../wallet.js'
import { tr } from '../words.js'
import { CARDS } from './list.js'
import { Panel } from './panel.js'
import { pay, better } from './score.js'

// The small games of the city. Each waits at its own place and is never in the way: a ring on the ground, one quiet line the first
// time somebody passes, and E opens a card that can be put away again. One folder a game: card.js says what it is and is always loaded,
// game.js is fetched when somebody comes near. docs/MINI_GAMES.md has the contract between this file and a game.
const KEY = 'tre-moments',
  NEAR = 170, // metres at which a game is fetched and may dress its place
  TELL = 42, // metres for the line that says it is there
  PASS = new Set(['KeyX', 'KeyH', 'KeyU']) // these keys keep their meaning in every game

export function moments(game) {
  const { S, W, K, input, scene, camera, sound, toast, money } = game,
    panel = new Panel((c) => key(c), input),
    saved = readJSON(KEY, {}),
    slots = CARDS.map((card) => ({
      card,
      fx: new Foley(sound, card.id),
      speech: new Dialogue(sound, card.id),
      d: Infinity,
      told: false,
      game: null,
      wait: null,
      again: 0
    })),
    act = { hold: false, tap: false, up: false, x: 0, y: 0 }
  let on = null, // the slot that is being played
    state = 'off', // off, card, play, pause, result
    busy = false,
    mouse = false,
    touch = false,
    acted = false, // whoever does nothing at all is not paid
    tapped = false, // a press shorter than one picture counts too
    since = 0,
    freeze = false,
    goal = null,
    scan = 0,
    best = null

  const ring = new Mesh(
    new RingGeometry(0.78, 0.94, 48).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: 0xffc24a, transparent: true, opacity: 0.8, depthWrite: false })
  )
  ring.visible = false
  ring.renderOrder = 4
  scene.add(ring)

  // what a game gets
  const own = {
    act,
    ui: panel,
    tr,
    /** the vehicle or the player stands still while this is true, the game itself goes on */
    set freeze(v) {
      freeze = v
    },
    get freeze() {
      return freeze
    },
    /** the yellow point on both maps, or nothing: goal(x, z, word) */
    goal(x, z, word = '') {
      goal = x === undefined ? null : [x, z, word]
    },
    /** the end: stars 0..3, lines: up to three short reasons for them, score: one number, the higher the better */
    finish
  }
  // some parts of the game come into being after this line, so they stay getters
  const ctx = Object.defineProperties(
    {},
    { ...Object.getOwnPropertyDescriptors(game), ...Object.getOwnPropertyDescriptors(own) }
  )
  const error = (slot, e) => {
    fault('game ' + slot.card.id, e)
    if (on === slot) quit('error')
  }
  function load(slot) {
    if (slot.game || S.time < slot.again) return slot.wait || Promise.resolve(slot.game)
    return (slot.wait ||= opened
      .then(() => slot.card.load())
      .then((m) => m.make(ctx, slot.fx, slot.speech))
      .then((g) => (slot.game = g))
      .catch((e) => {
        fault('game ' + slot.card.id, e)
        slot.again = S.time + 20
        slot.wait = null
        return null
      }))
  }
  const free = () => state === 'off' && !busy && !game.busy()
  const open = (card) => !card.open || card.open(S)
  const here = (card) => {
    const at = card.at?.(ctx)
    return at !== undefined
      ? at
      : S.mode === 'walk' &&
          Math.hypot(S.p.x - card.x, S.p.z - card.z) < (card.r || 3) &&
          Math.abs(S.p.y - W.ground(card.x, card.z, S.p.y)) < 2.5
  }
  function offer() {
    if (!free()) return
    for (const { card } of slots) if (open(card) && here(card)) return { t: 'moment', id: card.id, s: card.offer }
  }
  function use(n) {
    const slot = slots.find((s) => s.card.id === n.id)
    if (!slot || !free()) return
    on = slot
    state = 'card'
    load(slot)
    sound.start?.()
    slot.fx.load()
    panel.card(slot.card, saved[slot.card.id])
    since = performance.now()
    game.letGo()
  }
  async function start(again) {
    if (busy) return
    busy = true
    const slot = on
    panel.hideCards()
    await panel.dark(true)
    const g = await load(slot)
    if (on !== slot) {
      busy = false
      return panel.dark(false)
    }
    if (!g) {
      busy = false
      off()
      panel.dark(false)
      return toast(
        slot.card.name,
        tr('This could not be loaded. Try again in a moment.', 'Lataus ei onnistunut. Yritä hetken päästä uudelleen.')
      )
    }
    try {
      if (again) {
        slot.fx.stop()
        g.end?.('again')
      }
      freeze = false
      goal = null
      panel.clear()
      document.body.classList.add('moment')
      document.body.classList.toggle('moment-still', !slot.card.moving)
      slot.speech.open()
      await g.begin(!!again)
      state = 'play'
      acted = false
      tidy()
    } catch (e) {
      error(slot, e)
    }
    busy = false
    game.lock()
    setTimeout(() => panel.dark(false), 90)
  }
  function finish({ stars = 0, lines = [], score = stars } = {}) {
    if (state !== 'play') return
    state = 'result'
    // The last call can finish over the score. Leaving or restarting closes the mix.
    on.fx.stopBed()
    since = performance.now()
    game.letGo()
    const id = on.card.id,
      cents = acted ? pay(stars) : 0
    best = better(saved[id], { stars, score })
    const record = !!saved[id] && score > saved[id].score
    saved[id] = best
    write(KEY, JSON.stringify(saved))
    if (cents) money.add(cents)
    panel.result(on.card, { stars, lines, record, pay: cents ? '+' + euros(cents) : '' })
    for (let i = 0; i < Math.max(1, stars); i++)
      setTimeout(() => sound.bell(0.07, [660 + i * 220, 990 + i * 330]), 250 + i * 330)
  }
  function tidy() {
    game.letGo()
    Object.assign(act, { hold: false, tap: false, up: false, x: 0, y: 0 })
    mouse = touch = tapped = false
  }
  function off() {
    on?.speech.close()
    on?.fx.stop()
    on = null
    state = 'off'
    freeze = false
    goal = null
    panel.clear()
    panel.hideCards()
    document.body.classList.remove('moment', 'moment-still')
    tidy()
  }
  /** leave: 'done' after the result, 'left' in the middle, 'travel' when the player is taken elsewhere, 'error' */
  function quit(why) {
    if (!on) return
    const slot = on,
      played = state !== 'card'
    off()
    if (played)
      try {
        slot.game?.end?.(why)
      } catch (e) {
        fault('game ' + slot.card.id, e)
      }
  }
  async function leave(why) {
    if (busy) return
    busy = true
    await panel.dark(true)
    quit(why)
    busy = false
    game.lock()
    setTimeout(() => panel.dark(false), 90)
  }
  function pause() {
    if (state !== 'play' || busy) return
    state = 'pause'
    on.speech.close()
    on.fx.stop()
    since = performance.now()
    tidy()
    panel.pause(on.card)
    document.exitPointerLock?.()
  }
  // true: the key was for a game
  function key(c) {
    if (state === 'off') return false
    if (busy) return !PASS.has(c)
    const yes = c === 'KeyE' || c === 'Enter' || c === 'NumpadEnter',
      no = c === 'Escape' || c === 'Backspace',
      fresh = performance.now() - since < 350 // one press must not open and answer a card
    if (state === 'card') {
      if (!fresh && yes) start()
      if (no) {
        quit('card')
        game.lock()
      }
      return true
    }
    if (state === 'pause') {
      if (!fresh && yes) {
        state = 'play'
        on.speech.open()
        panel.hideCards()
        tidy()
        game.lock()
      } else if (!fresh && no) leave('left')
      return true
    }
    if (state === 'result') {
      if (performance.now() - since < 900) return true
      if (yes) start(true)
      if (no) leave('done')
      return true
    }
    if (c === 'Escape') {
      pause()
      return true
    }
    if (c === 'Space') tapped = true
    if (PASS.has(c)) return false
    acted = true
    try {
      if (on.game.key?.(c)) return true
    } catch (e) {
      error(on, e)
      return true
    }
    return !on.card.keys?.includes(c)
  }
  function look(x, y) {
    if (state === 'off') return false
    if (state === 'play' && on.game.look) {
      on.game.look(x, y)
      return true
    }
    return state !== 'play' || !on.card.moving
  }
  const down = (v) => (e) => {
    if (e.button === 0 && (e.pointerType ?? 'mouse') === 'mouse') {
      mouse = v && state === 'play' && !e.target.closest?.('button')
      tapped ||= mouse
    }
  }
  addEventListener('pointerdown', down(true))
  addEventListener('pointerup', down(false))
  panel.onHold = (v) => (touch = v)
  document.addEventListener('visibilitychange', () => document.hidden && pause())

  function update(dt) {
    if ((scan -= dt) < 0) {
      scan = 0.25
      look4()
    }
    for (const s of slots)
      if (s.game?.idle && s.d < NEAR * 1.3 && (s !== on || state === 'card'))
        try {
          s.game.idle(dt, s.d)
        } catch (e) {
          fault('game ' + s.card.id, e)
          s.game.idle = null
        }
    if (ring.visible) ring.material.opacity = 0.55 + 0.3 * Math.sin(S.time * 3)
    if (state !== 'play' || S.rest || S.settingsOpen || S.photo?.on) return
    const hold = !!(K.Space || mouse || touch),
      axis = (a, b, c, d, v) => Math.max(-1, Math.min(1, (K[a] || K[b] ? 1 : 0) - (K[c] || K[d] ? 1 : 0) + v))
    act.tap = (hold || tapped) && !act.hold
    act.up = !hold && (act.hold || tapped)
    tapped = false
    act.hold = hold
    act.x = axis('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft', input.x || 0)
    act.y = axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', -(input.y || 0))
    acted ||= hold || act.up || !!act.x || !!act.y
    try {
      on.game.update(dt)
      on?.speech.follow()
    } catch (e) {
      error(on, e)
    }
  }
  // who is near what: fetch it, show its ring, say once that it is there
  function look4() {
    let near = null
    for (const s of slots) {
      const { card } = s
      s.d = Math.hypot(S.p.x - card.x, S.p.z - card.z)
      if (S.play && s.d < NEAR && !card.late && open(card)) load(s)
      if ((!card.at || card.ring) && open(card) && s.d < 75 && (!near || s.d < near.d)) near = s
    }
    ring.visible = !!near && free() && S.mode === 'walk' && !S.photo?.on
    if (near && ring.visible) ring.position.set(near.card.x, W.ground(near.card.x, near.card.z) + 0.05, near.card.z)
    if (!S.play || !free() || S.mode !== 'walk' || performance.now() < (S.told || 0)) return
    const s = near?.d < TELL ? near : slots.find((q) => q.card.at && !q.told && q.card.tell?.(ctx))
    if (s && !s.told && open(s.card)) {
      s.told = true
      S.told = performance.now() + 6500
      toast(s.card.name, s.card.hint, 6500)
    }
  }
  const api = {
    offer,
    use,
    update,
    key,
    look,
    pause,
    /** the camera of the game, after its update; false: the usual one */
    view(dt) {
      if (!on?.game?.camera || (state !== 'play' && state !== 'pause' && state !== 'result')) return false
      try {
        return on.game.camera(camera, dt) !== false
      } catch (e) {
        error(on, e)
        return false
      }
    },
    /** just before a picture is drawn: a game may draw another one first, or move the camera for this one */
    draw() {
      if (!on?.game?.draw || (state !== 'play' && state !== 'pause' && state !== 'result')) return
      try {
        on.game.draw()
      } catch (e) {
        error(on, e)
      }
    },
    /** buttons of a controller while a card is open */
    pad(hit) {
      if (hit('a') || hit('y')) key('KeyE')
      else if (hit('b') || hit('menu')) key('Escape')
    },
    /** taken elsewhere by the map: a game that moves the player itself sets S.moments.own first */
    travel() {
      if (on && !busy && !api.own) quit('travel')
    },
    own: false,
    open: (id) => use({ id }),
    stars: (id) => saved[id]?.stars ?? -1,
    cards: CARDS,
    slots,
    get goal() {
      return goal
    },
    get active() {
      return state !== 'off'
    },
    get asking() {
      return state === 'card' || state === 'pause' || state === 'result'
    },
    get hold() {
      return freeze || busy || (state !== 'off' && state !== 'play')
    },
    get state() {
      return state
    },
    get id() {
      return on?.card.id
    }
  }
  return api
}
