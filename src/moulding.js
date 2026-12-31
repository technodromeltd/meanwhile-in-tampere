import * as THREE from 'three'

// Extrude a six-sided section along X. Cut back only the two exposed arrises.
// The back stays square against the wall, and the length and top stay exact.
// UV measures distance out from the wall and height across the section.
export function moulding(width, height, depth, cut, inset = cut) {
  const x = width / 2,
    y = height / 2,
    z = depth / 2
  const section = [
    [-y, -z],
    [-y, z - inset],
    [-y + cut, z],
    [y - cut, z],
    [y, z - inset],
    [y, -z]
  ]
  const positions = [],
    uv = []
  function vertex(side, index) {
    const [v, w] = section[index]
    positions.push(side * x, v, w)
    uv.push(w / depth + 0.5, v / height + 0.5)
  }
  for (let i = 0; i < section.length; i++) {
    const j = (i + 1) % section.length
    vertex(-1, i)
    vertex(1, i)
    vertex(1, j)
    vertex(-1, i)
    vertex(1, j)
    vertex(-1, j)
    if (i > 0 && j > 0) {
      vertex(-1, 0)
      vertex(-1, i)
      vertex(-1, j)
      vertex(1, 0)
      vertex(1, j)
      vertex(1, i)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

// Same attributes as boxg so these still merge into each existing prop.
export function nosing(w, h, d, x, y, z, colour, cut) {
  const g = moulding(w, h, d, cut).translate(x, y, z)
  const n = g.attributes.position.count,
    c = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.set(colour, i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n), 1))
  return g
}
