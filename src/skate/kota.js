import * as T from 'three'
import { add, mesh, rod, box, surface } from './trail.js'
import { random, canvas, snow, beam, wood, lettering, metal, sack, rust, blanket } from './textiles.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ease } from './glide.js'

const V = T.Vector3,
  turn = Math.PI * 2
const radius = 8.55,
  height = 9.94,
  center = -13.6,
  step = turn / 20
const webbing = surface('#242721'),
  seam = surface('#414433'),
  rope = surface('#b3aa90')
const ties = surface('#171817'),
  zinc = surface('#484d50', { metalness: 0.18 })
const blue = surface('#216894', { roughness: 0.65 }),
  red = surface('#82372d', { roughness: 0.71 })
const ground = (a, r, y = 0) => new V(Math.sin(a) * r, y, center + Math.cos(a) * r)

// A twenty-panel canvas fly. Each triangular panel sags between the sewn
// edges. Fold lines radiate from the skirt ties and the mouth of the tent.
function cloth(a, y, off = 0) {
  const t = y / height,
    u = a / step,
    b = u - Math.floor(u)
  const sag = Math.sin(Math.PI * b)
  const shape = 1 - 0.18 * Math.cos(Math.PI * t)
  const fold =
    0.021 * Math.sin(u * 19 + 0.65 * y) + 0.014 * Math.sin(u * 35 - y * 0.76) + 0.034 * Math.cos(u * 6 + y * 0.28)
  const skirt = (0.052 * Math.sin(13 * y + u * 3) + 0.068 * Math.sin(5.1 * y + u * 7)) * (1 - ease(0, 1.56, y))
  const r =
    radius -
    (radius - 0.31) * t -
    0.37 * Math.sin(t * Math.PI) -
    sag * 0.138 * (1 - t) +
    off +
    (1 - t) * (shape * fold + skirt + 0.012 * Math.sin(u * 63 + y * 0.94))
  const p = ground(a, r, y)
  p.x += 0.12 * t
  return p
}
function sheet(root, i, low, high, tint) {
  const geo = new T.PlaneGeometry(1, 1, 16, Math.ceil((high - low) * 6))
  const { position: p, uv } = geo.attributes,
    colors = []
  for (let j = 0; j < p.count; j++) {
    const u = uv.getX(j),
      v = uv.getY(j)
    const y = low + (high - low) * v,
      a = (u + i) * step
    const pos = cloth(a, y)
    p.setXYZ(j, pos.x, pos.y, pos.z)
    // Dark ground splash and sun bleaching vary along each fold.
    const stain = 0.49 + 0.51 * ease(0, 0.62 + 0.24 * Math.cos(a * 12) + 0.08 * Math.sin(59 * a), y)
    const c =
      stain *
      tint *
      ((y < 2.44 ? 0.58 : 0.665) + 0.05 * Math.sin(26 * a + 2 * y) + 0.052 * Math.cos(21 * a - y) + 0.045 * random())
    colors.push(c, c, c * 0.96)
    uv.setXY(j, u * (1 - y / 10.5) * 5.5, y * 2.35)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  mesh(root, geo, canvas)
}
function stitch(root, fn, n, r, mat) {
  let prev = fn(0)
  for (let j = 1; j <= n; j++) {
    const p = fn(j / n)
    rod(root, prev, p, r, mat)
    prev = p
  }
}
function shelter(root, lights) {
  const outline = []
  for (let i = 0; i < 20; i++) {
    const a = step * i
    const p = root.localToWorld(ground(a, radius).clone())
    outline.push(p.x, p.z)
    const dye = 0.91 + 0.094 * random()
    const door = i === 19 || i === 0
    // At the front two gores overlap the flap. Cut the opening directly
    // from the fly so the player can see the same room from the ice.
    sheet(root, i, door ? 2.416 : -0.026, height, dye)
    if (i !== 0) {
      stitch(root, (t) => cloth(a, 0.08 + 9.84 * t, 0.012), 12, 0.014, seam)
      const foot = ground(a, radius - 1.02, 0.045),
        head = ground(a, 0.072, 9.4)
      head.x += 0.12
      rod(root, foot, head, 0.066, beam, 0.036)
      if (!door) {
        const l = cloth(a, 0.36),
          stake = ground(a, 9.12, 0.025)
        rod(root, l, stake, 0.01, rope)
        rod(root, stake, stake.clone().add(new V(Math.sin(a) * 0.09, 0.29, Math.cos(a) * 0.09)), 0.031, wood)
      }
    }
    for (const y of [2.44, 6.21]) stitch(root, (t) => cloth(a + step * t, y, 0.017), 5, 0.019, seam)
    if (!door) stitch(root, (t) => cloth(a + step * t, 0.15, 0.015), 6, 0.072, webbing)
  }
  for (const s of [-1, 1]) {
    const flap = new T.PlaneGeometry(1, 1, 19, 21)
    const { position: p, uv } = flap.attributes
    const colors = []
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      const y = 0.06 + 2.38 * v
      const end = cloth(s * step, y)
      const x = s * (0.83 + 0.28 * Math.sin(v * Math.PI) - 0.34 * v)
      const z = -5.15 - 1.92 * v + 0.68 * Math.sin(v * Math.PI) + 0.16 * Math.sin(u * 16 + 2 * v)
      const f = u * (1 - u) * Math.sin(u * 28 + v * 1.14)
      p.setXYZ(i, end.x * (1 - u) + u * x, y, end.z * (1 - u) + u * z + f)
      const c = 0.78 - 0.16 * Math.cos(u * 26 + v * 1.14)
      colors.push(c, c, c)
      uv.setXY(i, u * 3, v * 5)
    }
    flap.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    flap.computeVertexNormals()
    mesh(root, flap, canvas)
    const post = new V(0.98 * s, 2.29, -4.58)
    rod(root, new V(s * 1.07, 0, -4.41), post, 0.045, wood)
    rod(root, post, cloth(0.139 * s, 2.43), 0.036, beam)
    rod(root, post, new V(s * 2.05, 0.08, -2.14), 0.009, rope)
    lights.lantern(s * 1.01, 1.45, -4.56, 0.68)
    rod(root, new V(s * 1.01, 1.86, -4.56), post, 0.006, ties)
    for (let i = 0; i < 12; i++) {
      const y = 0.63 + i * 0.766
      const a = s * step * 2
      rod(root, cloth(a, y, 0.053), cloth(a, y + 0.42, 0.053), 0.051, webbing)
      const togg = cloth(a, y + 0.16, 0.094)
      rod(root, togg, togg.clone().add(new V(0.105, 0.025, -0.03)), 0.017, ties)
    }
  }
  // Folded rain fly over the entry with an open smoke hole at the apex.
  const awning = new T.PlaneGeometry(1, 1, 25, 11)
  const { position, uv } = awning.attributes
  for (let j = 0; j < position.count; j++) {
    const u = uv.getX(j),
      v = uv.getY(j)
    const x = u * 2 - 1,
      back = cloth(step * x, 2.44, 0.05)
    position.setXYZ(
      j,
      back.x * v + 1.01 * x * (1 - v),
      2.29 + 0.15 * v - 0.18 * (1 - x * x) * (1 - v) + 0.034 * Math.cos(17 * x),
      -4.58 + (back.z + 4.58) * v
    )
    uv.setXY(j, u * 4, v * 4)
  }
  awning.computeVertexNormals()
  mesh(root, awning, sack)
  mesh(root, new T.CylinderGeometry(0.314, 0.486, 0.22, 20, 1, true), webbing, 0.12, 9.84, center)
  for (let j = 0; j < 6; j++) {
    const a = (j * turn) / 6
    rod(root, ground(a, 0.31, 9.9).add(new V(0.12, 0, 0)), new V(0.12, 10.76, center), 0.022, ties)
  }
  return [root.position.y + 7, ...outline]
}
function drift(root) {
  // A soft ramp of tracked snow hides the join between the ice and the
  // wooden floor. Darken where the skirt presses into the snow.
  const g = new T.PlaneGeometry(33, 34, 132, 132)
  const { position: p, uv } = g.attributes,
    colors = []
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = -p.getY(i) + center + 2.25
    const r = Math.hypot(x, z - center),
      a = Math.atan2(x, z - center)
    const h = (0.13 + 0.054 * Math.sin(15 * a) + 0.026 * Math.cos(32 * a)) * Math.exp(-((r - radius) ** 2) * 1.3)
    const path = (1 - ease(1.1, 2.45, Math.abs(x))) * ease(-9, -5, z)
    const noise = 0.023 * random() + 0.033 * Math.sin(x * 1.53 + z * 2.75) * Math.sin(z * 1.28)
    const y = (0.084 + h + noise) * (1 - 0.39 * path)
    const fade = 1 - ease(10.49 + Math.sin(a * 7), 14.18 + Math.cos(5 * a), r)
    p.setXYZ(i, x, (y * fade - 0.031 * (1 - fade)) * ease(8.27, 8.61, r), z)
    const ao =
      0.99 -
      0.35 * Math.exp(-((r - 8.28) ** 2) * 1.88) -
      0.067 * path -
      0.48 * Math.exp(-((x - 1.74) ** 2 + 5 * (z + 0.29) ** 2)) -
      0.48 * Math.exp(-(0.68 * (x + 2.94) ** 2 + 4 * (z + 2.18) ** 2)) -
      0.48 * Math.exp(-5 * ((x + 1.62) ** 2 + (z + 2.62) ** 2)) -
      0.43 * Math.exp(-4 * ((x - 3.98) ** 2 + (z + 3.02) ** 2))
    colors.push(ao, ao, ao)
    uv.setXY(i, x / 4, z / 4)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  mesh(root, g, snow)
}
function drum(root, x, z, old) {
  const barrel = add(root, new T.Group(), x, 0.068, z)
  const lower = old ? red : zinc
  mesh(barrel, new T.CylinderGeometry(0.321, 0.311, 0.641, 44), lower, 0, 0.32, 0)
  mesh(barrel, new T.CylinderGeometry(0.318, 0.321, 0.251, 44), old ? blue : zinc, 0, 0.765, 0)
  for (const y of [0.026, 0.31, 0.618, 0.889])
    mesh(barrel, new T.TorusGeometry(0.322, 0.012, 6, 42), metal, 0, y, 0).rotation.x = Math.PI / 2
  mesh(barrel, new T.CylinderGeometry(0.305, 0.306, 0.01, 44), metal, 0, 0.891, 0)
  if (old)
    for (let i = 0; i < 54; i++) {
      const a = random() * turn
      const blemish = mesh(
        barrel,
        new T.PlaneGeometry(0.008 + random() * 0.048, 0.006 + random() * 0.055),
        metal,
        Math.sin(a) * 0.322,
        random() * 0.65 + 0.12,
        Math.cos(a) * 0.322
      )
      blemish.rotation.y = a
    }
}
function equipment(root) {
  const bench = add(root, new T.Group(), -2.94, 0.04, -2.19)
  bench.rotation.y = 0.18
  for (const s of [-1, 1]) {
    box(bench, 2.43, 0.061, 0.17, wood, 0, 0.481, s * 0.087)
    box(bench, 0.12, 0.438, 0.32, beam, s * 0.92, 0.22, 0).rotation.z = s * 0.16
  }
  box(bench, 1.88, 0.141, 0.064, wood, 0, 0.26, 0)
  const rug = box(bench, 0.7, 0.038, 0.39, blanket, -0.26, 0.533, 0)
  rug.rotation.y = 0.096
  box(bench, 0.67, 0.23, 0.028, blanket, -0.244, 0.416, 0.197)
  // Soft duffels left next to the bench.
  for (const [x, z, r, c] of [
    [-2.36, -1.64, 0.35, sack],
    [-3.63, -1.89, 0.23, rust],
    [-3.52, -2.55, 0.29, sack]
  ]) {
    const bag = add(root, new T.Group(), x, 0.075, z)
    bag.rotation.y = random() * 0.91 - 0.83
    const g = new RoundedBoxGeometry(2.24 * r, 1.52 * r, 1.46 * r, 4, 0.34 * r)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = p.getY(i),
        w = p.getZ(i)
      p.setXYZ(
        i,
        u * (1 + 0.049 * Math.cos(27 * v + 6 * w)),
        v * (1 - 0.066 * Math.cos(u * 11) + 0.04 * Math.sin(w * 38 + u * 5)),
        w * (0.97 + 0.052 * Math.sin(u * 13 - v * 37))
      )
    }
    g.computeVertexNormals()
    mesh(bag, g, c, 0, r * 0.78, 0)
    for (const s of [-1, 1]) {
      const pocket = mesh(
        bag,
        new RoundedBoxGeometry(0.98 * r, 0.85 * r, 0.31 * r, 2, 0.07 * r),
        c,
        0,
        r * 0.59,
        s * 0.74 * r
      )
      pocket.rotation.x = s * 0.051
      for (const b of [-1, 1]) box(bag, 0.119 * r, 1.27 * r, 0.035 * r, ties, b * 0.53 * r, 0.764 * r, s * 0.73 * r)
      stitch(
        bag,
        (t) =>
          new V(
            (t - 0.5) * 1.06 * r,
            (1.33 + 0.65 * Math.sin(Math.PI * t)) * r,
            s * (0.725 - 0.33 * Math.sin(Math.PI * t)) * r
          ),
        10,
        0.058 * r,
        ties
      )
    }
    box(bag, r * 1.78, 0.028, 0.034, ties, 0, r * 1.53, 0)
  }
  drum(root, -1.62, -2.62, true)
  drum(root, 3.98, -3.02, false)
  const board = add(root, new T.Group(), 1.74, 0.07, -0.24)
  board.rotation.set(-0.04, -0.24, -0.042)
  for (const s of [-1, 1]) {
    box(board, 0.078, 1.28, 0.074, wood, s * 0.525, 0.64, 0)
    box(board, 0.073, 1.25, 0.074, beam, s * 0.525, 0.61, -0.267).rotation.x = 0.4
  }
  const sawn = wood.clone()
  sawn.color.setRGB(1.83, 1.42, 0.85)
  for (let i = 0; i < 4; i++) box(board, 1.56, 0.195, 0.054, sawn, 0, 0.567 + 0.196 * i, 0.07)
  mesh(
    board,
    new T.PlaneGeometry(1.54, 0.764),
    lettering([
      ['SIILINKARIN', 117, 111],
      ['KOTAKAHVILA', 268, 114],
      ['KAHVI + MUNKKI', 418, 69]
    ]),
    0,
    0.856,
    0.101
  )
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      mesh(board, new T.SphereGeometry(0.012, 6, 4), metal, s * 0.525, 0.567 + 0.196 * i, 0.098)
  // The actual lake stop is marked out with sticks and a rope.
  for (const side of [-1, 1]) {
    let prev
    for (let j = 0; j < 8; j++) {
      const x = side * (4.62 + 0.95 * j),
        z = 3.12 - 2.47 * j
      const head = new V(x + random() * 0.43 - 0.19, 1.05 + random() * 0.15, z + 0.18)
      rod(root, new V(x, 0, z), head, 0.037, wood, 0.032)
      const knot = head.clone().add(new V(0, -0.116, 0))
      if (prev)
        stitch(
          root,
          (t) =>
            prev
              .clone()
              .lerp(knot, t)
              .add(new V(0, -0.138 * Math.sin(t * Math.PI), 0)),
          6,
          0.012,
          rope
        )
      prev = knot
    }
  }
}
export function kota(root, lights) {
  drift(root)
  equipment(root)
  return shelter(root, lights)
}
