import * as THREE from 'three'

// One cell per measured terrain sample. A hollow can hold a film until the
// lowest way out over its eight neighbours. Open slopes drain even if the
// scanned asphalt happens to have a dark patch there. No underground pipes
// or measured drain positions are implied by this estimate.
const N = 24,
  S = 4,
  P = N + 2
const sat = (x) => Math.max(0, Math.min(1, x))
function retention(H, k) {
  const y = H[k]
  const a = H[k - 1],
    b = H[k + 1],
    c = H[k - P],
    d = H[k + P]
  const diag = Math.min(H[k - P - 1], H[k - P + 1], H[k + P - 1], H[k + P + 1])
  const escape = Math.min(Math.min(a, b, c, d) - y, (diag - y) * Math.SQRT1_2)
  // Metres of fall over four metres. A shallow channel fed from its sides
  // still holds some water, but a steep downhill exit takes precedence.
  const sides = Math.max(Math.min(a, b), Math.min(c, d)) - y
  const trapped = sat(escape / 0.075)
  const trough = sat(sides / 0.085)
  const downhill = sat((-escape - 0.014) / 0.19)
  return (0.16 * trapped + 0.1 * trough) * (1 - downhill) - 0.32 * downhill
}

// A 96 m window on exact terrain samples, refreshed as tiles stream in.
// High already uses 16 texture units. Each vertex reads a short uniform table
// instead. The integer part carries the height in sixteenths of a metre (to
// reject bridges), the fraction carries the signed puddle adjustment + 0.5.
export class Drainage {
  constructor(U) {
    this.origin = new THREE.Vector3()
    this.h = new Float32Array(P * P)
    this.data = new Float32Array(N * N)
    this.outlets = new Float32Array(N * N)
    U.uPonds = { value: this.data }
    U.uPond = { value: this.origin }
  }
  update(W, p, time, wet) {
    const o = this.origin
    if (wet < 0.01) {
      o.z = 0
      return
    }
    const x = Math.floor(p.x / S) * S,
      z = Math.floor(p.z / S) * S
    if (o.z && Math.max(Math.abs(o.x - x), Math.abs(o.y - z)) < 8 && time >= this.last && time - this.last < 1) return
    this.last = time
    o.set(x, z, 1)
    const { h, data, outlets } = this
    for (let j = 0, k = 0; j < P; j++)
      for (let i = 0; i < P; i++) h[k++] = W.height(x + (i - N / 2 - 1) * S, z + (j - N / 2 - 1) * S)
    // Use the grates actually placed by the kerb generator. Two nearby
    // grates share a catchment. A lower hollow cannot drain uphill.
    outlets.fill(0)
    if (W.marks)
      for (const rows of W.marks.extra.values()) {
        for (let r = 0; r < rows.length; r += 10) {
          if (rows[r + 3] !== 8) continue
          const u = (rows[r] - x) / S + N / 2,
            v = (rows[r + 1] - z) / S + N / 2
          if (u < -1 || u > N || v < -1 || v > N) continue
          const level = W.height(rows[r], rows[r + 1])
          for (let j = Math.max(0, Math.floor(v)); j <= Math.min(N - 1, Math.ceil(v)); j++)
            for (let i = Math.max(0, Math.floor(u)); i <= Math.min(N - 1, Math.ceil(u)); i++) {
              const proximity = sat(1 - (i - u) ** 2 - (j - v) ** 2)
              const below = sat((h[(j + 1) * P + i + 1] - level + 0.045) / 0.045)
              const k = j * N + i
              outlets[k] = Math.max(outlets[k], proximity * below)
            }
        }
      }
    for (let j = 0, k = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const n = (j + 1) * P + i + 1
        const bias = Math.max(-0.32, retention(h, n) - 0.27 * outlets[k])
        data[k++] = Math.round(h[n] * 16) + 0.5 + bias
      }
  }
  // Match the exact NE-SW terrain diagonal at the wheel, including when
  // driving across a grid line or over the origin.
  at(x, z, y) {
    const o = this.origin,
      u = (x - o.x) / S + N / 2,
      v = (z - o.y) / S + N / 2
    if (!o.z || u < 1 || v < 1 || u >= N - 1 || v >= N - 1) return 0
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j,
      k = i + j * N,
      d = this.data
    const r = a + b <= 1 ? d[k] : d[k + N + 1],
      m = d[k + 1],
      n = d[k + N]
    const f = a + b <= 1 ? a : 1 - b,
      g = a + b <= 1 ? b : 1 - a
    const h = (1 - f - g) * Math.floor(r) + f * Math.floor(m) + g * Math.floor(n)
    if (Math.abs(y - h / 16) > 0.4) return 0
    return ((1 - f - g) * r + f * m + g * n - h - 0.5) * sat((44 - Math.max(Math.abs(x - o.x), Math.abs(z - o.y))) / 16)
  }
}
export const pondUniforms = `uniform vec3 uPond; uniform vec4 uPonds[144]; varying float vRetention;`
export const pondVertex = `
 vRetention=0.;
 if(uPond.z>.5){
   vec2 offset=vW.xz-uPond.xy;
   float fade=clamp((44.-max(abs(offset.x),abs(offset.y)))/16.,0.,1.);
   if(fade>0.){
     ivec2 ij=ivec2(floor(offset*.25+.5))+ivec2(12);
     int idx=ij.x+ij.y*24;
     float sample_=uPonds[idx/4][idx%4];
     if(abs(vW.y-floor(sample_)/16.)<.4) vRetention=(fract(sample_)-.5)*fade;
   }
 }
`
