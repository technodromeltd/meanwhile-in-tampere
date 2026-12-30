import * as THREE from 'three'
import { sailingHull } from './lakekit.js'

// Each row runs from the fixed luff to the free edge. A single changing
// sheet angle drives both the boom and the foot of the mainsail.
function panel(root, material, jib) {
  const cols = 12,
    rows = 24,
    points = [],
    colors = [],
    indices = []
  const g = new THREE.BufferGeometry()
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const n = points.length / 3
      points.push(0, 0, 0)
      const band = j === 4 || j === 6 || (!jib && j === 18)
      const c =
        i === cols || band
          ? [0.025, 0.145, 0.29]
          : j === 5
            ? [0.91, 0.28, 0.055]
            : j % 3 === 0
              ? [0.71, 0.72, 0.68]
              : [0.99, 0.98, 0.9]
      colors.push(...c)
      if (i && j) indices.push(n - cols - 2, n - cols - 1, n - 1, n - 1, n - cols - 1, n)
    }
  g.setIndex(indices)
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const p = new THREE.Float32BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position', p)
  const cloth = new THREE.Mesh(g, material)
  cloth.frustumCulled = false
  cloth.castShadow = true
  root.add(cloth)
  return (b, t) => {
    const { L, W, sheet = 0, fill = 0 } = b
    const mast = L * 0.1,
      angle = jib ? 0.38 * sheet : sheet
    const ca = Math.cos(angle),
      sa = Math.sin(angle),
      head = mast + L * (jib ? 1.05 : 1.19)
    const depth = (Math.tanh(sheet * 6) * (0.06 + 0.35 * fill) * W) / 3
    for (let j = 0, n = 0; j <= rows; j++) {
      const v = j / rows,
        base = jib ? mast + 0.49 : mast + 1.03
      const y = base + v * (head - base),
        z = jib ? L * (0.47 - 0.34 * v) : mast - 0.06
      const chord = (1 - v) * L * (jib ? 0.42 : 0.36)
      for (let i = 0; i <= cols; i++, n++) {
        const u = i / cols
        const belly = depth * Math.sin(Math.PI * u) * Math.sin(2.4 * v + 0.24)
        const flutter = (1 - Math.min(1, fill)) * 0.065 * u * Math.sin(15 * t - 8 * u + 18 * v)
        const camber = (belly + flutter) * (1 - v)
        p.setXYZ(
          n,
          u * chord * sa + camber * ca,
          y + (jib ? 0.16 : -0.02) * u * (1 - v),
          z - u * chord * ca + camber * sa
        )
      }
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
}

export function rigSailboat(root, ref, b) {
  const g = sailingHull(b.L, b.W),
    pool = ref.P.pools[ref.k]
  const hull = new THREE.InstancedMesh(g, pool.lv[0].ms[0].material, 1)
  hull.setColorAt(0, new THREE.Color().fromArray(pool.C, ref.i * 3))
  hull.castShadow = hull.receiveShadow = true
  const length = b.L * 0.36
  const boom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, length, 8).rotateX(Math.PI / 2).translate(0, 0, -length / 2),
    new THREE.MeshStandardMaterial({ color: 0xbfc6c9, metalness: 0.35 })
  )
  boom.position.set(0, b.L * 0.1 + 0.95, b.L * 0.1)
  root.add(hull, boom)
  const fabric = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.82 })
  const main = panel(root, fabric, false),
    jib = panel(root, fabric, true)
  return {
    draw(b, t) {
      boom.rotation.y = -(b.sheet || 0)
      main(b, t)
      jib(b, t)
    },
    dispose() {
      hull.dispose()
      for (const o of root.children) o.geometry.dispose()
      boom.material.dispose()
      fabric.dispose()
    }
  }
}
