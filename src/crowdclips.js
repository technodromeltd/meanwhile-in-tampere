import * as THREE from 'three'
// More movements for people3d.js, made from the ones in the file while it loads: a frame is opened into joints, arms and legs are
// bent to where hands and feet have to be, and the frame is written behind the others. Figures look along +z, their right is -x.
const N = {
    wave: 36,
    wait: 72,
    chat: 54,
    pram: 37,
    look: 37,
    call: 24,
    bike: 24,
    bike1: 24,
    bike2: 24,
    scoot: 8,
    scoot1: 8,
    table: 54,
    pocket: 36,
    fold: 36,
    hip: 36
  },
  SUM = Object.values(N).reduce((a, b) => a + b)
export const MORE = SUM * 2 // lines of the animation picture
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion(),
  X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1),
  TAU = Math.PI * 2,
  ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)),
  bump = (t, a, b, s = 0.08) => ease((t - a) / s) * (1 - ease((t - b + s) / s))
export async function moreClips(F, g, sex, step) {
  // g = a figure of that sex with its skeleton
  const B = F.an.bones,
    nb = B.length,
    wd = F.an.width * 4,
    H = F.half,
    K = F.clip[sex],
    un = THREE.DataUtils.fromHalfFloat,
    to = THREE.DataUtils.toHalfFloat,
    one = V(1, 1, 1),
    sc = V(),
    m = new THREE.Matrix4(),
    idx = B.map((n) => g.N.findIndex((q) => q.name === n)),
    par = Array(nb).fill(-1),
    at = (n) => B.indexOf('Bip01_' + n),
    fem = sex === 'f'
  g.N.forEach((n, i) =>
    (n.children || []).forEach((k) => {
      const a = idx.indexOf(k),
        b = idx.indexOf(i)
      if (a >= 0) par[a] = b
    })
  )
  const bind = idx.map((i) => {
      const p = V(),
        q = Q()
      g.N[i].w.decompose(p, q, sc)
      return new THREE.Matrix4().compose(p, q, one)
    }),
    inv = bind.map((q) => q.clone().invert()),
    kids = B.map((_, a) =>
      B.map((_, b) => b).filter((b) => {
        while (b >= 0 && b !== a) b = par[b]
        return b === a
      })
    )
  const p = B.map(() => V()),
    q = B.map(() => Q()),
    r = Q(),
    o = V(),
    read = (row) => {
      for (let b = 0; b < nb; b++) {
        const e = (i, k) => un(H[row * wd + b * 12 + i * 4 + k])
        m.set(
          e(0, 0),
          e(0, 1),
          e(0, 2),
          e(0, 3),
          e(1, 0),
          e(1, 1),
          e(1, 2),
          e(1, 3),
          e(2, 0),
          e(2, 1),
          e(2, 2),
          e(2, 3),
          0,
          0,
          0,
          1
        )
          .multiply(bind[b])
          .decompose(p[b], q[b], sc)
      }
    }
  const write = (row) => {
    for (let b = 0; b < nb; b++) {
      const e = m.compose(p[b], q[b], one).multiply(inv[b]).elements,
        s = row * wd + b * 12
      for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) H[s + i * 4 + k] = to(e[i + k * 4])
    }
  }
  const turn = (a, rot) => {
      o.copy(p[a])
      for (const b of kids[a]) {
        p[b].sub(o).applyQuaternion(rot).add(o)
        q[b].premultiply(rot)
      }
    },
    bend = (n, ax, a) => turn(at(n), r.setFromAxisAngle(ax, a)),
    move = (x, y, z) => {
      for (let b = 0; b < nb; b++) {
        p[b].x += x
        p[b].y += y
        p[b].z += z
      }
    }
  // two joints: a, b bend so that c comes to T; the middle joint points along `pole`
  const ik = (a, b, c, T, pole) => {
    const S = p[a].clone(),
      l1 = p[b].distanceTo(S),
      l2 = p[c].distanceTo(p[b]),
      d = T.clone().sub(S),
      L = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(d.length(), l1 + l2 - 0.004))
    d.normalize()
    const x = (L * L + l1 * l1 - l2 * l2) / (2 * L),
      h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
      k = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(),
      E = S.clone().addScaledVector(d, x).addScaledVector(k, h),
      W = S.clone().addScaledVector(d, L)
    turn(a, Q().setFromUnitVectors(p[b].clone().sub(S).normalize(), E.sub(S).normalize()))
    turn(b, Q().setFromUnitVectors(p[c].clone().sub(p[b]).normalize(), W.sub(p[b]).normalize()))
  }
  const S = {
      L: ['L_UpperArm', 'L_Forearm', 'L_Hand', 'L_Thigh', 'L_Calf', 'L_Foot'].map(at),
      R: ['R_UpperArm', 'R_Forearm', 'R_Hand', 'R_Thigh', 'R_Calf', 'R_Foot'].map(at)
    },
    sg = { L: 1, R: -1 }
  const hand = (s, x, y, z, pole = V(sg[s] * 0.5, -1, -0.25)) => ik(...S[s].slice(0, 3), V(x * sg[s], y, z), pole),
    foot = (s, T, pole = V(sg[s] * 0.12, 0, 1)) => {
      const f = q[S[s][5]].clone()
      ik(...S[s].slice(3), T, pole)
      const d = f.multiply(q[S[s][5]].clone().invert())
      turn(S[s][5], d)
    }
  // fingers around a bar that runs from side to side
  const grip = (s, k = 1) => {
    const f = p[at(s + '_Finger2')].clone().sub(p[S[s][2]]).normalize(),
      want = V(0, -0.35, 1).normalize()
    turn(S[s][2], Q().setFromUnitVectors(f, want))
    f.copy(want)
    const ax = p[at(s + '_Finger1')].clone().sub(p[at(s + '_Finger4')])
    ax.addScaledVector(f, -ax.dot(f)).normalize()
    const w = V(-sg[s], 0, 0),
      a = Math.atan2(V().crossVectors(ax, w).dot(f), ax.dot(w))
    turn(S[s][2], Q().setFromAxisAngle(f, a))
    ax.copy(w)
    B.forEach((n, b) => {
      if (n.includes(s + '_Finger') && !/Finger0/.test(n))
        turn(b, Q().setFromAxisAngle(ax, -sg[s] * k * (/\d\d$/.test(n) ? 0.95 : 0.7)))
    })
  }
  let row = F.an.height + 23 + F.rows0 + (fem ? 0 : SUM)
  const make = async (n, src, fps, f, o = {}) => {
    const c = N[n],
      k = K[src]
    for (let i = 0; i < c; i++) {
      const s = o.at ? o.at(i) : Math.floor((i * k.frames) / c)
      read(k.row + s)
      f?.(i / c, i)
      write(row + i)
      if (!(i & 7)) await step()
    }
    K[n] = { row, frames: c, fps, dur: c / fps, speed: k.speed, ...o.set }
    row += c
  }
  // standing: the weight goes from one leg to the other, the free knee bends, the shoulders go against it
  const lf = V(),
    rf = V()
  await make('wait', 'idle', 6, (t) => {
    lf.copy(p[S.L[5]])
    rf.copy(p[S.R[5]])
    const w = ease(t / 0.12) - ease((t - 0.46) / 0.14) * 1.7 + ease((t - 0.86) / 0.14) * 0.7,
      dn = 0.016 * Math.abs(w)
    move(0.05 * w, -dn, 0)
    bend('Pelvis', Z, 0.055 * w)
    bend('Spine', Z, -0.085 * w)
    bend('Neck', Z, 0.03 * w)
    bend('Spine1', Y, 0.05 * Math.sin(t * TAU))
    foot('L', lf)
    foot('R', rf)
    bend('Head', Y, 0.34 * (bump(t, 0.16, 0.36) - bump(t, 0.56, 0.78)))
  })
  // Two sweeps of an open hand, easing out of and back into idle.
  await make('wave', 'idle', 20, (t) => {
    const w = bump(t, 0, 1, 0.24)
    if (!w) return
    const wrist = S.R[2],
      from = p[wrist].clone(),
      sweep = Math.sin(t * TAU * 3)
    const goal = V(-0.385 + 0.1 * sweep, (fem ? 1.57 : 1.65) + 0.025 * Math.cos(t * TAU * 3), 0.24)
    const point = from.lerp(goal, w)
    hand('R', -point.x, point.y, point.z, V(-0.74, -1, 0))
    const finger = p[at('R_Finger2')].clone().sub(p[wrist]).normalize()
    const to = V(0.48 * sweep, 1, 0.12).normalize()
    turn(wrist, Q().slerp(Q().setFromUnitVectors(finger, to), w))
    bend('Head', X, 0.095 * w * Math.sin(t * TAU * 2))
  })
  // talking to somebody: one hand explains, then the other, the head nods
  const rest = V(),
    gest = (dy, dz) => (t) => {
      for (const [s, a, b, f] of [
        ['R', 0.04, 0.5, 5],
        ['L', 0.38, 0.8, 4]
      ]) {
        const e = bump(t, a, b, 0.1),
          h = S[s][2]
        if (e > 0) {
          rest.copy(p[h])
          const x = 0.2 + 0.05 * Math.sin(t * TAU * f),
            y = (fem ? 1.08 : 1.12) + dy + 0.055 * Math.sin(t * TAU * (f + 2)),
            z = 0.27 + dz + 0.045 * Math.cos(t * TAU * f)
          hand(s, rest.x * sg[s] * (1 - e) + x * e, rest.y * (1 - e) + y * e, rest.z * (1 - e) + z * e)
          bend(s + '_Forearm', Z, 0)
          bend(s + '_Hand', Y, -sg[s] * 0.35 * e)
        }
      }
      bend('Head', X, 0.07 * Math.sin(t * TAU * 3) * bump(t, 0.1, 0.9))
      bend('Head', Y, 0.12 * Math.sin(t * TAU))
      bend('Spine1', Y, 0.05 * Math.sin(t * TAU * 2))
    }
  await make('chat', 'idle2', 9, gest(0, 0))
  await make('table', 'sit', 7, gest(-0.21, 0.09)) // the same at a table
  await make(
    'pram',
    'walk2',
    30,
    () => {
      bend('Spine', X, 0.07)
      for (const s of 'LR') {
        hand(s, 0.17, 1.03, 0.3 - 0.07)
        grip(s)
      }
    },
    { set: { fps: K.walk2.fps, dur: K.walk2.dur, frames: K.walk2.frames }, at: (i) => i % K.walk2.frames }
  )
  await make(
    'look',
    'walk2',
    30,
    () => {
      bend('Neck', X, 0.2)
      bend('Head', X, 0.3)
    },
    { set: { fps: K.walk2.fps, dur: K.walk2.dur, frames: K.walk2.frames }, at: (i) => i % K.walk2.frames }
  ) // walking with the eyes on the telephone
  await make('call', 'talk', 5, null, { at: (i) => (fem ? 60 : 26) + (i < 12 ? i : 23 - i) }) // the hand at the ear is a telephone call
  // hands in the pockets, arms crossed, a hand on the hip: the weight on one leg, a slow sway and breath
  const lean = (t, k) => {
      lf.copy(p[S.L[5]])
      rf.copy(p[S.R[5]])
      const w = k * (0.8 + 0.2 * Math.sin(t * TAU))
      move(0.045 * w, -0.013, 0)
      bend('Pelvis', Z, 0.05 * w)
      bend('Spine', Z, -0.075 * w)
      bend('Neck', Z, 0.025 * w)
      bend('Spine1', Y, 0.04 * Math.sin(t * TAU + 1))
      foot('L', lf)
      foot('R', rf)
    },
    up = fem ? -0.03 : 0
  await make('pocket', 'idle', 5, (t) => {
    lean(t, 1)
    for (const s of 'LR') hand(s, fem ? 0.175 : 0.198, 0.94 + up, 0.03, V(sg[s] * 0.7, -0.1, -0.8))
  })
  await make('fold', 'idle', 5, (t) => {
    lean(t, -1)
    const b = 0.004 * Math.sin(t * TAU * 2)
    hand('R', 0, 1.165 + up + b, fem ? 0.165 : 0.185, V(-0.7, -1, -0.25))
    hand('L', 0.015, 1.105 + up + b, fem ? 0.205 : 0.225, V(0.7, -1, -0.25))
    for (const s of 'LR') {
      bend(s + '_Hand', Y, sg[s] * -0.35)
      bend(s + '_Hand', Z, sg[s] * 0.25)
    }
  })
  await make('hip', 'idle', 5, (t) => {
    lean(t, 1)
    hand('R', fem ? 0.165 : 0.19, 1.01 + up, 0.06, V(-1, 0, -0.45))
  })
  const HIP = at('Pelvis'),
    LH = V(),
    hold = (x, y, z) => {
      for (const s of 'LR') {
        hand(s, x, y, z)
        grip(s)
      }
    }
  // the grips of the three bicycles and of the scooter (measured in the models): x, y, z; the wrist lies a palm behind the bar
  const bar = (x, y, z) => hold(x, y + 0.045, z - 0.08)
  for (const [nm, gx, gy, gz] of [
    ['bike', 0.25, 0.985, 0.215],
    ['bike1', 0.285, 1.13, 0.225],
    ['bike2', 0.19, 0.975, 0.18]
  ])
    await make(
      nm,
      'idle',
      24,
      (t) => {
        const h = p[HIP]
        move(-h.x, 0.985 - h.y, -0.2 - h.z)
        bend('Spine', X, 0.18)
        bend('Spine1', X, 0.08)
        bend('Neck', X, -0.09)
        bend('Head', X, -0.12)
        for (const [s, a] of [
          ['L', 0],
          ['R', Math.PI]
        ]) {
          const u = t * TAU + a
          foot(
            s,
            LH.set(sg[s] * 0.1, 0.41 + 0.165 * Math.cos(u), 0.0 + 0.165 * Math.sin(u)).clone(),
            V(sg[s] * 0.05, 0.25, 1)
          )
          bend(s + '_Foot', X, 0.18 + 0.14 * Math.sin(u))
        }
        bar(gx, gy, gz)
      },
      { at: () => 0, set: { speed: 4.6, dur: 1, fps: 24 } }
    )
  await make(
    'scoot',
    'idle',
    2,
    (t) => {
      move(0, 0.135 + 0.006 * Math.sin(t * TAU), -0.06)
      foot('L', V(0.035, 0.235, 0.12))
      foot('R', V(-0.045, 0.235, -0.24))
      bend('R_Foot', Y, -0.35)
      bend('Spine', X, 0.06)
      bar(0.185, 1.165, 0.21)
    },
    { at: (i) => i }
  )
  await make(
    'scoot1',
    'idle',
    2,
    (t) => {
      move(0, 0.135 + 0.006 * Math.sin(t * TAU), -0.33)
      foot('L', V(0.035, 0.235, 0.12))
      foot('R', V(-0.045, 0.235, -0.24))
      bend('Spine', X, -0.06)
      bar(0.185, 1.165, 0.21)
    },
    { at: (i) => i }
  ) // the same as he sees it himself: the chest stays out of the picture
  // everybody who types looks down at it
  const c = K.text
  for (let i = 0; i < c.frames; i++) {
    for (const [n, a] of [
      ['Neck', 0.16],
      ['Head', 0.26]
    ]) {
      read(c.row + i)
      bend(n, X, a)
      for (const b of kids[at(n)]) {
        const e = m.compose(p[b], q[b], one).multiply(inv[b]).elements,
          s = (c.row + i) * wd + b * 12
        for (let u = 0; u < 3; u++) for (let k = 0; k < 4; k++) H[s + u * 4 + k] = to(e[u + k * 4])
      }
    }
    if (!(i & 15)) await step()
  }
}
