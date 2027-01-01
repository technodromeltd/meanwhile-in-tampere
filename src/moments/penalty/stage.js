import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  SphereGeometry,
  DoubleSide,
  DynamicDrawUsage,
  LatheGeometry,
  Matrix4,
  Mesh,
  Points,
  ShaderMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
  Vector4
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// What the contest adds to the arena for as long as it lasts: a stick that bends, a net that gives, two spotlights in a dark hall, the
// lights of ten thousand telephones, snow from the skates, the bottle on the goal. All in metres of the arena; free() leaves nothing.
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z),
  cl = (v, a, b) => (v < a ? a : v > b ? b : v),
  OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  LAMP = 24 // metres over the ice

// a spotlight is two more lines in the light of the arena
const SPOT = `uniform vec4 uS[2]; vec3 spot(vec3 p,vec3 n){ vec3 o=vec3(0.); for(int i=0;i<2;i++){ float d=length(p.xz-uS[i].xy)/uS[i].z; o+=vec3(1.,.975,.92)*uS[i].w*smoothstep(1.,.62,d)*(.22+.78*max(dot(n,vec3(-.30,.93,.20)),0.))*(1.-.18*d); } return o; }
vec3 lightAt(`
const lit = (m, uS, im) => {
  const f = m.fragmentShader
    .replace('vec3 lightAt(', SPOT)
    .replace('return (key+ice+far+led)*uK;', 'return (key+ice+far+led)*uK+spot(p,n);')
    .replace('smoothstep(-2.2,0.,d));', 'smoothstep(-2.2,0.,d))+spot(vP,vec3(0.,1.,0.));')
  // what has a matrix of its own must still know where in the hall it stands
  const vertexShader = im
      ? 'uniform mat4 uIm;' +
        m.vertexShader.replace(
          'vP=p; vN=n;',
          'vec4 wp=uIm*modelMatrix*vec4(p,1.); vP=wp.xyz; vN=normalize(mat3(uIm)*mat3(modelMatrix)*n);'
        )
      : m.vertexShader,
    { defines, side, transparent, depthWrite } = m
  return new ShaderMaterial({
    uniforms: { ...m.uniforms, uS, uIm: { value: im } },
    vertexShader,
    fragmentShader: f,
    defines: { ...defines },
    side,
    transparent,
    depthWrite
  })
}

export function stage(A) {
  const uS = { value: [new Vector4(0, 0, 3.4, 0), new Vector4(25, 0, 3.4, 0)] },
    made = [],
    back = [],
    add = (g, m, order = 0) => {
      const q = new Mesh(g, m)
      q.frustumCulled = false
      q.renderOrder = order
      A.g.add(q)
      made.push(q)
      return q
    },
    buffer = (n, f) => {
      const g = new BufferGeometry()
      for (const k in f)
        g.setAttribute(k, new BufferAttribute(new Float32Array(n * f[k]), f[k]).setUsage(DynamicDrawUsage))
      return g
    }
  // ---- the same materials with the spotlights in them, for the ice, the boards, the goals and the men
  const twin = new Map(),
    swap = (o) => {
      if (!o) return
      const m = o.material
      if (!twin.has(m)) twin.set(m, lit(m, uS))
      back.push([o, m])
      o.material = twin.get(m)
    }
  for (const o of [A.ice, A.solid, A.boards, A.glass, A.puck]) swap(o)
  for (const k in A.men) {
    swap(A.men[k].m)
    swap(A.men[k].v)
  }

  const moving = lit(back.find(([o]) => o === A.solid)[1], uS, A.im) // the solid one, for things that are moved as a whole

  // ---- the stick: a shaft of carbon with tape for the hand, a curved blade with tape
  const RING = 15,
    SIDE = 8,
    BL = 10,
    nS = RING * SIDE,
    nB = BL * 6,
    sg = buffer(nS + nB, { position: 3, normal: 3, uv: 2, col: 4 }),
    sp = sg.attributes.position,
    sn = sg.attributes.normal,
    ix = []
  for (let i = 0; i < RING - 1; i++)
    for (let j = 0; j < SIDE; j++) {
      const a = i * SIDE + j,
        b = i * SIDE + ((j + 1) % SIDE)
      ix.push(a, b, a + SIDE, b, b + SIDE, a + SIDE)
    }
  for (let i = 0; i < BL - 1; i++)
    for (const e of [0, 2, 4]) {
      const a = nS + i * 6 + e
      ix.push(a, a + 6, a + 1, a + 1, a + 6, a + 7)
    }
  for (let j = 1; j < SIDE - 1; j++) ix.push(nS - SIDE, nS - SIDE + j, nS - SIDE + j + 1) // the end in his hand
  sg.setIndex(ix)
  // along the shaft: closer rings where the colour changes
  const AT = [0, 0.04, 0.1, 0.2, 0.3, 0.301, 0.4, 0.5, 0.501, 0.6, 0.7, 0.8, 0.84, 0.841, 1.0]
  for (let i = 0; i < RING; i++)
    for (let j = 0; j < SIDE; j++) {
      const band = i >= 5 && i <= 7,
        tape = i >= 13,
        c = tape ? [0.72, 0.72, 0.7] : band ? [0.72, 0.13, 0.015] : [0.018, 0.019, 0.023]
      sg.attributes.col.setXYZW(i * SIDE + j, ...c, tape ? 7 : 8)
      sg.attributes.uv.setXY(i * SIDE + j, j / SIDE, AT[i] * 9)
    }
  for (let i = 0; i < BL; i++)
    for (let j = 0; j < 6; j++) {
      const tape = i > 1 && i < BL - 1
      sg.attributes.col.setXYZW(nS + i * 6 + j, ...(tape ? [0.03, 0.03, 0.032] : [0.05, 0.05, 0.055]), tape ? 7 : 8)
      sg.attributes.uv.setXY(nS + i * 6 + j, i / BL, j / 6)
    }
  add(sg, A.puck.material)
  const a = V(),
    b = V(),
    c = V(),
    t1 = V(),
    n1 = V(),
    up = V()
  /** st: heel, up (to the hand), toe, bow: in metres of the arena */
  function drawStick(st, m) {
    gloves(st, m)
    a.copy(st.toe).addScaledVector(st.up, -st.toe.dot(st.up)).normalize()
    for (let i = 0; i < RING; i++) {
      const t = AT[i],
        l = t * 1.38,
        k = t / 0.94,
        w = i >= 13 ? 1.16 : 1 - 0.18 * (1 - t) // thinner towards the blade
      // bent between the ice and the upper hand
      c.copy(st.up)
        .addScaledVector(st.bow, (4 * (1 - 2 * k)) / 1.3)
        .normalize()
      t1.copy(a).addScaledVector(c, -a.dot(c)).normalize()
      n1.crossVectors(c, t1)
      for (let j = 0; j < SIDE; j++) {
        // a box with its edges taken off
        const e = ((j + 0.5) / SIDE) * 6.28318,
          x = cl(Math.cos(e) * 1.35, -1, 1),
          y = cl(Math.sin(e) * 1.35, -1, 1)
        b.copy(st.heel)
          .addScaledVector(st.up, l + 0.02)
          .addScaledVector(st.bow, 4 * k * (1 - k) * (k < 1 ? 1 : 0))
          .addScaledVector(t1, x * 0.0148 * w)
          .addScaledVector(n1, y * 0.0105 * w)
        sp.setXYZ(i * SIDE + j, b.x, b.y, b.z)
        b.set(0, 0, 0).addScaledVector(t1, Math.cos(e)).addScaledVector(n1, Math.sin(e))
        sn.setXYZ(i * SIDE + j, b.x, b.y, b.z)
      }
    }
    // the blade: up from the ice, curved to the forehand, round at the toe
    up.set(0, 1, 0).addScaledVector(st.toe, -st.toe.y)
    if (st.heel.y > 0.2) up.lerp(st.up, 0.5)
    up.addScaledVector(st.toe, -up.dot(st.toe)).normalize()
    n1.crossVectors(up, st.toe)
    for (let i = 0; i < BL; i++) {
      const u = i / (BL - 1),
        l = u * 0.31 - 0.012,
        end = u > 0.8 ? Math.sqrt(Math.max(0.03, 1 - ((u - 0.8) / 0.2) ** 2)) : 1,
        h = (0.058 + 0.02 * u) * end,
        y0 = 0.004 + 0.012 * u * u + (1 - end) * 0.03,
        bend = 0.032 * u * u,
        th = 0.0045
      for (let j = 0; j < 6; j++) {
        // two sides and the upper edge, each with corners of its own
        const f = j < 2 ? 1 : j < 4 ? -1 : j === 4 ? 1 : -1,
          y = j < 2 ? (j ? y0 + h : y0) : j < 4 ? (j === 2 ? y0 + h : y0) : y0 + h
        b.copy(st.heel)
          .addScaledVector(st.toe, l)
          .addScaledVector(up, y)
          .addScaledVector(n1, bend + f * th)
        sp.setXYZ(nS + i * 6 + j, b.x, b.y, b.z)
        j < 4 ? sn.setXYZ(nS + i * 6 + j, n1.x * f, n1.y * f, n1.z * f) : sn.setXYZ(nS + i * 6 + j, up.x, up.y, up.z)
      }
    }
    sp.needsUpdate = sn.needsUpdate = true
  }

  // ---- his gloves, for the view through his own eyes: fingers round the shaft (y), the forearm towards -x
  const paint = (g, c, k) => {
      const q = g.index ? g.toNonIndexed() : g,
        n = q.attributes.position.count
      q.setAttribute(
        'col',
        new BufferAttribute(
          new Float32Array(n * 4).map((_, i) => (i % 4 === 3 ? k : c[i % 4])),
          4
        )
      )
      return q
    },
    // orange and blue of Tappara, green and black of Ilves
    LOOK = [
      [
        [0.78, 0.12, 0.01],
        [0.012, 0.022, 0.13],
        [0.012, 0.022, 0.15],
        [0.8, 0.13, 0.012]
      ],
      [
        [0.004, 0.085, 0.026],
        [0.014, 0.014, 0.016],
        [0.84, 0.43, 0.01],
        [0.004, 0.1, 0.03]
      ]
    ],
    hand = (team, s) => {
      const [a, b, c, e] = LOOK[team],
        l = [],
        put = (g, c, k, x, y, z, rx = 0, ry = 0, rz = 0) =>
          l.push(paint(g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), c, k))
      // four fingers in two padded parts each, and the thumb over them
      for (let i = 0; i < 4; i++) {
        const y = (i - 1.5) * 0.029,
          k = i === 0 || i === 3 ? 0.94 : 1
        put(new TorusGeometry(0.034 * k, 0.0168, 9, 12, 2.0), i % 2 ? a : b, 7, 0, y, 0, -Math.PI / 2, 0, 0)
        put(new TorusGeometry(0.032 * k, 0.0155, 9, 10, 1.7), b, 7, 0, y, 0, -Math.PI / 2, -2.15, 0)
      }
      for (let i = 0; i < 4; i++) {
        // round tips where the fingers end
        const e = 2.15 + 1.7
        put(new SphereGeometry(0.0158, 10, 8), b, 7, 0.032 * Math.cos(e), (i - 1.5) * 0.029, 0.032 * Math.sin(e))
      }
      put(new CapsuleGeometry(0.0175, 0.05, 4, 10), b, 7, -0.012, 0.055, -0.04, 0.25, 0, -0.5)
      // the back of the hand: three thick rolls, then the cuff
      for (let i = 0; i < 3; i++)
        put(new CapsuleGeometry(0.0225, 0.066, 5, 12), i === 1 ? b : a, 7, -0.05 - i * 0.033, 0, 0.033 - i * 0.004)
      put(new CapsuleGeometry(0.036, 0.05, 5, 12), b, 7, -0.06, 0, 0.002)
      put(new CylinderGeometry(0.05, 0.063, 0.085, 20, 1), a, 7, -0.155, 0, 0, 0, 0, -Math.PI / 2)
      put(new TorusGeometry(0.061, 0.008, 8, 20), b, 7, -0.197, 0, 0, 0, Math.PI / 2, 0)
      // the sleeve, with the stripes of the shirt
      for (const [x0, x1, r0, r1, q] of [
        [0.18, 0.25, 0.056, 0.07, c],
        [0.25, 0.285, 0.07, 0.075, e],
        [0.285, 0.32, 0.075, 0.08, c],
        [0.32, 0.355, 0.08, 0.085, e],
        [0.355, 1.1, 0.085, 0.13, c]
      ])
        put(new CylinderGeometry(r0, r1, x1 - x0, 20, 1, true), q, 7, -(x0 + x1) / 2, 0, 0, 0, 0, -Math.PI / 2)
      const g = mergeGeometries(l)
      if (s < 0) {
        g.scale(1, 1, -1)
        for (const n of ['position', 'normal', 'uv', 'col']) {
          const q = g.attributes[n],
            k = q.itemSize,
            f = q.array
          for (let i = 0; i < q.count; i += 3)
            for (let j = 0; j < k; j++) {
              const t = f[(i + 1) * k + j]
              f[(i + 1) * k + j] = f[(i + 2) * k + j]
              f[(i + 2) * k + j] = t
            }
        }
      }
      return g
    },
    pairs = [0, 1].map((t) =>
      [1, -1].map((s) => {
        const q = add(hand(t, s), moving)
        q.matrixAutoUpdate = q.visible = false
        return q
      })
    ),
    m4 = new Matrix4(),
    e1 = V(),
    e3 = V()
  function gloves(st, m) {
    pairs.forEach((p, t) =>
      p.forEach((q, i) => {
        q.visible = !!m.own && m.t === t
        if (!q.visible) return
        // the elbows are low at his sides, behind the edge of the picture
        const c = Math.cos(m.h),
          s = Math.sin(m.h),
          [x, y, z] = i ? [0.1, 0.72, -0.3] : [-0.6, 0.86, -0.2]
        b.copy(st.heel).addScaledVector(st.up, 1.24)
        if (i) b.copy(st.low)
        e1.set(b.x - (c * x + s * z + m.x), b.y - y, b.z - (-s * x + c * z + m.z))
        e1.addScaledVector(st.up, -e1.dot(st.up)).normalize()
        e3.crossVectors(e1, st.up)
        m4.makeBasis(e1, st.up, e3).setPosition(b)
        q.matrix.copy(m4)
        q.matrixWorldNeedsUpdate = true
      })
    )
  }

  // ---- the net of the goal at x = 26: the flat one of the arena steps aside for one of many meshes
  const gp = A.glass.geometry.attributes.position,
    gk = A.glass.geometry.attributes.col,
    flat = []
  for (let i = 0; i < gp.count; i++)
    if (gk.getW(i) === 2 && gp.getX(i) > 0) {
      flat.push([i, gp.getX(i), gp.getY(i), gp.getZ(i)])
      gp.setXYZ(i, 27, -3, 0)
    }
  gp.needsUpdate = true
  const PANEL = [
      // corner, along, up, out, cells, size for the pattern, how much it gives
      [
        [27.05, 0.03, -0.82],
        [27.05, 0.03, 0.82],
        [26.55, 1.19, 0.8],
        [26.55, 1.19, -0.8],
        [0.92, 0.4, 0],
        20,
        14,
        1.64,
        1.3
      ],
      [[26.55, 1.19, -0.8], [26.55, 1.19, 0.8], [26, 1.22, 0.915], [26, 1.22, -0.915], [0, 1, 0], 16, 6, 1.7, 0.55],
      [[26, 0.03, -0.915], [27.05, 0.03, -0.82], [26.55, 1.19, -0.8], [26, 1.22, -0.915], [0, 0, -1], 8, 10, 1, 1.2],
      [[26, 0.03, 0.915], [27.05, 0.03, 0.82], [26.55, 1.19, 0.8], [26, 1.22, 0.915], [0, 0, 1], 8, 10, 1, 1.2]
    ],
    nv = PANEL.reduce((n, p) => n + (p[5] + 1) * (p[6] + 1), 0),
    ng = buffer(nv, { position: 3, normal: 3, uv: 2, col: 4 }),
    rest = [],
    ni = []
  for (const [p0, p1, p2, p3, n, nu, nw, w, h] of PANEL) {
    for (let j = 0; j <= nw; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu,
          v = j / nw,
          at = [0, 1, 2].map((k) => (p0[k] * (1 - u) + p1[k] * u) * (1 - v) + (p3[k] * (1 - u) + p2[k] * u) * v),
          k = rest.length,
          give = 16 * u * (1 - u) * v * (1 - v) // the edges are tied to the pipes
        // it never hangs quite flat
        rest.push([...at, ...n, Math.sqrt(Math.max(0, give)), Math.min(1, give) * 0.05])
        ng.attributes.normal.setXYZ(k, ...n)
        ng.attributes.uv.setXY(k, u * w, v * h)
        ng.attributes.col.setXYZW(k, 1, 1, 1, 2)
        if (i < nu && j < nw) ni.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1)
      }
  }
  ng.setIndex(ni)
  add(ng, A.glass.material, 6)
  const np = ng.attributes.position
  let still = false
  /** hit: { z, y, v } or nothing, t: seconds since */
  function ripple(hit, t) {
    const live = hit && t >= 0 && t < 2.2
    if (!live && still) return
    still = !live
    for (let i = 0; i < nv; i++) {
      const [x, y, z, nx, ny, nz, give, sag] = rest[i]
      let d = sag
      if (live) {
        const r = Math.hypot(x - 26.95 + 0.43 * hit.y, (y - hit.y) * 0.9, z - hit.z),
          late = t - r * 0.11, // the wave runs outwards
          push = Math.exp(-r * r * 7) * 0.3 * Math.exp(-t * 7) * Math.min(1, t * 40)
        d += give * hit.v * (push + (late > 0 ? Math.sin(late * 25) * 0.085 * Math.exp(-late * 3.2 - r * 0.8) : 0))
      }
      np.setXYZ(i, x + nx * d, y + ny * d, z + nz * d)
    }
    np.needsUpdate = true
  }

  // ---- the bottle on the roof of the net
  const bg = new LatheGeometry(
    [
      [0, 0],
      [0.034, 0.002],
      [0.036, 0.02],
      [0.033, 0.075],
      [0.036, 0.14],
      [0.033, 0.168],
      [0.018, 0.178],
      [0.018, 0.2],
      [0.008, 0.206],
      [0.008, 0.228],
      [0, 0.23]
    ].map(([x, y]) => new Vector2(x, y)),
    18
  ).translate(0, -0.11, 0)
  {
    const n = bg.attributes.position.count,
      col = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const y = bg.attributes.position.getY(i) + 0.11
      col.set(
        y > 0.165 ? [0.7, 0.03, 0.03, 8] : y > 0.06 && y < 0.1 ? [0.02, 0.1, 0.4, 8] : [0.72, 0.76, 0.78, 8],
        i * 4
      )
    }
    bg.setAttribute('col', new BufferAttribute(col, 4))
  }
  const bottle = add(bg, moving),
    HOME = V(26.3, 1.325, 0.3)
  /** hand: a place or nothing. fly: seconds since it was hit, or -1 */
  function water(hand, fly) {
    bottle.rotation.set(0, 0, 0)
    if (hand) {
      bottle.position.copy(hand)
      bottle.rotation.set(0, 0, 2.3)
    } else if (fly >= 0) {
      const t = Math.min(fly, 0.888),
        roll = fly > 0.888 ? 1 - Math.exp(-(fly - 0.888) * 2) : 0
      bottle.position.set(
        26.3 + 1.5 * t + roll * 0.5,
        Math.max(0.036, 1.325 + 2.9 * t - 4.9 * t * t),
        0.3 + 0.5 * t + roll * 0.3
      )
      bottle.rotation.set(roll * 9, 0.3, t < 0.888 ? -t * 15 : -Math.PI / 2)
    } else bottle.position.copy(HOME)
  }

  // ---- snow and water in the air, and the thin line behind the puck
  const N = 260,
    pg = buffer(N, { position: 3, aS: 2 }),
    grain = Array.from({ length: N }, () => ({ l: 0, x: 0, y: 0, z: 0, a: 0, b: 0, c: 0, s: 1, m: 1 })),
    uP = { uPx: { value: 1 }, uB: { value: 1 } },
    dust = new Points(
      pg,
      new ShaderMaterial({
        uniforms: uP,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute vec2 aS; uniform float uPx; varying float vA; void main(){ vA=aS.y; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(uPx*aS.x/max(.2,-p.z),90.); if(aS.y<=0.) gl_Position=vec4(0.,0.,2.,1.); }`,
        fragmentShader: `uniform float uB; varying float vA; void main(){ vec2 q=gl_PointCoord-.5; float d=dot(q,q)*4.; if(d>1.) discard; gl_FragColor=vec4(vec3(.86,.92,1.)*uB,vA*(1.-d)*(1.-d));${OUT}`
      })
    )
  dust.frustumCulled = false
  dust.renderOrder = 7
  A.g.add(dust)
  made.push(dust)
  let next = 0
  /** n grains at a place, thrown along (vx, vy, vz), spread as wide as w */
  function spray(n, x, y, z, vx, vy, vz, w = 1, s = 1) {
    while (n-- > 0) {
      const g = grain[(next = (next + 1) % N)],
        r = () => (Math.random() + Math.random() - 1) * w
      Object.assign(g, { x: x + r() * 0.08, y: y + Math.random() * 0.03, z: z + r() * 0.08 })
      Object.assign(g, {
        a: vx * (0.4 + Math.random()) + r(),
        b: vy * (0.3 + Math.random()),
        c: vz * (0.4 + Math.random()) + r()
      })
      g.m = g.l = 0.35 + Math.random() * 0.55
      g.s = s * (0.5 + Math.random())
    }
  }
  function grains(dt) {
    const p = pg.attributes.position,
      q = pg.attributes.aS
    grain.forEach((g, i) => {
      if (g.l > 0) {
        g.l -= dt
        const k = 1 - 2.2 * dt // air
        g.a *= k
        g.c *= k
        g.b = g.b * k - 6.5 * dt
        g.x += g.a * dt
        g.z += g.c * dt
        g.y = Math.max(0.012, g.y + g.b * dt)
      }
      const t = Math.max(0, g.l / g.m)
      p.setXYZ(i, g.x, g.y, g.z)
      q.setXY(i, 0.055 * g.s * (1.5 - t * 0.7), t * 0.75)
    })
    p.needsUpdate = q.needsUpdate = true
  }
  const TR = 14,
    tg = buffer(TR * 2, { position: 3, aA: 1 }),
    ti = []
  for (let i = 0; i < TR - 1; i++) ti.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  tg.setIndex(ti)
  add(
    tg,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `attribute float aA; varying float vA; void main(){ vA=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor=vec4(.10,.17,.30,vA*.5);${OUT}`
    }),
    7
  )
  const line = []
  /** p: the puck, on: it flies now, eye: the camera in metres of the arena */
  function trail(p, on, eye) {
    if (on) line.unshift([p.x, p.y, p.z])
    else line.pop()
    if (line.length > TR) line.length = TR
    const q = tg.attributes.position,
      h = tg.attributes.aA
    for (let i = 0; i < TR; i++) {
      const e = line[Math.min(i, line.length - 1)] || [0, -2, 0],
        f = line[Math.min(i + 1, line.length - 1)] || e
      a.set(e[0] - f[0], e[1] - f[1], e[2] - f[2])
      b.set(e[0], e[1], e[2]).sub(eye)
      c.crossVectors(a, b)
      if (c.lengthSq() < 1e-9) c.set(0, 0, 1)
      c.setLength(0.016 * (1 - i / TR))
      q.setXYZ(i * 2, e[0] + c.x, e[1] + c.y, e[2] + c.z)
      q.setXYZ(i * 2 + 1, e[0] - c.x, e[1] - c.y, e[2] - c.z)
      h.setX(i * 2, line.length > 1 && i < line.length ? 1 - i / TR : 0)
      h.setX(i * 2 + 1, line.length > 1 && i < line.length ? 1 - i / TR : 0)
    }
    q.needsUpdate = h.needsUpdate = true
  }

  // ---- the dark hall: telephones held up in the seats, flashes at a goal
  const seats = (A.stand?.list || []).filter((_, i) => i % 7 === 0),
    hg = buffer(Math.max(1, seats.length), { position: 3, aR: 2 }),
    uH = { uPx: uP.uPx, uT: { value: 0 }, uOn: { value: 0 }, uF: { value: 0 } }
  seats.forEach((s, i) => {
    hg.attributes.position.setXYZ(i, s[0] * 0.995, s[1] + 1.25 + Math.random() * 0.35, s[2] * 0.99)
    hg.attributes.aR.setXY(i, Math.random(), Math.random())
  })
  const phones = new Points(
    hg,
    new ShaderMaterial({
      uniforms: uH,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: `attribute vec2 aR; uniform float uPx,uT,uOn,uF; varying float vA,vF; void main(){ vec3 q=position; q.x+=sin(uT*.9+aR.x*40.)*.05; q.y+=sin(uT*.7+aR.y*40.)*.03; vec4 p=modelViewMatrix*vec4(q,1.); gl_Position=projectionMatrix*p; float on=step(aR.x,uOn*.42)*(.45+.55*aR.y); float k=fract(uT*(1.1+aR.y)+aR.x*17.); vF=step(.93,k)*step(fract(aR.y*7.3+floor(uT*(1.1+aR.y)+aR.x*17.)*.37),.5)*uF; vA=max(on,vF); gl_PointSize=clamp(uPx*(.17+.5*vF)/max(1.,-p.z),2.4,34.); if(vA<.01) gl_Position=vec4(0.,0.,2.,1.); }`,
      fragmentShader: `varying float vA,vF; void main(){ vec2 q=gl_PointCoord-.5; float d=dot(q,q)*4.; if(d>1.) discard; gl_FragColor=vec4(vec3(.92,.96,1.)*(vA*.9+vF*9.)*(1.-d)*(1.-d*.5),1.);${OUT}`
    })
  )
  phones.frustumCulled = false
  phones.visible = false
  A.g.add(phones)
  made.push(phones)
  // two cones of light in the cold air
  const cone = new CylinderGeometry(0.16, 1, 1, 40, 1, true).translate(0, -0.5, 0),
    uC = { uO: { value: 0 } },
    haze = new ShaderMaterial({
      uniforms: uC,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      vertexShader: `varying vec3 vN,vE; varying float vY; void main(){ vY=-position.y; vec4 p=modelViewMatrix*vec4(position,1.); vE=-p.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `uniform float uO; varying vec3 vN,vE; varying float vY; void main(){ float e=abs(dot(normalize(vN),normalize(vE))); gl_FragColor=vec4(vec3(.80,.90,1.)*uO*.13*e*e*smoothstep(1.,.55,vY)*(.35+.65*smoothstep(1.,0.,vY)),1.);${OUT}`
    }),
    beams = [0, 1].map(() => {
      const q = add(cone, haze, 8)
      q.visible = false
      return q
    })
  const lampAt = V(),
    DOWN = V(0, -1, 0)
  /** dark 0..1; p and g: where the shooter and the goalkeeper stand */
  function lights(dark, p, g, time, flash) {
    const S = uS.value
    S[0].set(p.x + Math.cos(p.a || 0) * 0.9, p.z, 3.3, dark * 1.05)
    S[1].set(Math.min(25.3, g.x - 0.1), g.z * 0.6, 3.1, dark * 1.05)
    uC.uO.value = dark
    beams.forEach((q, i) => {
      q.visible = dark > 0.01
      // from the side away from the camera, so that one looks past it
      lampAt.set(i ? 15 : S[0].x + 9, LAMP, i ? -9 : S[0].y + 8)
      const d = V(S[i].x, 0, S[i].y).sub(lampAt),
        l = d.length()
      q.position.copy(lampAt)
      q.quaternion.setFromUnitVectors(DOWN, d.normalize())
      q.scale.set(S[i].z * 0.92, l, S[i].z * 0.92)
    })
    uP.uB.value = 1 - dark * 0.25
    uH.uT.value = time
    uH.uOn.value = dark
    uH.uF.value = flash
    phones.visible = dark > 0.01 || flash > 0.01
  }

  return {
    drawStick,
    ripple,
    water,
    spray,
    trail,
    lights,
    /** once in every picture */
    tick(dt, px) {
      uP.uPx.value = px
      grains(dt)
    },
    calm() {
      for (const g of grain) g.l = 0
      line.length = 0
    },
    free() {
      for (const [o, m] of back) o.material = m
      for (const q of made) {
        A.g.remove(q)
        q.geometry.dispose()
        q.material.dispose()
      }
      for (const m of twin.values()) m.dispose()
      moving.dispose()
      for (const [i, x, y, z] of flat) gp.setXYZ(i, x, y, z)
      gp.needsUpdate = true
    }
  }
}
