import * as THREE from 'three'
// Two more poses for people3d.js, made from its calm standing loop: the right hand on a pole ('hold') and in a strap ('strap').
// The arm is bent with two joints, the fingers close; all else breathes on as before. The rows go to the end of the animation picture.
const GRIP = { hold: [-0.17, 1.24, 0.34], strap: [-0.17, 1.575, 0.27], wheel: [-0.165, 0.86, 0.46] } // hand in the space of a figure that looks along +z, its right is -x
const N = 16
export const GRIPS = N * 6 // lines of the animation picture, behind all others
export async function gripClips(F, r, jobs) {
  // F = the people, once they are loaded
  const t = F.uni.uAnim.value,
    w = F.an.width,
    h = t.image.height - GRIPS
  F.half = t.image.data
  let row = h
  for (const sex of ['f', 'm'])
    if (F.N3[sex])
      for (const c of ['hold', 'strap', 'wheel']) {
        await jobs.add(() => clip(F, { N: F.N3[sex] }, sex, c, row))
        if (c === 'wheel') await jobs.add(() => clip(F, { N: F.N3[sex] }, sex, c, row, 'L'))
        row += N
      }
  F.an.rows = h + GRIPS
  const gl = r.getContext(),
    S = r.state,
    id = r.properties.get(t).__webglTexture
  for (let y = h; y < row; y += N)
    await jobs.add(
      () => {
        S.activeTexture(gl.TEXTURE0)
        S.bindTexture(gl.TEXTURE_2D, id)
        for (const [k, v] of [
          [gl.UNPACK_FLIP_Y_WEBGL, false],
          [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false],
          [gl.UNPACK_ALIGNMENT, 4],
          [gl.UNPACK_ROW_LENGTH, 0],
          [gl.UNPACK_IMAGE_HEIGHT, 0],
          [gl.UNPACK_SKIP_ROWS, 0],
          [gl.UNPACK_SKIP_PIXELS, 0],
          [gl.UNPACK_SKIP_IMAGES, 0]
        ])
          S.pixelStorei(k, v)
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          y,
          w,
          N,
          gl.RGBA,
          gl.HALF_FLOAT,
          F.half.subarray(y * w * 4, (y + N) * w * 4)
        )
      },
      N * w * 8
    )
}
function clip(F, g, sex, name, row, side = 'R') {
  // wheel: sitting, first the right hand, then the left one on top of it
  const sg = side === 'R' ? 1 : -1
  const K = F.clip[sex],
    B = F.an.bones,
    nb = B.length,
    c = name !== 'wheel' ? K.idle2 : side === 'R' ? K.sit : K.wheel,
    wd = F.an.width * 4,
    H = F.half,
    un = THREE.DataUtils.fromHalfFloat,
    to = THREE.DataUtils.toHalfFloat,
    idx = B.map((n) => g.N.findIndex((q) => q.name === n)),
    one = new THREE.Vector3(1, 1, 1),
    V = (...a) => new THREE.Vector3(...a),
    Q = () => new THREE.Quaternion(),
    at = (n) => B.indexOf(`Bip01_${side}_` + n)
  const par = Array(nb).fill(-1)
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
      g.N[i].w.decompose(p, q, V())
      return new THREE.Matrix4().compose(p, q, one)
    }),
    inv = bind.map((m) => m.clone().invert()),
    under = (b, a) => {
      while (b >= 0 && b !== a) b = par[b]
      return b === a
    }
  const U = at('UpperArm'),
    E = at('Forearm'),
    W = at('Hand'),
    arm = B.map((_, b) => under(b, U)),
    fing = B.map((n, b) => (n.includes(side + '_Finger') && !/Finger0/.test(n) ? b : -1)).filter((b) => b >= 0),
    thumb = B.map((n, b) => (n.includes(side + '_Finger0') ? b : -1)).filter((b) => b >= 0)
  const T0 = V(...GRIP[name])
  T0.x *= sg
  for (let f = 0; f < N; f++) {
    const p = [],
      q = [],
      src = Math.floor((f * c.frames) / N)
    for (let b = 0; b < nb; b++) {
      const e = (r, k) => un(H[(c.row + src) * wd + b * 12 + r * 4 + k]),
        m = new THREE.Matrix4()
          .set(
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
      m.decompose((p[b] = V()), (q[b] = Q()), V())
    }
    const turn = (a, r, o) => {
        for (let b = 0; b < nb; b++)
          if (under(b, a)) {
            p[b].sub(o).applyQuaternion(r).add(o)
            q[b].premultiply(r)
          }
      },
      S = p[U].clone(),
      l1 = p[E].distanceTo(S),
      l2 = p[W].distanceTo(p[E]),
      T = T0.clone(),
      dir = T.clone().sub(S)
    T.addScaledVector(dir.clone().normalize(), -0.075)
    dir.copy(T).sub(S) // the wrist stops short of the pole
    const d = Math.min(dir.length(), l1 + l2 - 0.012)
    dir.normalize()
    const x = (d * d + l1 * l1 - l2 * l2) / (2 * d),
      h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
      pole = V(-0.55 * sg, -1, 0.05)
    pole.addScaledVector(dir, -pole.dot(dir)).normalize()
    const E1 = S.clone().addScaledVector(dir, x).addScaledVector(pole, h),
      W1 = S.clone().addScaledVector(dir, d)
    turn(U, Q().setFromUnitVectors(p[E].clone().sub(S).normalize(), E1.clone().sub(S).normalize()), S)
    turn(E, Q().setFromUnitVectors(p[W].clone().sub(p[E]).normalize(), W1.clone().sub(p[E]).normalize()), p[E].clone())
    const fd = p[at('Finger2')].clone().sub(p[W]).normalize(),
      side = p[at('Finger1')].clone().sub(p[at('Finger4')]).normalize(),
      ax = side.clone().addScaledVector(fd, -side.dot(fd)).normalize() // from the little finger to the first: the axis the fingers close around
    if (name === 'strap') {
      const want = V(1, 0, 0.1)
      want.addScaledVector(fd, -want.dot(fd)).normalize()
      const a = Math.atan2(V().crossVectors(ax, want).dot(fd), ax.dot(want))
      turn(W, Q().setFromAxisAngle(fd, THREE.MathUtils.clamp(a, -1.5, 1.5)), p[W].clone())
      ax.applyAxisAngle(fd, THREE.MathUtils.clamp(a, -1.5, 1.5))
    } else {
      const want = V(0, 1, 0)
      want.addScaledVector(fd, -want.dot(fd)).normalize()
      const a = Math.atan2(V().crossVectors(ax, want).dot(fd), ax.dot(want))
      turn(W, Q().setFromAxisAngle(fd, THREE.MathUtils.clamp(a, -1.5, 1.5)), p[W].clone())
      ax.applyAxisAngle(fd, THREE.MathUtils.clamp(a, -1.5, 1.5))
    }
    for (const b of fing)
      turn(b, Q().setFromAxisAngle(ax, sg * GRIP.curl * (/\d\d$/.test(B[b]) ? 0.95 : 0.6)), p[b].clone())
    for (const b of thumb.slice(0, 1)) turn(b, Q().setFromAxisAngle(ax, sg * GRIP.curl * -0.15), p[b].clone())
    for (let b = 0; b < nb; b++) {
      const m = new THREE.Matrix4().compose(p[b], q[b], one).multiply(inv[b]).elements,
        o = (row + f) * wd + b * 12
      if (!arm[b]) {
        const s = (c.row + src) * wd + b * 12
        for (let k = 0; k < 12; k++) H[o + k] = H[s + k]
        continue
      }
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) H[o + r * 4 + k] = to(m[r + k * 4])
    }
    if (!f)
      ((F.grip ||= {})[sex] ||= {})[name] = p[at('Finger21')]
        .clone()
        .add(p[at('Finger02')])
        .multiplyScalar(0.5)
        .toArray() // what the closed hand is around
  }
  K[name] = { row, frames: N, fps: N / c.dur, dur: c.dur }
}
GRIP.curl = 1 // sign: fingers close towards the palm
