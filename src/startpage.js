// The start page: where to begin, how to move, which season and what time. The city behind the page changes at once with
// season and time; place and vehicle are used when the game starts.
import { STARTS } from './outer/sightlist.js'
import { rental } from './skate/landing.js'

const $ = (s) => document.querySelector(s)
const WAYS = [
  ['walk', 'On foot', 'Start walking'],
  ['bike', 'Bicycle', 'Start cycling'],
  ['motorcycle', 'Motorcycle', 'Start riding'],
  ['car', 'Car', 'Start driving'],
  ['fly', 'Camera drone', 'Launch drone']
]
const SEASONS = [
  ['summer', 'Summer'],
  ['frost', 'First frost'],
  ['winter', 'Winter']
]
const TIMES = [
  [8, 'Morning'],
  [13, 'Midday'],
  [17.2, 'Afternoon'], // the time at which the game starts by itself
  [21, 'Evening'],
  [0, 'Midnight']
]
const clock = (h) => {
  const m = Math.round(h * 60) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

// A shared position, a chosen activity or a scripted capture wins over the default launch.
export function mobileStart(touch, q, sights) {
  if (!touch || ['x', 'ride', 'physics', 'skate', 'third', 'parkour', 'auto'].some((k) => q.has(k))) return null
  return sights.find(([name]) => name === 'Keskustori') ?? null
}

export class StartPage {
  // o: S, W, map, transport, toast, press, here (the address already says where to start), free (no choices: test drives)
  constructor(o) {
    Object.assign(this, o)
    this.form = $('#trip')
    this.play = $('#play')
    if (this.mobileFlight) {
      this.play.textContent = 'Fly over Keskustori'
      this.form.classList.add('bare', 'flight')
      return
    }
    if (this.drive) return this.form.classList.add('bare')
    const { S } = this,
      fill = (id, rows, on) => {
        const e = $(id)
        e.replaceChildren(...rows.map(([v, t]) => new Option(t, v, false, String(v) === String(on))))
        return e
      }
    this.place = fill('#t-place', [[0, this.skateStart ? rental.name : this.here ? 'This place' : STARTS[0][0]]], 0)
    this.aerial = S.mode === 'fly'
    const preferred = new URLSearchParams(location.search).get('ride')
    this.way = fill(
      '#t-way',
      WAYS,
      this.aerial ? 'fly' : ['bike', 'motorcycle'].includes(preferred) ? preferred : 'walk'
    )
    if (this.skateStart) this.way.value = 'walk'
    this.place.add(new Option('Lake skating', 'skate'))
    if (this.skateStart) this.place.value = 'skate'
    this.place.onchange = () => {
      if (this.place.value === 'skate') {
        this.way.value = 'walk'
        this.season.value = 'winter'
        this.season.onchange()
        if (!this.timeChosen) {
          this.time.value = '13'
          S.hour = 13
        }
      }
      this.label()
    }
    this.season = fill('#t-season', SEASONS, S.snow ? 'winter' : S.frost ? 'frost' : 'summer')
    const now = TIMES.some((t) => Math.abs(t[0] - S.hour) < 0.01) ? [] : [[S.hour, 'Now']]
    this.time = fill(
      '#t-time',
      [...now, ...TIMES].map(([h, t]) => [h, this.touch ? clock(h) : `${t}, ${clock(h)}`]),
      S.hour
    )
    this.season.onchange = () => {
      S.snow = +(this.season.value === 'winter')
      S.frost = +(this.season.value === 'frost')
      if (!S.snow && this.place.value === 'skate') this.place.value = '0'
      this.label()
    }
    this.time.onchange = () => {
      this.timeChosen = true
      S.hour = +this.time.value
    }
    this.way.onchange = () => {
      if (this.place.value === 'skate' && this.way.value !== 'walk') this.place.value = '0'
      this.label()
    }
    this.fields = [this.place, this.way, this.season, this.time]
    this.at = 0
    this.label()
  }
  label() {
    this.play.textContent =
      this.aerial && this.place.value === '0' && this.way.value === 'fly'
        ? 'Explore this view'
        : WAYS.find((w) => w[0] === this.way.value)[2]
  }
  // the districts that this copy of the game has, once their list has come
  async offer() {
    await this.map.offer()
    const O = this.W.outer,
      n = this.map.M.sights.length
    if (this.drive || this.mobileFlight) return
    $('#msg').textContent = this.aerial
      ? 'A shared view in Tampere 2027. Start in the camera drone or choose how to explore.'
      : `The whole city, open to explore on foot, by bike, car, boat, tram or train. It has ${n} sights to find.`
    if (O && (await O.came)) STARTS.forEach((s, i) => i && O.built(s[1], s[2]) && this.place.add(new Option(s[0], i)))
  }
  // a controller: up and down pick a field, left and right change it
  pad(hit) {
    if (!this.fields) return
    const step = hit('down') - hit('up'),
      turn = hit('right') - hit('left')
    if (step) this.at = (this.at + step + this.fields.length) % this.fields.length
    if (!step && !turn) return
    const f = this.fields[this.at]
    f.focus()
    if (!turn) return
    f.selectedIndex = (f.selectedIndex + turn + f.length) % f.length
    f.onchange?.()
  }
  async begin() {
    document.activeElement?.blur?.()
    if (this.mobileFlight) return
    if (this.drive) return this.map.welcome()
    const s = +this.place.value ? STARTS[+this.place.value] : null,
      way = this.way.value
    // A shared shot already has its exact position and gimbal settings.
    if (this.S.mode === 'fly') {
      if (!s && way === 'fly') return
      this.press('KeyF')
    }
    if (this.place.value === 'skate') return this.map.travel(rental)
    if (s) {
      if (!(await this.map.travel({ x: s[1], z: s[2], yaw: s[3], pitch: s[4], dry: true, name: s[0] }))) return
      this.toast(s[0], s[5], 6500)
      this.S.told = performance.now() + 6500 // the names of the sights here come after this
    } else if (this.skateStart) await this.map.go([rental.name])
    else this.map.welcome()
    if (way === 'fly') {
      if (this.S.mode === 'walk') this.press('KeyF')
      if (this.S.mode === 'fly') {
        this.S.p.y += 45
        this.S.pitch = -0.2
      }
    } else if (way !== 'walk') this.board(way)
  }
  // The nearest vehicle of that kind. Those of a district can take a moment to load, so ask again until the player walks off.
  board(kind, till = performance.now() + 9000, from = this.S.p.clone()) {
    const { S, transport } = this
    if (S.mode !== 'walk' || transport.open || S.p.distanceTo(from) > 3) return
    const q = transport.options()[kind]
    if (q && q.d < 900) return transport.use(q)
    if (performance.now() < till) return setTimeout(() => this.board(kind, till, from), 300)
    this.toast(`No ${kind === 'bike' ? 'bicycle' : kind} close by`, 'Open the vehicle list to see what there is.')
  }
}
