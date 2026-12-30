// Bodies for the ice hockey match: one mesh for skaters and officials, one for goalkeepers (made from distance fields by tools/arena_body.py), bones from numbers: long gliding strides,
// crossovers in a bend, backwards in small curves, hands on the stick with two-joint arms. Seventeen bones a man, one line of a small picture on the graphics card.
import * as THREE from 'three'
const cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  ss = (a, b, v) => {
    v = cl((v - a) / (b - a), 0, 1)
    return v * v * (3 - 2 * v)
  },
  mix = (a, b, t) => a + (b - a) * t,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Qn = () => new THREE.Quaternion(),
  X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1)
const LIE = 0.9 // tangent of the angle between the blade and a right angle to the shaft
export const NB = 17,
  ROWS = 48,
  B = {
    PEL: 0,
    SPI: 1,
    CHE: 2,
    HEA: 3,
    LU: 4,
    LF: 5,
    LH: 6,
    RU: 7,
    RF: 8,
    RH: 9,
    LT: 10,
    LC: 11,
    LX: 12,
    RT: 13,
    RC: 14,
    RX: 15,
    ST: 16
  }
export async function loadBodies(dir) {
  const [j, b] = await Promise.all([
    fetch(dir + 'body.json').then((r) => r.json()),
    fetch(dir + 'body.bin').then((r) => r.arrayBuffer())
  ])
  const G = {}
  for (const m of j.meshes) {
    const at = (k, T, n) => new THREE.BufferAttribute(new T(b, m.at[k][0], m.at[k][1]), n),
      g = new THREE.BufferGeometry(),
      nv = m.nv,
      n3 = new Int8Array(b, m.at.n[0], m.at.n[1]),
      r = new Uint8Array(b, m.at.r[0], nv),
      a = new Uint8Array(b, m.at.a[0], nv),
      N = new Int8Array(nv * 4),
      W = new Uint8Array(b, m.at.w[0], nv * 4),
      w = new Uint8Array(W),
      ra = new Uint8Array(nv * 4)
    for (let i = 0; i < nv; i++) {
      N[i * 4] = n3[i * 3]
      N[i * 4 + 1] = n3[i * 3 + 1]
      N[i * 4 + 2] = n3[i * 3 + 2]
      ra[i * 4] = r[i]
      ra[i * 4 + 1] = a[i]
    }
    const P3 = new Float32Array(b.slice(m.at.p[0], m.at.p[0] + nv * 12))
    if (!/goal/.test(m.name)) {
      const c = Math.cos(Math.atan(LIE)),
        q = Math.sin(Math.atan(LIE))
      for (let i = 0; i < nv; i++)
        if (r[i] === 11 && P3[i * 3 + 1] < 0.5)
          for (const [A, o, w] of [
            [P3, i * 3, 1],
            [N, i * 4, 1]
          ]) {
            const y = A[o + 1],
              z = A[o + 2]
            A[o + 1] = y * c - z * q
            A[o + 2] = y * q + z * c
          }
    } // the blade hangs from the shaft at its lie
    g.setAttribute('position', new THREE.BufferAttribute(P3, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true))
    g.setAttribute('uv', at('t', Float32Array, 2))
    g.setAttribute('aB', at('b', Uint8Array, 4))
    g.setAttribute('aW', new THREE.BufferAttribute(w, 4, true))
    g.setAttribute('aR', new THREE.BufferAttribute(ra, 4))
    const I = new Uint16Array(b, m.at.i[0], m.ni),
      s = [],
      v = []
    for (let i = 0; i < I.length; i += 3) (r[I[i]] === 8 ? v : s).push(I[i], I[i + 1], I[i + 2])
    g.userData.solid = new THREE.BufferAttribute(new Uint16Array(s), 1)
    g.userData.visor = v.length ? new THREE.BufferAttribute(new Uint16Array(v), 1) : null
    g.setIndex(g.userData.solid)
    g.boundingSphere = new THREE.Sphere(V(), 1e6)
    G[m.name] = g
  }
  return { G, rig: new Rig(j) }
}
// ---- the skeleton: every bone is a turn about its joint, measured from the standing figure
const m3 = new THREE.Matrix4(),
  basis = (d, p, o) => {
    const z = d,
      x = V().crossVectors(p, z).normalize(),
      y = V().crossVectors(z, x)
    return o.setFromRotationMatrix(m3.makeBasis(x, y, z))
  }
class Rig {
  constructor(j) {
    const J = {}
    for (const k in j.joints) J[k] = V(...j.joints[k])
    this.J = [
      J.Pelvis,
      J.Spine,
      J.Spine2,
      J.Head,
      J.L_UpperArm,
      J.L_Forearm,
      J.L_Hand,
      J.R_UpperArm,
      J.R_Forearm,
      J.R_Hand,
      J.L_Thigh,
      J.L_Calf,
      J.L_Foot,
      J.R_Thigh,
      J.R_Calf,
      J.R_Foot,
      V()
    ]
    this.neck = V(...j.neck)
    this.tex = new Float32Array(NB * 3 * ROWS * 4)
    this.p = this.J.map((q) => q.clone())
    this.q = this.J.map(() => Qn())
    // bind frames of the limbs: along the bone, bent towards a pole
    this.bq = {}
    const f = (a, b, p) => {
      const d = this.J[b].clone().sub(this.J[a]).normalize()
      this.bq[a] = basis(d, p, Qn()).invert()
    }
    f(B.LT, B.LC, Z)
    f(B.LC, B.LX, Z)
    f(B.RT, B.RC, Z)
    f(B.RC, B.RX, Z)
    const e = V(0, -0.2, -1)
    f(B.LU, B.LF, e)
    f(B.LF, B.LH, e)
    f(B.RU, B.RF, e)
    f(B.RF, B.RH, e)
    // a hand closed round a shaft: the direction of the fingers and the line across the palm, from the little finger to the first
    this.hd = {}
    for (const [s, b] of [
      ['L', B.LH],
      ['R', B.RH]
    ]) {
      const fd = V(...j.fingers[s])
          .sub(this.J[b])
          .normalize(),
        up = V(...j.finger14[s][0]).sub(V(...j.finger14[s][1]))
      up.addScaledVector(fd, -up.dot(fd)).normalize()
      const pal = V().crossVectors(up, fd)
      if (pal.x * (s === 'L' ? 1 : -1) > 0) pal.negate()
      this.hd[s] = {
        fd,
        up,
        pal,
        iq: Qn()
          .setFromRotationMatrix(m3.makeBasis(up, V().crossVectors(fd, up), fd))
          .invert()
      }
    }
  }
  // two joints: a and b bend so that c comes to T; the middle one points along pole
  ik(a, b, c, T, pole) {
    const S = this.p[a],
      l1 = this.J[a].distanceTo(this.J[b]),
      l2 = this.J[b].distanceTo(this.J[c]),
      d = V().subVectors(T, S),
      L = cl(d.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.006)
    d.normalize()
    const x = (L * L + l1 * l1 - l2 * l2) / (2 * L),
      h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
      k = pole.clone().addScaledVector(d, -pole.dot(d)).normalize()
    this.p[b].copy(S).addScaledVector(d, x).addScaledVector(k, h)
    this.p[c].copy(S).addScaledVector(d, L)
    basis(V().subVectors(this.p[b], S).normalize(), k, this.q[a]).multiply(this.bq[a])
    basis(V().subVectors(this.p[c], this.p[b]).normalize(), k, this.q[b]).multiply(this.bq[b])
  }
  child(b, a, j) {
    this.p[b]
      .copy(this.J[b])
      .sub(j || this.J[a])
      .applyQuaternion(this.q[a])
      .add(this.p[a])
  }
  write(row, x, y, z, h, k) {
    const T = this.tex,
      c = Math.cos(h) * k,
      s = Math.sin(h) * k,
      m = m3
    let o = row * NB * 12
    const t = V()
    for (let b = 0; b < NB; b++, o += 12) {
      const e = m.makeRotationFromQuaternion(this.q[b]).elements
      t.copy(this.J[b]).applyQuaternion(this.q[b])
      const px = this.p[b].x - t.x,
        py = this.p[b].y - t.y,
        pz = this.p[b].z - t.z
      for (let i = 0; i < 3; i++) {
        const a = e[i * 4],
          b_ = e[i * 4 + 1],
          d = e[i * 4 + 2]
        T[o + i] = c * a + s * d
        T[o + 4 + i] = k * b_
        T[o + 8 + i] = -s * a + c * d
      }
      T[o + 3] = c * px + s * pz + x
      T[o + 7] = k * py + y
      T[o + 11] = -s * px + c * pz + z
    }
  }
  hold(s, P, ax, pal) {
    // the hand to a place on the shaft; ax: along the shaft towards the first finger
    const b = s === 'L' ? B.LH : B.RH,
      H = this.hd[s],
      n = pal.clone().addScaledVector(ax, -pal.dot(ax)).normalize(),
      fd = V().crossVectors(ax, n),
      sg = V().crossVectors(H.up, H.fd).dot(H.pal) > 0 ? -1 : 1
    fd.multiplyScalar(-sg)
    const q = Qn()
      .setFromRotationMatrix(m3.makeBasis(ax, V().crossVectors(fd, ax), fd))
      .multiply(H.iq)
    this.q[b].copy(q)
    const off = H.fd.clone().multiplyScalar(0.1).addScaledVector(H.pal, 0.028).applyQuaternion(q)
    return P.clone().sub(off)
  }
}
// ---- one man: m = a man of hockey.js (or any object with v, ph, push, w, act, at ...), puck in the arena's metres
const T1 = V(),
  T2 = V(),
  q1 = Qn(),
  q2 = Qn(),
  eu = new THREE.Euler()
export function pose(R, row, m, puck, dt, y0 = 0) {
  const goal = m.r === 'G',
    v = m.v || 0,
    h = m.h,
    sg = m.hand || 1,
    P = R.p,
    Q = R.q,
    J = R.J,
    t = (m.T = (m.T || 0) + dt),
    k = m.sk ? 0.985 + (m.sk - 1) * 0.35 : 1
  const lp = (n, to, r = 9) => (m[n] = m[n] === undefined ? to : m[n] + (to - m[n]) * Math.min(1, dt * r))
  const dirv = (m.vx || 0) * Math.sin(h) + (m.vz || 0) * Math.cos(h),
    side = (m.vx || 0) * Math.cos(h) - (m.vz || 0) * Math.sin(h),
    back = dirv < -0.5 ? 1 : 0,
    bk = lp('_b', back, 6),
    fast = ss(0.5, 6, v),
    push = lp('_p', (m.push || 0) * (1 - (m.act === 'slap' || m.act === 'crouch' || m.sit ? 1 : 0)), 7),
    turn = lp('_w', cl((m.w || 0) * v * 0.075, -0.42, 0.42), 6),
    sit = m.sit ? 1 : 0,
    joy = lp('_j', m.act === 'joy' ? 1 : 0, 6),
    cr = lp('_c', m.act === 'crouch' ? 1 : 0, 6),
    brake = lp('_s', (m.acc || 0) < -3 && v > 2 ? 1 : 0, 8),
    drop = lp('_d', goal ? m.drop || 0 : 0, 14)
  // how low, how far forward
  const ref = m.ref ? 1 : 0
  let py = 0.915 - 0.03 * k
  const low = goal
    ? mix(0.2, 0.47, drop)
    : (0.055 + 0.085 * fast + 0.045 * push + 0.12 * cr + 0.05 * brake + 0.03 * bk) * (1 - 0.5 * ref) * (1 - joy * 0.8)
  py = 0.895 + SK - low
  let lean = goal
      ? mix(0.42, 0.2, drop)
      : (0.16 + 0.3 * fast * (1 - 0.65 * bk) + 0.13 * push + 0.34 * cr - 0.22 * brake) *
        (1 - 0.55 * ref) *
        (1 - joy * 0.75),
    ph = m.ph || 0,
    a = ph * 6.283185
  const sway = push * (bk > 0.5 ? 0.35 : 1),
    sx = Math.sin(a) * 0.085 * sway,
    roll = -turn * 0.75 + Math.sin(a) * 0.05 * sway
  if (sit) {
    py = m.sy ?? 0.92
    lean = 0.1 + 0.06 * Math.sin(t * 0.4 + row)
  }
  Q[0].setFromEuler(eu.set(lean * 0.42, -Math.cos(a) * 0.1 * sway * (1 - bk), roll, 'YXZ'))
  P[0].set(sx - turn * 0.1, py + Math.abs(Math.cos(a)) * 0.018 * sway, -0.05 - lean * 0.16)
  // ---- legs
  for (const [s, i, T, C, F] of [
    [1, 0, B.LT, B.LC, B.LX],
    [-1, 0.5, B.RT, B.RC, B.RX]
  ]) {
    R.child(T, B.PEL)
    let x,
      y = 0,
      z,
      yaw,
      tip = 0,
      rl = 0
    const u = (ph + i) % 1
    if (goal) {
      const w = 0.3 + drop * 0.24 + Math.sin(a * 1 + i * 6.28) * 0.02 * Math.min(1, v)
      x = s * w
      z = -0.02 + drop * -0.12
      y = drop * 0.1
      yaw = s * (0.18 + drop * 0.9)
      rl = -s * drop * 0.9
    } else if (sit) {
      x = s * 0.14
      z = 0.44
      yaw = s * 0.15
      y = 0
    } else {
      // glide: the skate under the body; push: out to the side and back, edge turned out; the free leg swings in low
      const st = ss(0.34, 0.74, u) * (1 - ss(0.74, 1.0, u)),
        lift = Math.sin(cl((u - 0.74) / 0.26, 0, 1) * Math.PI),
        e = ss(0.0, 0.5, u),
        in_ = turn * s
      x = s * (0.105 + 0.44 * st * (1 + Math.max(0, -in_) * 0.3))
      z = mix(0.13, -0.08, e) - 0.4 * st + 0.06 * lift
      y = 0.1 * lift
      yaw = s * (0.06 + 0.62 * st)
      tip = 0.32 * lift + 0.1 * st
      rl = -s * 0.42 * st
      // crossover: in a bend the outer leg comes over the inner one
      const c = Math.min(1, Math.abs(turn) * 3.2),
        outer = in_ < 0 ? 1 : 0
      x += -s * c * (outer ? 0.3 * (lift + (1 - ss(0, 0.3, u)) * 0.8) : 0.16 * st * 1.8)
      z += outer ? 0.12 * c * lift : 0
      rl += -turn * 0.8 * c
      // backwards: both skates on the ice, curves from side to side
      const cx = s * (0.17 + 0.15 * (0.5 - 0.5 * Math.cos(a + (s > 0 ? 0 : Math.PI)))),
        cz = 0.05 + 0.13 * Math.sin(a + (s > 0 ? 0 : Math.PI))
      x = mix(x, cx, bk)
      z = mix(z, cz, bk)
      y *= 1 - bk
      yaw = mix(yaw, s * 0.32 * Math.sin(a + (s > 0 ? 0 : Math.PI)), bk)
      tip *= 1 - bk
      rl *= 1 - bk
      const gl = 1 - push,
        gx = s * (0.135 + 0.05 * brake + 0.05 * cr),
        gz = s * sg * 0.07 * (1 - cr) + 0.02 - 0.02 * v * 0.1
      x = mix(x, gx, gl)
      y *= push
      z = mix(z, gz, gl)
      yaw = mix(yaw, s * (0.1 - 0.55 * brake), gl)
      tip *= push
      rl = mix(rl, -turn * 0.8, gl)
      if (m.act === 'slap' || m.act === 'wrist') {
        const w = ss(0.1, 0.5, m.at)
        x = s * 0.24
        z = s * sg > 0 ? -0.12 : 0.16 + 0.06 * w
        yaw = -sg * 0.5
      }
    }
    x += P[0].x * 0.55
    q1.setFromEuler(eu.set(tip, yaw, rl, 'YXZ'))
    Q[F].copy(q1)
    T1.set(x, y0 + 0 + (J[F].y + SK - 0.0) * 1, z)
    T1.set(x, y, z).add(T2.set(0, J[F].y, 0).applyQuaternion(q2.setFromEuler(eu.set(tip * 0.7, 0, rl, 'YXZ'))))
    T2.set(s * (goal ? 0.05 + drop * 0.1 : 0.16 + 0.25 * Math.abs(yaw)), goal ? -drop * 0.6 : 0, 1)
    if (goal && drop > 0.01) T2.set(s * mix(0.05, -0.15, drop), -0.7 * drop, 1)
    R.ik(T, C, F, T1, T2)
  }
  // ---- trunk and head
  const look = m.look ? cl(wrap(Math.atan2(m.look[0] - m.x, m.look[1] - m.z) - h), -1.15, 1.15) : 0,
    lk = lp('_l', look, 6)
  let tw = 0
  const shot = m.act === 'slap' || m.act === 'wrist' || m.act === 'pass',
    at = m.at || 0
  let W = 0,
    S = 0
  if (shot) {
    const L = m.act === 'slap' ? [0.42, 0.52, 1.05] : m.act === 'wrist' ? [0.18, 0.26, 0.7] : [0.0, 0.1, 0.45]
    W = m.act === 'pass' ? 0 : ss(0, L[0], at) * (1 - ss(L[0], L[1] + 0.03, at))
    S = ss(L[0], L[1] + 0.08, at) * (1 - ss(L[1] + 0.25, L[2], at))
  }
  const big = m.act === 'slap' ? 1 : m.act === 'wrist' ? 0.45 : 0.3
  tw = -sg * W * 0.7 * big * -1 * -1 + sg * S * 0.6 * big
  R.child(B.SPI, B.PEL)
  Q[B.SPI].copy(Q[0]).multiply(q1.setFromEuler(eu.set(lean * 0.5, tw * 0.5 + lk * 0.1, -roll * 0.35, 'YXZ')))
  R.child(B.CHE, B.SPI)
  Q[B.CHE]
    .copy(Q[B.SPI])
    .multiply(
      q1.setFromEuler(
        eu.set(lean * 0.55 - joy * 0.15, tw * 0.6 + lk * 0.18 + Math.cos(a) * 0.1 * sway, -roll * 0.35, 'YXZ')
      )
    )
  R.child(B.HEA, B.CHE)
  const hp = goal ? 0.06 : 0.12 - joy * 0.3
  Q[B.HEA].setFromEuler(eu.set(hp + cr * 0.25, lk * 0.92, roll * 0.25, 'YXZ'))
  R.child(B.LU, B.CHE)
  R.child(B.RU, B.CHE)
  // ---- the stick: heel of the blade on the ice, the shaft up to the hand at the hip; the lower hand half a metre down
  const c = Math.cos(h),
    n = Math.sin(h),
    H = (m._H ||= V(sg * 0.35, 0, 0.95)),
    U = V(),
    lowS = sg > 0 ? 'L' : 'R',
    topS = sg > 0 ? 'R' : 'L'
  if (sit) {
    H.set(sg * 0.12, 0, 0.75)
    U.set(-sg * 0.1, 1, 0.02)
  } else if (goal) {
    const gx = m.gx * -1 || 0
    H.set(-0.1 + drop * 0.02, 0, 0.42)
    U.set(-0.3, 0.72, 0.1 - 0.05)
  } else {
    let hx = sg * (0.3 + 0.05 * Math.sin(t * 1.3 + row)),
      hz = 0.92 + v * 0.02 + 0.1 * Math.sin(a * 1) * push,
      hy = 0.0
    if (puck && puck.own === m) {
      const dx = puck.x - m.x,
        dz = puck.z - m.z
      hx = c * dx - n * dz - sg * 0.02
      hz = n * dx + c * dz - 0.1
    } else if (cr > 0.4) {
      hx = sg * 0.12
      hz = 0.72
    }
    if (W > 0) {
      hx = mix(hx, sg * mix(0.55, 0.85, big), W)
      hz = mix(hz, mix(0.25, -0.62, big), W)
      hy += W * big * 0.95
    }
    if (S > 0) {
      hx = mix(hx, -sg * 0.35 * big + sg * 0.1, S)
      hz = mix(hz, 1.32, S)
      hy += S * 0.62 * big
    }
    if (joy) {
      hx = mix(hx, sg * 0.55, joy)
      hz = mix(hz, 0.1, joy)
      hy += joy * (1.95 + 0.06 * Math.sin(t * 9))
    }
    const r = shot ? 40 : 14
    H.x += (hx - H.x) * Math.min(1, dt * r)
    H.z += (hz - H.z) * Math.min(1, dt * r)
    H.y += (hy - H.y) * Math.min(1, dt * r)
  }
  const len = goal ? 0.8 : 1.28,
    sh = P[topS === 'L' ? B.LU : B.RU]
  const top = goal
    ? T1.copy(H).add(T2.copy(U).normalize().multiplyScalar(0.78))
    : T1.set(
        -sg * (0.16 + 0.05 * Math.sin(t * 1.3 + row) - 0.25 * W * big),
        sh.y - 0.4 + 0.06 * S + 0.32 * W * big,
        sh.z + 0.16 + 0.1 * S - 0.02 * v * 0.1
      )
  if (joy && !goal) top.lerp(T2.set(-sg * 0.2, sh.y + 0.3, 0.12), joy)
  if (sit) top.set(-sg * 0.1, 1.32, 0.42)
  U.subVectors(top, H).normalize()
  top.copy(H).addScaledVector(U, len)
  const fwd = shot || joy ? T2.set(-sg * S * 0.7, 0, 1 - S * 0.5) : T2.set(-sg * 0.18, 0, 1)
  {
    const zc = fwd.clone().addScaledVector(U, -fwd.dot(U)).normalize()
    if (!goal && !sit) {
      const st = Math.sqrt(Math.max(1e-4, 1 - U.y * U.y)),
        f = ss(0.14, 0.03, H.y) * (1 - joy),
        ca = Math.min(1, (LIE * U.y) / st),
        e1 = V(0, 1, 0).addScaledVector(U, -U.y).normalize(),
        e2 = V().crossVectors(U, e1),
        sa = Math.sqrt(1 - ca * ca) * (e2.dot(fwd) > 0 ? 1 : -1)
      if (f > 0) zc.lerp(e1.multiplyScalar(ca).addScaledVector(e2, sa), f).normalize()
    }
    const xc = V().crossVectors(U, zc)
    Q[B.ST].setFromRotationMatrix(m3.makeBasis(xc, U, zc))
    P[B.ST].copy(H).add(V(0, 0.004, 0))
  }
  const down = U.clone().negate()
  if (goal) {
    // the blocker holds the paddle, the catching glove is open beside the knee
    const w = R.hold('R', top.clone(), U, V(0.5, 0, -1)),
      rx = m.reach || 0,
      gx = (m._gx = (m._gx ?? 0) + ((m.gx || 0) * rx - (m._gx ?? 0)) * Math.min(1, dt * 14)),
      lx = Math.cos(h) * gx
    w.x = Math.min(w.x, -0.3)
    R.ik(B.RU, B.RF, B.RH, w, V(-0.8, -0.6, -0.5))
    const hi = m.gy > 0.4 ? 1 : 0,
      gl = V(0.46 + Math.max(0, lx) * 0.35, 0.72 - drop * 0.12 + hi * rx * 0.25, 0.34)
    R.ik(B.LU, B.LF, B.LH, gl, V(0.8, -0.7, -0.4))
    const hd = R.hd.L,
      f = V(0.35, 0.75, 0.45).normalize(),
      pal = V(0.1, -0.2, 1)
    pal.addScaledVector(f, -pal.dot(f)).normalize()
    const u = V().crossVectors(f, pal),
      s = V().crossVectors(hd.fd, hd.pal).dot(hd.up) > 0 ? 1 : -1
    Q[B.LH].setFromRotationMatrix(m3.makeBasis(u.multiplyScalar(s), V().crossVectors(f, u), f)).multiply(hd.iq)
  } else if (ref) {
    const up = lp('_a', m.act === 'arm' ? 1 : 0, 5)
    for (const [s, A, F, D] of [
      [1, B.LU, B.LF, B.LH],
      [-1, B.RU, B.RF, B.RH]
    ]) {
      const sw = Math.cos(a) * s * push,
        k = s < 0 ? up : 0
      T1.set(
        s * mix(0.34, 0.27, k),
        mix(sh.y - 0.52 + 0.06 * Math.abs(sw), sh.y + 0.53, k),
        sh.z + mix(0.1 - 0.24 * sw, 0.03, k)
      )
      T2.set(s * 0.8, -0.3, -0.6)
      R.ik(A, F, D, T1, T2)
      Q[D].copy(Q[F])
    }
  } else {
    const one = lp(
        '_o',
        !shot && !joy && v > 4.5 && !(puck && puck.own === m) && m.push > 0.6 && m.acc > 1.2 ? 1 : 0,
        4
      ),
      tT = R.hold(topS, top.clone(), U, V(sg * 1, 0, -0.3)),
      lo = H.clone().addScaledVector(U, len - 0.44 - 0.1 * (m.act === 'slap' ? 1 : 0))
    R.ik(
      topS === 'L' ? B.LU : B.RU,
      topS === 'L' ? B.LF : B.RF,
      topS === 'L' ? B.LH : B.RH,
      tT,
      V(-sg * 1, -0.45, -0.55)
    )
    const lT = R.hold(lowS, lo, U, V(-sg * 0.6, -0.2, -1))
    if (one > 0.02) {
      lT.lerp(
        T2.set(sg * (0.4 + 0.05 * Math.cos(a)), 1.02 + 0.1 * Math.cos(a) * sg, 0.12 + 0.32 * Math.cos(a) * sg * -1),
        one
      )
    }
    if (joy > 0.5) lT.lerp(T2.set(sg * 0.45, sh.y + 0.42 + 0.05 * Math.sin(t * 8), 0.08), joy)
    R.ik(lowS === 'L' ? B.LU : B.RU, lowS === 'L' ? B.LF : B.RF, lowS === 'L' ? B.LH : B.RH, lT, V(sg * 1, -0.7, -0.45))
  }
  R.write(row, m.x, y0, m.z, h, k)
}
const wrap = (a) => a - Math.round(a / 6.283185) * 6.283185,
  SK = 0
// ---- how they look. kit: 0 Tappara, 1 Ilves, 2 officials; goalkeepers have their own mesh. Stripes are drawn from the place on the standing figure, so they stay sharp
export const MAN_V = `attribute vec4 aB,aW,aR,iP; uniform highp sampler2D tB; varying vec3 vP,vN,vQ,vM; varying vec2 vU; varying float vA; flat varying float vR; flat varying vec4 vI;
void main(){ int y=int(iP.x+.5); vec4 a=vec4(0.),b=a,c=a; float s=0.; for(int k=0;k<4;k++){ float w=aW[k]; if(w<=0.) continue; int x=int(aB[k]+.5)*3; a+=w*texelFetch(tB,ivec2(x,y),0); b+=w*texelFetch(tB,ivec2(x+1,y),0); c+=w*texelFetch(tB,ivec2(x+2,y),0); s+=w; } a/=s; b/=s; c/=s;
 vec4 q=vec4(position,1.); vQ=position; vM=normal; vP=vec3(dot(a,q),dot(b,q),dot(c,q)); vN=vec3(dot(a.xyz,normal),dot(b.xyz,normal),dot(c.xyz,normal)); vU=uv; vR=aR.x; vA=aR.y/255.; vI=iP; gl_Position=projectionMatrix*modelViewMatrix*vec4(vP,1.); if(iP.y>1.5&&aR.x>9.5&&aR.x<11.5) gl_Position=vec4(0.,0.,2.,1.); }`
export const MAN_F = `varying vec3 vP,vN,vQ,vM; varying vec2 vU; varying float vA; flat varying float vR; flat varying vec4 vI; uniform sampler2D tF,tG,tN;
float bnd(float x,float a,float b){ float f=fwidth(x)*.75+1e-4; return smoothstep(a-f,a+f,x)*(1.-smoothstep(b-f,b+f,x)); }
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP); if(!gl_FrontFacing) N=-N; int r=int(vR+.5),kit=int(vI.y+.5); bool G=vI.w>.5; float ax=abs(vQ.x),y=vQ.y,rough=.75,sp=.0,ao=vA; vec3 c=vec3(.5);
 const vec3 NAVY=vec3(.010,.022,.150),ORG=vec3(.80,.125,.010),WH=vec3(.80),YEL=vec3(.86,.44,.008),GRN=vec3(.004,.105,.030),BLK=vec3(.011,.011,.013);
 vec3 A=kit==0?NAVY:kit==1?YEL:WH*.9,C=kit==0?ORG:kit==1?GRN:BLK; vec3 n3=texture2D(tN,vQ.xy*vec2(3.1,2.3)+vQ.z*1.7+vI.x*.13).rgb,n1=texture2D(tN,vQ.xy*11.+vQ.z*7.).rgb;
 float L=(ax-.2104)*.7205+(1.4281-y)*.6934; bool arm=ax>.235&&y>.93&&(ax-.235)*1.2>(1.30-y)*.9-.03||L>.10&&ax>.24&&y>.95; // how far down the sleeve
 if(r==0){ c=A;
   if(kit==2){ float x=arm?L*8.5:vQ.x*8.5+.25; c=mix(BLK,WH,smoothstep(-.06,.06,abs(fract(x)-.5)-.25)); if(arm&&vQ.x>0.) c=mix(c,vec3(.75,.07,.01),bnd(L,.17,.20)); }
   else { float yo=arm?smoothstep(.055,.050,L):smoothstep(-.004,.004,y-(1.395-.18*ax+(vQ.z>0.?-.02:.03))); c=mix(c,C,yo); float ed=arm?bnd(L,.052,.066):bnd(y-(1.395-.18*ax+(vQ.z>0.?-.02:.03)),-.014,.002); c=mix(c,kit==0?WH:BLK,ed);
     if(arm){ if(kit==0){ c=mix(c,C,bnd(L,.335,.365)+bnd(L,.385,.415)); c=mix(c,C,bnd(L,.52,.60)); } else { c=mix(c,BLK,bnd(L,.33,.44)); c=mix(c,GRN,bnd(L,.342,.428)); c=mix(c,GRN,bnd(L,.545,.60)); } }
     else { if(kit==0){ c=mix(c,C,bnd(y,.785,.815)+bnd(y,.835,.865)); } else { c=mix(c,BLK,bnd(y,.765,.885)); c=mix(c,GRN,bnd(y,.777,.873)); }
       // the number on the back, on the breast a plain ring with the first letter
       vec2 u=vec2(-vQ.x/.36+.5,(y-1.045)/.265); if(vM.z<-.25&&u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ float no=vI.z,d1=floor(no/10.),d0=no-d1*10.; bool two=no>9.5; float cx=two?u.x*2.:u.x*2.-.5; float dg=two?(cx<1.?d1:d0):d0; if(cx>=0.&&cx<=2.&&(two||cx<1.)){ vec2 g=texture2D(tG,vec2((dg+clamp(fract(cx),.02,.98))/10.,.5+u.y*.5)).rg; c=mix(c,kit==0?WH:BLK,smoothstep(.35,.65,g.g)); c=mix(c,kit==0?ORG:GRN,smoothstep(.35,.65,g.r)); } }
       vec2 w=vec2(vQ.x,y-1.17)/.115; if(vM.z>.2&&max(abs(w.x),abs(w.y))<1.){ vec2 g=texture2D(tG,vec2((float(kit)+w.x*.5+.5)/10.,w.y*.25+.25)).rg; c=mix(c,kit==0?ORG:GRN,smoothstep(.35,.65,g.r)); c=mix(c,kit==0?WH:YEL,smoothstep(.35,.65,g.g)); }
       vec2 t=vec2((vM.z<0.?-1.:1.)*vQ.x/.34+.5,(y-(vM.z<0.?.905:.93))/.05); if(abs(vM.z)>.3&&t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.){ float g=texture2D(tG,vec2(.2+.4*t.x,t.y*.25)).r; c=mix(c,kit==0?WH:BLK,smoothstep(.35,.65,g)); } } }
   float f=texture2D(tN,vec2(vQ.x*1.6+vQ.z,y*.55)).g*.5+n3.r*.5; ao*=mix(.72,1.12,smoothstep(.25,.75,f)); N=normalize(N+(vec3(f,n3.b,n3.r)-.5)*.34); rough=.7; sp=.05; }
 else if(r==1){ c=kit==2?BLK:C; if(kit<2){ float s=bnd(ax*0.+y,.52,.88)*step(.55,abs(vM.x)); vec2 t=vec2((y-.55)/.30,(vQ.z*sign(vQ.x)+.045)/.09); if(s>.5&&t.x>0.&&t.x<1.&&t.y>0.&&t.y<1.){ float g=texture2D(tG,vec2(.2+.4*t.x,t.y*.25)).r; c=mix(c,kit==0?NAVY:YEL,smoothstep(.35,.65,g)); } } ao*=.75+.4*n3.r; N=normalize(N+(n3-.5)*.28); sp=.08; }
 else if(r==2){ c=kit==2?BLK:A; if(kit==0) c=mix(c,C,bnd(y,.185,.215)+bnd(y,.245,.275)+bnd(y,.38,.41)); else if(kit==1){ c=mix(c,BLK,bnd(y,.19,.31)); c=mix(c,GRN,bnd(y,.20,.30)); } ao*=.8+.3*n3.r; N=normalize(N+(n1-.5)*.12); }
 else if(r==3){ c=BLK*1.6; c=mix(c,vec3(.30),bnd(y,.062,.074)); c=mix(c,vec3(.34),step(.62,texture2D(tN,vQ.zy*vec2(2.,5.)).b)*step(.09,y)*.8); sp=.35; rough=.35; }
 else if(r==4){ c=vec3(.62); sp=.2; } else if(r==5){ c=vec3(.25); sp=1.; rough=.12; }
 else if(r==6){ if(G){ c=kit==0?WH:YEL; c=mix(c,C,smoothstep(.45,.55,texture2D(tN,vQ.zy*1.1).b)); } else { c=kit==0?ORG:kit==1?GRN*.7:BLK; c=mix(c,kit==0?NAVY:BLK,smoothstep(.56,.55,ax)); } ao*=.8+.3*n1.r; sp=.15; rough=.5; }
 else if(r==7){ c=G?(kit==0?WH:YEL):kit==0?vec3(.012,.040,.33):BLK; if(G) c=mix(c,C,step(.56,texture2D(tN,vQ.xy*3.+vQ.z*2.).b)); sp=1.; rough=.10; }
 else if(r==9){ float fc=mod(vI.x*5.+vI.z,8.); vec2 u=vec2((vU.x-.5)*2.,vU.y); u=clamp(u,.004,.996); c=pow(texture2D(tF,(u+vec2(mod(fc,4.),floor(fc/4.)))*vec2(.25,.5)).rgb,vec3(2.2)); if(y<1.53) c=mix(c,BLK,smoothstep(1.53,1.50,y)); sp=.12; rough=.5; ao=max(ao,.45); }
 else if(r==10){ c=kit==1?vec3(.02):vec3(.03,.012,.012); if(G) c=WH; sp=.4; rough=.25; c=mix(c,vec3(.5),step(.6,texture2D(tN,vQ.yy*vec2(1.7,.1)).b)*.6); }
 else if(r==11) c=vec3(.016); else if(r==12){ c=kit==0?WH:YEL; float b=bnd(fract(y*2.2+(vQ.x-sign(vQ.x)*.1)*1.2),.0,.24)+bnd(ax,.0,.035)*.0; c=mix(c,C,b); c*=.9+.2*n3.r; ao*=mix(.55,1.,smoothstep(.0,.012,abs(fract(y*5.5)-.5)*.18)); sp=.25; rough=.35; }
 else if(r==13){ c=G?vec3(.5):BLK; sp=.5; rough=.3; }
#ifdef VISOR
 { vec3 R=reflect(-V,N); float F=.04+.96*p5(1.-abs(dot(N,V))); vec3 o=lampsAt(vP,R,.12)*(.10+F)+vec3(.012); gl_FragColor=vec4(o,min(.9,.07+F*.6)); }
#else
 vec3 E=lightAt(vP,N)*mix(ao,1.,.12)*mix(.55,1.,smoothstep(0.,.9,vP.y+.25)); vec3 o=c*E; o+=c*E*p4(1.-max(dot(N,V),0.))*.25; if(sp>0.){ vec3 R=reflect(-V,N); float F=.04+.96*p5(1.-max(dot(N,V),0.)); o+=(lampsAt(vP,R,rough)*(.05+F*(1.-rough))+E*.10*F)*sp*ao*(r==5?6.:1.); }
 gl_FragColor=vec4(o,1.);
#endif
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
// digits, two rings with a letter, the name of the city
export function glyphs() {
  const c = document.createElement('canvas')
  c.width = 1280
  c.height = 384
  const g = c.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineJoin = 'round'
  g.globalCompositeOperation = 'lighter'
  const F = '"Avenir Next Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif'
  g.font = `900 190px ${F}`
  for (let i = 0; i < 10; i++) {
    const x = i * 128 + 64
    g.save()
    g.beginPath()
    g.rect(i * 128 + 1, 0, 126, 192)
    g.clip()
    g.translate(x, 104)
    const w = g.measureText(String(i)).width
    g.scale(Math.min(1.25, 104 / w), 1)
    g.strokeStyle = g.fillStyle = '#00ff00'
    g.lineWidth = 17
    g.strokeText(String(i), 0, 0)
    g.fillText(String(i), 0, 0)
    g.fillStyle = '#ff0000'
    g.fillText(String(i), 0, 0)
    g.restore()
  }
  for (const [i, t] of [
    [0, 'T'],
    [1, 'I']
  ]) {
    const x = i * 128 + 64,
      y = 288
    g.save()
    g.translate(x, y)
    g.scale(1, 1.5)
    g.strokeStyle = '#00ff00'
    g.lineWidth = 7
    g.beginPath()
    g.arc(0, 0, 54, 0, 7)
    g.stroke()
    g.fillStyle = '#ff0000'
    g.beginPath()
    g.arc(0, 0, 46, 0, 7)
    g.fill()
    g.globalCompositeOperation = 'source-over'
    g.fillStyle = '#00ff00'
    g.font = `900 78px ${F}`
    g.fillText(t, 0, 5)
    g.restore()
    g.globalCompositeOperation = 'lighter'
  }
  g.fillStyle = '#ff0000'
  g.font = `800 96px ${F}`
  g.save()
  g.translate(256 + 256, 336)
  g.scale(500 / g.measureText('TAMPERE').width, 0.92)
  g.fillText('TAMPERE', 0, 4)
  g.restore()
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 8
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}
