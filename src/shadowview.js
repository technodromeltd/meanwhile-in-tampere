import * as THREE from 'three'
// Only what throws its shadow into the picture is drawn into the shadow map: a house behind the eye counts only if its shadow reaches forward into the view.
// Tested is the ball around a thing together with the way its shadow takes down to the lowest ground of the town (the southern lake).
const fr = new THREE.Frustum(),
  pm = new THREE.Matrix4(),
  dd = new THREE.Vector3(0, 1, 0),
  LOW = 72,
  P = fr.planes,
  own = THREE.Frustum.prototype.intersectsSphere
let on = false
export const viewOf = (cam, light) => {
  fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
  dd.copy(light.position).sub(light.target.position).normalize()
  on = dd.y > 0.02 && !light.all /* for tests: everything */
}
export const falls = (x, y, z, r) => {
  if (!on) return true
  const L = Math.max(0, y + r - LOW) / dd.y
  for (let i = 0; i < 4; i++) {
    const { normal: n, constant: c } = P[i],
      a = n.x * x + n.y * y + n.z * z + c
    if (a < -r && a - L * (n.x * dd.x + n.y * dd.y + n.z * dd.z) < -r) return false
  }
  return true
}
export function seenShadows(light, cam) {
  const s = light.shadow,
    f = s.getFrustum()
  f.intersectsSphere = function (b) {
    return own.call(this, b) && falls(b.center.x, b.center.y, b.center.z, b.radius)
  }
  s.getFrustum = () => {
    viewOf(cam, light)
    return f
  }
}
