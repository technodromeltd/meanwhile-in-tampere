import * as THREE from 'three'
import { controls, motion, cycleStep, marineStep, clamp, ease, wrap } from './motion.js'
import { feel } from './driving.js'
import { fits, scooterFit, motorcycleFit } from './cyclefit.js'
import { saddlePitch, riderEye } from './cycleview.js'
import { rigCycle } from './bicycle.js'
import { rigSailboat } from './sailing.js'
import { lakeSwell } from './water.js'
import { key } from './keyname.js'

const { sin, cos, abs, PI } = Math
// Local heading relative to the model. The two rowing boats face opposite ways.
export const craft = {
  bike0: { label: 'City bike', kind: 'bike', L: 1.82, W: 0.58 },
  bike1: { label: 'Basket bike', kind: 'bike', L: 1.84, W: 0.64 },
  bike2: { label: 'Classic bike', kind: 'bike', L: 1.8, W: 0.46 },
  motorcycle: { label: 'Motorcycle', kind: 'motorcycle', L: 2.05, W: 0.84 },
  scooter: { label: 'E-scooter', kind: 'scooter', L: 1.16, W: 0.45 },
  boat0: { label: 'Rowboat', kind: 'row', L: 4.8, W: 1.56, draft: 0.12 },
  boat1: { label: 'Wooden rowboat', kind: 'row', L: 4.4, W: 1.68, draft: 0.12, flipped: true },
  boat2: { label: 'Cabin boat', kind: 'motor', L: 7.6, W: 2.4, draft: 0.42 },
  lk_open: { label: 'Motorboat', kind: 'motor', L: 5.8, W: 2.05, draft: 0.35, seat: [-0.05, 1.45], sit: [0.12, 0.2] },
  lk_day: { label: 'Day cruiser', kind: 'motor', L: 6.3, W: 2.35, draft: 0.4, seat: [-0.9, 1.84], enclosed: true },
  lk_yacht: {
    label: 'Sailboat',
    kind: 'sail',
    L: 9.2,
    W: 3,
    draft: 0.9,
    top: 3.9,
    seat: [-3, 2.35],
    sit: [3.35, 0.89]
  },
  lk_yacht2: {
    label: 'Daysailer',
    kind: 'sail',
    L: 7.4,
    W: 2.5,
    draft: 0.7,
    top: 3.4,
    seat: [-2.4, 2.05],
    sit: [2.7, 0.71]
  },
  ship_a: { label: 'Passenger ship', kind: 'ship', L: 29, W: 6.8, draft: 1 },
  ship_b: { label: 'Passenger ship', kind: 'ship', L: 27, W: 5.6, draft: 1 },
  ship_c: { label: 'Passenger ship', kind: 'ship', L: 32, W: 7.2, draft: 1 },
  ship_d: { label: 'Passenger ship', kind: 'ship', L: 29.6, W: 6.6, draft: 1 }
}

// Draw just the borrowed vehicle separately. The normal scenery batches can
// stay cached even when the wheels or hull move less than a metre per frame.
class Mobile {
  constructor(scene, ref, b) {
    this.root = new THREE.Group()
    this.root.name = 'Riding ' + ref.k
    this.root.rotation.order = 'YXZ'
    scene.add(this.root)
    if (b.fit) {
      this.rig = rigCycle(this.root, ref, b)
      return
    }
    if (b.kind === 'sail') {
      this.rig = rigSailboat(this.root, ref, b)
      return
    }
    const pool = ref.P.pools[ref.k]
    for (const l of pool.lv)
      for (const m of l.ms) {
        const o = new THREE.InstancedMesh(m.geometry, m.material, 1)
        o.setMatrixAt(0, l.mx)
        if (m.instanceColor) o.setColorAt(0, new THREE.Color().fromArray(pool.C, ref.i * 3))
        o.castShadow = m.castShadow
        o.receiveShadow = m.receiveShadow
        o.frustumCulled = false
        o.renderOrder = m.renderOrder
        o.userData = { ...m.userData, near: l.a - 5, far: l.b + 5 }
        this.root.add(o)
      }
  }
  pose(b, parked = false) {
    const g = this.root
    g.position.set(b.x, b.y + (parked ? 0 : b.bob), b.z)
    g.rotation.set(b.pitch, b.a, parked ? (b.land ? 0.065 : 0) : b.roll + (b.rock || 0))
    if (!b.flipped) g.rotateY(PI)
    if (!parked && b.fit?.peg) {
      // The chassis and rider pitch about the midpoint of the two springs.
      // The wheel groups travel the opposite way to stay on the road.
      g.translateY(-0.5 * ((b.fork || 0) + (b.shock || 0)))
      g.rotateX(Math.atan2((b.fork || 0) - (b.shock || 0), b.fit.front - b.fit.rear))
    }
    g.updateMatrix()
    return g.matrix.elements
  }
  draw(camera, b, time) {
    if (!b.deck) {
      const pose = this.pose(b)
      if (b.fit || b.kind === 'sail') b.riderMatrix = pose
    }
    if (this.rig) return this.rig.draw(b, time)
    const d = camera.position.distanceTo(this.root.position)
    for (const mesh of this.root.children) mesh.visible = d >= mesh.userData.near && d <= mesh.userData.far
  }
  dispose() {
    this.root.removeFromParent()
    if (this.rig) return this.rig.dispose()
    for (const o of this.root.children) o.dispose() // instance buffers only, keep shared geometry/materials
  }
}

export class Riding {
  constructor(o) {
    Object.assign(this, o)
    this.test = { x: 0, z: 0 }
  }

  enter(ref, rider, fleet, boat = this.boat) {
    const { S, W, solids, props3d } = this
    if (rider) {
      ref = props3d.addCycle(rider.kind, rider.x, rider.y, rider.z, rider.a + PI, rider.tint)
      solids.furn(ref.k, rider.x, rider.y, rider.z, rider.a + PI, ref)
      rider.e = null
    }
    const desc = craft[ref?.k || fleet?.model || 'ship_b'],
      cruise = !ref && !fleet
    const e = ref && ref.P.items[ref.k][ref.i]
    const b = fleet
      ? motion(fleet.x, fleet.y - (fleet.model === 'boat0' ? 0.12 : 0), fleet.z, fleet.a + PI, fleet.v)
      : cruise
        ? motion(boat.x, boat.LV, boat.z, boat.a + PI, boat.v)
        : motion(e[9], e[10], e[11], Math.atan2(e[6], e[8]) + (desc.flipped ? 0 : PI), rider?.v || 0)
    Object.assign(b, desc, { ref, cruise, land: desc.draft === undefined })
    if (ref) solids.takeRide(ref)
    if (b.land) {
      b.fit = b.kind === 'motorcycle' ? motorcycleFit : b.kind === 'scooter' ? scooterFit : fits[ref.k]
      b.phase = 0.21
      // Bikes stand close together in racks. Wheel the selected bike out onto
      // the clear side before mounting it, favouring the side the player is on.
      b.y = this.solid(b.x, b.z, b.y)
      if (!this.unrack(b)) {
        solids.parkRide(ref, this.original(e), S.snow)
        this.toast('No clear ground', 'There is no space to ride here. Try a different rack.')
        return false
      }
    } else {
      b.LV = W.water(b.x, b.z)
      b.vessel = boat
      if (b.kind === 'sail') {
        b.aux = 0
        b.windward = 0
      }
      if (!this.launch(b)) {
        if (ref) solids.parkRide(ref, this.original(e), S.snow)
        this.toast('No clear water', 'This berth is blocked. Try another boat nearby.')
        return false
      }
      if (fleet) {
        b.ref = ref = S.lakes.take(fleet)
        solids.takeRide(ref)
      }
      if (cruise) b.label = boat.line ? 'Viikinsaari ferry' : 'Harbour cruise'
      S.vessel = cruise ? boat : null
      boat.manual = b
      boat.o_.length = 0
      boat.wk.visible = false
    }
    if (ref) this.model = new Mobile(this.scene, ref, b)
    S.mount = b
    const saddle = b.land && !b.fit.deck
    Object.assign(S, {
      mode: b.land ? 'cycle' : 'helm',
      yaw: b.a,
      pitch: saddle ? saddlePitch(b) : b.land ? -0.17 : -0.27,
      cam: saddle ? 0 : 1,
      td: null,
      idle: 5,
      speed: 0,
      vy: 0,
      wet: 0,
      climb: null
    })
    S.p.set(b.x, b.y, b.z)
    return true
  }
  original(e) {
    return [e[0], e[1], e[2], 0, e[3], e[4], e[5], 0, e[6], e[7], e[8], 0, e[9], e[10], e[11], 1]
  }
  unrack(b) {
    const { S } = this,
      x = b.x,
      z = b.z
    const forward = (S.p.x - x) * sin(b.a) + (S.p.z - z) * cos(b.a) < 0 ? 1 : -1
    for (const d of [0, 1.3, 2, 2.8, 3.6, 4.5, 5.5, 7, 9, 12, 16, 20, 25, 30, 35, 40, 45, 50])
      for (const side of [forward, -forward]) {
        for (const angle of d > 1 ? [0, 0.55, -0.55, 1.2, -1.2, PI / 2, -PI / 2] : [0]) {
          const a = b.a + angle + (side < 0 ? PI : 0)
          const X = x - sin(a) * d,
            Z = z - cos(a) * d,
            h = this.solid(X, Z, b.y)
          if (abs(h - b.y) > 1.1 + d * 0.08 || !this.clearCycle(b, X, Z, h, a, 1.1)) continue
          // A rack often faces another row of bikes. Turn towards the most
          // open path without moving the bike any farther from its owner.
          let heading = a,
            best = 0
          for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, PI / 2, -PI / 2]) {
            const A = a + turn
            if (turn && !this.clearCycle(b, X, Z, h, A, 1.1)) continue
            let free = 0,
              ground = h
            for (let j = 1; j <= 16; j++) {
              const u = X - sin(A) * j,
                v = Z - cos(A) * j
              if (!this.clearCycle(b, u, v, ground, A)) break
              ground = this.solid(u, v, ground)
              free++
            }
            if (free > best) {
              heading = A
              best = free
            }
            if (best === 16) break
          }
          Object.assign(b, { x: X, z: Z, y: h, a: heading })
          return true
        }
      }
  }
  clearCycle(b, x, z, y, a, extra = 0) {
    const { W, solids, S, traffic } = this,
      s = sin(a),
      c = cos(a)
    const radius = b.fit?.peg ? 0.315 : 0.245
    const edge = b.L * 0.33,
      t = this.test
    for (let f = -edge; f < edge + extra + 0.01; f += edge) {
      const X = x - s * f,
        Z = z - c * f
      const h = this.solid(X, Z, y)
      if (abs(h - y) > 0.48 || h < W.water(X, Z) - 0.1 || !W.open(X, Z) || !solids.free(X, Z, h, radius)) return false
      const hit = (o, k) => {
        const px = o.mx ?? o.x,
          pz = o.mz ?? o.z
        if (abs(px - X) > 9 || abs(pz - Z) > 9) return false
        t.x = X
        t.z = Z
        return solids.box(t, radius, h, px, pz, o.a, (k?.W || 1.8) / 2, (k?.L || 4.4) / 2, o.y - 0.3, 2)
      }
      if (hit(S.car, this.crowd.cars.me?.kt)) return false
      for (const o of traffic.cars) if (o.e && hit(o, o.kt)) return false
      for (const o of traffic.trams)
        if (o.trail && abs(o.hx - X) < 42 && abs(o.hz - Z) < 42) {
          for (const m of o.m) {
            t.x = X
            t.z = Z
            if (solids.box(t, 0.23, h, m.position.x, m.position.z, m.rotation.y, 1.38, 3.85, m.position.y - 0.3, 3))
              return false
          }
        }
    }
    return true
  }
  // Hull samples check depth at the keel and both sides. A deck well above
  // the water is a bridge. A low one is a pier and blocks the boat.
  waterway(b, x, z, a) {
    const { W, solids, boat } = this,
      s = sin(a),
      c = cos(a),
      w = b.LV
    const n = b.kind === 'ship' ? 6 : 4,
      reach = b.L * 0.43
    const clear = b.kind === 'ship' ? 5 : b.kind === 'sail' ? b.L * 1.34 : 3.2
    for (let i = 0; i <= n; i++) {
      const f = reach * ((2 * i) / n - 1),
        r = b.W * (i === n ? 0.19 : 0.4)
      const X = x - s * f,
        Z = z - c * f
      for (let j = -1; j <= 1; j++) {
        const u = X + j * r * c,
          v = Z - j * r * s
        if (!W.open(u, v) || abs(W.water(u, v) - w) > 0.35 || W.height(u, v) > w - b.draft || W.inside(u, v, w + 0.5))
          return false
        const g = W.ground(u, v)
        if (g > w - 0.12 && g < w + clear) return false
      }
      const q = this.test
      q.x = X
      q.z = Z
      if (solids.hit(q, r, w - 0.2, 0, clear, 0)) return false
      for (const vessel of [boat, this.S.ferry]) {
        if (!vessel?.ready || (b.cruise && vessel === b.vessel) || abs(w - vessel.LV) >= 1) continue
        if (solids.box(q, r, w, vessel.x, vessel.z, vessel.a, 2.55, 12.6, w - 0.4, 5)) return false
      }
    }
    return true
  }
  launch(b) {
    // When tightly moored, cast off into the nearest open channel. Try both
    // directions and prefer a clear run ahead, even at a stern-in berth.
    const { x, z, a, LV } = b
    if (LV < -50) return false
    if (b.v > 0 && this.waterway(b, x, z, a)) return true
    let best,
      bestCost = Infinity
    const reach = b.kind === 'row' ? 13 : b.kind === 'motor' ? 21 : 29
    const turns = [0, 0.26, -0.26, 0.52, -0.52, PI, PI / 2, -PI / 2, 2.35, -2.35]
    for (let d = 0; d < (b.kind === 'ship' ? 36 : 24); d += b.kind === 'ship' ? 2 : 1) {
      if (d >= bestCost) break
      for (let i = 0; i < (d ? 16 : 1); i++) {
        const X = x - sin(a + (i * PI) / 8) * d,
          Z = z - cos(a + (i * PI) / 8) * d
        for (const shift of turns) {
          const A = a + shift,
            cost = d + abs(shift) * 1.4
          if (cost >= bestCost || !this.waterway(b, X, Z, A)) continue
          // Check the water between the berth and the first metre too.
          // A narrow post can fall between two whole-metre samples.
          const ux = sin(A),
            uz = cos(A)
          let free = 0
          while (free < reach) {
            const next = free + (free < 2 ? 0.5 : 1)
            if (!this.waterway(b, X - ux * next, Z - uz * next, A)) break
            free = next
          }
          if (free < 1) continue
          const score = cost + (reach - free) * 1.3
          if (score < bestCost) {
            best = { x: X, z: Z, a: A }
            bestCost = score
          }
        }
      }
    }
    if (best) {
      if (abs(best.a - a) > 0.5 || Math.hypot(x - best.x, z - best.z) > 2) b.v = 0
      Object.assign(b, best)
    }
    return !!best
  }
  // Slow for a person directly in the path. Looking ahead by time lets a
  // pedestrian finish crossing and leaves room to steer around a queue.
  yieldToPeople(b, keys) {
    const folk = this.crowd.folk,
      s = sin(b.a),
      c = cos(b.a)
    if (!folk.on || b.v < 0 || keys.throttle < 0 || keys.brake) return
    const look = b.fit.peg ? Math.max(10, (b.v * b.v) / (this.S.snow ? 5 : 9) + 2.5) : 10
    for (const list of [folk.live, folk.act])
      for (const p of list || []) {
        const x = p.x - b.x,
          z = p.z - b.z
        if (abs(x) > look || abs(z) > look || abs(p.y - b.y) > 1.7 || p.cr) continue
        const d = -s * x - c * z
        if (d < 0.05 || d > (b.fit.peg ? look : 1.4 + b.v * 0.8)) continue
        const v = list === folk.live ? (p.v || 0) * (p.mv ?? 1) : 0
        const side = x * c - z * s,
          crossing = sin(b.a - p.a) * v
        if (abs(side + crossing * Math.min(0.65, (d - 0.75) / Math.max(1, b.v))) > 0.59) continue
        const ahead = Math.max(0, v * cos(b.a - p.a))
        const limit = ahead + Math.sqrt((this.S.snow ? 5 : 9) * Math.max(0, d - 1.25))
        if (b.v >= limit) {
          keys.throttle = 0
          keys.brake = b.v > limit + 0.04
          if (d < 1.02 && abs(side) < 0.55) b.v = Math.min(b.v, ahead)
          if (keys.brake) break
        }
      }
  }
  wheelGround(x, z, y) {
    const g = this.solid(x, z, y)
    // Kerbs and lowered crossings sit above the terrain, beneath bridges.
    return g < this.W.height(x, z) + 0.35 ? g + this.W.lift(x, z) : g
  }
  step(dt) {
    const { S, W } = this,
      b = S.mount,
      keys = b.land && S.assist?.on ? S.assist.keys(dt) : controls(this.K, this.input)
    if (b.land) this.yieldToPeople(b, keys)
    if (b.land && (b.surfaceTime = (b.surfaceTime || 0) - dt) <= 0) {
      b.surfaceTime = 0.2
      const surface = this.sound.ground(b.x, b.z, W, b.y)
      b.paved = surface === 'stone'
      b.soft = surface === 'gravel' || surface === 'grass'
    }
    const n = Math.ceil(dt * 90),
      h = dt / n
    for (let i = 0; i < n; i++) {
      const { x, z, a } = b
      if (b.land) {
        const fit = b.fit,
          span = fit.front - fit.rear,
          fx = sin(a),
          fz = cos(a)
        const front = this.wheelGround(x - fx * fit.front, z - fz * fit.front, b.y)
        const rear = this.wheelGround(x - fx * fit.rear, z - fz * fit.rear, b.y)
        const grade = clamp(Math.atan2(front - rear, span), -0.4, 0.4)
        const { wheel, frontWheel, phase, distance, rock } = b
        const grip = (S.snow ? 0.32 : 0.88 - this.wet() * 0.26) * (b.soft ? 0.72 : 1)
        cycleStep(b, keys, h, grade, grip, b.soft)
        if (this.clearCycle(b, b.x, b.z, b.y, b.a)) {
          const ground = this.wheelGround(b.x, b.z, b.y)
          const axle = clamp(rear + (front - rear) * (-fit.rear / span), ground - 0.12, ground + 0.12)
          // A rising front wheel compresses the rider's elbows and knees.
          const bump = clamp((grade - b.pitch) * 4, 0, 1) * Math.min(1, abs(b.v) / 2)
          b.compression = (b.compression || 0) + (bump - (b.compression || 0)) * ease(11, h)
          b.y += (axle - b.y) * ease(42, h)
          continue
        }
        b.wheel = wheel
        b.frontWheel = frontWheel
        b.phase = phase
        b.distance = distance
        b.rock = rock
        b.power = 0
      } else {
        // S.time already includes this frame. Sample each interval once.
        marineStep(b, keys, h, b.kind, lakeSwell.value, S.time - dt + i * h)
        if (this.waterway(b, b.x, b.z, b.a)) continue
        if (this.waterway(b, b.x, b.z, a)) {
          b.a = a
          b.yawRate = 0
          continue
        }
      }
      // An oblique contact can still turn away from a wall or a pier.
      b.x = x
      b.z = z
      if (b.land ? !this.clearCycle(b, x, z, b.y, b.a) : !this.waterway(b, x, z, b.a)) b.a = a
      if (abs(b.v) > 1.5) {
        S.shake = Math.min(0.25, abs(b.v) * 0.025)
        feel.kick(0.42, 0.38)
      }
      b.v = b.drift = b.yawRate = 0
    }
    // Crew positions are updated before draw(). Share this exact hull pose.
    if (b.kind === 'ship' && this.model) b.deck = this.model.pose(b)
    S.p.set(b.x, b.y + b.bob, b.z)
    S.idle += dt
    if (S.idle > 1.25 && b.land) {
      // Trail the line in chase view. From the saddle, look a short way
      // through the bend, letting the bars move below a quieter horizon.
      const ahead = S.cam ? 0.045 : b.fit.deck ? 0.14 : 0.21
      S.yaw += wrap(b.a + b.yawRate * ahead - S.yaw) * ease(S.cam ? 6.8 : 10, dt)
      const pitch = S.cam ? -0.17 : saddlePitch(b)
      S.pitch += (pitch + b.pitch * 0.6 - b.bracing * 0.032 - S.pitch) * ease(5, dt)
    } else if (S.idle > 1.25) {
      S.yaw += wrap(b.a + b.yawRate * 0.14 - S.yaw) * ease(3.1, dt)
      const pitch = S.cam ? -0.27 : (this.seat?.pitch ?? (b.kind === 'row' ? -0.3 : -0.075)) + b.pitch * 0.7
      S.pitch += (pitch - S.pitch) * ease(3.2, dt)
    }
    if (b.soft && abs(b.v) > 3) feel.hold(0, 0.12)
  }
  eye(cp, third) {
    this.extraPitch = 0
    const { S } = this,
      b = S.mount,
      ship = b.kind === 'ship',
      motor = b.kind === 'motor',
      sail = b.kind === 'sail'
    if (b.land && S.cam) b.eyeLocal = null
    if (S.cam) {
      const dist = b.land ? 3.25 + Math.min(1.05, abs(b.v) * 0.085) : ship ? b.L * 0.98 : sail ? b.L * 1.75 : b.L + 3
      third(
        dist,
        b.land ? 1.08 : ship ? 3.7 : motor ? 2.1 : sail ? b.L * 0.49 : 1.55,
        sail ? 1.1 * (b.windward || 0) : b.fit ? 0.19 : 0
      )
      // Against a quay the normal chase arm can collapse into the rower.
      // Look down from over the hull until there is room behind it again.
      const minArm = b.land ? 1.7 : b.L * (sail ? 1.32 : 0.61)
      if (S.td < minArm) {
        const lift = (minArm - S.td) * (b.land ? 1.3 : 1)
        cp.y += lift
        this.extraPitch = -Math.atan2(lift, Math.max(0.65, S.td))
      } else this.extraPitch = 0
    } else if (!this.seat?.eye(cp)) {
      if (b.fit) {
        this.model.pose(b)
        riderEye(b, cp)
        b.eyeLocal = (this.eyeLocal ||= new THREE.Vector3()).copy(cp)
        cp.applyMatrix4(this.model.root.matrix)
        return b.roll * (b.fit.peg ? 0.18 : 0.105)
      }
      const offset = b.seat ? b.seat[0] : ship ? b.L * 0.32 : motor ? 2.45 : 0
      const eye = b.seat ? b.seat[1] : ship ? 5.6 : motor ? 2.45 : 1.45
      const side = sail ? 0.75 * b.windward - sin(b.roll) * eye : 0
      cp.set(
        b.x - sin(b.a) * offset + cos(b.a) * side,
        S.p.y + eye + sin(b.pitch) * offset,
        b.z - cos(b.a) * offset - sin(b.a) * side
      )
    }
    return S.cam ? 0 : b.roll * 0.55
  }
  leave(travel = false) {
    const { S, solids } = this,
      b = S.mount
    if (!b) return
    // Out on the lake nobody is left behind in the water while a ship drifts or goes home.
    if (
      !travel &&
      b.kind === 'ship' &&
      !(b.shore = solids.stand(b.x, b.z, b.LV + 1, 0.3, b.W / 2 + 0.8, b.L / 2 + 5, 2.7))
    ) {
      this.toast(
        'No quay here',
        `Bring the ship alongside a quay or close to the shore to go ashore. The map (${key('M')}) also takes you anywhere.`,
        6000
      )
      return
    }
    if (this.model) {
      if (!b.land) b.pitch = 0
      solids.parkRide(b.ref, this.model.pose(b, true), S.snow)
      this.model.dispose()
      this.model = null
    }
    if (!b.land) {
      b.vessel.manual = null
      b.vessel.home()
      S.vessel = null
      if (this.sound.lp) {
        this.sound.drop('cruise')
        this.sound.drop('cruisewash')
      }
    }
    Object.assign(S, {
      mode: 'walk',
      mount: null,
      cam: 0,
      speed: 0,
      vy: 0,
      on: true,
      wet: 0,
      pitch: 0,
      td: null,
      face: b.a
    })
    if (travel) return
    if (b.land) this.exitTo(b.x, b.y, b.z, b.a, b.fit.peg ? 0.54 : 0.39)
    else {
      const d = b.W / 2 + 0.8
      const shore = solids.stand(b.x, b.z, b.LV + 1, 0.3, d, b.L / 2 + 5, 2.7)
      if (shore) S.p.set(...shore)
      else {
        S.p.set(b.x + cos(b.a) * d, b.LV - 0.5, b.z - sin(b.a) * d)
        S.on = false
      }
    }
  }
}
