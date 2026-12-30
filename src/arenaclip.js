// Cheering with both arms up: a movement for people3d.js that is only needed in the arena. It lies in the lines of a bicycle clip while one is inside and gives them back on leaving.
import * as THREE from 'three'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion()
export const T3 = import.meta.env.DEV ? THREE : null // for the script that takes the pictures of the people
let keep = null
export function cheerClip(F, r, on) {
  if (!F.on || !F.half || !F.N3?.m || !!keep === on) return
  const t = F.uni.uAnim.value,
    wd = F.an.width * 4,
    H = t.image.data
  F.half = H
  if (on) {
    keep = {}
    for (const g of ['f', 'm']) {
      const K = F.clip[g],
        c = K.bike1
      keep[g] = [c.row, c.frames, H.slice(c.row * wd, (c.row + c.frames) * wd)]
      make(F, g, c.row, c.frames)
      K.cheer = { row: c.row, frames: c.frames, fps: 20, dur: c.frames / 20, speed: 0 }
    }
  } else {
    for (const g of ['f', 'm']) {
      H.set(keep[g][2], keep[g][0] * wd)
      delete F.clip[g].cheer
    }
  }
  const gl = r.getContext(),
    S = r.state,
    id = r.properties.get(t).__webglTexture
  if (id) {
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
    for (const g of ['f', 'm'])
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        keep[g][0],
        F.an.width,
        keep[g][1],
        gl.RGBA,
        gl.HALF_FLOAT,
        H.subarray(keep[g][0] * wd, (keep[g][0] + keep[g][1]) * wd)
      )
  } else t.needsUpdate = true
  if (!on) keep = null
}
function make(F, sex, row, n) {
  const g = { N: F.N3[sex] },
    B = F.an.bones,
    nb = B.length,
    wd = F.an.width * 4,
    H = F.half,
    c = F.clip[sex].idle,
    un = THREE.DataUtils.fromHalfFloat,
    to = THREE.DataUtils.toHalfFloat,
    one = V(1, 1, 1),
    idx = B.map((k) => g.N.findIndex((q) => q.name === k)),
    par = Array(nb).fill(-1)
  g.N.forEach((k, i) =>
    (k.children || []).forEach((q) => {
      const a = idx.indexOf(q),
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
    },
    at = (k) => B.indexOf('Bip01_' + k)
  for (let f = 0; f < n; f++) {
    const p = [],
      q = []
    for (let b = 0; b < nb; b++) {
      const e = (i, k) => un(H[(c.row + f) * wd + b * 12 + i * 4 + k])
      new THREE.Matrix4()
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
        .decompose((p[b] = V()), (q[b] = Q()), V())
    }
    const w = (f / n) * Math.PI * 2,
      turn = (a, r) => {
        const o = p[a].clone()
        for (let b = 0; b < nb; b++)
          if (under(b, a)) {
            p[b].sub(o).applyQuaternion(r).add(o)
            q[b].premultiply(r)
          }
      }
    const hop = Math.abs(Math.sin(w)) * 0.07
    for (let b = 0; b < nb; b++) p[b].y += hop
    turn(at('Head'), Q().setFromAxisAngle(V(1, 0, 0), -0.12))
    for (const [s, sg] of [
      ['L', 1],
      ['R', -1]
    ]) {
      const a = at(s + '_UpperArm'),
        e = at(s + '_Forearm'),
        h = at(s + '_Hand'),
        S = p[a].clone(),
        l1 = p[e].distanceTo(S),
        l2 = p[h].distanceTo(p[e]),
        T = V(sg * (0.27 + 0.05 * Math.sin(w + sg)), S.y + 0.44 + 0.05 * Math.sin(w * 2 + sg * 0.6), 0.1),
        d = T.clone().sub(S),
        L = Math.min(d.length(), l1 + l2 - 0.01)
      d.normalize()
      const x = (L * L + l1 * l1 - l2 * l2) / (2 * L),
        y = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
        k = V(sg, -0.1, 0.2)
      k.addScaledVector(d, -k.dot(d)).normalize()
      const E = S.clone().addScaledVector(d, x).addScaledVector(k, y),
        W = S.clone().addScaledVector(d, L)
      turn(a, Q().setFromUnitVectors(p[e].clone().sub(S).normalize(), E.sub(S).normalize()))
      turn(e, Q().setFromUnitVectors(p[h].clone().sub(p[e]).normalize(), W.sub(p[e]).normalize()))
    }
    for (let b = 0; b < nb; b++) {
      const m = new THREE.Matrix4().compose(p[b], q[b], one).multiply(inv[b]).elements,
        o = (row + f) * wd + b * 12
      for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) H[o + i * 4 + k] = to(m[i + k * 4])
    }
  }
}
