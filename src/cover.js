import * as THREE from 'three'
import { U } from './shared.js'
// What lies under a bridge or in a passage through a house stays dry and free of snow. A small map of 128 x 128 places, two metres apart, goes along with the eye:
// g = 1 under a roof, r = its height. The ground, the kerbs and the rails ask it (shared.js, `cover`), the drops and flakes too. One row is looked up in a picture,
// and only while there is rain, snow or a wet street. The map wraps round: a place keeps its pixel while one moves.
const N = 128,
  S = 2, // as in coverGLSL (shared.js)
  half = THREE.DataUtils.toHalfFloat
export const COVER = {
  row: 0,
  on: false,
  x: 1e9,
  z: 1e9,
  // height of the roof over a place, 0: open sky
  at(W, x, z) {
    const h = W.height(x, z),
      t = W.ground(x, z)
    if (t > h + 2.2) return t
    const p = W.door && W.house(x, z, h + 2.2)
    return p && W.door(x, z) ? p[0] : 0
  },
  fill(W, n) {
    const d = this.d,
      a = Math.floor(this.x / S) - N / 2,
      b = Math.floor(this.z / S) - N / 2
    for (; n > 0; n--) {
      const j = b + this.row,
        o = (j & (N - 1)) * N
      for (let i = a; i < a + N; i++) {
        const y = this.at(W, (i + 0.5) * S, (j + 0.5) * S),
          k = (o + (i & (N - 1))) * 2,
          v = half(y)
        if (d[k] !== v) {
          d[k] = v
          d[k + 1] = y ? half(1) : 0
          this.new = true
        }
      }
      this.row = (this.row + 1) % N
      if (this.new && (this.row & 15) === 0) {
        this.new = false
        U.tCv.value.needsUpdate = true
      }
    }
  },
  update(W, p) {
    this.on = U.uSnow.value > 0.02 || U.uWet.value > 0.02 || U.uRain.value > 0.02
    U.uCv.value.set(p.x, p.z, this.on ? 1 : 0)
    if (!this.on) {
      this.x = 1e9
      return
    }
    const far = Math.abs(p.x - this.x) + Math.abs(p.z - this.z) > 90
    this.x = p.x
    this.z = p.z
    this.fill(W, far ? N : 1)
  }
}
{
  const t = new THREE.DataTexture((COVER.d = new Uint16Array(N * N * 2)), N, N, THREE.RGFormat, THREE.HalfFloatType)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  U.tCv = { value: t }
  U.uCv = { value: new THREE.Vector3() }
}
