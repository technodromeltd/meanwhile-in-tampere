import { craft, Riding } from './riding.js'
import { driving } from './motion.js'
import { CAR } from './solids.js'
import { mat4 } from './vehicles3d.js'
import { key, pad } from './keyname.js'

const { abs, sin, cos, hypot } = Math
const title = {
  car: 'Car',
  taxi: 'Taxi',
  van: 'Van',
  truck: 'Truck',
  bus: 'City bus',
  bike: 'Bicycle',
  motorcycle: 'Motorcycle',
  scooter: 'E-scooter',
  row: 'Rowboat',
  motor: 'Cabin boat',
  launch: 'Motorboat',
  day: 'Day cruiser',
  sail: 'Sailboat',
  ferry: 'Viikinsaari ferry',
  ship: 'Passenger ship',
  cruise: 'Harbour cruise',
  tram: 'Tram',
  train: 'InterCity',
  freight: 'Freight train',
  roof: 'Train roof'
}
const GROUPS = [
  ['On the road', ['car', 'taxi', 'van', 'truck', 'bus', 'bike', 'motorcycle', 'scooter']],
  ['On the water', ['row', 'motor', 'launch', 'day', 'sail', 'ferry', 'ship', 'cruise']],
  ['On rails', ['tram', 'train', 'freight', 'roof']]
]
const roadType = (c) =>
  c?.taxi ? 'taxi' : c?.kt?.bus ? 'bus' : ['van', 'truck'].includes(c?.kt?.name) ? c.kt.name : 'car'
const category = (k) => (k === 'bus' ? k : k === 'lk_open' ? 'launch' : k === 'lk_day' ? 'day' : craft[k]?.kind)
const waterTypes = new Set(['row', 'motor', 'launch', 'day', 'sail', 'ferry', 'ship', 'cruise'])
const away = (d) => (d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km')
const $ = (s) => document.querySelector(s)

// Distance to the footprint, with a small preference for the vehicle in view.
// A long bus or a train can be entered at either end.
function distance(S, x, y, z, a, width, length, water) {
  const dx = x - S.p.x,
    dz = z - S.p.z,
    s = sin(a),
    c = cos(a)
  if (abs(y - S.p.y) > (water ? 4.5 : 2.7)) return Infinity
  const side = Math.max(0, abs(dx * c - dz * s) - width / 2)
  const end = Math.max(0, abs(dx * s + dz * c) - length / 2)
  const d = hypot(side, end)
  if (d > (water ? 5 : 2.35)) return Infinity
  const view = (dx * sin(S.yaw) + dz * cos(S.yaw)) / (hypot(dx, dz) || 1)
  return d + view * 0.46 + (water ? 0.36 : 0)
}

export class Transport {
  constructor(o) {
    Object.assign(this, o)
    this.riding = new Riding(o)
    this.menu = $('#rides')
    this.list = $('#choices')
    this.menu.querySelector('button').onclick = () => this.close()
    this.menu.onclick = (e) => {
      if (e.target === this.menu) this.close()
    }
    this.list.onclick = (e) => {
      const row = e.target.closest('button')
      if (row && !row.disabled) this.choose(row.dataset.type)
    }
    this.S.transport = this
  }
  get open() {
    return !this.menu.hidden
  }
  get speed() {
    const { S } = this
    // At right angles to a slide the forward speed passes through zero.
    // The speedometer and the exit check both need the full ground speed.
    if (S.mode === 'drive' && this.crash.me.drv) return (S.v < 0 ? -1 : 1) * Math.hypot(S.v, this.crash.me.lat)
    return S.mount?.v ?? this.trains.driver?.v ?? (S.cab ? this.ride.on?.v || 0 : S.v)
  }
  get label() {
    const { S, ride, trains } = this
    if (S.cab && ride.on) {
      const t = ride.on,
        stop = t.w.stop[t.k]
      const status =
        t.st === 'run'
          ? stop
            ? stop.name + ' · ' + Math.max(0, Math.round(stop.d - t.d)) + ' m'
            : t.w.to
          : t.st === 'dwell' && !t.last && !t.turn
            ? 'Doors open · accelerate to depart'
            : 'At ' + (t.at?.name || 'platform')
      return 'Line ' + t.w.no + ' · ' + status
    }
    if (trains.driver) {
      const g = trains.driver,
        [lo, hi] = trains.bounds(g)
      const left = g.dir * (g.v < 0 ? -1 : 1) > 0 ? hi - g.s : g.s - lo
      return (
        (S.roof ? 'Train roof · ' : g.freight ? 'Freight · ' : 'InterCity · ') +
        (left < 3 ? 'End of track' : Math.round(left) + ' m left')
      )
    }
    if (S.mount?.kind === 'sail') {
      const b = S.mount,
        wind = b.windAngle || 0
      const angle = Math.round((abs(wind) * 180) / Math.PI)
      const arrow = ['↓', '↙', '←', '↖', '↑', '↗', '→', '↘'][(8 + Math.round((wind * 4) / Math.PI)) % 8]
      return b.label + ' · ' + (b.aux > 0.12 ? 'Motor · ' : '') + 'Wind ' + angle + '° ' + arrow
    }
    if (S.mount) return S.mount.label
    const c = this.crowd.cars.me
    return (
      (roadType(c) === 'car' ? c?.kt?.q?.kind || 'Car' : title[roadType(c)]) +
      ' · ' +
      (S.gear === -1 ? 'R' : 'D' + (S.gear || 1))
    )
  }
  offer() {
    const { S, trains, ride, crowd, traffic, solids } = this
    if (S.cab) return ride.offer()
    if (driving(S)) {
      if (abs(this.speed) > 0.85) return null
      const what = S.mount?.land
        ? 'dismount'
        : S.mount
          ? S.mount.kind === 'ship'
            ? 'go ashore'
            : 'go ashore or swim'
          : S.mode === 'train'
            ? 'leave the train'
            : 'leave the ' + title[roadType(crowd.cars.me)].toLowerCase()
      return { t: 'transport', exit: true, s: what }
    }
    if (S.mode !== 'walk' || S.climb || S.down) return null
    const p = S.p
    let best,
      score = Infinity
    const test = (q, x, y, z, a, w, l, water = false) => {
      const d = distance(S, x, y, z, a, w, l, water)
      if (d < score) {
        score = d
        best = q
      }
    }
    const road = (c, own, moving) => {
      const m = own ? crowd.cars.me : c,
        t = m?.kt,
        k = roadType(m)
      test({ car: c, own, moving, kind: k }, c.mx ?? c.x, c.my ?? c.y, c.mz ?? c.z, c.a, t?.W || 1.8, t?.L || 4.4)
    }
    road(S.car, true)
    const n = solids.near(p.x, p.z, 6)
    for (let j = 0; j < n; j++) {
      const i = solids.buf[j],
        r = solids.ref[i]
      if (!r || r.hide) continue
      if (solids.K[i] === CAR && r.kt && !r.bd?.on) {
        road(r)
        continue
      }
      if (!this.available(r)) continue
      const e = r.P.items[r.k][r.i],
        d = craft[r.k] || crowd.cars.bus
      test({ ref: r, kind: category(r.k) }, e[9], e[10], e[11], Math.atan2(e[6], e[8]), d.W, d.L, d.draft !== undefined)
    }
    for (const f of S.lakes?.F || [])
      if (f.D < 2400 && !f.taken && !S.snow) {
        test({ fleet: f, kind: category(f.model) }, f.x, f.y, f.z, f.a, f.beam, f.len, true)
      }
    for (const c of traffic.cars) if (c.e && c.kt && !c.hit && c.v < 2.4 && c.mx != null) road(c, false, true)
    for (const c of crowd.folk.ride?.l || [])
      if (c.e && !c.cr && c.v < 2.4 && !(S.snow && c.kind === 'scooter')) {
        test({ rider: c, kind: category(c.kind) }, c.x, c.y, c.z, c.a, 0.45, 1.6)
      }
    if (trains.on)
      for (const train of trains.go)
        if (this.canBoard(train)) {
          for (const [i, b] of train.boxes.entries())
            if (!b.hide) {
              const roof = p.y > b.y + 2.7 && i > 0
              test(
                { train, wagon: Math.max(0, i - 1), kind: roof ? 'roof' : train.freight ? 'freight' : 'train' },
                b.x,
                b.y + (roof ? 4.5 : 0),
                b.z,
                b.a,
                3.2,
                b.half * 2
              )
            }
        }
    if (!best) return null
    const verb =
      {
        bike: 'ride',
        motorcycle: 'ride',
        scooter: 'ride',
        row: 'take',
        ship: 'pilot',
        motor: 'pilot',
        day: 'pilot',
        launch: 'pilot',
        sail: 'board',
        roof: 'ride on'
      }[best.kind] || 'drive'
    const name = best.own && best.kind === 'car' ? 'your car' : 'the ' + title[best.kind].toLowerCase()
    return { ...best, t: 'transport', s: verb + ' ' + name }
  }
  available(r) {
    if (r.id === undefined || this.solids.ref[r.id] !== r || !r.P || r.borrowed || r.hide || !r.P.pools[r.k])
      return false
    const d = craft[r.k]
    if (!d) return r.k === 'bus' && !!this.crowd.cars.bus && r.P.items.bus[r.i][10] > 0
    return !(this.S.snow && (d.draft !== undefined || r.k === 'scooter')) && r.P.pools[r.k].M[r.i * 12 + 10] > 0
  }
  canBoard(g) {
    const [lo, hi] = this.trains.bounds(g)
    return g.st !== 2 && abs(g.v) < 1.5 && g.s >= lo && g.s <= hi && !g.boxes[0]?.hide
  }
  // Prefer parking spots facing a clear exit when there are several nearby.
  blocked(c) {
    const s = sin(c.a),
      f = cos(c.a),
      r = c.kt.W * 0.46
    for (let d = c.kt.L / 2 + r + 0.18; d < c.kt.L / 2 + 7; d += r * 1.7) {
      const x = c.x - s * d,
        z = c.z - f * d
      if (!this.solids.free(x, z, c.y, r) || abs(this.solid(x, z, c.y) - c.y) > 0.75) return true
    }
    return false
  }
  // The picker goes to an actual vehicle. No duplicate is spawned on the
  // pavement. Re-evaluate the list on selection as traffic keeps moving.
  options() {
    const { S, solids, traffic, crowd, ride, trains, boat } = this,
      p = S.p,
      choices = {}
    const add = (kind, x, z, q, penalty = 0) => {
      const d = hypot(x - p.x, z - p.z)
      if (choices[kind]?.cost <= d + penalty) return
      if (q.car?.kt && !q.moving && this.blocked(q.car)) penalty += 120
      if (!choices[kind] || choices[kind].cost > d + penalty) choices[kind] = { ...q, kind, d, cost: d + penalty }
    }
    add(roadType(crowd.cars.me), S.car.x, S.car.z, { own: true, car: S.car })
    for (const c of traffic.parked) if (c.kt && !c.hide && !c.bd?.on) add(roadType(c), c.x, c.z, { car: c })
    for (const c of traffic.cars)
      if (c.e && c.kt && c.mx != null && !c.hit)
        add(roadType(c), c.mx, c.mz, { car: c, moving: true }, c.v > 2.4 ? 180 : 0)
    for (const r of solids.rides || [])
      if (this.available(r)) {
        const e = r.P.items[r.k][r.i]
        add(category(r.k), e[9], e[11], { ref: r })
      }
    for (const f of S.lakes?.F || [])
      if (!S.snow && !f.taken && f.D < 2400) add(category(f.model), f.x, f.z, { fleet: f })
    if (S.ferry?.ready && !S.snow) add('ferry', S.ferry.x, S.ferry.z, { ferry: true })
    if (boat.ready && !S.snow) add('cruise', boat.x, boat.z, { cruise: true })
    for (const t of ride.trams) if (t.w && !t.last && t.k < t.w.stop.length) add('tram', t.hx, t.hz, { tram: t })
    if (trains.on)
      for (const g of trains.go)
        if (this.canBoard(g)) {
          add(g.freight ? 'freight' : 'train', g.boxes[0].x, g.boxes[0].z, { train: g })
          for (const [i, b] of g.boxes.entries()) if (i && !b.hide) add('roof', b.x, b.z, { train: g, wagon: i - 1 })
        }
    return choices
  }
  // Keep the previous car where it was left, including paint and plate.
  // A parked prop bus goes back to its original instance slot.
  parkPrevious() {
    const { S, traffic, crowd, solids } = this,
      me = crowd.cars.me
    if (!me) return
    const { x, y, z, a, p, r } = S.car
    const m = new Float32Array(16)
    mat4(m, x, y, z, a, p, r)
    // the others drive round what is left in a lane (crash.js inWay)
    const left = (traffic.left ||= [])
    if (this.slot?.P) {
      solids.parkRide(this.slot, m, S.snow)
      left.push({ x, y, z, a, kt: me.kt, ref: this.slot })
      return
    }
    const t = me.kt,
      c = this.slot || {}
    Object.assign(c, {
      x,
      y,
      z,
      a,
      p,
      r,
      m,
      k: me.k,
      kt: t,
      taxi: me.taxi,
      s: 0,
      hide: false,
      e_: [me.e_[0].slice(), new Float32Array(4)]
    })
    c.e_[0][3] += 1
    if (c.d?.w) crowd.cars.wr?.repair(c)
    c.d = { m: c.m, e: c.e_ }
    crowd.cars.wr?.leave(c)
    left.push(c)
    const top = y + (t.bus ? 3.1 : t.q?.dims_m?.[1] || 1.5)
    if (!this.slot || c.parkId === undefined) {
      traffic.parked.push(c)
      if (c.taxi) crowd.cars.extras?.park.push(c)
      c.parkId = solids.add(CAR, x, z, a, t.W / 2 - 0.1, t.L / 2 - 0.1, 0.1, y - 0.3, top, 0, c)
    } else solids.move(c.parkId, x, z, a, y - 0.3, top)
  }
  road(q) {
    const { S, crowd, traffic, crash, solids, dv } = this
    let v = 0
    if (!q.own) {
      this.parkPrevious()
      let c = q.car
      const { left } = traffic
      if (left)
        for (let i = left.length - 1; i >= 0; i--) if (q.ref ? left[i].ref === q.ref : left[i] === c) left.splice(i, 1)
      if (q.ref) {
        const r = q.ref,
          e = r.P.items.bus[r.i]
        solids.takeRide(r)
        c = {
          k: 13,
          kt: crowd.cars.bus,
          x: e[9],
          y: e[10],
          z: e[11],
          a: Math.atan2(e[6], e[8]),
          e_: [new Float32Array([1, 1, 1, 0.15])]
        }
      }
      this.slot = q.ref || (q.moving ? null : c)
      if (q.moving) v = c.v
      else if (!q.ref) c.hide = true
      Object.assign(S.car, {
        x: c.mx ?? c.x,
        y: c.my ?? c.y,
        z: c.mz ?? c.z,
        a: c.a,
        p: c.p || 0,
        r: c.r || 0,
        lk: null
      })
      crowd.borrow(c)
      crash.swap(c)
      if (q.moving) {
        traffic.rules?.leave(c)
        const lane = c.e.cars,
          i = lane.indexOf(c)
        if (i >= 0) lane.splice(i, 1)
        c.e = c.nx = c.n2 = c.atS = null
        c.mx = c.mz = c.my = undefined
        c.lx = undefined
        traffic.spawn(c, S.car)
      }
      traffic.dirty = true
    }
    const t = crowd.cars.me?.kt
    S.car.autoPark = false
    S.car.kt = t
    S.p.set(S.car.x, S.car.y, S.car.z)
    Object.assign(S, { mode: 'drive', cam: 1, v, yaw: S.car.a, pitch: t?.bus ? -0.29 : -0.16, speed: 0, idle: 5 })
    dv.reset()
  }
  use(q) {
    const { S, ride, trains, riding, crowd } = this
    S.assist?.stop()
    if (q.exit) {
      if (S.mount) return riding.leave()
      if (S.mode === 'drive') this.dv.reset()
      const train = trains.driver,
        c = S.car
      if (train) {
        const b = train.boxes[S.roof ? S.roof.index + 1 : 0]
        trains.release(S)
        this.exitTo(b.x, b.y, b.z, b.a, 1.7)
      } else this.exitTo(c.x, c.y, c.z, c.a, (crowd.cars.me?.kt?.W || 1.9) / 2)
      Object.assign(S, { mode: 'walk', speed: 0, v: 0, steer: 0, cam: 0, pitch: 0, td: null })
      return
    }
    if (q.ref && !this.available(q.ref)) return
    if (waterTypes.has(q.kind)) {
      const e = q.ref && q.ref.P.items[q.ref.k][q.ref.i]
      const target = q.fleet || (q.ferry ? S.ferry : this.boat)
      const x = e ? e[9] : target.x,
        z = e ? e[11] : target.z
      if (S.snow || q.fleet?.taken) return
      if (this.W.outer?.far(x, z)) {
        return this.W.outer.go(x, z, () => {
          if (S.mode === 'walk') this.use(q)
        })
      }
    }
    if (q.train) trains.board(q.train, S, q.wagon, q.kind === 'roof')
    else if (q.tram || q.cab) {
      if (q.tram) ride.board(q.tram, { i: 0, x: 0, z: -9.6 })
      ride.cab(true)
      ride.passenger(0)
    } else if (q.car || q.kind === 'bus') this.road(q)
    else if (!riding.enter(q.ref, q.rider, q.fleet, q.ferry ? S.ferry : this.boat)) return
    S.wet = S.vy = S.speed = 0
    S.climb = S.dry = S.dry1 = null
    this.traffic.dirty = true
    const [go, slow, steer] = this.input.pad
      ? [pad('R2'), pad('L2'), 'Left stick']
      : this.input.touch
        ? ['Push up', 'down', 'Left or right']
        : ['W', 'S', 'A / D']
    const action =
      { bike: 'pedal', row: 'row', sail: 'sail', ship: 'power ahead', cruise: 'power ahead' }[q.kind] || 'accelerate'
    const brake = this.input.pad ? pad('R1') : this.input.touch ? 'Brake' : 'Space'
    const use = this.input.pad || (this.input.touch ? 'Use' : 'E')
    const touch = this.input.touch && !this.input.pad
    const hint =
      q.kind === 'sail'
        ? go +
          ' to sail, ' +
          steer +
          ' to steer. Sails trim automatically. Turn across the wind for speed. ' +
          brake +
          ' to stop.'
        : q.kind === 'roof'
          ? go +
            ' to accelerate, ' +
            steer +
            ' to shift sideways. ' +
            brake +
            ' to stop. ' +
            (touch ? 'Tap Cab' : key('B')) +
            ' for the cab.'
          : S.cab
            ? (touch
                ? 'Hold the stick up to depart. Pull down to brake.'
                : 'Hold ' + go + ' to depart. ' + slow + ' to brake.') +
              ' ' +
              use +
              ' to get off when doors open.'
            : go +
              ' to ' +
              action +
              ', ' +
              slow +
              ' to brake or reverse. ' +
              (q.train ? '' : steer + ' to steer. ') +
              (touch ? 'Tap Use when stopped.' : brake + ' to stop, then ' + use + ' to leave.')
    S.told = performance.now() + 5200 // names of sights wait until this is read (sights.js)
    this.toast(S.mount?.label || title[q.kind], hint, 5200)
  }
  // out of what one is in, moving or not: it stays behind where it is. A car is left by road(), which parks it
  leave(q) {
    const { S } = this
    if (S.mode === 'walk' || (S.mode === 'drive' && (q.car || q.kind === 'bus'))) return
    if (S.mode === 'fly') S.drone.acro = S.drone.home = null
    else this.travel()
    Object.assign(S, { mode: 'walk', cam: 0, td: null, speed: 0, v: 0, steer: 0 })
  }
  travel() {
    const { S, ride, trains } = this
    S.assist?.stop()
    if (S.mount) this.riding.leave(true)
    if (trains.driver) {
      trains.release(S)
      S.mode = 'walk'
      S.cam = 0
    }
    if (S.mode === 'tram') {
      ride.cab(false)
      S.cab = false
      S.ride = null
      if (ride.on) ride.on.riding = false
      ride.on = null
    }
    if (S.mode === 'drive') {
      this.dv.reset()
      S.v = 0
    }
  }
  toggle() {
    const { S } = this
    if (this.open) return this.close()
    if (S.climb || S.down || ['lift', 'park'].includes(S.mode)) {
      if (S.climb || S.down) return
      return this.toast('One at a time', `Get down with ${key('E')}, then choose a vehicle.`, 2600)
    }
    this.menu.hidden = false
    document.exitPointerLock?.()
    this.refresh()
  }
  refresh() {
    const choices = this.options()
    const old = this.selected
    this.menu.querySelector('footer').textContent = this.input.pad
      ? 'Use the D-pad to choose and ' + this.input.pad + ' to drive.'
      : this.input.touch
        ? 'Tap a vehicle to drive.'
        : 'Use the arrows and Enter, or click a vehicle. You can change while moving.'
    this.list.replaceChildren()
    for (const [name, kinds] of GROUPS) {
      const box = document.createElement('div'),
        head = document.createElement('h3')
      head.textContent = name
      box.append(head)
      this.list.append(box)
      for (const k of kinds) this.row(box, k, choices[k])
    }
    this.buttons = [...this.list.querySelectorAll('button:enabled')]
    this.select(
      Math.max(
        0,
        this.buttons.findIndex((b) => b.dataset.type === old)
      )
    )
    clearTimeout(this.timer)
    if (Object.keys(title).some((k) => !choices[k] && this.loading(k)))
      this.timer = setTimeout(() => this.refresh(), 1200)
  }
  row(box, k, q) {
    const winter = this.S.snow && (k === 'scooter' || waterTypes.has(k))
    if (k === 'truck' && !q && this.crowd.cars.on && !this.crowd.cars.have.some((t) => t.name === k)) return
    const row = document.createElement('button')
    row.dataset.type = k
    row.disabled = !q
    const meta = document.createElement('small')
    meta.textContent = q ? away(q.d) : winter ? 'Not in winter' : this.loading(k) ? 'Loading…' : 'None nearby'
    row.append(title[k], meta)
    box.append(row)
  }
  loading(k) {
    return (
      this.solids.state !== 'ready' ||
      (['sail', 'day', 'launch'].includes(k) && this.S.lakes?.J !== null && !this.S.lakes?.failed && !this.S.lakes?.up1)
    )
  }
  select(i) {
    if (!this.buttons.length) return
    const row = this.buttons[(i + this.buttons.length) % this.buttons.length]
    for (const b of this.buttons) b.classList.toggle('selected', b === row)
    this.selected = row.dataset.type
    row.scrollIntoView({ block: 'nearest' })
  }
  key(c) {
    if (['Escape', 'KeyB', 'KeyM'].includes(c)) return this.close()
    if (['KeyE', 'Enter', 'Space'].includes(c)) return this.choose(this.selected)
    const dir = {
      KeyW: [0, -1],
      ArrowUp: [0, -1],
      KeyS: [0, 1],
      ArrowDown: [0, 1],
      KeyD: [1, 0],
      ArrowRight: [1, 0],
      KeyA: [-1, 0],
      ArrowLeft: [-1, 0]
    }[c]
    const now = this.buttons.findIndex((b) => b.dataset.type === this.selected)
    if (!dir || now < 0) return
    const mid = (b) => {
      const r = b.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2]
    }
    const [x, y] = mid(this.buttons[now])
    let best = -1,
      cost = Infinity
    this.buttons.forEach((b, i) => {
      const [u, v] = mid(b),
        ahead = (u - x) * dir[0] + (v - y) * dir[1],
        aside = abs((u - x) * dir[1]) + abs((v - y) * dir[0])
      if (ahead > 4 && ahead + aside * 3 < cost) {
        cost = ahead + aside * 3
        best = i
      }
    })
    if (best >= 0) this.select(best)
  }
  choose(k) {
    const q = this.options()[k]
    const { S, ride, trains } = this
    // the cab and the roof of one's own train, the seat and the cab of one's own tram, the helm of the ship
    if (S.mode === 'train' && (k === 'roof' || k === (trains.driver?.freight ? 'freight' : 'train'))) {
      this.close()
      if (!!S.roof !== (k === 'roof')) trains.switchRoof(S)
      return
    }
    if (S.mode === 'tram' && k === 'tram' && ride.on) {
      this.close()
      return S.cab ? ride.cab(false) : this.use({ cab: true, kind: 'tram' })
    }
    if (S.mode === 'boat' && S.vessel?.line && k === 'ferry') {
      this.close()
      return S.vessel.helm()
    }
    if (!q) return this.refresh()
    this.close()
    this.leave(q)
    this.use(q)
  }
  close() {
    this.menu.hidden = true
    clearTimeout(this.timer)
    if (!this.input.touch && !this.input.pad)
      $('#c')
        .requestPointerLock?.()
        ?.catch?.(() => {})
  }
  hud() {
    const { S } = this,
      show = driving(S)
    document.body.classList.toggle(
      'handlebars',
      !!S.mount?.fit && !S.cam && !S.mount.fit.deck && cos(S.yaw - S.mount.a) > 0.9 && S.pitch < -0.07
    )
    $('#speed').classList.toggle('on', show)
    if (show) {
      $('#speed b').textContent = Math.round(abs(this.speed) * 3.6)
      $('#vehicle').textContent = (this.speed < -0.1 && S.mode !== 'drive' ? 'R · ' : '') + this.label
    }
    const passenger = !S.cab && (S.mode === 'boat' || S.mode === 'tram' || S.mode === 'train')
    $('#pilot').hidden = !passenger || (this.input.touch && !this.input.pad)
    if (passenger)
      $('#pilot').textContent =
        key('B') +
        (S.mode === 'train'
          ? S.roof
            ? ' · Vehicles or back to the cab'
            : ' · Vehicles or onto the roof'
          : S.mode === 'boat'
            ? ' · Vehicles or take the helm'
            : ' · Vehicles or drive the tram')
  }
}
