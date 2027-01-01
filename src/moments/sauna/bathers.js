import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { packedModels } from '../../packed.js'
import { armOf, reach, twist } from './limbs.js'
import { PLACES, LAYER } from './room.js'

// The people on the benches. Their bodies breathe and move by the calm loops of the crowd of the city (sitting, standing, walking); over
// that lie a bent back, arms that reach for something, a head that turns to whoever speaks, a jaw and eyelids. What they feel comes
// from the game in `feel`. They look along +z at yaw 0, their left is +x; all places are metres in the room.
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z),
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ease = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  near = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  rnd = (a, b) => a + Math.random() * (b - a),
  WOMEN = { left: 1, near: 1 },
  STEP = 0.4, // one gets up a little in front of the seat
  PACE = 1.35, // metres a second of the walking loop
  SIT = 0.49 // the seat in the sitting loop
// where the wrists are, from the middle of the seat (right is -x), where the elbows point, and how the hands bend: inwards, down
const ARMS = {
  knees: { lean: 0.66, R: [-0.06, 0.15, 0.47, -0.8, -0.6, 0, 0.5, 0.7], L: [0.07, 0.13, 0.45, 0.8, -0.6, 0, 0.5, 0.8] },
  thighs: { lean: 0.2, R: [-0.14, 0.18, 0.3, -1, 0.1, -0.5, 0.25, 0.2], L: [0.14, 0.18, 0.3, 1, 0.1, -0.5, 0.25, 0.2] },
  back: { lean: -0.16, R: [-0.3, 0.06, -0.2, -0.6, 0.2, -1, 0, 0], L: [0.15, 0.18, 0.28, 1, 0.1, -0.5, 0.25, 0.2] },
  hug: { lean: 0.42, R: [0.09, 0.41, 0.19, -0.8, -0.45, 0, 1.05, 0], L: [-0.08, 0.34, 0.24, 0.8, -0.45, 0, 1.15, 0] }
}
const HABIT = {
  top: ['knees', 'thighs', 'back'],
  corner: ['back', 'knees', 'thighs'],
  quiet: ['knees', 'thighs'],
  left: ['clip', 'thighs', 'knees'],
  near: ['clip', 'thighs'],
  door: ['thighs', 'knees']
}
const v = V(),
  v2 = V(),
  v3 = V(),
  out = V(),
  right = V(),
  q = new T.Quaternion(),
  q2 = new T.Quaternion(),
  Y = V(0, 1, 0)

export class Bather {
  constructor(id, scene, clips, skin) {
    this.id = id
    this.place = PLACES[id]
    this.group = new T.Group()
    this.group.name = 'bather ' + id
    this.group.add(scene)
    scene.traverse((o) => {
      if (!o.isMesh) return
      this.mesh = o
      o.frustumCulled = false
      o.material = skin(o.material)
      o.layers.set(LAYER)
    })
    const bone = (this.bone = (n) => scene.getObjectByName('Bip01' + (n && '_' + n)))
    scene.updateMatrixWorld(true)
    this.hip = bone('')
    this.back = [bone('Spine1'), bone('Spine2')]
    this.neck = bone('Neck')
    this.head = bone('Head')
    this.headRest = this.head.getWorldQuaternion(new T.Quaternion()).invert()
    this.legs = ['R', 'L'].map((s) => ['Thigh', 'Calf', 'Foot'].map((n) => bone(s + '_' + n)))
    this.arms = { R: null, L: null }
    for (const s of ['R', 'L'])
      this.arms[s] = {
        joints: ['UpperArm', 'Forearm', 'Hand'].map((n) => bone(s + '_' + n)),
        old: [0, 1, 2].map(() => new T.Quaternion()),
        w: 0,
        at: V(),
        out: V(),
        to: null
      }
    // the face has no loop of its own: its joints start from the same place in every picture
    this.jaw = bone('MJaw')
    this.lids = ['LEyeBlinkTop', 'REyeBlinkTop'].map(bone)
    this.face = [this.jaw, ...this.lids].map((b) => [b, b.quaternion.clone(), b.position.clone()])
    this.grip = armOf(bone, 'R')
    this.gripOld = this.grip.joints.map(() => new T.Quaternion())
    this.hold = null // what armOf() takes, while the right hand has the ladle
    this.holdW = 0
    this.mixer = new T.AnimationMixer(scene)
    this.loop = {}
    for (const n of ['sit', 'idle', 'walk']) {
      const a = (this.loop[n] = this.mixer.clipAction(clips.find((c) => c.name === n)))
      a.play()
      a.time = Math.random() * a.getClip().duration
    }
    this.feet = [V(), V()]
    this.soles = [new T.Quaternion(), new T.Quaternion()]
    // where the feet are when this body sits, seen from the seat: whoever sits down puts them there first
    this.loop.idle.setEffectiveWeight(0)
    this.loop.walk.setEffectiveWeight(0)
    this.mixer.update(0)
    this.group.updateMatrixWorld(true)
    this.steps = this.legs.map(([, , f]) => [f.getWorldPosition(V()), f.getWorldQuaternion(new T.Quaternion())])
    this.feel = { heat: 0, cold: 0, wave: 0 }
    this.at = V() // the head, in the room
    this.look = V(0, 1.4, -4)
    this.reset()
  }
  /** back to the seat, or out of the room */
  reset(away) {
    const { x, z, yaw } = this.place
    this.x = x
    this.z = z
    this.yaw = yaw
    this.seat = { x, z, yaw }
    this.up = this.goal = away ? 1 : 0
    this.plant = true
    this.shuffle = 0
    this.path = []
    this.then = null
    this.moving = 0
    this.speed = 1
    this.lean = this.ducks = this.talk = this.open = this.turn = this.nod = 0
    this.mood = HABIT[this.id][0]
    this.next = rnd(4, 12)
    this.blink = rnd(0, 4)
    this.point = null
    this.pointing = 0
    this.hold = null
    this.holdW = 0
    this.group.visible = !away
    this.swear = this.stoop = 0
    this.face2 = undefined
  }
  /** get up, walk along these points, and then */
  go(path, then, speed = 1) {
    this.goal = 1
    this.path = path.map(([x, z]) => ({ x, z }))
    this.then = then
    this.speed = speed
  }
  /** sit down where one stands before */
  sit() {
    const { x, z, yaw } = this.place
    this.seat = { x, z, yaw }
    this.goal = 0
    this.plant = true
  }
  /** where one stands just after getting up */
  get front() {
    const { x, z, yaw } = this.place
    return [x + STEP * Math.sin(yaw), z + STEP * Math.cos(yaw)]
  }
  walk(dt) {
    const p = this.path[0]
    let fast = 0
    if (p && this.up > 0.93) {
      const dx = p.x - this.x,
        dz = p.z - this.z,
        d = Math.hypot(dx, dz),
        off = near(Math.atan2(dx, dz) - this.yaw)
      this.yaw += clamp(off, -dt * 4.5, dt * 4.5)
      fast = clamp(Math.cos(off) * 1.3) * (this.path.length > 1 ? 1 : clamp(0.35 + d * 1.6))
      const s = Math.min(d, this.speed * fast * dt)
      if (d > 1e-4) {
        this.x += (dx / d) * s
        this.z += (dz / d) * s
      }
      if (d < (this.path.length > 1 ? 0.16 : 0.03)) this.path.shift()
      if (!this.path.length && this.then) {
        const f = this.then
        this.then = null
        f()
      }
    } else if (this.face2 !== undefined && this.up > 0.93) {
      const off = near(this.face2 - this.yaw)
      this.yaw += clamp(off, -dt * 3.4, dt * 3.4)
      if (Math.abs(off) > 0.3) this.shuffle = 0.4
    }
    this.moving += (Math.max(fast, this.shuffle) - this.moving) * Math.min(1, dt * 7)
  }
  update(dt, O) {
    if (!this.group.visible) return
    const { loop, group } = this,
      was = this.up
    this.up = this.goal ? Math.min(1, this.up + dt / 1.15) : Math.max(0, this.up - dt / 1.3)
    this.shuffle = 0 // small steps while one turns on the spot
    if (this.goal === 0 && this.up > 0) {
      // turn round before one sits down
      const off = near(this.seat.yaw - this.yaw)
      this.yaw += clamp(off, -dt * 4, dt * 4)
      if (Math.abs(off) > 0.35) {
        this.up = was
        this.shuffle = 0.4
      }
    }
    this.walk(dt)
    const s = ease(this.up),
      m = clamp(this.moving * 1.15),
      fwd = [Math.sin(this.yaw), Math.cos(this.yaw)]
    loop.sit.setEffectiveWeight(1 - s)
    loop.idle.setEffectiveWeight(s * (1 - m))
    loop.walk.setEffectiveWeight(s * m)
    loop.walk.setEffectiveTimeScale((this.speed / PACE) * (0.5 + 0.5 * m))
    for (const [b, r, p] of this.face) {
      b.quaternion.copy(r)
      b.position.copy(p)
    }
    this.mixer.update(dt)
    // the place: on the seat, or on both feet
    if (this.up < 1) {
      const a = this.seat
      if (this.up <= 0) {
        this.x = a.x
        this.z = a.z
      } else if (!this.path.length || this.up < 0.93) {
        this.x = a.x + STEP * s * Math.sin(a.yaw)
        this.z = a.z + STEP * s * Math.cos(a.yaw)
      }
    }
    const { top, foot } = this.place
    group.position.set(this.x, foot * (1 - s), this.z)
    group.rotation.y = this.yaw
    group.updateMatrixWorld(true)
    // feet stay where they are while the body comes down on the real height of the bench, or gets up
    const planted = 1 - ease((this.up - 0.8) / 0.2)
    if (planted > 0) {
      if (this.plant) {
        this.plant = false
        q2.setFromAxisAngle(Y, this.seat.yaw)
        this.steps.forEach(([at, turn], i) => {
          this.feet[i].copy(at).applyQuaternion(q2).add(O)
          this.feet[i].x += this.seat.x
          this.feet[i].y += foot
          this.feet[i].z += this.seat.z
          this.soles[i].copy(q2).multiply(turn)
        })
      }
      if (this.up < 0.02)
        this.legs.forEach((l, i) => {
          this.feet[i].lerp(l[2].getWorldPosition(v3), Math.min(1, dt * 4))
          this.soles[i].slerp(l[2].getWorldQuaternion(q2), Math.min(1, dt * 4))
        })
      this.hip.position.y += (top - foot - SIT) * (1 - s)
      this.hip.updateWorldMatrix(false, true)
      out.set(fwd[0], 0.25, fwd[1])
      this.legs.forEach((l, i) => {
        l[2].getWorldPosition(v3).lerp(this.feet[i], planted)
        reach(l[0], l[1], l[2], v3, out)
        l[2].parent.getWorldQuaternion(q)
        l[2].quaternion.slerp(q.invert().multiply(this.soles[i]), planted)
        l[2].updateWorldMatrix(false, true)
      })
    }
    this.body(dt, s, fwd)
    this.turnHead(dt, O)
    this.speak(dt)
    for (const k of ['R', 'L']) this.arm(k, dt, s, O)
    this.ladle(dt)
    this.head.getWorldPosition(this.at).sub(O)
    this.at.y += 0.07
  }
  /** how the back bends: habit, heat, cold, anger, and getting up */
  body(dt, s, fwd) {
    const f = this.feel,
      hot = clamp(Math.max(f.heat * 1.2, f.wave * 1.7))
    this.ducks += (hot - this.ducks) * Math.min(1, dt * (hot > this.ducks ? 2.6 : 1.1))
    if ((this.next -= dt) < 0) {
      this.next = rnd(9, 22)
      const h = HABIT[this.id]
      this.mood = h[(h.indexOf(this.mood) + 1) % h.length]
    }
    this.swear = Math.max(0, this.swear - dt)
    const arms = this.swear > 0 ? 'thighs' : this.ducks > 0.35 ? 'knees' : f.cold > 0.5 ? 'hug' : this.mood,
      pose = ARMS[arms]
    this.pose = pose
    const want = ((pose?.lean ?? 0.05) + 0.34 * this.ducks + (this.swear > 0 ? 0.16 : 0)) * (1 - s) + this.stoop * s
    this.lean += (want - this.lean) * Math.min(1, dt * 3)
    const breath = Math.sin(this.loop.sit.time * 1.9 + this.place.z * 3) * 0.014 * (1 + 1.6 * this.ducks),
      rise = 0.5 * Math.sin(Math.PI * s) * (this.up < 1 && this.up > 0 ? 1 : 0)
    right.set(fwd[1], 0, -fwd[0])
    for (const [i, b] of this.back.entries())
      twist(b, q.setFromAxisAngle(right, (this.lean + rise) * (i ? 0.45 : 0.55) + breath * (i ? 1 : -0.6)))
  }
  turnHead(dt, O) {
    const { head, neck } = this
    head.getWorldPosition(v)
    // where the face looks now, and where it should
    head.getWorldQuaternion(q).multiply(this.headRest)
    v2.set(0, 0, 1).applyQuaternion(q)
    v3.copy(this.look).add(O).sub(v)
    const yaw0 = Math.atan2(v2.x, v2.z),
      pitch0 = Math.asin(clamp(v2.y, -1, 1)),
      side = near(Math.atan2(v3.x, v3.z) - this.yaw),
      down = Math.max(0, this.ducks - 0.25) * 0.75 * (this.talk ? 0.5 : 1),
      yaw = this.yaw + clamp(side, -1.25, 1.25) * (1 - 0.55 * clamp(down * 1.6)),
      pitch = clamp(Math.atan2(v3.y, Math.hypot(v3.x, v3.z)), -0.6, 0.45) * (1 - down) - down
    const k = Math.min(1, dt * 4.2)
    this.turn += (near(yaw - yaw0) - this.turn) * k
    this.nod += (pitch - pitch0 - this.nod) * k
    right.set(Math.cos(this.yaw + this.turn), 0, -Math.sin(this.yaw + this.turn))
    const shake = this.talk ? 0.03 * Math.sin(this.loop.sit.time * 7) : 0
    for (const [b, w] of [
      [neck, 0.42],
      [head, 0.58]
    ]) {
      twist(b, q.setFromAxisAngle(Y, this.turn * w))
      twist(b, q.setFromAxisAngle(right, -(this.nod + shake) * w))
    }
    this.ear = right.clone()
  }
  /** the jaw moves with the words, the eyes close now and then, and for longer in the heat */
  speak(dt) {
    const t = (this.clock = (this.clock || 0) + dt),
      n = Math.abs(Math.sin(t * 11.3) * 0.6 + Math.sin(t * 17.9 + 1) * 0.5) * (Math.sin(t * 3.1) > -0.75 ? 1 : 0.1),
      want = this.talk ? (this.talk > 1 ? 0.34 : 0.2) * n : 0.02 * this.ducks
    this.open += (want - this.open) * Math.min(1, dt * 22)
    if (this.open > 0.002) twist(this.jaw, q.setFromAxisAngle(this.ear, this.open))
    if ((this.blink -= dt) < -0.14 - 0.9 * clamp(this.ducks - 0.3)) this.blink = rnd(1.4, 5)
    if (this.blink < 0) for (const b of this.lids) twist(b, q.setFromAxisAngle(this.ear, 0.5))
  }
  arm(k, dt, s, O) {
    const a = this.arms[k],
      { top, foot } = this.place,
      p = this.pose?.[k],
      sign = k === 'R' ? -1 : 1,
      // the hands go to the ears when it is really hot
      ears = this.ducks > 0.72 && this.id !== 'quiet' && this.up < 0.1
    this.pointing = Math.max(0, this.pointing - (k === 'R' ? dt : 0))
    const aims = k === 'R' && this.pointing > 0 && this.point && this.up < 0.2
    let w = 0
    if (aims) {
      a.joints[0].getWorldPosition(v)
      v2.copy(this.point).add(O).sub(v).normalize()
      v.addScaledVector(v2, 0.47)
      v.y += 0.05 + 0.03 * Math.sin(this.clock * 15)
      out.set(0, -1, 0)
      w = 1
    } else if (ears) {
      this.head.getWorldPosition(v)
      v.addScaledVector(this.ear, sign * 0.125).addScaledVector(Y, 0.02)
      out.copy(this.ear).multiplyScalar(sign).addScaledVector(Y, -0.6)
      w = 1
    } else if (p && this.up < 0.5) {
      const c = Math.cos(this.yaw),
        d = Math.sin(this.yaw),
        give = 0.02 * Math.sin(this.clock * 0.9 + sign)
      v.set(this.x + p[0] * c + p[2] * d, top + p[1] + give * 0.4, this.z - p[0] * d + p[2] * c).add(O)
      out.set(p[3] * c + p[5] * d, p[4], -p[3] * d + p[5] * c)
      w = 1 - s * 2
    }
    if (w > 0) {
      const n = a.w < 0.02 ? 1 : Math.min(1, dt * 4.5)
      v.sub(O)
      a.at.lerp(v, n)
      a.out.lerp(out, n)
    }
    a.w += (clamp(w) - a.w) * Math.min(1, dt * 4)
    if (a.w < 0.02) return
    a.joints.forEach((j, i) => a.old[i].copy(j.quaternion))
    reach(...a.joints, v.copy(a.at).add(O), a.out)
    if (a.w > 0.3 && p && !aims && !ears) {
      twist(a.joints[2], q.setFromAxisAngle(Y, -sign * p[6]))
      twist(a.joints[2], q.setFromAxisAngle(right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), p[7]))
    }
    a.joints.forEach((j, i) => j.quaternion.copy(q.copy(a.old[i]).slerp(j.quaternion, a.w)))
    a.joints[0].updateWorldMatrix(false, true)
  }
  ladle(dt) {
    this.holdW = clamp(this.holdW + (this.hold ? dt * 3.5 : -dt * 2.5))
    if (this.holdW <= 0 || !(this.hold || this.held)) return
    if (this.hold) this.held = this.hold
    const w = ease(this.holdW),
      J = this.grip.joints
    J.forEach((j, i) => this.gripOld[i].copy(j.quaternion))
    this.grip(this.held)
    J.forEach((j, i) => j.quaternion.copy(q.copy(this.gripOld[i]).slerp(j.quaternion, w)))
    J[0].updateWorldMatrix(false, true)
  }
}

/** all of them, by name. skin: (material) => material under the lights of the room */
export async function loadBathers() {
  const loader = packedModels(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)),
    at = import.meta.env.BASE_URL + 'photo/models/',
    ids = Object.keys(PLACES),
    [cm, cf, ...all] = await Promise.all(
      ['people/clips_m', 'people/clips_f', ...ids.map((id) => 'sauna/' + id)].map((f) =>
        loader.loadAsync(at + f + '.glb')
      )
    )
  return (skin) =>
    Object.fromEntries(ids.map((id, i) => [id, new Bather(id, all[i].scene, (WOMEN[id] ? cf : cm).animations, skin)]))
}
