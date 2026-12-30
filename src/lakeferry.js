// The boat to Viikinsaari: from the eastern pier of Laukontori under Laukonsilta, along the north shore of Pyhäjärvi and in to the pier of the island, a quarter of an hour, then back.
// It runs by itself in summer; the player gets on at either pier, walks about on deck as on the harbour cruise (boatride.js) and gets off where it lies.
import { BoatTrip, SHIP_L, SHIP_B, SHIP_F, SHIP_Y } from './boatride.js'
import { key } from './keyname.js'
import { giveWay } from './berth.js'
import { kit } from './places.js'
const { min, max, abs, hypot, sqrt, floor, sin, cos, PI } = Math,
  cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  wrap = (a) => a - Math.round(a / (2 * PI)) * 2 * PI
// out of the berth, the river, the lake; the middle of the lake comes from the search for deep water of tools/lakes.py.
// In the narrow water between the harbour and the lake both boats keep to the right, out along the western side, home along the eastern
const GO = [
  [0, 392.5],
  [2.4, 411],
  [2.6, 425],
  [0, 441],
  [-7, 457],
  [-20, 476],
  [-51.9, 505.6],
  [-78.6, 528.3],
  [-107, 544.9],
  [-135.7, 555.8],
  [-165.5, 569.3],
  [-190.6, 593.3],
  [-207.2, 625.5],
  [-217.4, 666],
  [-228.5, 716.4],
  [-232.5, 769.9],
  [-231.5, 830.3],
  [-225.5, 890.4],
  [-224, 965],
  [-252, 1025],
  [-318, 1072],
  [-440, 1096],
  [-620, 1106],
  [-900, 1106],
  [-1200, 1106],
  [-1430, 1122],
  [-1640, 1205],
  [-1860, 1300],
  [-2080, 1334],
  [-2400, 1342],
  [-2700, 1380],
  [-2950, 1460],
  [-3120, 1548],
  [-3210, 1596],
  [-3266, 1612],
  [-3295, 1612],
  [-3311, 1601],
  [-3317, 1589],
  [-3318.2, 1578],
  [-3317.8, 1567]
]
const HOME = [
  [-3317.8, 1567],
  [-3316.3, 1555],
  [-3315, 1535],
  [-3311, 1508],
  [-3292, 1487],
  [-3258, 1475],
  [-3190, 1462],
  [-3060, 1420],
  [-2850, 1362],
  [-2600, 1312],
  [-2300, 1296],
  [-2050, 1290],
  [-1850, 1262],
  [-1640, 1170],
  [-1430, 1086],
  [-1200, 1070],
  [-900, 1070],
  [-620, 1070],
  [-450, 1060],
  [-340, 1036],
  [-268, 990],
  [-232, 945],
  [-216.5, 889.6],
  [-222.5, 829.7],
  [-223.5, 770.1],
  [-219.5, 717.6],
  [-208.6, 668],
  [-198.8, 628.5],
  [-183.4, 598.7],
  [-160.5, 576.7],
  [-132.3, 564.2],
  [-103, 553.1],
  [-73.4, 535.7],
  [-46.1, 512.4],
  [-42, 480],
  [-36, 455],
  [-34, 436],
  [-29, 420],
  [-20, 412],
  [-10.5, 415],
  [-4.5, 426],
  [0.5, 440],
  [6, 455],
  [9.4, 468]
]
const STOP = [
    { n: 'Laukontori', px: 5.2, pz: 391.8, yaw: 0.4 },
    { n: 'Viikinsaari', px: -3323.6, pz: 1568.4, yaw: 1.4 }
  ],
  TOP = 4.7
const N1 = GO.length - 1
export class Ferry extends BoatTrip {
  constructor(o) {
    super({
      ...o,
      out: [...GO, ...HOME.slice(1)],
      back: [
        [9.4, 468],
        [6, 440],
        [3.3, 417],
        [0, 392.5]
      ],
      at: { x: 0, z: 392.5, ...STOP[0] },
      paint: { aw: [0.42, 0.06, 0.05], low: [0.02, 0.05, 0.2], band: 0.3, name: 'VIIKINSAARI' }
    })
    this.line = true
    // how far along the way the pier of the island is
    let b = 1e9
    for (let i = 0; i <= this.nA; i++) {
      const d = hypot(this.P[i][0] - GO[N1][0], this.P[i][1] - GO[N1][1])
      if (d < b) {
        b = d
        this.nV = i
      }
    }
    this.wait = 45
    this.stop = 0
    this.vm = new Float32Array(this.n + 1).fill(TOP)
    for (let i = 0; i <= this.nA; i++) {
      const turn = abs(this.H[min(this.n, i + 12)] - this.H[i]) / 12,
        [x, z] = this.P[i],
        river = hypot(x + 105, z - 550) < 40 || hypot(x + 30, z - 430) < 45
      this.vm[i] = min(TOP, 0.2 / max(0.02, turn), river ? 2.6 : TOP)
    }
    for (let i = this.nA + 1; i <= this.n; i++) this.vm[i] = 1.8
  }
  get place_() {
    return STOP[this.stop]
  }
  offer() {
    const S = this.S,
      p = S.p
    if (S.mode === 'walk') {
      if (!this.ready) return null
      if (this.st === 'quay' && this.near())
        return {
          t: 'ferry',
          do: 'in',
          s: S.snow ? 'ask about the boat to Viikinsaari' : `board the boat to ${STOP[1 - this.stop].n}`
        }
      for (let i = 0; i < 2; i++)
        if (hypot(p.x - STOP[i].px, p.z - STOP[i].pz) < 9 && !(this.st === 'quay' && this.stop === i))
          return { t: 'ferry', do: 'call', i, s: 'call the boat to Viikinsaari' }
      return null
    }
    if (!this.aboard) return null
    if (this.st === 'quay') return { t: 'ferry', do: 'off', s: 'get off at ' + this.place_.n }
    if (this.view) return { t: 'ferry', do: 'deck', s: 'back to the deck' }
    if (this.me.seat)
      return this.t > 45 && this.left() > 260
        ? { t: 'ferry', do: 'skip', s: 'pass the time until ' + STOP[1 - this.stop].n }
        : { t: 'ferry', do: 'rise', s: 'stand up' }
    const q = this.seat()
    return q ? { t: 'ferry', do: 'sit', q, s: 'sit down' } : null
  }
  left() {
    return (this.d < this.nV ? this.nV : this.nA) - this.d
  }
  use(n) {
    const S = this.S,
      m = this.me
    if (n.do === 'in') {
      if (S.snow) {
        this.toast(
          'No boats in winter',
          'Lake Pyhäjärvi is frozen: one skis to Viikinsaari over the ice. Press ' +
            key('N') +
            ' to change the season.',
          7000
        )
        return
      }
      Object.assign(S, { mode: 'boat', vessel: this, cam: 0, speed: 0, vy: 0, wet: 0, climb: null })
      this.view = 0
      m.seat = null
      m.x = 1.9
      m.z = -2.6
      m.ey = 1.66
      this.wait = min(this.wait, 5)
      S.yaw = this.a + PI
      S.pitch = -0.05
      this.sit_(0)
      this.toast(
        'To ' + STOP[1 - this.stop].n,
        'A quarter of an hour over lake Pyhäjärvi. Walk on deck, sit down, or press ' + key('V') + ' for another view.',
        8000
      )
    } else if (n.do === 'call') {
      this.stop = n.i
      this.o_.length = 0
      this.st = 'sail'
      this.v = 3
      this.d = n.i ? this.nV - 130 : this.nA - 60
      this.place(0)
      this.toast('The boat is coming', 'It will be at the pier in a minute.', 5000)
    } else if (n.do === 'skip') {
      this.d += this.left() - 190
      this.o_.length = 0
      S.hour = (S.hour + 0.15) % 24
      this.place(0)
      S.yaw = this.a + PI
      this.sit_(0)
    } else super.use(n)
  }
  helm() {
    this.S.transport.use({ kind: 'ferry', ferry: true })
  }
  leave() {
    const S = this.S,
      q = this.st === 'quay' ? this.place_ : null
    Object.assign(S, { face: undefined, mode: 'walk', cam: 0, vy: 0, speed: 0, vessel: null })
    this.view = 0
    this.me.seat = null
    const at = q || STOP[0]
    S.p.set(...this.quay(at.px, at.pz))
    S.yaw = at.yaw
    S.pitch = 0
    this.wait = max(this.wait, 20)
  }
  home() {
    this.st = 'quay'
    this.t = 0
    this.d = 0
    this.v = 0
    this.stop = 0
    this.wait = 45
    this.o_.length = 0
    this.wk.visible = false
    this.a = this.H[0]
    this.place(0)
  }
  arrive(i) {
    this.st = 'quay'
    this.stop = i
    this.t = 0
    this.v = 0
    this.wait = 60
    this.o_.length = 0
    if (i === 0) {
      this.d = 0
      this.a = this.H[0] + wrap(this.a - this.H[0])
    }
    if (this.D < 150 || this.aboard) this.sound.bell(0.07, [520, 1040])
    if (this.aboard) this.toast(this.place_.n, `Press ${key('E')} to get off. The boat goes back in a minute.`, 9000)
  }
  update(dt) {
    if (this.manual) return super.update(dt)
    const S = this.S
    if (S.snow) {
      if (this.aboard) {
        this.leave()
        this.toast('No boats in winter', 'The lake froze over, so the trip ended.', 6000)
      }
      if (this.st !== 'quay' || this.stop) this.home()
      this.wait = 45
    }
    const D = (this.D = hypot(S.p.x - this.x, S.p.z - this.z))
    this.t += dt
    const b = S.boat
    this.dim = !(this.aboard || (!b?.aboard && D < hypot(S.p.x - (b?.x ?? 0), S.p.z - (b?.z ?? 0))))
    if (this.st === 'quay' && !S.snow) {
      this.wait -= dt
      if (this.wait < 0) {
        this.st = 'sail'
        this.d = this.stop ? this.nV + 0.01 : 0
        this.t = 0
        if (D < 150) this.sound.bell(0.07, [520, 1040])
      }
    }
    if (this.st === 'sail') {
      const goal = this.d < this.nV ? this.nV : this.d < this.nA ? this.nA : this.n,
        end = goal - this.d
      let vm = this.vm[min(this.n, floor(this.d))]
      for (let k = 8; k < 60; k += 8) vm = min(vm, sqrt(this.vm[min(this.n, floor(this.d) + k)] ** 2 + 2 * 0.16 * k))
      vm = min(vm, sqrt(2 * 0.12 * max(0, end)) + 0.08)
      // waits for the harbour cruise, but not for ever
      const held = b && !b.manual && b.st === 'sail' ? giveWay(this, b) : 1e9
      this.held = held < 0.5 ? (this.held || 0) + dt : max(0, (this.held || 0) - dt)
      if (this.held < 40) vm = min(vm, held)
      if (this.pause > 0) {
        this.pause -= dt
        vm = 0
      }
      this.v += cl(vm - this.v, -0.6 * dt, 0.35 * dt)
      this.d = min(this.n - 0.001, this.d + this.v * dt)
      if (end < 0.25) {
        if (goal === this.nV) this.arrive(1)
        else if (goal === this.nA) {
          this.d = this.nA + 0.01
          this.v = 0
          this.pause = 1.6
        } else this.arrive(0)
      }
    }
    if (D > 2600 && !this.aboard) {
      this.g.visible = false
      this.wk.visible = false
      const p = this.P[min(this.n, floor(this.d))]
      this.x = p[0]
      this.z = p[1]
      return
    }
    this.g.visible = true
    const da = wrap(this.place(dt))
    if (D < 900) this.foam(dt)
    else this.wk.visible = false
    if (D < 200) this.guests()
    if (this.aboard) {
      S.yaw += da
      S.face = this.a + PI
      this.sit_()
    }
    if (D > 200 && !this.on_) return
    const on = D < 200 && !S.snow,
      far = this.aboard ? 1 : cl(1 - D / 160),
      rev = this.st === 'sail' ? cl(this.v / 4.8) : 0,
      vol = on
        ? far *
          (0.12 + 0.2 * rev) *
          (this.aboard && !this.view ? 0.8 : 1) *
          (this.st === 'quay' && this.wait > 8 ? 0.3 : 1)
        : 0,
      p = [this.x - sin(this.a) * 5, this.LV + 1, this.z - cos(this.a) * 5]
    this.on_ = on
    if (!this.sound.x || !this.sound.lp) return
    this.sound.loop('ferry', 'boat_engine', vol, {
      pos: p,
      ref: 9,
      rate: 0.68 + 0.26 * rev,
      cut: 900 + 1200 * rev,
      fade: 0.6
    })
    this.sound.loop('ferrywash', 'river_calm', on ? far * 0.22 * rev : 0, { pos: p, ref: 9, rate: 1.05, fade: 0.8 })
  }
}
void SHIP_L
void SHIP_B
void SHIP_F
void SHIP_Y
void cos
void kit
