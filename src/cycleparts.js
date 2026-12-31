import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// One vertex-coloured draw per rigid assembly. Only the player gets the
// moving controls. Parked motorcycles share the same shapes in one batch.
export function geometry(build) {
  const list = []
  build((g, hex) => {
    const c = new THREE.Color(hex),
      n = g.attributes.position.count,
      rgb = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(rgb, 3 * i)
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i))
    list.push(g)
  })
  return mergeGeometries(list)
}
export function parts(parent, material, build) {
  const mesh = new THREE.Mesh(geometry(build), material)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
export const ring = (radius, thick, n = 56) => new THREE.TorusGeometry(radius, thick, 8, n).rotateY(Math.PI / 2)
export const box = (x, y, z, bevel = 0) =>
  bevel ? new RoundedBoxGeometry(x, y, z, 1, bevel) : new THREE.BoxGeometry(x, y, z)
export const axle = (r, width) => new THREE.CylinderGeometry(r, r, width, 16).rotateZ(Math.PI / 2)
export const oval = (w, h, d) => new THREE.SphereGeometry(1, 20, 12).scale(w, h, d)
export function rod(r, a, b, tap = r) {
  const start = new THREE.Vector3(...a),
    end = new THREE.Vector3(...b)
  const dir = end.clone().sub(start)
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize())
  return new THREE.CylinderGeometry(tap, r, dir.length(), 12)
    .applyQuaternion(q)
    .translate(...start.lerp(end, 0.5).toArray())
}
export const tube = (r, ...points) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
    points.length * 4,
    r,
    8,
    false
  )
