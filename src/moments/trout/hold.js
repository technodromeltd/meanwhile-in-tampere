import * as T from 'three'
import { U } from '../../shared.js'
import { LAND, LEND } from './rules.js'
import { stiff } from './fish.js'

// A catch close to the eyes: it comes in through the shallow water, is lifted, lies heavily in two hands, and goes back into the
// stream or into the bucket. The hands follow the fish, not the other way round: so they never let go of what they hold.
const V = T.Vector3,
  { min, max, sin, cos, abs, PI, exp, random } = Math,
  clamp = (v, a, b) => max(a, min(b, v)),
  ease = (t) => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t)),
  UP = new V(0, 1, 0)

export function makeHold({
  W,
  S,
  hands,
  water,
  noise,
  camp,
  campAt,
  bucket,
  Y,
  YAW,
  OUT,
  FLOW,
  root,
  view,
  kick,
  frame
}) {
  const { right, fwd, put, eye } = frame,
    kept = [],
    a = new V(),
    b = new V(),
    c = new V(),
    dir = new V(),
    face = new V(),
    held = new V(),
    from = new V(),
    last = new V(),
    speed = new V(),
    q = new T.Quaternion(),
    q2 = new T.Quaternion(),
    m = new T.Matrix4(),
    palms = { R: new V(), L: new V(), set: false }
  let wr = { e: 0, next: 2.4, n: 0 }, // a wriggle: what is left of it, when the next one comes
    roll = 0,
    swishT = 0,
    flung = false
  const beat = (fish, strength, speed_, dt, curve = 0, quick = 8) => {
    if (!fish.bend) return
    fish.bend.x += (strength - fish.bend.x) * (1 - exp(-quick * dt))
    fish.bend.y += speed_ * dt
    fish.bend.z += (curve - fish.bend.z) * (1 - exp(-quick * dt))
  }
  // head to the left, the back up and a little towards the eyes
  const across = (lean = 0.2, turn = 0) => {
    a.copy(right).negate().applyAxisAngle(UP, turn)
    b.copy(UP).addScaledVector(fwd, -lean).normalize()
    c.crossVectors(a, b).normalize()
    b.crossVectors(c, a)
    return q.setFromRotationMatrix(m.makeBasis(a, b, c))
  }
  // a place on the fish, bent as the fish is bent now: k from the nose 0 to the tail 1, y and z in metres from its middle line
  const on = (fish, k, y, z, o) => {
    const L = fish.scale.x,
      d = fish.bend
        ? fish.bend.x * sin(fish.bend.y - k * 4.4) * (0.1 + k * k) + fish.bend.z * (k - 0.42) * (k - 0.42)
        : 0
    return o
      .set((0.5 - k) * L, y, d * L + z)
      .applyQuaternion(fish.quaternion)
      .add(fish.position)
  }
  // over the water before the knees
  const ahead = (o, x, z) => o.copy(eye).addScaledVector(right, x).addScaledVector(fwd, z)
  // the palms do not jump from one place to the next
  const reach = (side, p, dt, k = 16) => {
    const o = palms[side]
    if (!palms.set) o.copy(p)
    o.lerp(p, 1 - exp(-k * dt))
    return o
  }
  // both hands round the fish. open 0: closed round it, 1: let go and sunk away
  function grip(fish, L, dt, open = 0, away = 0) {
    if (!hands) return
    const squeeze = 0.04 * wr.e,
      drop = away * 0.34
    // the right hand closes round the thin part before the tail
    on(fish, 0.8, -0.034 * L - 0.019 - open * 0.03, 0.004, a)
    a.addScaledVector(fwd, -0.006).addScaledVector(right, away * 0.1)
    a.y -= drop
    dir.copy(fwd).addScaledVector(right, -0.34).addScaledVector(UP, 0.1).normalize()
    face.copy(UP).addScaledVector(fwd, -0.12)
    face.addScaledVector(dir, -face.dot(dir)).normalize()
    hands.right(
      reach('R', a, dt, 40),
      dir,
      face,
      0.74 - 0.5 * open + squeeze,
      c.copy(right).multiplyScalar(0.7).addScaledVector(UP, -1),
      0.95 - 0.7 * open
    )
    // the left one lies under the belly behind the breast fins, its fingers up the far flank
    on(fish, 0.375, -0.091 * L - 0.015 - open * 0.03, 0.002, a)
    a.addScaledVector(fwd, -0.004).addScaledVector(right, -away * 0.1)
    a.y -= drop
    dir.copy(fwd).addScaledVector(right, 0.42).addScaledVector(UP, 0.06).normalize()
    face.copy(UP).addScaledVector(fwd, -0.1)
    face.addScaledVector(dir, -face.dot(dir)).normalize()
    hands.left(
      reach('L', a, dt, 40),
      dir,
      face,
      0.47 - 0.3 * open + squeeze,
      c.copy(right).multiplyScalar(-0.7).addScaledVector(UP, -1),
      0.72 - 0.5 * open
    )
    palms.set = true
  }
  const shakeOff = (fish, L, n, k = 1) => {
    for (let i = 0; i < n; i++) {
      on(fish, 0.1 + 0.85 * random(), 0, 0, a)
      water.spray(a.x, a.y, a.z, 1, 1.5 * k, 0.9 * k, 0.5)
    }
  }
  // ---- through the shallow water to the hands. Three bursts, each time a little nearer
  function land(fish, f, t, dt) {
    const L = fish.scale.x,
      k = ease(t / (LAND - 0.45)),
      burst = max(0, sin(t * 6.2 - 0.3)) ** 2 * (f.joke ? 0 : 1)
    if (t <= dt * 1.5 || !palms.set) {
      from.copy(fish.position)
      q2.copy(fish.quaternion)
      palms.set = false
      Object.assign(wr, { e: 0, next: 1.9 + random() * 0.8, n: 0 })
      fish.beats = 0
    }
    ahead(held, 0.02, 0.43 + 0.16 * L)
    held.y = Y + (f.joke ? 0.02 : 0.012)
    fish.position.copy(from).lerp(held, k)
    fish.position.y = held.y + 0.05 * burst
    fish.position.addScaledVector(right, 0.05 * sin(t * 13) * (1 - k))
    fish.quaternion.copy(q2).slerp(across(0.25, 0.14 * sin(t * 11) * burst), ease(t / (LAND * 0.7)))
    if (!f.joke) {
      fish.rotateX(0.5 * burst * sin(t * 17))
      beat(fish, 0.12 + 0.34 * burst, 15 + 16 * burst, dt)
      fish.life.set(0, 0.4, 0.3 + 0.2 * sin(t * 9))
    }
    const beats = Math.floor((t * 6.2 + 0.9) / (2 * PI))
    if (burst > 0.55 && fish.beats <= beats) {
      fish.beats = beats + 1
      on(fish, 0.9, 0, 0, a)
      water.crown(a.x, a.z, 0.5, 0.35)
      noise.splash(0.5)
      noise.slap(0.5)
      kick(0.02, 0.012)
    }
    if (random() < dt * 14 * (0.3 + burst)) water.ring(fish.position.x, fish.position.z, 0.5 + 0.5 * burst, 1.2, 0.8)
    const near = ease((t - LAND + 0.75) / 0.5)
    grip(fish, L, dt, 1 - near, 1 - ease((t - LAND + 1) / 0.5))
  }
  // ---- in the hands
  function show(fish, f, t, dt) {
    const L = fish.scale.x,
      up = 1 - exp(-3.4 * t) * (cos(5.2 * t) + 0.5 * sin(5.2 * t)), // heavy: a little too high, then it sinks back
      heavy = f.joke ? 0.3 : clamp(f.kg / 3, 0.15, 1)
    if (t <= dt * 1.5) from.copy(fish.position)
    put(
      held,
      f.id === 'boot' ? -0.06 : 0.01,
      f.id === 'boot' ? -0.2 : f.joke ? -0.14 : -0.125,
      f.id === 'boot' ? 0.66 : f.joke ? 0.58 : 0.47 + 0.2 * L
    )
    held.y += 0.005 * sin(S.time * 1.5) - 0.012 * heavy * (1 + sin(S.time * 0.9))
    fish.position.copy(from).lerp(held, up)
    wr.e = max(0, wr.e - dt * (wr.e > 0.5 ? 1.1 : 2.2))
    if (!f.joke && t > wr.next) {
      // it was quiet, and then it is not
      wr.next = t + 2.2 + random() * 2.6
      wr.e = 1
      wr.n++
      noise.slap(0.55 + 0.45 * heavy)
      kick(0.03 + 0.03 * heavy, 0.03 * (random() < 0.5 ? -1 : 1), 0.02)
      shakeOff(fish, L, 16, 1 + 0.5 * heavy)
    }
    const e = f.joke ? 0 : ease(wr.e * 1.5),
      s = sin(t * 31)
    fish.position.addScaledVector(right, 0.012 * e * s).addScaledVector(UP, 0.016 * e * sin(t * 23))
    q2.copy(across(0.22, 0.05 * sin(S.time * 0.7)))
    fish.quaternion.slerp(q2, 1 - exp(-10 * dt))
    if (f.joke) return joke(fish, f, t, dt)
    fish.rotateX(0.22 * e * sin(t * 27))
    beat(fish, 0.012 + 0.27 * e, 5 + 24 * e, dt, 0.1 * sin(t * 0.9), 14)
    fish.life.set(
      0.17 * (0.5 + heavy) * min(1, up),
      0.24 + 0.24 * sin(t * 3.4),
      0.1 + 0.34 * max(0, sin(t * 1.9)) ** 2 + 0.2 * e
    )
    // the water runs off: a sheet, strings, drops
    if (random() < dt * (t < 0.6 ? 70 : 26 * exp(-0.7 * (t - 0.6)) + 1.6)) {
      on(fish, 0.12 + 0.84 * random(), -0.06 * L, 0, a)
      water.spray(a.x, a.y, a.z, t < 0.6 ? 2 : 1, 0.05, 0.05, 0.32 + 0.3 * random())
      if (t > 1.6) noise.drip(1, 0.05, 0.1)
    }
    grip(fish, L, dt)
  }
  // the boot hangs by its shaft and is emptied; the bell lies in one palm
  function joke(fish, f, t, dt) {
    const boot = f.id === 'boot'
    if (boot) {
      const pour = ease((t - 0.7) / 0.5) * (1 - ease((t - 2.3) / 0.6))
      q.setFromAxisAngle(UP, YAW + PI + 0.35)
      q.multiply(q2.setFromAxisAngle(c.set(0, 0, 1), -0.16 - 1.05 * pour + 0.05 * sin(t * 1.7)))
      fish.quaternion.slerp(q, 1 - exp(-9 * dt))
      if (pour > 0.55 && random() < dt * 55) {
        a.set(0.03, 0.29, 0).applyQuaternion(fish.quaternion).add(fish.position)
        water.spray(a.x, a.y, a.z, 2, 0.05, 0.14, 0.9)
        if (random() < 0.12) noise.drip(2, 0.07, 0.15)
      }
    } else {
      q.setFromAxisAngle(UP, YAW + 0.5).multiply(q2.setFromAxisAngle(c.set(1, 0, 0), 0.5))
      fish.quaternion.slerp(q, 1 - exp(-9 * dt))
      if (t < 1.8 && random() < dt * 14)
        water.spray(fish.position.x, fish.position.y - 0.03, fish.position.z, 1, 0.05, 0.05, 0.4)
    }
    if (!hands) return
    // right hand: round the back of the shaft, or under the bell
    if (boot) {
      a.set(-0.066, 0.2, 0).applyQuaternion(fish.quaternion).add(fish.position)
      dir.set(0.1, 0.16, -1).applyQuaternion(fish.quaternion)
      dir.copy(fwd).addScaledVector(UP, 0.3).normalize()
      face.copy(right).negate().addScaledVector(UP, 0.1)
      face.addScaledVector(dir, -face.dot(dir)).normalize()
      a.addScaledVector(right, 0.0)
      hands.right(reach('R', a, dt, 40), dir, face, 0.42, c.copy(right).addScaledVector(UP, -0.8), 0.4)
      a.set(0.1, -0.012, 0).applyQuaternion(fish.quaternion).add(fish.position).addScaledVector(fwd, -0.02)
    } else {
      a.copy(fish.position).addScaledVector(UP, -0.032).addScaledVector(fwd, -0.012)
      dir.copy(fwd).addScaledVector(right, -0.5).addScaledVector(UP, 0.05).normalize()
      face.copy(UP).addScaledVector(dir, -UP.dot(dir)).normalize()
      hands.right(reach('R', a, dt, 40), dir, face, 0.34, c.copy(right).addScaledVector(UP, -0.8), 0.5)
      put(a, -0.3, -0.6, 0.3)
    }
    dir.copy(fwd).addScaledVector(right, 0.5).normalize()
    face.copy(UP).addScaledVector(dir, -UP.dot(dir)).normalize()
    hands.left(reach('L', a, dt, 12), dir, face, 0.3, c.copy(right).negate().addScaledVector(UP, -0.8), 0.4)
    palms.set = true
  }
  // ---- held upright against the stream. k: how much of its strength is back
  function free(fish, t, dt, k, holding) {
    const L = fish.scale.x,
      low = ease(t / LEND)
    if (t <= dt * 1.5) {
      from.copy(fish.position)
      roll = 0
      flung = false
    }
    ahead(held, 0.02, 0.43 + 0.16 * L)
    held.y = Y + 0.02 - 0.012 * k + 0.006 * sin(S.time * 2.1)
    fish.position.copy(from).lerp(held, low)
    fish.position.y += 0.03 * sin(low * PI)
    roll += ((1 - k) * (holding ? 0.1 : 0.42) * sin(S.time * 1.1 + 0.6) - roll) * (1 - exp(-3 * dt))
    fish.quaternion.slerp(across(0.12, 0.04 * sin(S.time * 2)), 1 - exp(-9 * dt))
    fish.rotateX(roll)
    wr.e = 0
    beat(fish, 0.02 + 0.2 * k * k, 3.5 + 13 * k, dt, 0.05 * sin(S.time), 6)
    fish.life.set(0.1 * (1 - low), 0.3 + 0.3 * sin(t * (3 + 4 * k)), 0.12 + 0.16 * max(0, sin(t * (2 + 3 * k))))
    if (low > 0.9 && (swishT -= dt * (3.5 + 13 * k)) < 0) {
      swishT = 2 * PI
      on(fish, 0.95, 0, 0, a)
      water.ring(a.x, a.z, 0.3 + 0.5 * k, 1.3, 0.35 + 0.5 * k)
      if (k > 0.5) water.spray(a.x, Y + 0.02, a.z, Math.round(4 * k), 0.9 * k, 0.5, 0.4)
      noise.swish(k)
    }
    grip(fish, L, dt, 0.16 * k)
  }
  const weak = () => {
    roll = 0.95
    noise.slap(0.2)
    kick(0.012, 0)
  }
  // ---- one flick and it is off. The hands stay in the water for a moment, as one does
  function off(fish, t, dt) {
    const L = fish.scale.x
    if (t <= dt * 1.5) {
      fish.gone = Math.atan2(right.z, -right.x) // it looks to the left
      speed.set(0, 0, 0)
      last.copy(fish.position)
    }
    const wind = 0.13
    if (t < wind) beat(fish, 0.05, 6, dt, 1.5, 24)
    else {
      if (!flung) {
        flung = true
        noise.gone()
        on(fish, 0.98, 0, 0, a)
        water.crown(a.x, a.z, 0.6, 0.35)
        // towards the eyes as well
        water.spray(a.x, Y + 0.05, a.z, 12, 3, 1.5, 0.8)
        water.ring(last.x, last.z, 1.5, 3.6, 0.5)
        water.ring(last.x, last.z, 0.8, 2.6, 0.4)
        kick(0.035, -0.02, 0.012)
      }
      const h = t - wind,
        v = 3.4 * (1 - exp(-16 * h)) * (0.35 + 0.65 * exp(-1.2 * h))
      beat(fish, 0.36, 30, dt, -0.3 * exp(-6 * h), 20)
      fish.gone += -1.15 * dt * (h < 0.9 ? 1 : 0.2) // upstream, and out to where it is deep
      fish.position.x += cos(fish.gone) * v * dt
      fish.position.z -= sin(fish.gone) * v * dt
      fish.position.y = Y + 0.01 - 0.55 * ease(h / 0.55)
      fish.quaternion.setFromAxisAngle(UP, fish.gone)
      fish.rotateZ(-0.35 * ease(h / 0.3))
      fish.visible = h < 0.6
      water.shade(
        fish.position.x + cos(fish.gone) * L * 0.5,
        fish.position.z - sin(fish.gone) * L * 0.5,
        fish.gone,
        L * 1.1,
        0.85 * (1 - ease((h - 0.5) / 1)),
        0.6 * (1 - ease((h - 0.1) / 0.9)),
        fish.bend.y
      )
    }
    if (!hands) return
    // open hands, slowly out of the picture
    const sink = ease((t - 1.5) / 1.2),
      spread = ease((t - wind) / 0.35)
    ahead(a, 0.02 + 0.3 * L, 0.43 + 0.16 * L)
    a.y = Y - 0.02 - 0.3 * sink + 0.008 * sin(t * 2)
    a.addScaledVector(right, 0.03 * spread)
    dir.copy(fwd).addScaledVector(right, -0.34).normalize()
    face.copy(UP)
    hands.right(
      reach('R', a, dt, 9),
      dir,
      face,
      0.62 - 0.38 * spread,
      c.copy(right).multiplyScalar(0.7).addScaledVector(UP, -1),
      0.4
    )
    ahead(a, 0.02 - 0.17 * L, 0.43 + 0.16 * L)
    a.y = Y - 0.03 - 0.3 * sink + 0.008 * sin(t * 2 + 1)
    a.addScaledVector(right, -0.03 * spread)
    dir.copy(fwd).addScaledVector(right, 0.42).normalize()
    hands.left(
      reach('L', a, dt, 9),
      dir,
      face,
      0.45 - 0.2 * spread,
      c.copy(right).multiplyScalar(-0.7).addScaledVector(UP, -1),
      0.4
    )
    if (t > 0.5 && t < 2 && random() < dt * 3) noise.drip(1, 0.06, 0.1)
  }
  // ---- into the bucket, or beside the box
  function keep(fish, f, t, dt) {
    const L = fish.scale.x
    if (t <= dt * 1.5) {
      from.copy(fish.position)
      flung = false
    }
    const goal =
        f.id === 'boot'
          ? b.copy(campAt).addScaledVector(OUT, 0.34).addScaledVector(FLOW, -0.12)
          : f.id === 'bell'
            ? camp.localToWorld(b.set(-0.03, 0.2, 0.05))
            : b.copy(bucket).setY(bucket.y + 0.42),
      k = ease(t / 0.95),
      fall = ease((t - 0.95) / 0.3),
      hold = 1 - ease((t - 0.95) / 0.35)
    if (f.id === 'boot') goal.y = W.ground(goal.x, goal.z) + 0.002
    fish.position.copy(from).lerp(goal, k)
    fish.position.y += sin(k * PI) * 0.3
    if (f.joke) {
      fish.quaternion.slerp(q.setFromAxisAngle(UP, YAW + 0.8), 1 - exp(-6 * dt))
      fish.joke = f.id
      if (t > 0.95 && !flung) {
        flung = true
        noise.thump()
      }
    } else {
      // head first
      q.setFromUnitVectors(c.set(1, 0, 0), b.set(0.05, -1, 0.12).normalize())
      fish.quaternion.slerp(q, 1 - exp(-7 * dt))
      fish.position.y -= fall * (0.42 - L * 0.5 + 0.14)
      fish.life.set(0, 0.2, 0.1)
      beat(fish, 0.1, 9, dt, 0.3 * fall)
      if (fall >= 1 && fish.visible) {
        const copy = stiff(fish),
          n = kept.length
        copy.scale.copy(fish.scale)
        copy.position.copy(fish.position)
        copy.position.x += (n % 2 ? 0.05 : -0.04) * (n ? 1 : 0.5)
        copy.quaternion.setFromUnitVectors(c.set(1, 0, 0), b.set(0.1 - 0.16 * n, -1, 0.12 - 0.14 * n).normalize())
        copy.rotateX(1.4 + n * 1.1)
        root.add(copy)
        kept.push(copy)
        fish.visible = false
        noise.thump()
        noise.plop(0.7)
      }
    }
    if (!hands) return
    if (f.joke) {
      a.copy(fish.position).addScaledVector(UP, f.id === 'boot' ? 0.2 : 0.03)
      a.addScaledVector(right, 0.05 + 0.1 * (1 - hold))
    } else a.copy(fish.position).addScaledVector(UP, 0.3 * L * ease(t / 0.5) + 0.12 * (1 - hold))
    dir.copy(fwd).addScaledVector(right, -0.9).addScaledVector(UP, -0.5).normalize()
    face.copy(right).negate().addScaledVector(fwd, -0.9).addScaledVector(UP, -0.1)
    face.addScaledVector(dir, -face.dot(dir)).normalize()
    hands.right(reach('R', a, dt, 30), dir, face, 0.25 + 0.55 * hold, c.copy(right).addScaledVector(UP, -0.5), 0.8)
    put(a, -0.34, -0.5, 0.3)
    hands.left(reach('L', a, dt, 7), fwd, dir.copy(UP), 0.3, c.copy(right).negate().addScaledVector(UP, -0.7), 0.3)
  }
  return {
    land,
    show,
    free,
    weak,
    off,
    keep,
    beat,
    get wriggle() {
      return wr.e
    },
    clean() {
      for (const k of kept.splice(0)) {
        root.remove(k)
        k.traverse((o) => o.geometry?.dispose())
      }
      palms.set = false
    }
  }
}
