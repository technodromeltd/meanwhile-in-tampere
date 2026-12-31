import * as T from 'three'
import { LENGTH, clamp } from './glide.js'
import { launch } from './landing.js'

// The fictional groomed path crosses from the central city to the streamed
// tiles of Näsijärvi. Both use a water level of 95.4 metres.
const V = T.Vector3,
  Y = 95.46,
  up = new V(0, 1, 0)
const curve = new T.CatmullRomCurve3(
  [
    launch,
    [-1050, -1081],
    [-1198, -1184],
    [-1348, -1281],
    [-1408, -1406],
    [-1328, -1556],
    [-1098, -1696],
    [-1058, -1806],
    [-1178, -1936],
    [-1348, -2006],
    [-1438, -2126]
  ].map(([x, z]) => new V(x, 0, z))
)
curve.arcLengthDivisions = 1800
// Normalise arc length once. Use a metre table for the camera, poles and skaters.
const scale = LENGTH / curve.getLength()
const start = curve.points[0]
const points = Array.from({ length: LENGTH + 1 }, (_, i) =>
  curve
    .getPointAt(i / LENGTH)
    .sub(start)
    .multiplyScalar(scale)
    .add(start)
    .setY(Y)
)
export function point(s, side = 0, lift = 0) {
  const i = clamp(Math.floor(s), 0, LENGTH - 1),
    a = points[i],
    b = points[i + 1]
  return new V()
    .lerpVectors(a, b, s - i)
    .addScaledVector(new V().subVectors(b, a).cross(up), side)
    .setY(Y + lift)
}
export function facing(s) {
  const d = point(s + 1).sub(point(s - 1))
  return Math.atan2(d.x, d.z)
}
export function add(parent, o, x = 0, y = 0, z = 0) {
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
export const surface = (color, opts = {}) => new T.MeshStandardMaterial({ color, roughness: 0.8, ...opts })
export function mesh(parent, geo, mat, ...pos) {
  const o = add(parent, new T.Mesh(geo, mat.isMaterial ? mat : surface(mat)), ...pos)
  o.receiveShadow = o.castShadow = true
  return o
}
export const box = (p, w, h, d, m, ...xyz) => mesh(p, new T.BoxGeometry(w, h, d), m, ...xyz)
export function rod(parent, a, b, r, m, top = r) {
  const center = a.clone().lerp(b, 0.5),
    d = b.clone().sub(a)
  const o = mesh(parent, new T.CylinderGeometry(top, r, d.length(), 9), m, ...center.toArray())
  o.quaternion.setFromUnitVectors(up, d.normalize())
  return o
}

export function sign(parent, line, sub, width, x, y, z, yaw = 0) {
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#11324a'
  g.fillRect(0, 0, 768, 256)
  g.strokeStyle = '#ffd096'
  g.lineWidth = 6
  g.strokeRect(10, 10, 748, 236)
  g.textAlign = 'center'
  g.fillStyle = '#fff9da'
  g.font = 'bold 92px sans-serif'
  g.fillText(line, 384, sub ? 123 : 161, 705)
  if (sub) {
    g.fillStyle = '#ffc24b'
    g.font = 'bold 58px sans-serif'
    g.fillText(sub, 384, 204, 700)
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const label = add(parent, new T.Group(), x, y, z)
  box(label, width + 0.05, width / 3 + 0.05, 0.075, '#714427')
  mesh(label, new T.PlaneGeometry(width, width / 3), new T.MeshBasicMaterial({ map }), 0, 0, 0.041)
  label.rotation.y = yaw
  return label
}

function lane(root) {
  // Blade scratches are drawn in trail space, so they curve around the bends.
  const c = document.createElement('canvas')
  c.width = 768
  c.height = 1536
  const g = c.getContext('2d')
  g.fillStyle = '#79a7bf'
  g.fillRect(0, 0, c.width, c.height)
  let seed = 9842
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let k = 0; k < 2300; k++) {
    const x = rnd() * 768,
      y = rnd() * 2000 - 400,
      l = 90 + rnd() * 680
    g.strokeStyle = k % 3 ? '#f2faff36' : '#38526c22'
    g.lineWidth = 0.4 + rnd() * 1.7
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + rnd() * 100 - 50, y + l / 2, x + rnd() * 175 - 87, y + l)
    g.stroke()
  }
  for (let i = 0; i < 6200; i++) {
    const x = rnd() > 0.5 ? 768 : 0,
      dist = rnd() ** 3 * 100
    g.fillStyle = '#e9f4ff44'
    g.fillRect(x ? x - dist : dist, rnd() * 1536, rnd() * 8, rnd() * 17)
  }
  const map = new T.CanvasTexture(c)
  map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const ice = surface('#daeaff', {
    map,
    roughness: 0.25,
    metalness: 0.16,
    transparent: true,
    opacity: 0.63,
    vertexColors: true,
    depthWrite: false
  })
  const bank = surface('#ebf0fb')
  for (let k = -1; k <= 1; k++) {
    const vert = [],
      uv = [],
      fade = [],
      faces = []
    const profile = !k
      ? [
          [-3.4, 0],
          [3.4, 0]
        ]
      : [
          [3.06, 0],
          [3.41, 0.2],
          [3.8, 0.14],
          [4.5, -0.14]
        ]
    const size = profile.length
    for (let s = -6; s <= LENGTH; s++) {
      for (const [j, [x, y]] of profile.entries()) {
        const taper = clamp((LENGTH - s - 3) / 12)
        const pos = point(
          s,
          k ? k * (x + rnd() * 0.21) : x,
          k && j ? (y + rnd() * 0.115) * taper - 0.08 * (1 - taper) : y
        )
        vert.push(...pos.toArray())
        uv.push(j, -s / 13.6)
        if (!k) fade.push(1, 1, 1, taper)
        const i = vert.length / 3 - 1
        if (j && s > -6) faces.push(i - size - 1, i - size, i, i - size - 1, i, i - 1)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vert, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    if (!k) geo.setAttribute('color', new T.Float32BufferAttribute(fade, 4))
    if (k < 0) for (let j = 0; j < faces.length; j += 3) [faces[j], faces[j + 1]] = [faces[j + 1], faces[j]]
    geo.setIndex(faces)
    geo.computeVertexNormals()
    const o = mesh(root, geo, k ? bank : ice)
    o.castShadow = !!k
    o.renderOrder = 4
  }
}

function posts(root) {
  const count = Math.floor(LENGTH / 20)
  const stick = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.044, 1.52, 8), surface('#b3441b'), count * 2)
  const reflector = new T.InstancedMesh(
    new T.CylinderGeometry(0.039, 0.039, 0.18, 8),
    surface('#fff8d5', { emissive: '#ffedc9', emissiveIntensity: 0.3 }),
    count * 2
  )
  const o = new T.Object3D()
  let idx = 0
  for (let s = 10; s < LENGTH; s += 20)
    for (const side of [-1, 1]) {
      o.position.copy(point(s, side * 3.67, 0.76))
      o.rotation.z = side * 0.035
      o.updateMatrix()
      stick.setMatrixAt(idx, o.matrix)
      o.position.y += 0.58
      o.position.x -= side * 0.02
      o.updateMatrix()
      reflector.setMatrixAt(idx++, o.matrix)
    }
  stick.castShadow = true
  root.add(stick, reflector)
  const wood = surface('#74432c')
  for (let s = 0; s <= LENGTH; s += 250)
    for (const dir of [1, -1]) {
      if ((s === 0 && dir < 0) || s === LENGTH) continue
      const base = add(root, new T.Group(), ...point(s + dir * 6, dir * 3.34).toArray())
      base.rotation.y = facing(s) + (dir > 0 ? Math.PI : 0)
      box(base, 0.115, 2, 0.12, wood, 0, 1, 0)

      sign(
        base,
        s === LENGTH / 2 ? 'PUOLIVÄLI' : dir > 0 ? 'SIILINKARIN KOTAKAHVILA' : 'SÄRKÄNNIEMI',
        (dir > 0 ? LENGTH - s : s) + ' m',
        2,
        0,
        1.85,
        0.06
      )
    }
}

// Low-slung bunting across the halfway point. One strip, visible from
// either side, with the loose tips fluttering independently in the wind.
function halfway(root) {
  const arch = add(root, new T.Group(), ...point(LENGTH / 2).toArray())
  arch.rotation.y = facing(LENGTH / 2)
  const wood = surface('#9e452b')
  for (const x of [-3.6, 3.6]) {
    box(arch, 0.1, 4.6, 0.1, wood, x, 2.3, 0)
    box(arch, 0.14, 0.21, 0.14, new T.MeshBasicMaterial({ color: '#fff4bb' }), x, 4.45, 0)
  }
  const at = (x) => new V(x, 3.5 + 0.07 * x * x, 0)
  const v = [],
    colors = [],
    line = []
  const shades = ['#bd3924', '#ffcb54', '#f4f4e3', '#31839e'].map((c) => new T.Color(c))
  for (let i = 0; i < 19; i++) {
    const x = (i - 9) * 0.38
    line.push(at(x))
    v.push(...at(x - 0.157).toArray(), ...at(x + 0.157).toArray(), ...at(x).toArray())
    for (let n = 0; n < 3; n++) colors.push(...shades[i % 4].toArray())
  }
  arch.add(new T.Line(new T.BufferGeometry().setFromPoints(line), new T.LineBasicMaterial({ color: '#866954' })))
  const geo = new T.BufferGeometry(),
    p = new T.Float32BufferAttribute(v, 3)
  geo.setAttribute('position', p)
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  mesh(arch, geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  return (t) => {
    for (let i = 2; i < p.count; i += 3) {
      const a = 0.43 + 0.32 * Math.sin(5.2 * t + i * 0.51) + 0.18 * Math.sin(t * 7 - i)
      p.setY(i, v[i * 3 + 1] - 0.42 * Math.cos(a))
      p.setZ(i, 0.42 * Math.sin(a))
    }
    p.needsUpdate = true
  }
}
export function makeTrail(root) {
  lane(root)
  posts(root)
  return halfway(root)
}
