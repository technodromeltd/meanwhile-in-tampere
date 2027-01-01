import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patch, U } from '../../shared.js'
import { BOX } from '../../solids.js'
import timber from '../../skate/materials/rough_wood.webp'

// The swimming jetty below Kuuma: a floating deck with wide steps into the lake, a bench, a lantern; in winter an opening in the ice
// with a frame of beams. It always lies there, the game only borrows it.
// Its own metres: -z out to the lake, x right, y from the water. YAW is the view of somebody who looks along -z.
export const AT = [-78.6, 441.5],
  YAW = -2.56,
  DECK = 0.5
const rnd = (n) => {
  const s = Math.sin(n * 91.7 + 47.3) * 43758.5453
  return s - Math.floor(s)
}
const paint = (g, c, e = 0) => {
  const n = g.attributes.position.count
  g.setAttribute(
    'color',
    new T.BufferAttribute(
      new Float32Array(n * 3).map((_, i) => c[i % 3]),
      3
    )
  )
  g.setAttribute('aE', new T.BufferAttribute(new Float32Array(n).fill(e), 1))
  return g.index ? g.toNonIndexed() : g
}
const GREY = [0.92, 0.84, 0.74],
  NEW = [1.25, 0.98, 0.7],
  STEEL = [0.42, 0.44, 0.46]
let seed = 1
function plank(x0, x1, y0, y1, z0, z1, c = GREY) {
  const d = [x1 - x0, y1 - y0, z1 - z0],
    g = new T.BoxGeometry(...d).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
    p = g.attributes.position,
    n = g.attributes.normal,
    u = g.attributes.uv,
    long = d[0] >= d[1] && d[0] >= d[2] ? 0 : d[1] >= d[2] ? 1 : 2,
    s = seed++
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)],
      m = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs),
      cross = [0, 1, 2].find((j) => j !== long && m[j] < 0.5) ?? 1
    u.setXY(i, q[cross] * 1.1 + rnd(s) * 7, q[long] * 0.6 + rnd(s + 0.5) * 7)
  }
  const t = 0.84 + 0.3 * rnd(s + 0.2)
  return paint(
    g,
    c.map((v) => v * t)
  )
}
/** straight pieces with round bends */
function bent(points, r = 0.12) {
  const P = points.map((p) => new T.Vector3(...p)),
    c = new T.CurvePath()
  let a = P[0]
  for (let i = 1; i < P.length - 1; i++) {
    const q = P[i],
      k = Math.min(r, q.distanceTo(P[i - 1]) * 0.49, q.distanceTo(P[i + 1]) * 0.49),
      u = q.clone().add(P[i - 1].clone().sub(q).setLength(k)),
      v = q.clone().add(P[i + 1].clone().sub(q).setLength(k))
    c.add(new T.LineCurve3(a, u))
    c.add(new T.QuadraticBezierCurve3(u, q, v))
    a = v
  }
  c.add(new T.LineCurve3(a, P.at(-1)))
  return c
}
const pipe = (pts, r, c = STEEL, n = 48) => flat(paint(new T.TubeGeometry(bent(pts), n, r, 8), c))
// plain things take one light spot of the picture of timber
const flat = (g) => {
  g.attributes.uv.array.fill(0.031)
  return g
}
// the rails: level where the hands hold them in the water
const RAIL = [
  [0.52, DECK, -1.95],
  [0.52, 1.4, -1.95],
  [0.52, 1.4, -2.2],
  [0.52, 0.36, -3.78],
  [0.52, 0.36, -4.46],
  [0.52, -0.7, -4.48]
]
export const railCurve = () => bent(RAIL)
export const TREADS = 6,
  RISE = 0.3
function deck() {
  const P = []
  for (let i = 0; i < 31; i++) {
    const z = -2.2 + i * 0.142
    P.push(plank(-2.1, 2.1, DECK - 0.035, DECK, z, z + 0.132))
  }
  P.push(plank(-2.12, 2.12, 0.18, DECK - 0.04, -2.23, -2.17), plank(-2.12, 2.12, 0.18, DECK - 0.04, 2.17, 2.23))
  P.push(plank(-2.14, -2.08, 0.18, DECK - 0.04, -2.2, 2.2), plank(2.08, 2.14, 0.18, DECK - 0.04, -2.2, 2.2))
  for (const x of [-1.4, 0, 1.4])
    P.push(flat(paint(new T.BoxGeometry(0.9, 0.5, 4).translate(x, 0.02, 0), [0.1, 0.11, 0.12])))
  // steps into the lake
  for (let i = 1; i <= TREADS; i++) {
    const y = DECK - i * RISE,
      z = -2.2 - i * 0.27
    for (const q of [0, 0.125]) P.push(plank(-0.46, 0.46, y - 0.035, y, z + q, z + q + 0.115, NEW))
  }
  for (const s of [-1, 1])
    P.push(
      plank(-0.03, 0.03, -0.1, 0.1, -1.24, 1.24, NEW)
        .rotateX(-Math.atan2(RISE, 0.27))
        .translate(s * 0.49, -0.42, -3.03)
    )
  for (const s of [-1, 1])
    P.push(
      pipe(
        RAIL.map(([x, y, z]) => [s * x, y, z]),
        0.019
      )
    )
  // a bench along the back
  for (let i = 0; i < 4; i++) P.push(plank(-1.95, 0.25, 0.92, 0.955, 1.42 + i * 0.105, 1.42 + i * 0.105 + 0.095, NEW))
  for (const x of [-1.75, -0.85, 0.05]) P.push(plank(x - 0.04, x + 0.04, DECK, 0.92, 1.46, 1.8, NEW))
  // posts of the corners, a rope between them on the sides
  for (const [x, z] of [
    [-2.02, -2.1],
    [-2.02, 2.1],
    [2.02, -2.1],
    [2.02, 0.2]
  ])
    P.push(plank(x - 0.045, x + 0.045, 0.2, 1.32, z - 0.045, z + 0.045, NEW))
  const rope = (x, a, b) =>
    pipe(
      [0, 0.25, 0.5, 0.75, 1].map((t) => [x, 1.2 - 0.5 * t * (1 - t), a + (b - a) * t]),
      0.011,
      [0.6, 0.5, 0.34]
    )
  P.push(rope(-2.02, -2.1, 2.1), rope(2.02, -2.1, 0.2))
  // lantern on the corner post: four posts of black iron, a roof, a light that burns in the dark
  const L = [-2.02, 1.32, -2.1]
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ])
    P.push(
      flat(
        paint(
          new T.BoxGeometry(0.012, 0.19, 0.012).translate(L[0] + a * 0.055, L[1] + 0.1, L[2] + b * 0.055),
          [0.03, 0.03, 0.03]
        )
      )
    )
  P.push(flat(paint(new T.BoxGeometry(0.14, 0.015, 0.14).translate(L[0], L[1] + 0.008, L[2]), [0.03, 0.03, 0.03])))
  P.push(
    flat(
      paint(
        new T.ConeGeometry(0.115, 0.075, 4).rotateY(Math.PI / 4).translate(L[0], L[1] + 0.232, L[2]),
        [0.03, 0.03, 0.03]
      )
    )
  )
  P.push(
    flat(paint(new T.CylinderGeometry(0.02, 0.026, 0.11, 10).translate(L[0], L[1] + 0.075, L[2]), [1, 0.62, 0.28], 1))
  )
  // a towel over the rope, a pair of sandals that wait
  {
    const g = new T.PlaneGeometry(0.62, 1.1, 10, 24),
      p = g.attributes.position,
      c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = p.getY(i) + 0.55,
        f = v < 0.5 ? -1 : 1,
        d = Math.abs(v - 0.52),
        red = Math.abs(v - 0.16) < 0.05 || Math.abs(v - 0.94) < 0.05
      p.setXYZ(i, f * Math.min(0.022, d) + 0.012 * Math.sin(u * 21 + v * 3) * Math.min(1, d * 4), -d, u)
      c.set(red ? [0.45, 0.07, 0.06] : [0.8, 0.77, 0.7], i * 3)
    }
    g.computeVertexNormals()
    const t = paint(g.translate(2.02, 1.105, -0.95), [1, 1, 1])
    P.push(flat(t))
    const C = t.attributes.color
    for (let i = 0; i < C.count; i++) {
      // (the strip lost its index in paint: the colour follows the height)
      const d = 1.105 - t.attributes.position.getY(i)
      const red = d > 0.34 && d < 0.44
      C.setXYZ(i, ...(red ? [0.42, 0.06, 0.05] : [0.8, 0.77, 0.7]))
    }
  }
  for (const [x, r] of [
    [1.28, 0.12],
    [1.43, -0.06]
  ])
    P.push(
      flat(
        paint(
          new T.CylinderGeometry(0.048, 0.044, 0.022, 18)
            .scale(1, 1, 2.7)
            .rotateY(r)
            .translate(x, DECK + 0.011, -1.35),
          [0.07, 0.11, 0.17]
        )
      ),
      flat(
        paint(
          new T.TorusGeometry(0.043, 0.008, 6, 14, Math.PI)
            .scale(1, 0.85, 3.2)
            .rotateY(r)
            .translate(x, DECK + 0.02, -1.4),
          [0.05, 0.08, 0.13]
        )
      )
    )
  // the gangway to the quay, up to the walk beside the building
  const N = 16
  for (let i = 0; i < N; i++) {
    const x = 2.12 + i * 0.42,
      y = DECK + 0.05 + i * 0.148
    P.push(plank(x, x + 0.4, y - 0.04, y, 0.45, 1.95))
  }
  for (const z of [0.47, 1.93]) {
    const w = 0.42 * N,
      h = 0.148 * N
    P.push(
      plank(-Math.hypot(w, h) / 2, Math.hypot(w, h) / 2, -0.09, 0.07, -0.03, 0.03)
        .rotateZ(Math.atan2(h, w))
        .translate(2.12 + w / 2, DECK - 0.08 + h / 2, z)
    )
    P.push(
      pipe(
        [
          [2.14, DECK + 0.02, z],
          [2.14, DECK + 1, z],
          [2.1 + w, DECK + 1 + h, z],
          [2.1 + w, DECK + h, z]
        ],
        0.018
      )
    )
  }
  return P
}
// snow where nobody walks, and heaps of it round the opening
function snow() {
  const P = [],
    heap = (x, z, a, b, h, s) => {
      const g = new T.SphereGeometry(1, 20, 10, 0, 6.2832, 0, 1.5708),
        p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i),
          Y = p.getY(i),
          Z = p.getZ(i),
          k = 1 + 0.18 * Math.sin(X * 5 + s) * Math.sin(Z * 6 + s * 2)
        p.setXYZ(i, X * a * k, Y * h * (0.8 + 0.3 * Math.sin(X * 7 + Z * 5 + s)), Z * b * k)
      }
      g.computeVertexNormals()
      P.push(flat(paint(g.translate(x, 0, z), [0.86, 0.9, 0.95])))
    }
  // (on the ice)
  heap(-2.3, -3.4, 0.8, 1.3, 0.34, 1)
  heap(2.4, -3.9, 0.75, 1.5, 0.3, 2)
  heap(-1.2, -6.1, 1.5, 0.6, 0.26, 3)
  heap(1.3, -6.2, 1.2, 0.55, 0.2, 4)
  heap(-3.2, -0.4, 0.8, 2.2, 0.3, 5)
  const on = P.length
  heap(-1.72, -1.5, 0.34, 0.62, 0.09, 6)
  heap(1.8, -1.75, 0.27, 0.42, 0.08, 7)
  heap(-1.8, 0.4, 0.27, 0.9, 0.07, 8)
  heap(0.9, 1.95, 0.9, 0.2, 0.08, 9)
  for (let i = on; i < P.length; i++) P[i].translate(0, DECK, 0)
  return P
}
export const HOLE = [-1.15, 1.15, -4.95, -2.28]
function frame() {
  const [a, b, c, d] = HOLE,
    P = [],
    w = 0.15
  P.push(
    plank(a - w, b + w, -0.05, 0.11, c - w, c, NEW),
    plank(a - w, a, -0.05, 0.1, c, d, NEW),
    plank(b, b + w, -0.05, 0.1, c, d, NEW)
  )
  // hose and cable of the pump
  P.push(
    pipe(
      [
        [1.6, DECK + 0.02, -1.7],
        [1.6, DECK + 0.02, -2.28],
        [1.62, 0.16, -2.5],
        [1.52, 0.08, -4.3],
        [1.26, 0.16, -4.5],
        [1.02, 0.14, -4.55],
        [0.95, -0.3, -4.6]
      ],
      0.021,
      [0.03, 0.03, 0.035]
    )
  )
  return P
}

export function makeJetty({ scene, W, solids }) {
  const g = new T.Group(),
    map = new T.TextureLoader().load(timber),
    lamp = { value: new T.Vector3() },
    Y = W.water(...AT)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  g.name = 'sauna jetty'
  g.position.set(AT[0], Y, AT[1])
  g.rotation.y = YAW
  g.updateMatrixWorld(true)
  lamp.value.set(-2.02, 1.42, -2.1).applyMatrix4(g.matrixWorld)
  const pump = { value: new T.Vector3(0.9, 0, -4.55).applyMatrix4(g.matrixWorld) }
  // the lantern reaches only as far as the jetty, so it is no lamp of the scene
  const glow = (o, k = 2.3) => ({
    uniforms: { uLan: lamp, uPump: pump },
    fd: 'uniform vec3 uLan;' + (o.fd || ''),
    vd: o.vd,
    vb: o.vb,
    fm: o.fm,
    post:
      `vec3 l_=uLan-vW; float d_=dot(l_,l_); outgoingLight+=diffuseColor.rgb*(lampL(vW,1.)+uNight*vec3(1.,.56,.24)*${k.toFixed(2)}*(.25+.75*max(0.,dot(normalize((vec4(normal,0.)*viewMatrix).xyz),l_*inversesqrt(d_))))/(.35+d_));` +
      (o.post || '')
  })
  const wood = patch(
      new T.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.78, side: T.DoubleSide }),
      glow({
        vd: 'attribute float aE; varying float vE;',
        vb: 'vE=aE;',
        fd: 'varying float vE;',
        // plain things (their place in the picture is one point) keep their own colour; wet planks at the steps
        fm: 'if(fwidth(vMapUv.x)+fwidth(vMapUv.y)<1e-7) diffuseColor.rgb=vColor.rgb; else { diffuseColor.rgb*=1.35; float w_=smoothstep(.42,.75,uWet); gR=mix(gR,.3,w_); diffuseColor.rgb*=1.-.35*w_; }',
        post: 'if(vE>.5) outgoingLight=vColor.rgb*(.25+6.*uNight);'
      }),
      'saunawood'
    ),
    white = patch(
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
      glow({ vd: 'attribute float aE;', vb: '' }, 0.9),
      'saunasnow'
    )
  const mesh = (P, m, shade = true) => {
    const o = new T.Mesh(mergeGeometries(P), m)
    o.castShadow = o.receiveShadow = shade
    g.add(o)
    return o
  }
  mesh(deck(), wood)
  const ice = mesh(frame(), wood),
    drift = mesh(snow(), white)
  // the open water in the ice: dark, and never still over the pump
  const [a, b, c, d] = HOLE,
    pool = new T.Mesh(
      new T.PlaneGeometry(b - a, d - c).rotateX(-Math.PI / 2).translate((a + b) / 2, 0.022, (c + d) / 2),
      patch(
        new T.MeshStandardMaterial({ color: 0x0a1316, roughness: 0.07, metalness: 0 }),
        glow({
          fd: 'uniform vec3 uPump;',
          fm: `vec2 q=vW.xz; float e=0.; vec2 s_=vec2(0.); for(int i=0;i<4;i++){ float k=float(i); vec2 c_=uLan.xz; vec2 dir=vec2(cos(k*1.9+.4),sin(k*1.9+.4)); float ph=dot(q,dir)*(9.+k*7.)-uTime*(1.6+k*.7); s_+=dir*cos(ph)*(.05-.008*k); }
          // air from the pump boils up in one corner
          vec2 o_=q-uPump.xz; float r_=length(o_),b_=smoothstep(.62,.1,r_); vec2 k_=q*26.+vec2(0.,uTime*.4); float n_=0.; for(int i=0;i<2;i++){ vec2 g_=k_*(1.+float(i)*.7),c_=floor(g_); float h_=h2(c_+floor(uTime*3.+h2(c_)*7.)),l_=length(fract(g_)-.5-(vec2(h2(c_+1.7),h2(c_+5.1))-.5)*.5)/(.5+.5*h_); n_=max(n_,smoothstep(.25,.2,l_)*(.35+.65*smoothstep(.1,.2,l_))*step(1.-b_*.6,h_)); }
          s_+=o_/max(r_,.02)*cos(r_*34.-uTime*7.)*.16*smoothstep(1.1,.1,r_); diffuseColor.rgb+=vec3(.34,.4,.42)*n_+vec3(.05,.07,.075)*b_;
          gN=normalize(vec3(s_.x,1.,s_.y));`
        }),
        'saunapool'
      )
    )
  pool.receiveShadow = true
  g.add(pool)
  // what one cannot walk or sail through
  const wall = (x, z, hx, hz, y0, y1) => {
    const p = new T.Vector3(x, 0, z).applyMatrix4(g.matrixWorld)
    solids?.add(BOX, p.x, p.z, YAW, hx, hz, 0.03, Y + y0, Y + y1)
  }
  wall(0, 0, 2.12, 2.22, -0.6, DECK)
  wall(5.5, 1.2, 3.4, 0.75, 0, 2.6)
  scene.add(g)
  const season = (winter) => {
    ice.visible = drift.visible = pool.visible = winter
  }
  season(false)
  return {
    g,
    Y,
    season,
    /** a point of the jetty in the world */
    at: (x, y, z, v = new T.Vector3()) => v.set(x, y, z).applyMatrix4(g.matrixWorld)
  }
}

// terry cloth: small loops in rows, one 256 px tile for six centimetres
function terry() {
  const c = document.createElement('canvas'),
    x = c.getContext('2d')
  c.width = c.height = 256
  x.fillStyle = '#9a9a9a'
  x.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 2600; i++) {
    const a = (i % 32) * 8 + (rnd(i) - 0.5) * 7,
      b = Math.floor(i / 32) * 3.2 + (rnd(i + 0.5) - 0.5) * 6,
      v = 150 + 105 * rnd(i + 0.2)
    for (const [dx, dy] of [
      [0, 0],
      [256, 0],
      [0, 256],
      [-256, 0],
      [0, -256]
    ]) {
      x.fillStyle = '#0003'
      x.beginPath()
      x.ellipse(a + dx, b + dy + 1.6, 3.4, 2.6, rnd(i) * 3, 0, 6.3)
      x.fill()
      x.fillStyle = `rgb(${v},${v},${v})`
      x.beginPath()
      x.ellipse(a + dx, b + dy, 2.7, 1.9, rnd(i) * 3, 0, 6.3)
      x.fill()
    }
  }
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
// the towel lies over two thighs, sags between them, bends over the knees and hangs down in folds. Its own place: between the knees
function towel() {
  const NX = 92,
    NZ = 84,
    g = new T.PlaneGeometry(1, 1, NX, NZ),
    p = g.attributes.position,
    u = g.attributes.uv,
    C = new Float32Array(p.count * 3),
    R = 0.062,
    LAP = 0.5,
    BEND = (R * Math.PI) / 2
  for (let i = 0; i < p.count; i++) {
    const x0 = p.getX(i) * 0.94,
      s = (p.getY(i) + 0.5) * 1.02, // metres of cloth from the belly to the hem
      near = Math.min(1, s / LAP),
      half = 0.09 + 0.045 * near, // the knees lie further apart than the hips
      d = (Math.abs(x0) - half) / 0.1,
      leg = Math.exp(-(d ** 2) * (d < 0 ? 1.1 : 0.9)),
      side = Math.max(0, Math.abs(x0) - half - 0.075),
      // folds run from between the knees to the hips, sharp on top as thick cloth lies
      fan = Math.atan2(x0 + 0.03 * Math.sin(s * 8), 0.68 - Math.min(s, LAP)) * 8.5,
      crest = (1 - Math.abs(Math.sin(fan))) ** 2 * 0.019 * (0.3 + 0.7 * (1 - leg)) * Math.min(1, s * 4),
      // folds pulled from knee to knee, and quiet waves
      pull = Math.sin(s * 47 + 9 * x0 * x0 * 20 + 2 * Math.sin(x0 * 9)) * 0.009 * (1 - leg) * near,
      wave =
        0.0065 * Math.sin(x0 * 31 + s * 9 + 2 * Math.sin(s * 11)) * (0.4 + near) +
        0.005 * Math.sin(s * 27 - x0 * 21 + 1) +
        0.003 * Math.sin(s * 58 + x0 * 40)
    let y = 0.07 * leg + 0.012 * (1 - leg) * near - side * 0.95 - side * side * 2 + pull + wave + crest,
      z = LAP - s,
      hang = 0
    const x = x0 * (1 - 0.2 * Math.min(1, side * 4))
    if (s > LAP) {
      const a = Math.min(1, (s - LAP) / BEND)
      hang = Math.max(0, s - LAP - BEND)
      z = -R * Math.sin((a * Math.PI) / 2)
      y -= R * (1 - Math.cos((a * Math.PI) / 2)) + hang
      // over the knee it stands off, between the knees it falls in
      z -=
        (0.05 * leg - 0.055 * (1 - leg)) * a + 0.016 * Math.sin(x0 * 44 + 3 * Math.sin(s * 5)) * Math.min(1, hang * 9)
    }
    p.setXYZ(i, x, y, z)
    u.setXY(i, x0 / 0.045, s / 0.045)
    const h = 1.02 - s,
      edge = Math.abs(x0),
      band =
        (edge > 0.255 && edge < 0.263) ||
        (edge > 0.275 && edge < 0.305) ||
        (edge > 0.317 && edge < 0.325) ||
        (s > 0.33 && s < 0.337) ||
        (s > 0.345 && s < 0.375) ||
        (s > 0.383 && s < 0.39) ||
        (h > 0.05 && h < 0.062) ||
        (h > 0.075 && h < 0.115) ||
        (h > 0.128 && h < 0.14),
      dark = 1 - 0.42 * (1 - leg) * Math.min(1, near * 1.4) - 0.2 * Math.min(1, side * 4)
    C.set(
      (band ? [0.05, 0.1, 0.19] : [0.74, 0.69, 0.6]).map((v) => v * dark),
      i * 3
    )
  }
  g.setAttribute('color', new T.BufferAttribute(C, 3))
  g.computeVertexNormals()
  return g
}
const ring = (pts, n = 36) =>
  new T.LatheGeometry(
    pts.map(([a, b]) => new T.Vector2(Math.max(a, 1e-4), b)),
    n
  )
/** an enamel mug; its middle is where the hand holds it, y up */
function mug() {
  const W = [0.95, 0.93, 0.87],
    B = [0.05, 0.09, 0.2],
    P = [
      flat(
        paint(
          ring([
            [0, -0.044],
            [0.036, -0.044],
            [0.0385, -0.04],
            [0.0405, 0.044]
          ]),
          W
        )
      ),
      flat(
        paint(
          ring([
            [0.0405, 0.043],
            [0.0425, 0.0455],
            [0.0405, 0.048],
            [0.0385, 0.0455]
          ]),
          B
        )
      ),
      flat(
        paint(
          ring([
            [0.0385, 0.046],
            [0.037, -0.035],
            [0, -0.035]
          ]),
          [0.6, 0.58, 0.53]
        )
      ),
      flat(paint(new T.CircleGeometry(0.038, 30).rotateX(-Math.PI / 2).translate(0, 0.031, 0), [0.05, 0.02, 0.01])),
      flat(
        paint(
          new T.TorusGeometry(0.023, 0.0042, 8, 22, Math.PI)
            .rotateZ(-Math.PI / 2)
            .translate(0.0395, 0.002, 0)
            .rotateY(2.1),
          W
        )
      )
    ]
  return mergeGeometries(P)
}
/** black sausage would be too dark to see: a grilled one in a napkin, mustard on it. It stands along y, the hand is at the napkin */
function sausage() {
  const line = new T.CatmullRomCurve3(
      [
        [0.004, -0.045, 0],
        [0, 0, 0],
        [0.002, 0.05, 0],
        [0.009, 0.1, 0],
        [0.02, 0.142, 0]
      ].map((q) => new T.Vector3(...q))
    ),
    N = 60,
    M = 18,
    g = new T.TubeGeometry(line, N, 0.0165, M),
    p = g.attributes.position,
    c = new T.Vector3()
  // a round end
  for (let i = 0; i < p.count; i++) {
    // by the ring and not by the height: the rings lean at the tip, and it would stay open
    const t = Math.floor(i / (M + 1)) / N,
      k = t > 0.88 ? Math.sqrt(Math.max(0, 1 - ((t - 0.88) / 0.12) ** 2)) : 1
    line.getPointAt(t, c)
    p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k)
  }
  g.computeVertexNormals()
  for (let i = p.count - 2 * (M + 1); i < p.count; i++) g.attributes.normal.setXYZ(i, 0.2, 0.98, 0)
  const body = paint(g, [1, 1, 1]),
    q = body.attributes.position,
    C = body.attributes.color
  for (let i = 0; i < q.count; i++) {
    const a = Math.atan2(q.getZ(i), q.getX(i)),
      y = q.getY(i),
      char =
        Math.max(0, Math.sin(y * 210 + 0.6 * Math.sin(a * 2))) ** 5 * (y < 0.122 ? 0.75 : 0) +
        0.18 * rnd(Math.round(y * 400) + Math.round(a * 4) * 31)
    C.setXYZ(i, 0.3 * (1 - char), 0.085 * (1 - char), 0.03 * (1 - char))
  }
  const must = []
  for (let i = 0; i <= 26; i++) {
    const t = 0.38 + 0.56 * (i / 26)
    line.getPointAt(t, c)
    must.push(
      new T.Vector3(c.x - 0.0145 + 0.002 * (t > 0.85 ? (t - 0.85) * 20 : 0), c.y, c.z + 0.0052 * Math.sin(i * 1.15))
    )
  }
  const nap = new T.CylinderGeometry(0.03, 0.019, 0.085, 28, 6, true).translate(0.001, -0.005, 0),
    n = nap.attributes.position
  for (let i = 0; i < n.count; i++) {
    const a = Math.atan2(n.getZ(i), n.getX(i)),
      up = (n.getY(i) + 0.05) / 0.09,
      k = 1 + 0.13 * up * Math.sin(a * 5 + up * 2)
    n.setXYZ(i, n.getX(i) * k, n.getY(i) + 0.012 * up * Math.sin(a * 4), n.getZ(i) * k)
  }
  nap.computeVertexNormals()
  return mergeGeometries([
    flat(body),
    flat(paint(new T.TubeGeometry(new T.CatmullRomCurve3(must), 60, 0.0042, 8), [0.72, 0.42, 0.03])),
    flat(paint(nap, [0.8, 0.79, 0.76]))
  ])
}

/** rings that run out from the swimmer, the towel over the knees, and what one holds at the end: only while the game is on */
export function makeExtras() {
  const u = {
      uT: U.uTime,
      uC: { value: new T.Color() },
      uA: { value: 0 },
      // when the last rings were born
      uB: { value: [-99, -99, -99, -99, -99, -99] }
    },
    rings = new T.Mesh(
      new T.PlaneGeometry(22, 22).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        uniforms: u,
        transparent: true,
        depthWrite: false,
        vertexShader:
          'varying vec2 vU; varying vec3 vE; void main(){ vU=position.xz; vec4 w=modelMatrix*vec4(position,1.); vE=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: `uniform float uT,uA,uB[6]; uniform vec3 uC; varying vec2 vU; varying vec3 vE;
        void main(){ float an=atan(vU.y,vU.x),r=length(vU)*(1.+.025*sin(an*3.+uT*.5)+.012*sin(an*7.-uT)),s=0.;
          // every breath sends out a few rings; they get wider and lower on their way
          for(int i=0;i<6;i++){ float t=uT-uB[i]; if(t<0.||t>12.) continue; float q=r-.35-t*.62,w=.34+.10*t; s+=cos(q*19./(1.+.07*t))*exp(-q*q/(w*w))*exp(-t*.11)*smoothstep(0.,.5,t); }
          s+=.16*sin(r*9.-uT*2.1)*smoothstep(3.4,.8,r);
          s*=smoothstep(.5,2.1,r)*1.25*smoothstep(10.5,6.,r);
          // the side of a wave that looks at the sky shines, the other shows the deep
          float up=smoothstep(.12,1.,s),dn=smoothstep(.05,.9,-s),gz=smoothstep(.75,.12,-normalize(vE).y),a=(up*up*.62*mix(.35,1.,gz)+dn*.5)*uA; gl_FragColor=vec4(uC*(up*up*.8+.05*dn)/max(.001,up*up+dn),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      })
    )
  rings.renderOrder = 4
  rings.material.userData.once = true
  rings.visible = false
  const lantern = 'uNight*vec3(1.,.56,.24)*.13',
    cloth = new T.Mesh(
      towel(),
      patch(
        new T.MeshStandardMaterial({ map: terry(), vertexColors: true, roughness: 0.95, side: T.DoubleSide }),
        {
          fm: 'float l_=diffuseColor.g/max(.02,vColor.g); diffuseColor.rgb=vColor.rgb*mix(.68,1.14,smoothstep(.1,.8,l_));',
          // loops stand up and catch light at the edge
          post: `outgoingLight+=diffuseColor.rgb*(lampL(vW,1.)+${lantern}); outgoingLight*=1.+.45*pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);`
        },
        'saunatowel'
      )
    ),
    thing = patch(
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, side: T.DoubleSide }),
      {
        vd: 'attribute float aE;',
        vb: '',
        fm: 'gR=vColor.r>.7&&vColor.b>.75?.9:gR;',
        post: `outgoingLight+=diffuseColor.rgb*(lampL(vW,1.)+${lantern});`
      },
      'saunathing'
    ),
    hold = new T.Group(),
    things = [mug(), sausage()].map((g) => {
      const m = new T.Mesh(g, thing)
      m.castShadow = m.receiveShadow = true
      hold.add(m)
      return m
    })
  cloth.castShadow = cloth.receiveShadow = true
  cloth.visible = hold.visible = false
  return { rings, towel: cloth, hold, things, u }
}
