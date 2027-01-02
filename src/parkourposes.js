import { riderPoses } from './riderposes.js'
import { catchPhase, stance } from './parkourholds.js'
import { Vector3, Quaternion, Euler, Matrix4, DataUtils } from 'three'

// The crowd texture stores world-space skin transforms, three RGBA texels per bone.
// Solve only the player's row, in metres in the avatar's +Z forward, +X left frame.
const V = () => new Vector3(),
  Q = () => new Quaternion()
const mix = (a, b, t) => a + (b - a) * t,
  tau = Math.PI * 2
const ease = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const pulse = (a, b, c, d, x) => ease(a, b, x) * ease(d, c, x)
const cycle = (u) => u - Math.floor(u)
// Cubic segment with endpoint velocities in metres per stride.
function arc(x, duration, a, b, va, vb) {
  const u = x / duration
  return mix(a, b, u * u * (3 - 2 * u)) + x * (1 - u) * ((1 - u) * va - u * vb)
}

export function parkourPoses(bones, nodes, texture, row) {
  const joint = (name) => bones.indexOf('Bip01_' + name)
  const root = bones.indexOf('Bip01'),
    hips = joint('Pelvis'),
    back = joint('Spine'),
    waist = joint('Spine1')
  const chest = joint('Spine2'),
    neck = joint('Neck'),
    head = joint('Head')
  const index = bones.map((name) => nodes.findIndex((n) => n.name === name))
  const bind = index.map((i) => V().setFromMatrixPosition(nodes[i].w)),
    parent = bones.map(() => -1)
  nodes.forEach((n, i) =>
    n.children?.forEach((k) => {
      const b = index.indexOf(k)
      if (b >= 0) parent[b] = index.indexOf(i)
    })
  )
  const p = bones.map(V),
    q = bones.map(Q),
    offset = bind.map((v, i) => (parent[i] < 0 ? V() : v.clone().sub(bind[parent[i]])))
  const m = new Matrix4(),
    e = new Euler(),
    axis = V(),
    across = V(),
    normal = V(),
    rot = Q(),
    tmp = V()
  function frame(out, dir, n) {
    return out.setFromRotationMatrix(m.makeBasis(dir, across.crossVectors(n, dir), n))
  }
  function chain(a, b, c) {
    const first = offset[b].clone(),
      last = offset[c].clone(),
      near = first.length(),
      far = last.length()
    normal.crossVectors(first, last).normalize()
    return {
      a,
      b,
      c,
      near,
      far,
      first: frame(Q(), first.normalize(), normal).invert(),
      last: frame(Q(), last.normalize(), normal).invert()
    }
  }
  const sides = [1, -1].map((s) => {
    const j = (name) => joint((s > 0 ? 'L_' : 'R_') + name)
    const arm = chain(j('UpperArm'), j('Forearm'), j('Hand')),
      leg = chain(j('Thigh'), j('Calf'), j('Foot'))
    // Orient the palm from the actual metacarpals. Index fingers point inwards across the edge.
    const knuckles = V().subVectors(bind[j('Finger1')], bind[j('Finger4')]).multiplyScalar(-s)
    const fingers = offset[j('Finger2')].clone().normalize()
    normal.crossVectors(fingers, knuckles).normalize()
    const palm = Q()
      .setFromRotationMatrix(m.makeBasis(across.crossVectors(normal, fingers), normal, fingers))
      .invert()
    const digits = bones.map((_, i) => i).filter((i) => bones[i].startsWith(bones[arm.c].slice(0, -4) + 'Finger'))
    return {
      s,
      arm,
      leg,
      palm,
      clav: j('Clavicle'),
      toe: j('Toe0'),
      tip: j('Finger22'),
      digits,
      curl: digits.map((i) => (/Finger0/.test(bones[i]) ? 0.21 : /Finger\d1/.test(bones[i]) ? 1.16 : 0.66))
    }
  })

  // Two rigid links, with the bend plane specifying both the elbow/knee and bone twist.
  const direction = V(),
    target = V(),
    pole = V()
  function reach({ a, b, c, near, far, first, last }) {
    const d = direction.subVectors(target, p[a])
    const l = Math.min(near + far - 0.001, Math.max(Math.abs(near - far) + 0.001, d.length()))
    if (!d.lengthSq()) d.set(0, -1, 0)
    d.normalize()
    const along = (l * l + near * near - far * far) / (2 * l)
    normal.crossVectors(pole, d)
    if (normal.lengthSq() < 1e-8) normal.crossVectors(Math.abs(d.z) < 0.9 ? axis.set(0, 0, 1) : axis.set(1, 0, 0), d)
    normal.normalize()
    pole.crossVectors(d, normal)
    p[b]
      .copy(p[a])
      .addScaledVector(d, along)
      .addScaledVector(pole, Math.sqrt(Math.max(0, near * near - along * along)))
    p[c].copy(p[a]).addScaledVector(d, l)
    frame(q[a], axis.subVectors(p[b], p[a]).normalize(), normal).multiply(first)
    frame(q[b], axis.subVectors(p[c], p[b]).normalize(), normal).multiply(last)
  }
  function place(i) {
    const a = parent[i]
    p[i].copy(offset[i]).applyQuaternion(q[a]).add(p[a])
  }
  function torso(y, pitch, bank, twist, look, x = 0, z = 0, lift = 0, gaze = 0, headBank = bank * 0.42) {
    p[root].set(x, y, z)
    q[root].setFromEuler(e.set(pitch * 0.43, -twist * 0.3, bank * 0.75, 'ZYX'))
    for (const i of [hips, back, waist, chest, neck, head]) {
      place(i)
      if (i === waist) q[i].setFromEuler(e.set(pitch * 0.77, twist * 0.42, bank, 'ZYX'))
      else if (i === chest) q[i].setFromEuler(e.set(pitch, twist, bank, 'ZYX'))
      else if (i === head) q[i].setFromEuler(e.set(look, gaze - twist * 0.14, headBank, 'ZYX'))
      else q[i].copy(q[parent[i]])
    }
    for (const { s, arm, leg, clav } of sides) {
      place(leg.a)
      place(clav)
      q[clav].copy(q[neck]).multiply(rot.setFromEuler(e.set(0, -s * lift * 0.5, s * lift)))
      place(arm.a)
    }
  }
  function hand(
    { s, arm, palm, digits, curl },
    x,
    y,
    z,
    grip = 0,
    bank = 0,
    spread = 0.56,
    incline = 0,
    close = 0.3,
    bar,
    eye,
    lever = 0
  ) {
    target.set(x, y, z)
    if (eye) {
      // The wide riding camera is behind the head. Solve the visible arms
      // from its shoulders, keeping the same reach and bar contacts.
      p[arm.a]
        .set(eye.x + s * 0.21, eye.y - 0.16, eye.z + 0.035)
        .sub(target)
        .clampLength(0, arm.near + arm.far - 0.02)
        .add(target)
    }
    if (spread != null) pole.set(s * spread, -0.46, -0.83)
    reach(arm)
    // Follow the forearm between holds. Blend the pitch/yaw/bank separately so a
    // passing wrist cannot flip to the other side of a half turn at release.
    const dir = tmp.subVectors(p[arm.c], p[arm.b])
    const pitch = Math.atan2(-dir.y, Math.max(0.055, dir.z))
    const yaw = Math.atan2(dir.x, Math.hypot(dir.y, dir.z))
    if (bar)
      q[arm.c]
        .copy(bar)
        .multiply(rot.setFromEuler(e.set(incline, 0, bank)))
        .multiply(palm)
    else
      q[arm.c]
        .setFromEuler(e.set(mix(pitch, incline, grip), yaw * (1 - grip), mix(-s * 1.22, bank, grip)))
        .multiply(palm)
    const flex = close * (1 - grip)
    if (flex) axis.set(1, 0, 0).applyQuaternion(bar || q[arm.c])
    for (let j = 0; j < digits.length; j++) {
      const i = digits[j]
      place(i)
      q[i].copy(q[parent[i]])
      if (flex) {
        // The thumb wraps under the grip from the other side.
        const leverFinger = lever && /Finger1/.test(bones[i])
        const bend = bar && bones[i].includes('Finger0') ? -0.27 : leverFinger ? curl[j] * (1 - 0.56 * lever) : curl[j]
        q[i].premultiply(rot.setFromAxisAngle(axis, bend * flex))
      }
    }
  }
  // Free arm swing is shoulder-led. Its elbow determines the pole, lagging the forearm.
  function drive(side, swing, bend, out = 0.07, close = 0.58, inward = 0.27) {
    const { s, arm } = side,
      shoulder = p[arm.a]
    pole.set(s * out, -Math.cos(swing), Math.sin(swing)).setLength(arm.near)
    const angle = swing + bend
    tmp
      .set(-s * inward, -Math.cos(angle), Math.sin(angle))
      .setLength(arm.far)
      .add(pole)
      .add(shoulder)
    hand(side, tmp.x, tmp.y, tmp.z, 0, 0, null, 0, close)
  }
  function foot({ s, leg, toe }, x, y, z, pitch = 0, bank = 0, splay = 0.12, sweep = 0) {
    target.set(x, y, z)
    // Bank the knee's flexion plane with the hips when both legs sweep sideways.
    const d = tmp.subVectors(target, p[leg.a]),
      sn = Math.sin(sweep),
      cs = Math.cos(sweep)
    pole.set(s * splay - d.z * sn, d.z * cs, d.x * sn - d.y * cs)
    reach(leg)
    q[leg.c].setFromEuler(e.set(pitch, 0, bank, 'ZXY'))
    place(toe)
    q[toe].copy(q[leg.c])
  }
  function move(delta) {
    for (const point of p) point.add(delta)
  }
  // Shift weight over a planted hand when the animated shoulder would exceed full extension.
  function support({ arm }, x, y, z, strength) {
    const d = tmp.set(x, y, z).sub(p[arm.a]),
      excess = d.length() - arm.near - arm.far + 0.01
    if (excess > 0) move(d.setLength(Math.min(0.35, excess) * strength))
  }
  // Touchdown and toe-off use the same local velocity as the root, with the opposite sign.
  function sprint(c, compression = 0) {
    const stride = Math.max(2.6, c.stride),
      effort = ease(2.9, 4.1, stride)
    const phase = cycle(c.ph + 0.18),
      stance = 0.67 / stride
    const bob = 0.5 - 0.5 * Math.cos(2 * tau * (phase - stance * 0.5))
    const turn = Math.cos(tau * (phase + 0.17))
    torso(
      0.79 + 0.094 * bob - compression * 0.22,
      0.24 + 0.1 * effort + 0.51 * compression,
      -0.052 * Math.cos(tau * phase),
      0.26 * turn,
      0.018 + 0.038 * bob + 0.24 * compression,
      0.03 * Math.cos(tau * (phase - 0.09)),
      -0.048 - 0.1 * compression,
      0.04
    )
    for (const side of sides) {
      const { s } = side,
        u = cycle(phase + (s > 0 ? 0 : 0.5))
      const swing = Math.cos(tau * (u + 0.13)),
        follow = Math.sin(tau * (u + 0.06))
      drive(
        side,
        -0.46 - (0.77 + 0.15 * effort) * swing,
        1.48 + 0.38 * follow - compression * 0.46,
        0.24 + compression * 0.42,
        0.58,
        0.09
      )
      const reach = 0.312,
        back = reach - 0.67
      let z, height, pitch
      if (u < stance) {
        z = reach - stride * u
        pitch = 0.41 * ease(0.5, 1, u / stance)
        height = 0.102 * Math.cos(pitch) + 0.134 * Math.sin(pitch)
      } else {
        const lift = 0.45 + effort * 0.09
        if (u < 0.39) {
          z = arc(u - stance, 0.39 - stance, back, -0.57, -stride, 0)
          height = arc(u - stance, 0.39 - stance, 0.147, lift, 0, 0.87)
        } else if (u < 0.64) {
          z = arc(u - 0.39, 0.25, -0.57, -0.02, 0, 3.32)
          height = arc(u - 0.39, 0.25, lift, 0.41, 0.87, -0.96)
        } else {
          z = arc(u - 0.64, 0.36, -0.02, reach, 3.32, -stride)
          height = arc(u - 0.64, 0.36, 0.41, 0.102, -0.96, 0)
        }
        pitch = 0.41 * ease(0.91, 0.51, u) + 0.95 * pulse(stance, 0.42, 0.49, 0.91, u)
      }
      foot(side, s * (0.098 + 0.028 * bob), height, z, pitch, 0, 0.055)
    }
  }

  const ledge = V(),
    previousHold = V(),
    onset = V()
  let turnCos = 1,
    turnSin = 0,
    span = 0.235
  function hold(target, point, feet, yaw) {
    const dx = point.x - feet.x,
      dz = point.z - feet.z,
      c = Math.cos(yaw),
      s = Math.sin(yaw)
    return target.set(-dx * c + dz * s, point.y - feet.y, -dx * s - dz * c)
  }
  // Wrist and knuckles straddle the outer edge. On a thin rung, reduce the hand separation.
  function wrist(side, anchor, offset, weight, x, y, z, lift = 0) {
    hand(
      side,
      mix(x, anchor.x + turnCos * offset, weight),
      mix(y, anchor.y + 0.025 + lift, weight),
      mix(z, anchor.z - turnSin * offset - 0.044, weight),
      weight,
      0,
      0.88,
      0,
      0.18
    )
  }
  function catchWeight(k, t) {
    if (!k.caught) return 0
    return Math.min(1, 0.45 + (k.impact || 0) * 0.09) * Math.sin(Math.PI * t) * (1 - 0.35 * t)
  }
  // Solve the ankle backwards from the ball of the foot. The toe stays in
  // the same place in the world even as the heel rotates and the hip rises.
  const toeA = V(),
    toeB = V(),
    toeC = V()
  function toePoint(out, anchor, point) {
    if (point.loose) return out.set(p[hips].x + point.x, p[hips].y - 0.77, p[hips].z - 0.065)
    return out.set(
      anchor.x + point.x * turnCos + point.z * turnSin,
      anchor.y + point.y,
      anchor.z - point.x * turnSin + point.z * turnCos
    )
  }
  function toeStep(side, a, b, u, pitchA, pitchB, arc, splay = 0.36) {
    const swing = 4 * u * (1 - u),
      pitch = mix(pitchA, pitchB, u) + 0.36 * swing
    tmp.copy(offset[side.toe]).applyQuaternion(rot.setFromEuler(e.set(pitch, 0, 0)))
    foot(
      side,
      mix(a.x, b.x, u) - tmp.x + side.s * 0.026 * swing,
      mix(a.y, b.y, u) - tmp.y + arc * 0.2 * swing,
      mix(a.z, b.z, u) - tmp.z - arc * swing,
      pitch,
      0,
      splay * (1 - 0.52 * swing)
    )
  }
  const heelAngle = (shoe) => (shoe.loose ? 0.52 : shoe.shelf ? 0.18 : -0.55)
  function stepUp(side, k, t, start, end) {
    const power = side.s === start.drive
    const a = power ? start.high : start.low,
      b = power ? end.low : end.high
    toePoint(toeA, previousHold, a)
    toePoint(toeB, ledge, b)
    if (!power && k.brace) {
      // The unweighted leg steps in under the moving hips before the
      // other leg runs out of extension. Then drive up onto the old sill.
      toePoint(toeC, previousHold, k.brace)
      const pitch = heelAngle(k.brace) + 0.69 * ease(0.37, 0.59, t)
      if (t < 0.44) toeStep(side, toeA, toeC, ease(0.018, 0.325, t), heelAngle(a), pitch, 0.14)
      else toeStep(side, toeC, toeB, ease(0.595, 1, t), pitch, heelAngle(b), 0.16)
    } else {
      const step = power ? ease(k.brace ? 0.325 : 0.45, k.brace ? 0.65 : 0.92, t) : ease(0.03, 0.84, t)
      const pitch = heelAngle(a) + (power ? 0.58 * ease(0.09, 0.325, t) : 0)
      // Take the knee around the outside of the pressing arm.
      const around = power ? pulse(0.37, 0.49, 0.56, 0.7, t) : 0
      toeStep(side, toeA, toeB, step, pitch, heelAngle(b), power ? 0.12 : 0.16, 0.36 + 0.32 * around)
    }
  }
  function wallPlant(side, k, t, end) {
    const first = side.s === end.drive,
      shoe = first ? end.high : end.low
    toeA.set(onset.x + side.s * 0.16, onset.y + 0.01, onset.z + (first ? 0.15 : -0.12))
    toePoint(toeB, ledge, shoe)
    if (first && !shoe.loose) {
      toeC.set(ledge.x + side.s * 0.28, onset.y + 0.67, ledge.z + (k.grip.depth || 0) - 0.012)
      if (t < 0.29) return toeStep(side, toeA, toeC, ease(0, 0.18, t), 0, -0.38, 0.08)
      toeStep(side, toeC, toeB, ease(0.38, 0.94, t), -0.38, heelAngle(shoe), 0.2)
    } else toeStep(side, toeA, toeB, ease(0.16, 0.86, t), 0.23, heelAngle(shoe), 0.32)
  }
  function climb(k, t) {
    const lead = -k.side,
      plant = !k.source
    const start = !plant && (k.source.stance || stance(k.source, -lead))
    const end = k.grip.stance || stance(k.grip, lead)
    const height = k.grip.y - (k.source?.y ?? k.grip.y)
    const load = plant ? pulse(0, 0.13, 0.17, 0.4, t) : 0
    const effort = plant ? 1 : 0.4 + 0.6 * ease(0.3, 1.34, height)
    const draw = plant ? 0 : pulse(0, 0.28, 0.4, 0.68, t) * effort
    const extend = pulse(0.29, 0.62, 0.76, 1, t) * effort
    // Alternate the loaded hip and leading shoulder. The last pose of
    // one pull is exactly the first of the next, including the raised knee.
    const weight = lead * (plant ? 1 : 2 * ease(0.16, 0.77, t) - 1)
    torso(
      0.954 - 0.19 * load - 0.06 * draw + 0.028 * extend,
      0.28 + 0.35 * load + 0.16 * draw - 0.16 * extend,
      0.044 * weight + lead * 0.13 * extend,
      -0.09 * weight + lead * (0.23 * draw - 0.21 * extend),
      -0.43 + 0.16 * draw - 0.09 * extend,
      0.047 * weight - lead * 0.044 * draw,
      -0.121 * load - 0.069 * draw,
      0.58 - 0.41 * draw + 0.02 * extend - 0.41 * load,
      -0.13 * weight
    )

    // The lower arm pulls, folds at the elbow, then presses the sill
    // down to the waist. Short moves allow both edges to be held at once.
    const release = plant ? 0 : Math.min(0.735, 0.08 + 0.76 / height)
    const take = catchPhase(k),
      follow = 0.94 + 0.04 * ease(1.3, 1.8, height)
    for (const side of sides) {
      const s = side.s,
        first = s === lead
      if (start) {
        const dx = s * (k.source.span ?? 0.235)
        support(
          side,
          previousHold.x + dx * turnCos,
          previousHold.y + 0.025,
          previousHold.z - dx * turnSin - 0.044,
          ease(first ? 0.35 : release + 0.045, first ? 0.25 : release, t)
        )
      }
      const contact = first ? take : follow
      support(
        side,
        ledge.x + s * span * turnCos,
        ledge.y + 0.025,
        ledge.z - s * span * turnSin - 0.044,
        ease(contact - 0.105, contact, t)
      )
    }
    for (const side of sides) {
      const { s, arm } = side,
        first = s === lead
      const off = first ? 0.25 : release,
        on = first ? take : follow
      const u = plant ? ease(first ? 0.07 : 0.23, on, t) : ease(off, on, t)
      const back = start ? 1 - ease(off, off + (on - off) * 0.48, t) : 0
      const grab = ease(plant ? on - 0.38 : off + (on - off) * 0.37, on, t)
      const free = 1 - back - grab
      if (plant) {
        wrist(
          side,
          ledge,
          s * span,
          grab,
          p[arm.a].x + s * (0.096 + 0.145 * free),
          p[arm.a].y + mix(-0.34, 0.46, u),
          p[arm.a].z + 0.19 - free * (first ? 0.08 : 0.035)
        )
      } else {
        const swing = 4 * u * (1 - u),
          dx = s * mix(k.source.span ?? 0.235, span, u)
        const sweep = first ? 0.14 : mix(-0.06, 0.26, ease(0.15, 0.61, u))
        hand(
          side,
          mix(previousHold.x, ledge.x, u) + dx * turnCos + s * sweep * swing,
          mix(previousHold.y, ledge.y, u) + 0.025,
          mix(previousHold.z, ledge.z, u) - dx * turnSin - 0.044 - (first ? 0.14 : 0.105) * swing,
          1 - free,
          0,
          0.88,
          0,
          0.18
        )
      }
      if (plant) wallPlant(side, k, t, end)
      else stepUp(side, k, t, start, end)
    }
  }
  function bound(k, t) {
    if (k.style === 'up' || k.style === 'plant') return climb(k, t)
    const lead = k.side === 1 ? -1 : 1,
      fromHold = !!k.source
    const grab = k.style === 'catch'
    const across = k.style === 'across',
      down = k.style === 'down'
    const start = fromHold && (k.source.stance || stance(k.source, -lead))
    const end = k.grip.stance || stance(k.grip, lead)
    const load = grab ? 0 : pulse(0, 0.15, 0.18, 0.37, t)
    const extend = pulse(0.16, 0.43, 0.58, 0.91, t)
    const flight = Math.sin(Math.PI * (k.travel ?? ease(0.18, 0.9, t)))
    const weight = mix(start ? start.drive : 0, end.drive, ease(0.23, 0.94, t))
    const lean = lead * ((across ? 0.19 : 0.065) * flight - 0.07 * load)
    torso(
      0.954 - 0.063 * load + 0.04 * extend - (grab ? 0.11 * ease(0.87, 0, t) : 0),
      0.28 + 0.22 * load - 0.21 * extend,
      0.044 * weight - lean,
      -0.09 * weight - lead * (0.17 * load - 0.26 * flight),
      -0.43 + (down ? 0.82 : -0.05) * flight,
      0.047 * weight + lean * 0.55,
      -0.085 * flight,
      0.58 - 0.14 * flight,
      -0.13 * weight + lead * (across ? 0.4 : 0.12) * flight
    )
    for (const side of sides) {
      if (fromHold && t < 0.29)
        support(
          side,
          previousHold.x + side.s * (k.source.span ?? 0.235),
          previousHold.y + 0.025,
          previousHold.z - 0.044,
          ease(0.29, 0.18, t)
        )
      if (t > 0.72) support(side, ledge.x + side.s * span, ledge.y + 0.025, ledge.z - 0.044, ease(0.77, 0.94, t))
    }
    for (const side of sides) {
      const { s, arm } = side,
        first = s === lead
      const release = fromHold ? ease(first ? 0.08 : 0.18, first ? 0.32 : 0.43, t) : 1
      const take = grab ? ease(0, first ? 0.65 : 0.83, t) : ease(first ? 0.46 : 0.6, first ? 0.84 : 0.93, t)
      const lift = grab ? 1 : ease(first ? 0.05 : 0.21, first ? 0.52 : 0.71, t)
      const pre = fromHold ? 0.04 : -0.29
      const x = p[arm.a].x + s * (0.12 + 0.07 * flight) + lean
      const y = p[arm.a].y + mix(pre, down ? 0.19 : 0.43, lift)
      const z = p[arm.a].z + 0.26 - 0.18 * extend * (first ? 0.4 : 1)
      if (release < 1) wrist(side, previousHold, s * (k.source.span ?? 0.235), 1 - release, x, y, z)
      else wrist(side, ledge, s * span, take, x, y, z)
      // On a lateral jump, hold the launch foot through compression.
      // Both ends match the stance of a vertical pull on the same sill.
      toeC.set(s * 0.155 - lean, first ? 0.32 : 0.07, first ? 0.29 : -0.21)
      if (start && t < 0.5) {
        const shoe = start.drive === s ? start.high : start.low
        toePoint(toeA, previousHold, shoe)
        toeStep(side, toeA, toeC, ease(first ? 0.1 : 0.17, 0.46, t), heelAngle(shoe), 0.51, 0.11)
      } else {
        const shoe = end.drive === s ? end.high : end.low
        toePoint(toeB, ledge, shoe)
        toeStep(side, toeC, toeB, ease(first ? 0.53 : 0.64, 1, t), 0.51, heelAngle(shoe), 0.085)
      }
    }
  }
  function crest(side, stance, t) {
    const lead = side.s === stance.drive,
      shoe = lead ? stance.high : stance.low
    toePoint(toeA, ledge, shoe)
    // Plant the leading foot on the coping alongside the pressing palm.
    // Keep the trailing heel behind the lip until the hips have cleared it.
    const plant = lead ? ease(0.205, 0.63, t) : ease(0.035, 0.86, t)
    const stride = lead ? ease(0.78, 1, t) : ease(0.88, 1, t)
    toeB.set(
      mix(ledge.x + side.s * 0.15, side.s * 0.14, stride),
      mix(ledge.y + 0.018, 0.015, stride),
      mix(ledge.z + (lead ? 0.084 : 0.28), lead ? 0.24 : -0.08, stride)
    )
    if (!lead) {
      const trail = pulse(0.08, 0.42, 0.61, 0.86, t)
      toeB.z -= 0.63 * trail
      toeB.y -= 0.36 * trail
    }
    const gather = ease(0.32, 0.68, t)
    toeStep(side, toeA, toeB, plant, heelAngle(shoe), 0.05, lead ? 0.24 : 0.17, 0.42 - 0.3 * gather * plant)
  }
  function wall(k, t, time) {
    const mantle = k.kind === 'mantle',
      shimmy = k.shimmy || 0,
      hit = catchWeight(k, t)
    // Follow the measured lip height, including crouching down onto a ledge from above.
    const pull = ease(1.94, 0.24, ledge.y),
      rise = mantle ? ease(0.62, 1, t) : 0
    const press = pull * (1 - rise),
      grip = mantle ? 1 - ease(0.55, 0.74, t) : 1
    const low = ease(0.63, 0.04, ledge.y) * grip,
      over = ease(0.14, -0.12, ledge.y) * grip
    const cycle = k.cycle || 0,
      sway = Math.abs(shimmy) * Math.sin(2 * tau * cycle)
    const breath = Math.sin(time * 3.2) * (1 - pull)
    const transfer = mantle ? pulse(0.1, 0.42, 0.57, 0.88, t) : 0
    torso(
      0.916 - 0.54 * press - 0.046 * rise + breath * 0.007 - 0.08 * low - 0.028 * hit,
      0.19 + press * 0.94 + 0.42 * low + 0.32 * over + 0.15 * hit,
      0.04 * sway + 0.072 * transfer,
      0.12 * sway - 0.13 * transfer,
      -0.32 + 0.68 * pull - 0.37 * rise + 0.25 * over + 0.23 * hit,
      0.048 * sway + 0.045 * transfer,
      -0.015 - 0.09 * press - 0.1 * over - 0.068 * hit,
      0.42 - 0.32 * pull + 0.23 * hit,
      -0.27 * shimmy
    )
    // Transfer the load before moving either hand. A long catch can pull on both shoulders.
    for (const side of sides) {
      const dx = side.s * span
      const bearing = ease(2.46, 2.03, ledge.y) * ease(-0.3, 0.04, ledge.z)
      support(side, ledge.x + dx * turnCos, ledge.y + 0.025, ledge.z - 0.044 - dx * turnSin, grip ** 3 * bearing)
    }
    for (const side of sides) {
      const { s } = side,
        u = (2 * cycle + (s > 0 ? 0 : 0.5)) % 1
      const across = Math.abs(shimmy) * 0.62 * (u - ease(0.5, 1, u) - 0.25)
      const reachBack = Math.abs(shimmy) * Math.sin(Math.PI * ease(0.5, 1, u))
      const free = 1 - grip,
        g = k.grip,
        shelf = g?.feature
      const dx =
        shelf && Number.isFinite(g.t)
          ? Math.max(g.t - (shelf.hi ?? Infinity), Math.min(g.t - (shelf.lo ?? -Infinity), s * span + across))
          : s * span + across
      wrist(
        side,
        ledge,
        dx,
        grip,
        s * (0.29 + 0.12 * free),
        p[side.arm.a].y - 0.32 + 0.085 * s * free,
        0.26 - 0.23 * s * free,
        0.06 * reachBack
      )
      if (mantle && g?.stance) {
        crest(side, g.stance, t)
        continue
      }
      if (g?.stance && !k.lower && !shimmy && k.impact < 4) {
        const shoe = s === g.stance.drive ? g.stance.high : g.stance.low
        toePoint(toeA, ledge, shoe)
        toeStep(side, toeA, toeA, 0, heelAngle(shoe), 0, 0)
        continue
      }
      // Bring the leading knee onto the lip while the other leg trails behind the hips.
      const lead = s > 0,
        fold = mantle ? ease(lead ? 0.22 : 0.42, lead ? 0.52 : 0.73, t) : pull
      const plant = mantle ? ease(lead ? 0.43 : 0.63, lead ? 0.69 : 0.91, t) : 0
      const gather = mantle ? ease(0.06, 0.39, t) : k.lower ? pull : 0,
        trail = lead ? 0 : gather * (1 - plant)
      const lift = 0.34 + s * 0.078
      const heel = Math.min(mix(mix(lift, 0.21, fold), 0.102, plant), p[side.leg.a].y - 0.145) - 0.15 * trail
      const forward = mix(ledge.z - 0.164 - 0.09 * fold, lead ? 0.12 : -0.1, plant) - 0.33 * trail
      const swing = hit * (lead ? 0.33 : 0.66)
      foot(
        side,
        s * (0.25 - 0.115 * gather) - 0.6 * across,
        heel - swing * 0.23,
        forward - swing,
        -0.87 * (1 - fold) + 1.08 * trail + 2.1 * swing,
        0,
        mix(1.55, lead ? 0.075 : 0.045, gather)
      )
    }
  }
  function vault(k, t) {
    const handSide = k.side === -1 ? 1 : -1,
      step = k.style === 'step',
      kong = k.style === 'kong'
    const clear = pulse(0.07, 0.44, 0.59, 0.94, t),
      push = pulse(0, 0.28, 0.55, 0.85, t)
    const grip = pulse(0.03, 0.26, 0.54, 0.69, t),
      swing = pulse(0.17, 0.43, 0.57, 0.84, t)
    const y = ledge.y + 0.033,
      z = ledge.z - 0.06
    const bank = kong ? 0 : step ? 0.77 : 1.14
    const throwLegs = ease(0.24, 0.74, t)
    torso(
      0.84 - (kong ? 0.435 : 0.47) * clear,
      0.31 + (kong ? 1.72 : step ? 0.75 : 0.44) * push,
      -handSide * bank * push,
      -handSide * (kong ? 0 : 0.22) * push,
      0.1 + (kong ? 0.47 : 0.15) * swing,
      -handSide * (kong ? 0 : 0.16) * push,
      (kong ? -0.24 : -0.11) * push,
      0.12 * push
    )
    for (const side of sides) if (kong || side.s === handSide) support(side, ledge.x + side.s * 0.22, y, z, grip)
    for (const side of sides) {
      const { s } = side,
        planted = s === handSide
      if (planted || kong) {
        const swingBack = ease(0.35, 0.91, t)
        hand(
          side,
          mix(s * 0.29, ledge.x + s * 0.22, grip),
          mix(p[side.arm.a].y - 0.26, y, grip),
          mix(0.37 - 0.59 * swingBack, z, grip),
          grip
        )
      } else {
        hand(side, s * (0.27 + 0.3 * push), 1.17 - 0.23 * push + 0.11 * swing, 0.05 + 0.39 * push - 0.27 * throwLegs)
      }
      if (kong) {
        // Dive between the hands, folding the heels under the pelvis before opening for landing.
        const tuck = pulse(0.16, 0.41, 0.58, 0.82, t)
        const heel = Math.min(0.114 + tuck * 0.12, p[side.leg.a].y - 0.156)
        const swing = p[side.leg.a].z - 0.32 + 0.48 * throwLegs
        foot(side, s * (0.12 - 0.04 * tuck), heel, mix(-0.2 * s, swing, clear), 0.96 * clear, 0, 0.035)
      } else if (step) {
        // Transfer weight to the opposite shoe. Its sole stays over one point as the hips pass.
        const plant = planted ? 0 : pulse(0.15, 0.43, 0.58, 0.8, t)
        foot(
          side,
          mix(0.13 * s - handSide * 0.22 * clear, ledge.x + 0.24 * s, plant),
          mix(0.11 + 0.18 * clear, ledge.y + 0.104, plant),
          mix((planted ? -0.18 : 0.06) + 0.51 * throwLegs * clear, ledge.z + 0.018, plant),
          0.42 * clear * (1 - plant),
          0,
          0.08,
          -handSide * 0.57 * push * (1 - plant)
        )
      } else {
        foot(
          side,
          s * 0.11 - handSide * 0.58 * clear,
          0.11 + (planted ? 0.19 : 0.33) * clear,
          (planted ? -0.22 : 0.21) + 0.4 * clear * (t - 0.44),
          0.44 * clear,
          handSide * clear * 0.68,
          0.03,
          -handSide * 1.31 * push
        )
      }
    }
  }
  function wallrun(k, t) {
    const w = k.side === -1 ? 1 : -1
    const u = k.cycle ?? ((k.speed || 5.2) * (k.elapsed ?? 0.87 * t) * (1 - 0.115 * t)) / 2.65
    const a = tau * u,
      beat = w * Math.sin(a),
      bob = Math.cos(2 * a)
    torso(
      0.82 - 0.041 * bob,
      0.31 - 0.048 * bob,
      w * (0.54 - 0.075 * bob),
      0.27 * beat,
      -0.075 + 0.03 * bob,
      w * (0.06 + 0.037 * bob),
      0,
      0.08,
      -0.14 * w
    )
    for (const side of sides) {
      const { s } = side,
        f = cycle(u + (s === w ? 0 : 0.5)),
        stride = s * beat
      const contact = 1 - ease(0.094, 0.39, Math.min(f, 1 - f))
      if (s === w) hand(side, w * 0.354, 1.25 + 0.057 * stride, 0.21 - 0.1 * stride, 1, w * 1.57)
      else drive(side, -0.31 + 0.89 * stride, 1.29 + 0.23 * Math.cos(a), 0.4, 0.29)
      const z =
        f < 0.1
          ? -2.65 * f
          : f > 0.9
            ? 2.65 * (1 - f)
            : f < 0.5
              ? arc(f - 0.1, 0.4, -0.265, 0, -2.65, 2.86)
              : arc(f - 0.5, 0.4, 0, 0.265, 2.86, -2.65)
      foot(
        side,
        mix(s * 0.13, w * 0.277, contact),
        0.235 + 0.25 * (1 - contact),
        z,
        (0.62 - 0.38 * stride) * (1 - contact),
        w * 1.44 * contact,
        0.06,
        -w * 0.37
      )
    }
  }
  function airborne(k, t) {
    const fall = k.kind === 'drop',
      lead = k.side === 1 ? -1 : 1
    const reach = k.reach || 0,
      pace = ease(0.4, 6.7, k.speed ?? 5.2)
    // Peak and landing anticipation follow the ballistic timescale even on long drops.
    const apex = k.duration && k.rise > 0 ? Math.min(0.64, k.rise / (11.6 * k.duration)) : 0.48
    const driveUp = fall ? 0 : pulse(0, apex * 0.56, apex, apex + 0.39, t)
    const tuck = pulse(0.12, Math.max(0.32, apex), Math.max(0.47, apex), 0.91, t)
    const brace = ease(0.62, 0.97, t),
      drift = Math.sin(Math.PI * t)
    const stretch = pulse(0.02, 0.13, 0.18, 0.49, t)
    torso(
      0.833 + 0.076 * stretch - 0.054 * tuck,
      0.23 + 0.22 * tuck - 0.18 * reach,
      -lead * 0.093 * driveUp,
      lead * pace * (0.21 + 0.23 * driveUp - 0.32 * brace),
      0.13 - 0.24 * driveUp + 0.16 * brace - 0.41 * reach,
      0.037 * lead * drift,
      -0.042 * tuck,
      0.38 * reach
    )
    for (const side of sides) {
      const { s } = side,
        first = s === lead,
        step = first ? 1 : -1
      const beat = step * (0.39 + 0.62 * driveUp) * pace
      const wing = (fall ? drift : 0.33 * drift) + 0.49 * brace
      const shoulder = p[side.arm.a]
      const x = shoulder.x + s * (0.084 + 0.27 * wing)
      const y = shoulder.y - 0.29 + (0.21 - step * 0.23) * driveUp + 0.27 * wing
      const z = 0.12 - 0.29 * beat + 0.21 * brace
      const aim = k.target ? ease(1.6, 0.62, ledge.z) * reach : 0
      hand(
        side,
        mix(mix(x, s * 0.24, reach), ledge.x + s * span, aim),
        mix(mix(y, shoulder.y + 0.38, reach), ledge.y + 0.025, aim),
        mix(mix(z, shoulder.z + 0.33, reach), ledge.z - 0.044, aim),
        reach,
        0,
        0.52,
        -0.51 * (1 - aim),
        0.45 - 0.29 * wing
      )
      const lift = first ? 0.39 * driveUp + 0.12 * tuck : 0.19 * stretch + 0.23 * tuck
      const stride = pace * (first ? 0.23 + 0.11 * tuck : -0.28 - 0.12 * stretch)
      foot(
        side,
        s * (0.115 + 0.052 * wing),
        0.109 + lift + (fall ? 0.16 * drift : 0) + reach * 0.16,
        mix(stride, step * 0.13, brace),
        (first ? 0.19 : 0.79) * drift + (first ? 0 : 0.5 * stretch),
        0,
        0.07
      )
    }
  }
  function landing(k, t, runner) {
    const roll = k.kind === 'roll',
      weight = roll ? 1 : 0.25 + 0.75 * ease(1, 9, k.impact ?? 7)
    const tuck = weight * ease(0, roll ? 0.2 : 0.29, t) * (1 - ease(roll ? 0.72 : 0.29, 1, t))
    if (!roll && runner?.va > 2.45) return sprint(runner, tuck)
    const dive = roll ? tuck : 0
    const pass = roll ? pulse(0.18, 0.37, 0.63, 0.84, t) : 0
    torso(
      0.84 - 0.32 * tuck - 0.14 * dive,
      0.22 + 0.63 * tuck + 0.49 * dive,
      0.46 * dive + 0.24 * pass,
      -0.35 * dive,
      0.12 + 0.22 * tuck + 2.01 * dive,
      -0.06 * pass,
      -0.15 * tuck
    )
    for (const side of sides) {
      const { s } = side
      hand(
        side,
        s * (0.33 + 0.08 * tuck - 0.24 * dive) - 0.13 * pass,
        1.12 - 0.52 * tuck - 0.54 * dive + 0.24 * pass,
        0.23 + 0.28 * tuck - (0.41 - 0.06 * s) * pass,
        dive - pass
      )
      foot(side, s * 0.145, 0.102 + 0.08 * dive + (0.13 - 0.05 * s) * pass, s * 0.106 - 0.24 * dive, 0.65 * dive)
    }
    if (!roll) return
    // Roll diagonally over one shoulder. Let contact move from palms to back, hips and soles.
    rot.setFromEuler(e.set(tau * ease(0.12, 0.83, t), 0, -0.24 * dive, 'XYZ'))
    tmp.copy(p[hips])
    for (let i = 0; i < p.length; i++) {
      p[i].sub(tmp).applyQuaternion(rot).add(tmp)
      q[i].premultiply(rot)
    }
    let low = Math.min(p[head].y - 0.14, p[hips].y - 0.145, p[chest].y - 0.15, p[waist].y - 0.135)
    for (const { arm, leg, toe, tip } of sides) {
      low = Math.min(
        low,
        p[arm.a].y - 0.102,
        p[arm.b].y - 0.06,
        p[arm.c].y - 0.041,
        p[tip].y - 0.015,
        p[leg.b].y - 0.07,
        p[leg.c].y - 0.102,
        p[toe].y
      )
    }
    move(tmp.set(0, -low, 0))
  }
  const rider = riderPoses(sides, torso, hand, foot)
  function pose(k, feet, time, runner) {
    if (k.kind === 'bike' || k.kind === 'motorcycle' || k.kind === 'scooter' || k.kind === 'roof' || k.kind === 'sail')
      return rider[k.kind](k, time)
    const t = Math.min(1, Math.max(0, k.phase || 0)),
      g = k.grip || k.target
    const yaw = runner?.fa ?? k.yaw ?? 0
    turnCos = Math.cos((k.yaw ?? 0) - yaw)
    turnSin = Math.sin((k.yaw ?? 0) - yaw)
    span = g?.span ?? 0.235
    if (g) hold(ledge, g, feet, yaw)
    else ledge.set(0, 1.94, 0.39)
    if (k.source) hold(previousHold, k.source, feet, yaw)
    hold(onset, k.from || feet, feet, yaw)
    switch (k.kind) {
      case 'hang':
      case 'mantle':
        wall(k, t, time)
        break
      case 'bound':
        bound(k, t)
        break
      case 'vault':
        vault(k, t)
        break
      case 'wallrun':
        wallrun(k, t)
        break
      case 'roll':
      case 'land':
        landing(k, t, runner)
        break
      default:
        airborne(k, t)
    }
  }

  // Blend rotations, rebuilding each child's position from its parent to keep limb lengths.
  // Keep the last two solved frames in full precision for momentum on a change of action.
  const { data, width } = texture.image,
    stride = width * 4
  const { toHalfFloat: half, fromHalfFloat: unpack } = DataUtils
  const old = bones.map(Q),
    previous = bones.map(Q),
    spin = bones.map(Q),
    gaitQ = bones.map(Q)
  const base = V(),
    previousBase = V(),
    velocity = V(),
    gaitOrigin = V(),
    identity = Q()
  let current = null,
    age = 0,
    duration = 0,
    lastTime = 0,
    lastDt = 0,
    sampleDt = 0,
    lastExit = 0
  function readGait(g, secondary) {
    // Match the exact interpolation performed by crowdM, including the idle or jog blend.
    for (let b = 0; b < bones.length; b++) {
      let n = b * 12
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 4; j++, n++) {
          const a = unpack(data[g[0] * stride + n])
          const v = g[2] ? mix(a, unpack(data[g[1] * stride + n]), g[2]) : a
          m.elements[j * 4 + i] = g[3] ? mix(v, unpack(data[secondary[0] * stride + n]), g[3]) : v
        }
      gaitQ[b].setFromRotationMatrix(m).normalize()
      if (b === root) gaitOrigin.copy(bind[root]).applyMatrix4(m)
    }
  }
  function blend(other, origin, weight) {
    p[root].lerp(origin, weight)
    for (let i = 0; i < bones.length; i++) {
      q[i].slerp(other[i], weight)
      if (parent[i] >= 0) place(i)
    }
  }
  // Decay one signed difference per joint instead of interpolating towards a moving
  // target every frame. This keeps the direction of a half-turn stable through a cut.
  function transition(start) {
    const weight = 1 - ease(0, duration, age)
    const carry = sampleDt > 0 ? (Math.min(age, 0.04) / sampleDt) * weight : 0
    if (start) base.sub(p[root])
    p[root].addScaledVector(base, weight).addScaledVector(velocity, carry)
    for (let i = 0; i < bones.length; i++) {
      if (start) old[i].multiply(rot.copy(q[i]).invert())
      q[i].premultiply(rot.copy(identity).slerp(old[i], weight))
      if (carry) q[i].premultiply(rot.copy(identity).slerp(spin[i], carry))
      if (parent[i] >= 0) place(i)
    }
  }
  function write() {
    let n = row * stride
    for (let i = 0; i < bones.length; i++) {
      m.makeRotationFromQuaternion(q[i]).setPosition(tmp.copy(bind[i]).applyQuaternion(q[i]).negate().add(p[i]))
      for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) data[n++] = half(m.elements[k * 4 + j])
    }
    texture.clearUpdateRanges()
    texture.addUpdateRange(row * stride, stride)
    texture.needsUpdate = true
  }
  function animate(k, feet, time, dt, gait, secondary, runner) {
    const running = runner?.sprint > 0,
      kind = k?.kind || (running ? 'sprint' : null)
    // Hidden in first person or inside a vehicle, the old row may be from a previous action.
    if (time - lastTime > 0.25) {
      current = null
      age = duration
      lastDt = 0
    }
    lastTime = time
    const active = current || age < duration
    if (!active && !kind) return false
    const exit =
      runner && (kind === 'vault' || kind === 'mantle')
        ? ease(kind === 'vault' || k.grip?.stance ? 0.79 : 0.87, 1, k.phase)
        : 0
    if (kind === 'snack' || !active || ((!k || exit) && (!running || runner.sprint < 1))) readGait(gait, secondary)
    const start = kind !== current
    if (start) {
      const connected =
        (current === 'hang' && (kind === 'bound' || kind === 'mantle')) || (current === 'bound' && kind === 'hang')
      duration = connected ? 0.065 : k ? Math.min(0.1, (k.duration || 0.5) * 0.28) : 0.145 - 0.09 * lastExit
      age = !active && (kind === 'sprint' || k?.phase > 0.18) ? duration : 0
      base.copy(active ? p[root] : gaitOrigin)
      const continuing = active && lastDt > 0
      sampleDt = continuing ? lastDt : 0
      velocity
        .subVectors(base, previousBase)
        .multiplyScalar(continuing ? 1 : 0)
        .clampLength(0, lastDt * 3.2)
      for (let i = 0; i < bones.length; i++) {
        old[i].copy(active ? q[i] : gaitQ[i])
        if (continuing) {
          spin[i].copy(previous[i]).invert().premultiply(old[i])
          const angle = identity.angleTo(spin[i])
          if (angle > lastDt * 9) spin[i].slerp(identity, 1 - (lastDt * 9) / angle)
        } else spin[i].identity()
      }
      current = kind
    }
    lastExit = exit
    age += dt
    if (!kind && age >= duration) {
      lastDt = 0
      return false
    }
    previousBase.copy(active ? p[root] : gaitOrigin)
    for (let i = 0; i < bones.length; i++) previous[i].copy(active ? q[i] : gaitQ[i])
    if (kind === 'snack') {
      blend(gaitQ, gaitOrigin, 1)
      hand(sides[1], -0.28 + 0.19 * k.bite, 1.1 + 0.33 * k.bite, 0.33 - 0.13 * k.bite, 0.8, 0, 0.3, 0, 0.8)
    } else if (k) {
      // Start the recovery stride before touching down, so the player never stops
      // in a standing pose between clearing an obstacle and running again.
      if (exit && running) {
        sprint(runner)
        if (runner.sprint < 1) blend(gaitQ, gaitOrigin, 1 - runner.sprint)
        for (let i = 0; i < bones.length; i++) gaitQ[i].copy(q[i])
        gaitOrigin.copy(p[root])
      }
      pose(k, feet, time, runner)
      if (exit) blend(gaitQ, gaitOrigin, exit)
    } else if (running) {
      sprint(runner)
      if (runner.sprint < 1) blend(gaitQ, gaitOrigin, 1 - runner.sprint)
    } else blend(gaitQ, gaitOrigin, 1)
    if (age < duration) transition(start)
    if (k?.helmet) {
      k.helmet.visible = !k.eyeLocal
      k.helmet.position.copy(p[head])
      k.helmet.quaternion.copy(q[head])
    }
    lastDt = dt
    write()
    gait[0] = gait[1] = row
    gait[2] = gait[3] = 0
    return true
  }
  // Live model-space points after the final pose blend, shared with the
  // contact shadows without decoding the skinning texture a second time.
  animate.contacts = {
    chest: p[chest],
    hips: p[hips],
    palms: sides.map((s) => p[s.arm.c]),
    toes: sides.map((s) => p[s.toe])
  }
  return animate
}
