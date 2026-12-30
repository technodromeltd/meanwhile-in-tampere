import * as THREE from 'three'
// The ball round a mesh is worked out when it is asked for the first time, in the middle of a picture: 20 ms for a street of houses, because three.js reads one number
// after the other through three functions. The same sum straight from the list of numbers takes one.
const MEM = new WeakMap(),
  ver = (p) => (p.isInterleavedBufferAttribute ? p.data.version : p.version)
const own = THREE.BufferGeometry.prototype.computeBoundingSphere,
  MAX = new Map([
    [Int8Array, 127],
    [Uint8Array, 255],
    [Uint8ClampedArray, 255],
    [Int16Array, 32767],
    [Uint16Array, 65535]
  ])
THREE.BufferGeometry.prototype.computeBoundingSphere = function () {
  const p = this.attributes.position,
    m = this.morphAttributes.position
  if (!p || p.isGLBufferAttribute || p.isFloat16BufferAttribute || (m && m.length) || p.itemSize < 3)
    return own.call(this)
  const old = MEM.get(p)
  if (old && old[0] === ver(p) && old[1] === p.count) {
    ;(this.boundingSphere ||= new THREE.Sphere()).copy(old[2])
    return
  } // the pieces of the far land share one list
  const I = p.isInterleavedBufferAttribute,
    A = I ? p.data.array : p.array,
    st = I ? p.data.stride : p.itemSize,
    o = I ? p.offset : 0,
    n = p.count,
    e = o + n * st,
    k = p.normalized ? MAX.get(A.constructor) : 1
  if (!A || !n || !k) return own.call(this)
  let x0 = Infinity,
    y0 = x0,
    z0 = x0,
    x1 = -x0,
    y1 = x1,
    z1 = x1
  for (let i = o; i < e; i += st) {
    const x = A[i],
      y = A[i + 1],
      z = A[i + 2]
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
    if (z < z0) z0 = z
    if (z > z1) z1 = z
  }
  const X = (x0 + x1) / 2,
    Y = (y0 + y1) / 2,
    Z = (z0 + z1) / 2
  let r = 0
  for (let i = o; i < e; i += st) {
    const x = A[i] - X,
      y = A[i + 1] - Y,
      z = A[i + 2] - Z,
      d = x * x + y * y + z * z
    if (d > r) r = d
  }
  if (!(r >= 0) || r === Infinity || Number.isNaN(X + Y + Z)) return own.call(this)
  ;(this.boundingSphere ||= new THREE.Sphere()).center.set(X / k, Y / k, Z / k)
  this.boundingSphere.radius = Math.sqrt(r) / k
  if (n > 50000) MEM.set(p, [ver(p), n, this.boundingSphere.clone()])
}
