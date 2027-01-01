import { Quaternion, Matrix4, Vector3 } from 'three'
import { B, pose } from '../../hockeyman.js'

// The goalkeeper of the match stands and looks as always; arms, legs and stick go where the duel has them, so what one sees is what
// stops the puck. Sizes are those of the body in hockeyman.js, x is his left and the right of the shooter.
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z),
  m4 = new Matrix4(),
  T = V(),
  POLE = V(),
  q = new Quaternion(),
  YAW = V(0, 1, 0),
  mix = (a, b, t) => a + (b - a) * t
export function keeper(R, row, m, puck, dt, y0) {
  const k = m.duel,
    d = k.drop
  pose(R, row, m, puck, dt, y0)
  const P = R.p,
    Q = R.q
  // ---- legs: standing with the feet apart, or down with the pads flat on the ice and one foot as far out as he gets
  ;[
    [-1, k.legs[0], B.RT, B.RC, B.RX],
    [1, k.legs[1], B.LT, B.LC, B.LX]
  ].forEach(([s, out, a, b, c]) => {
    const x = s * mix(out - 0.1, out, d)
    q.setFromAxisAngle(YAW, s * (0.18 + d * 0.9))
    Q[c].copy(q)
    T.set(x, R.J[c].y + d * 0.06, mix(0, -0.1, d))
    POLE.set(s * mix(0.05, -0.2, d), -0.75 * d, 1)
    R.ik(a, b, c, T, POLE)
  })
  // ---- the blocker and the stick in the same hand: the blade stays on the ice while it can
  const top = V(Math.min(k.block[0], -0.12), k.block[1] + 0.06, 0.34),
    up = Math.min(0.93, Math.max(0.35, top.y / 0.78)),
    flat = Math.sqrt(1 - up * up),
    U = V(-0.82 * flat, up, -0.57 * flat),
    heel = top.clone().addScaledVector(U, -0.78),
    fwd = V(0, 0, 1).addScaledVector(U, -U.z).normalize()
  Q[B.ST].setFromRotationMatrix(m4.makeBasis(V().crossVectors(U, fwd), U, fwd))
  P[B.ST].copy(heel).setY(Math.max(0.004, heel.y))
  R.ik(B.RU, B.RF, B.RH, R.hold('R', top, U, V(0.5, 0, -1)), POLE.set(-0.8, -0.6, -0.5))
  // ---- the catching glove, open towards the puck
  const open = Q[B.LH].clone()
  R.ik(B.LU, B.LF, B.LH, T.set(k.glove[0], k.glove[1], 0.34), POLE.set(0.8, -0.7, -0.4))
  Q[B.LH].copy(open)
  R.write(row, m.x, y0, m.z, m.h, m.sk ? 0.985 + (m.sk - 1) * 0.35 : 1)
}
