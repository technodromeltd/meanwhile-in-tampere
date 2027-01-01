import { Quaternion, Matrix4, Vector3, Euler } from 'three'
import { B, NB, pose } from '../../hockeyman.js'

// The men of the contest. They stand, skate and look as those of the match do; what the duel decides is laid over it: arms and stick of the
// shooter, arms, legs and weight of the goalkeeper. So what one sees is what moves the puck and what stops it. Sizes are those of the body
// in hockeyman.js, x is his own left, z forward.
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z),
  m4 = new Matrix4(),
  T = V(),
  POLE = V(),
  q = new Quaternion(),
  eu = new Euler(),
  Y = V(0, 1, 0),
  cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => ((t = cl(t, 0, 1)), t * t * (3 - 2 * t)),
  UPPER = [B.PEL, B.SPI, B.CHE, B.HEA, B.LU, B.LF, B.LH, B.RU, B.RF, B.RH, B.ST],
  ALL = [...UPPER, B.LT, B.LC, B.LX, B.RT, B.RC, B.RX]
const LEN = 1.3, // from the heel of the blade to the upper hand
  size = (m) => (m.sk ? 0.985 + (m.sk - 1) * 0.35 : 1)

/** everything above the legs turns about the hips and moves */
function tilt(R, x, y, z, pitch, roll, yaw = 0) {
  const o = R.p[B.PEL].clone()
  q.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ'))
  for (const b of UPPER) {
    R.p[b].sub(o).applyQuaternion(q).add(o)
    R.p[b].x += x
    R.p[b].y += y
    R.p[b].z += z
    R.q[b].premultiply(q)
  }
  for (const [b, k] of [
    [B.LT, B.LT],
    [B.RT, B.RT]
  ])
    R.p[k].copy(R.J[b]).sub(R.J[B.PEL]).applyQuaternion(R.q[B.PEL]).add(R.p[B.PEL])
}
/** some bones shrink to one point: what hangs on them is not seen */
function gone(R, row, bones, at) {
  for (const b of bones) {
    const o = (row * NB + b) * 12
    R.tex.fill(0, o, o + 12)
    R.tex[o + 3] = at.x
    R.tex[o + 7] = at.y
    R.tex[o + 11] = at.z
  }
}
const world = (m, v) => {
  const c = Math.cos(m.h),
    s = Math.sin(m.h)
  return v.set(c * v.x + s * v.z + m.x, v.y, -s * v.x + c * v.z + m.z)
}
const turned = (m, v) => {
  const c = Math.cos(m.h),
    s = Math.sin(m.h)
  return v.set(c * v.x + s * v.z, v.y, -s * v.x + c * v.z)
}
/** both hands on a stick from the heel of its blade upwards */
function grip(R, top, U, low, both = true) {
  R.ik(B.RU, B.RF, B.RH, R.hold('R', top, U, V(1, 0, -0.3)), POLE.set(-1, -0.55, -0.35))
  if (both) R.ik(B.LU, B.LF, B.LH, R.hold('L', low, U, V(-0.6, -0.2, -1)), POLE.set(1, -0.7, -0.3))
}

// ---- the shooter. m.me: the numbers of the duel, m.own: the eye is his, so there are only the gloves and the stick. m.stick: where stage.js draws it
export function shooter(R, row, m, puck, dt, y0) {
  const s = m.me,
    P = R.p,
    Q = R.q
  pose(R, row, m, puck, dt, y0)
  const st = (m.stick ||= { heel: V(), up: V(), toe: V(), bow: V(), low: V() }),
    bow = V()
  if (m.slide > 0) kneel(R, m)
  if (m.act === 'joy' || m.slide > 0) {
    // the stick in the air: as the body of the match holds it
    st.heel.copy(P[B.ST])
    st.up.set(0, 1, 0).applyQuaternion(Q[B.ST])
    st.toe.set(0, 0, 1).applyQuaternion(Q[B.ST])
  } else {
    const c = Math.cos(m.h),
      n = Math.sin(m.h),
      dx = puck.x - m.x,
      dz = puck.z - m.z,
      load = ease(s.load),
      on = puck.own === m,
      H = (m.heel ||= V(0.3, 0, 1)),
      toe = V(),
      hands = V()
    if (on) {
      // the blade beside the puck, on the side from which it pushes; it lifts over when it changes
      const px = c * dx - n * dz,
        pz = n * dx + c * dz,
        yaw = cl(-px * 0.55, -0.5, 0.5) + s.blade * 0.12 - load * 0.25
      toe.set(Math.sin(yaw), 0, Math.cos(yaw))
      H.set(px - s.blade * 0.05 * Math.cos(yaw), 0.045 * (1 - s.blade * s.blade), pz + s.blade * 0.05 * Math.sin(yaw))
      H.addScaledVector(toe, -0.19)
      hands.set((m.own ? -0.34 : -0.15) + px * 0.3 - load * 0.02, 1.02 - load * 0.05, 0.36 + load * 0.16)
      bow.set(-0.02, 0.01, 0.1).multiplyScalar(load)
    } else {
      // through the puck and after it: low for a low shot, high for a high one, and slowly down again
      const t = s.rel < 0 ? 9 : s.rel,
        go = ease(t / 0.11),
        back = ease((t - 0.34) / 0.5),
        up = mix(0.18, 0.72, cl(s.high, 0, 1))
      toe.set(mix(-0.1, -0.75, go * (1 - back)), mix(0, 0.25, go * (1 - back)), 0.8).normalize()
      H.x = mix(mix(0.4, -0.12, go), 0.3, back)
      H.y = mix(up * go, 0, back)
      H.z = mix(mix(0.72, 1.36, go), 0.98, back)
      hands.set(
        mix(mix(-0.17, -0.02, go), -0.15, back),
        mix(1.0 + 0.1 * go, 1.02, back),
        mix(mix(0.5, 0.26, go), 0.34, back)
      )
      bow.set(0, 0, 0.12 * (1 - go) - 0.07 * Math.sin(Math.min(1, t / 0.2) * 3.14) * (t < 0.2 ? 1 : 0))
    }
    const U = st.up.subVectors(hands, H).normalize(),
      top = H.clone().addScaledVector(U, LEN),
      low = H.clone()
        .addScaledVector(U, LEN - 0.5 - 0.12 * load)
        .addScaledVector(bow, 0.9)
    st.heel.copy(H)
    st.toe.copy(toe)
    st.low.copy(low)
    grip(R, top, U, low)
  }
  st.bow.copy(bow)
  world(m, st.heel)
  world(m, st.low)
  for (const k of ['up', 'toe', 'bow']) turned(m, st[k])
  R.write(row, m.x, y0, m.z, m.h, size(m))
  gone(R, row, [B.ST], T.set(m.x, y0 - 2, m.z)) // stage.js draws a better one, that bends
  if (m.own) gone(R, row, ALL, T)
  m.draw?.(st, m)
}
/** on the knees over the ice, arms up */
function kneel(R, m) {
  const k = ease(m.slide),
    P = R.p,
    Q = R.q,
    w = Math.sin((m.T || 0) * 2.1) * 0.03
  tilt(R, 0, -0.44 * k, -0.02 * k, (-0.3 + w) * k, 0.03 * k)
  for (const [s, a, b, c] of [
    [1, B.LT, B.LC, B.LX],
    [-1, B.RT, B.RC, B.RX]
  ]) {
    Q[c].setFromEuler(eu.set(1.45 * k, s * 0.3, 0, 'YXZ'))
    const f = T.set(s * 0.25, mix(P[c].y, 0.13, k), mix(P[c].z, P[a].z - 0.44, k))
    R.ik(a, b, c, f, POLE.set(s * 0.35, -0.75, 1))
  }
  // the free hand is a fist beside the head, the other holds the stick in the middle, over it
  const sh = P[B.LU]
  R.ik(B.LU, B.LF, B.LH, T.set(sh.x + 0.27, sh.y + 0.38 + w, sh.z + 0.16), POLE.set(1, -0.4, 0.1))
  Q[B.LH].copy(Q[B.LF])
  const rs = P[B.RU],
    top = V(rs.x - 0.2, rs.y + 0.47 - w, rs.z + 0.1),
    U = V(0.72, -0.5, -0.38).normalize() // from the blade to the hand
  R.ik(B.RU, B.RF, B.RH, R.hold('R', top, U, V(0.3, 0, -1)), POLE.set(-1, -0.4, 0.1))
  P[B.ST].copy(top).addScaledVector(U, -0.95)
  const fwd = V(0, 0, 1).addScaledVector(U, -U.z).normalize()
  Q[B.ST].setFromRotationMatrix(m4.makeBasis(V().crossVectors(U, fwd), U, fwd))
}

// ---- a man on the bench: on his feet, beating the boards with his stick
export function bench(R, row, m, puck, dt) {
  const k = (m.up = cl((m.up || 0) + dt * (m.bang ? 3 : -2), 0, 1))
  if (!k) return pose(R, row, m, puck, dt, 0.32)
  const a = { ...m, sit: 0, act: '', own: null, look: null, v: 0, push: 0 }
  pose(R, row, a, null, dt, 0.32)
  m.T = a.T
  const beat = Math.abs(Math.sin((m.T + row * 0.37) * 7.5 + (row % 3) * 0.3)),
    H = V(0.25, 0.46 + 0.42 * beat, 1.44),
    U = V(-0.12, 1.16 + 0.12 * beat, 0.42)
      .sub(H)
      .normalize(),
    fwd = V(0.4, 0.5, 1)
      .addScaledVector(U, -V(0.4, 0.5, 1).dot(U))
      .normalize()
  R.p[B.ST].copy(H)
  R.q[B.ST].setFromRotationMatrix(m4.makeBasis(V().crossVectors(U, fwd), U, fwd))
  grip(R, H.clone().addScaledVector(U, LEN), U, H.clone().addScaledVector(U, LEN - 0.4))
  R.write(row, m.x, mix(0, 0.32, k), m.z - 0.38 * k, m.h, size(m))
}

// ---- the goalkeeper. m.duel: the numbers; m.rite: [name, 0..1] what he does before a shot; m.mood: 'joy' or 'sad' with its seconds
export function keeper(R, row, m, puck, dt, y0) {
  const k = m.duel,
    d = k.drop,
    P = R.p,
    Q = R.q,
    [rite, u] = m.rite || [''],
    mt = m.moodT || 0,
    joy = m.mood === 'joy' ? ease(mt / 0.3) : 0,
    sad = m.mood === 'sad' ? ease((mt - 0.5) / 0.5) : 0,
    on = rite ? ease(Math.min(u, 1 - u) * 5) : 0
  pose(R, row, m, puck, dt, y0)
  // ---- his weight: over the leg he is about to push from, before anything else moves
  const lean = cl(k.lean || 0, -1, 1),
    hop = rite === 'hop' ? Math.abs(Math.sin(u * 18.85)) * on : 0,
    breath = Math.sin((m.T || 0) * 2.4) * 0.006
  tilt(
    R,
    lean * 0.15,
    -Math.abs(lean) * 0.03 + hop * 0.06 + breath + joy * (1 - d) * 0.14,
    0,
    sad * 0.28 - joy * 0.22,
    -lean * 0.24,
    rite === 'back' ? on * 0.7 : 0
  )
  if (sad) Q[B.HEA].premultiply(q.setFromEuler(eu.set(sad * 0.55, 0, 0)))
  if (rite === 'back') Q[B.HEA].premultiply(q.setFromAxisAngle(Y, on * 1.0))
  if (rite === 'drink') Q[B.HEA].multiply(q.setFromEuler(eu.set(-0.5 * on, 0, 0)))
  // ---- legs: standing with the feet apart, or down with the pads flat on the ice and one foot as far out as he gets
  ;[
    [-1, k.legs[0], B.RT, B.RC, B.RX],
    [1, k.legs[1], B.LT, B.LC, B.LX]
  ].forEach(([s, out, a, b, c]) => {
    const x = s * mix(out - 0.1, out, d)
    q.setFromAxisAngle(Y, s * (0.18 + d * 0.9))
    Q[c].copy(q)
    T.set(x, R.J[c].y + d * 0.06 + hop * 0.05 * (Math.sin(u * 18.85) * s > 0 ? 1 : 0), mix(0, -0.1, d))
    POLE.set(s * mix(0.05, -0.2, d), -0.75 * d, 1)
    R.ik(a, b, c, T, POLE)
  })
  // ---- the blocker and the stick in the same hand: the blade stays on the ice while it can
  const slam = m.mood === 'sad' && mt > 1 && mt < 1.9 ? Math.abs(Math.sin((mt - 1) * 7)) : 0,
    tap = rite === 'posts' ? on : 0,
    side = u < 0.5 ? -1 : 1,
    knock = tap * Math.max(0, Math.sin(((u * 2) % 1) * 12.57)),
    by = mix(k.block[1], 1.28, joy * 0.6) + slam * 0.25,
    top = V(Math.min(k.block[0] - joy * 0.16, -0.12), by + 0.06, 0.34),
    up = Math.min(0.93, Math.max(0.35, top.y / 0.78)),
    flat = Math.sqrt(1 - up * up),
    U = V(-0.82 * flat, up, -0.57 * flat)
  if (joy) U.lerp(V(0.5, -0.8, 0.1), joy * 0.0).normalize()
  if (tap && side < 0) {
    // the blade goes out to the pipe on that side
    top.lerp(V(-0.42, 0.72, 0.25), tap)
    U.lerp(V(0.62 + knock * 0.12, 0.78, 0.05), tap).normalize()
  }
  const heel = top.clone().addScaledVector(U, -0.78),
    fwd = V(0, 0, 1).addScaledVector(U, -U.z).normalize()
  Q[B.ST].setFromRotationMatrix(m4.makeBasis(V().crossVectors(U, fwd), U, fwd))
  P[B.ST].copy(heel).setY(Math.max(0.004, heel.y))
  R.ik(B.RU, B.RF, B.RH, R.hold('R', top, U, V(0.5, 0, -1)), POLE.set(-0.8, -0.6, -0.5))
  // ---- the catching glove, open towards the puck
  const open = Q[B.LH].clone(),
    g = T.set(k.glove[0], k.glove[1], 0.34)
  if (joy) g.lerp(V(0.5, P[B.LU].y + 0.5 + Math.sin(mt * 9) * 0.03, 0.14), joy)
  if (tap && side > 0) g.lerp(V(0.72 - knock * 0.06, 0.95, 0.1), tap)
  if (rite === 'drink') g.lerp(V(0.1, P[B.HEA].y + 0.09, 0.25), on)
  if (sad) g.lerp(V(0.36, 0.62, 0.3), sad)
  R.ik(B.LU, B.LF, B.LH, g, POLE.set(0.8, -0.7, -0.4))
  Q[B.LH].copy(open)
  // the bottle from the roof of the net is in his hand while he drinks
  m.hand = rite === 'drink' && on > 0.5 ? world(m, V(0.05, P[B.HEA].y + 0.13, 0.27)) : null
  R.write(row, m.x, y0, m.z, m.h, size(m))
}
