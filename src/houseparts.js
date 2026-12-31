import * as THREE from 'three'
import { patch } from './shared.js'
import { DISTANCE, QUAL } from './quality.js'
import { PH, getJSON } from './materials.js'
import { merge, boxg, propMat } from './models.js'
import { nosing } from './moulding.js'
import { pause } from './gpuq.js'
// What stands at the foot of the drawn houses (facades3d.js): a strip of stones between wall and yard, canopies with a lamp over the entrances, steps, the real house
// number, and fire ladders on the ends. Everything follows from walls.bin; one mesh of a kind for a square of 256 m, drawn only from near by.
const LOW = QUAL.low,
  CS = 256,
  h1 = (n) => {
    const x = Math.sin(n * 12.9898) * 43758.5453
    return x - Math.floor(x)
  }
const TIN = [0.07, 0.073, 0.078],
  CO = [0.36, 0.35, 0.33],
  ST = [0.24, 0.235, 0.225],
  LA = [1, 0.8, 0.55]
// x along the wall, z out of it, y above the pavement in front of the door
const step = (w, d) => [
  // The tread projects over a darker riser. Keep the 12 cm step and footprint.
  boxg(w - 0.035, 0.43, d - 0.035, 0, -0.165, (d - 0.035) / 2, ST),
  nosing(w, 0.07, d, 0, 0.085, d / 2, CO, 0.013),
  boxg(0.8, 0.02, 0.46, 0, 0.125, 0.5, [0.05, 0.05, 0.052]),
  ...(!LOW ? [0.07, 0.115].map((offset) => boxg(w - 0.14, 0.005, 0.022, 0, 0.121, d - offset, TIN)) : [])
]
const bell = () => [
  boxg(0.13, 0.24, 0.035, 0.86, 1.42, 0.02, [0.42, 0.43, 0.44]),
  boxg(0.09, 0.05, 0.01, 0.86, 1.48, 0.04, [0.02, 0.02, 0.02])
]
const CANOPY = [
  () =>
    merge([
      ...step(1.9, 1.2),
      ...bell(),
      nosing(2.3, 0.15, 1.25, 0, 2.72, 0.62, CO, 0.015),
      nosing(2.36, 0.05, 1.3, 0, 2.81, 0.64, TIN, 0.008),
      boxg(0.34, 0.05, 0.2, 0, 2.625, 0.6, LA, 1),
      boxg(0.17, 0.42, 0.14, 1.12, 0.62, 0.09, TIN)
    ]), // concrete slab of the fifties to seventies
  () =>
    merge([
      ...step(1.7, 0.95),
      ...bell(),
      ...[-1, 1].flatMap((s) => [
        boxg(0.045, 0.045, 1.0, s * 0.92, 2.55, 0.5, TIN),
        boxg(0.045, 0.75, 0.045, s * 0.92, 2.2, 0.03, TIN)
      ]),
      ...[0, 1, 2, 3].map((i) => nosing(2.06, 0.035, 0.29, 0, 2.6 + (3 - i) * 0.085, 0.14 + i * 0.27, TIN, 0.006)),
      boxg(0.16, 0.24, 0.16, -0.95, 2.12, 0.12, LA, 0.6),
      boxg(0.2, 0.03, 0.2, -0.95, 2.26, 0.12, TIN)
    ]), // sloping tin on brackets, lantern beside the door
  () =>
    merge([
      ...step(2.2, 1.1),
      ...bell(),
      nosing(2.7, 0.09, 1.2, 0, 2.7, 0.6, TIN, 0.011),
      boxg(2.6, 0.02, 1.1, 0, 2.645, 0.6, [0.42, 0.3, 0.19]),
      boxg(1.1, 0.025, 0.08, 0, 2.63, 0.75, LA, 1),
      boxg(0.42, 0.34, 0.12, -1.0, 1.35, 0.07, [0.1, 0.11, 0.12])
    ]) // new houses: a thin roof with a wooden underside, light in it
]
const ladder = () => {
  const a = []
  for (const s of [-1, 1])
    a.push(
      boxg(0.045, 3, 0.045, s * 0.24, 1.5, 0.22, [0.24, 0.245, 0.25]),
      boxg(0.035, 0.035, 0.22, s * 0.24, 0.6, 0.11, [0.24, 0.245, 0.25])
    )
  for (let i = 0; i < 10; i++) a.push(boxg(0.46, 0.026, 0.026, 0, 0.15 + i * 0.3, 0.22, [0.24, 0.245, 0.25]))
  return merge(a)
}
// the bins of a block of flats: a pen of slats under a flat roof against the blind end, open in the middle of the front
const pen = () => {
  const a = [],
    S = (i) => {
      const k = 0.8 + 0.35 * h1(i * 3.7)
      return [0.26 * k, 0.155 * k, 0.085 * k]
    },
    P = [0.1, 0.075, 0.055]
  let n = 0
  for (const x of [-2.1, -0.75, 0.75, 2.1]) a.push(boxg(0.1, 2.05, 0.1, x, 1.02, 2.1, P))
  for (const x of [-2.1, 2.1]) a.push(boxg(0.1, 2.05, 0.1, x, 1.02, 0.12, P))
  a.push(
    boxg(4.7, 0.1, 2.5, 0, 2.12, 1.16, TIN),
    boxg(4.5, 0.03, 2.3, 0, 2.06, 1.16, [0.3, 0.2, 0.12]),
    boxg(4.3, 0.05, 2.1, 0, 0.0, 1.12, CO)
  )
  for (let i = 0; i < 15; i++)
    for (const x of [-2.12, 2.12]) a.push(boxg(0.022, 1.62, 0.105, x, 1.0, 0.16 + i * 0.135, S(n++)))
  for (let i = 0; i < 10; i++)
    for (const s of [-1, 1]) a.push(boxg(0.105, 1.62, 0.022, s * (0.86 + i * 0.135), 1.0, 2.14, S(n++)))
  ;[
    [-1.55, [0.045, 0.1, 0.06]],
    [-0.85, [0.14, 0.145, 0.15]],
    [-0.1, [0.05, 0.085, 0.16]],
    [0.65, [0.13, 0.075, 0.04]],
    [1.45, [0.14, 0.145, 0.15]]
  ].forEach(([x, c], i) => {
    a.push(
      boxg(0.58, 0.92, 0.66, x, 0.56, 0.62, c),
      boxg(
        0.62,
        0.07,
        0.74,
        x,
        1.07,
        0.64,
        c.map((v) => v * (i % 2 ? 0.6 : 1.5))
      ),
      boxg(0.5, 0.05, 0.06, x, 1.0, 1.02, c)
    )
  })
  return merge(a)
}
export async function houseParts(J, wb, F, NT, W, data, skip, handholds) {
  const I16 = new Int16Array(wb, 0, J.qbytes / 2),
    U16 = new Uint16Array(wb, 0, J.qbytes / 2),
    U32 = new Uint32Array(wb, 0, J.qbytes / 4),
    num = new Map((await getJSON(data + 'doors.json').catch(() => null))?.n || [])
  const D = [[], [], []],
    LD = [],
    BN = [],
    PL = [],
    FT = new Map(),
    DT = new Map(),
    seen = new Set()
  let tq = performance.now()
  const rest = async () => {
    if (performance.now() - tq > 4) {
      await pause()
      tq = performance.now()
    }
  }
  for (const [, ox, oz, q0, nq] of J.chunks) {
    for (let i = 0; i < nq; i++) {
      const h = (q0 + i) * 14,
        R = U32[(h >> 1) + 6],
        r = R * NT * 4
      if (F[r + 52] < 0.5 || F[r + 28] > 0.5) continue
      const ax = ox + I16[h] / 100,
        az = oz + I16[h + 1] / 100,
        bx = ox + I16[h + 2] / 100,
        bz = oz + I16[h + 3] / 100,
        l = Math.hypot(bx - ax, bz - az)
      if (l < 0.8 || skip(ax, az)) continue
      const L = F[r],
        gy = F[r + 1],
        E = F[r + 2],
        gb = F[r + 44],
        fg = Math.round(F[r + 31]),
        mt = Math.round(F[r + 29]),
        sd = F[r + 27],
        fl = Math.round(F[r + 52]) - 1,
        door = F[r + 30],
        nb = F[r + 53],
        s0 = U16[h + 8] / 100,
        s1 = U16[h + 9] / 100,
        tx = (bx - ax) / l,
        tz = (bz - az) / l,
        nx = -tz,
        nz = tx,
        yaw = Math.atan2(nx, nz)
      const at = (s, d) => [ax + tx * (s - s0) + nx * d, az + tz * (s - s0) + nz * d]
      if (Math.min(U16[h + 4], U16[h + 5]) / 100 + 40 > gy + gb + 0.8) continue
      if (door > 0 && s0 <= door && door <= s1 && !seen.has(R)) {
        seen.add(R)
        const [x, z] = at(door, 0.02),
          [x2, z2] = at(door, 0.9),
          y = W.ground(x2, z2, gy + gb + 1.5),
          k = mt === 2 || fl & 4 ? 1 : E - gb < 5 ? 1 : (mt === 1 && h1(sd * 71) < 0.4) || h1(sd * 53) < 0.22 ? 2 : 0
        if (Math.abs(y - gy - gb) < 0.9 && !W.house(x2, z2, y + 1.2)) {
          const v = [x, Math.max(y, gy + gb - 0.12), z, yaw]
          D[k].push(v)
          const t = num.get(R)
          if (t) {
            const p = at(door - (k === 2 ? 1.45 : 1.32), 0.045)
            PL.push([p[0], gy + gb + 2.05, p[1], tx, tz, t])
          }
        }
      }
      if (fl & 1024 && fl & 512 && E - gb > 7 && l > 4 && h1(sd * 37 + (R % 97)) < 0.4 && !seen.has(R)) {
        seen.add(R)
        const s = nb > 1.5 ? (L / nb) * Math.max(1, Math.round(nb / 2)) : L - 0.7
        if (s > s0 + 0.4 && s < s1 - 0.3) {
          const [x, z] = at(s, 0.01)
          if (!LD.some((v) => Math.abs(v[0] - x) < 14 && Math.abs(v[2] - z) < 14))
            for (let y = gy + gb + 2.6; y < gy + E - 0.4; y += 3) LD.push([x, y, z, yaw])
        }
      }
      if (!LOW && fl & 1024 && !(fg & 3) && E - gb > 7 && l > 6.5 && h1(sd * 91 + (R % 89)) < 0.5) {
        const s = h1(sd * 7) < 0.5 ? s0 + 2.9 : s1 - 2.9,
          q = [
            [-2.4, 0.2],
            [2.4, 0.2],
            [2.4, 2.4],
            [-2.4, 2.4]
          ].map(([a, b]) => at(s + a, b)),
          c = at(s, 1.2),
          g = q.map(([x, z]) => W.height(x, z)),
          y = Math.max(...g)
        if (
          y - Math.min(...g) < 0.4 &&
          !BN.some((v) => Math.hypot(v[0] - c[0], v[2] - c[1]) < 45) &&
          Math.abs(y - gy - gb) < 0.6 &&
          !W.house(...c, y + 1) &&
          !q.some(([x, z]) => W.house(x + nx * 0.3, z + nz * 0.3, y + 1))
        ) {
          const [x, z] = at(s, 0.02)
          BN.push([x, y, z, yaw])
          W.addWall([y + 2.1, ...q.flat()])
        }
      }
      if ((!LOW && !(fg & 1) && fg & 2) || (!LOW && fg & 1)) {
        const k = Math.floor(ax / CS) * 64 + Math.floor(az / CS),
          [P, K, I] = (DT.has(k) ? DT : DT.set(k, [[], [], []])).get(k),
          m = Math.max(1, Math.ceil(l / 2.5)),
          o = P.length / 3
        if (Math.abs(W.height(...at((s0 + s1) / 2, 0.4)) - gy - gb) < 1) {
          for (let j = 0; j <= m; j++)
            for (const [d, q] of [
              [-0.03, 0],
              [0.62, 1]
            ]) {
              const p = at(s0 + ((s1 - s0) * j) / m, d)
              P.push(p[0], W.height(...at(s0 + ((s1 - s0) * j) / m, Math.max(d, 0.2))) + 0.03, p[1])
              K.push(q)
            }
          for (let j = 0; j < m; j++) {
            const c = o + j * 2
            I.push(c, c + 1, c + 3, c, c + 3, c + 2)
          }
        }
      }
      if (LOW || fg & 1 || l < 1.6 || (mt === 2 && E < 4)) continue
      if (fg & 2 && h1(sd * 19) > 0.25) continue // where the pavement runs up to the wall there is no strip
      const k = Math.floor(ax / CS) * 64 + Math.floor(az / CS)
      if (!FT.has(k)) FT.set(k, [[], [], []])
      const [P, K, I] = FT.get(k),
        w = 0.42 + 0.22 * h1(sd * 11),
        n = Math.max(1, Math.ceil(l / 3))
      const seg = (a, b) => {
        const m = Math.max(1, Math.ceil((b - a) / 2)),
          hs = []
        let o = P.length / 3
        for (let j = 0; j <= m; j++) {
          const s = a + ((b - a) * j) / m
          hs.push([W.height(...at(s, 0.25)), W.height(...at(s, w))])
          for (const [d, q, u] of [
            [-0.03, 0, 0.05],
            [w, 0, 0.035],
            [w, 1, 0.06],
            [w + 0.07, 1, 0.055],
            [w + 0.075, 1, -0.05]
          ]) {
            const [x, z] = at(s, d),
              e = at(s, Math.max(d, 0.25))
            P.push(x, W.height(...e) + u, z)
            K.push(q)
          }
        }
        for (let j = 0; j < m; j++) {
          const [g0, g1] = hs[j],
            [g2, g3] = hs[j + 1]
          if (Math.max(g0, g1, g2, g3) - Math.min(g0, g1, g2, g3) < 0.42)
            for (let e = 0; e < 4; e++) {
              const c = o + j * 5 + e
              I.push(c, c + 1, c + 6, c, c + 6, c + 5)
            }
        }
      }
      if (Math.abs(W.height(...at((s0 + s1) / 2, 0.4)) - gy - gb) > 1.3) continue
      if (door > 0 && door > s0 - 1.2 && door < s1 + 1.2) {
        if (door - 1.25 - s0 > 0.6) seg(s0, door - 1.25)
        if (s1 - door - 1.25 > 0.6) seg(door + 1.25, s1)
      } else seg(s0, s1)
    }
    await rest()
  }
  const G = new THREE.Group(),
    M = []
  G.matrixAutoUpdate = false
  G.name = 'house parts'
  let bytes = 0
  const pm = propMat(),
    up = new THREE.Vector3(0, 1, 0),
    q = new THREE.Quaternion(),
    p = new THREE.Vector3(),
    one = new THREE.Vector3(1, 1, 1),
    m4 = new THREE.Matrix4()
  const add = (m, d, sh = 0) => {
    m.matrixAutoUpdate = false
    m.receiveShadow = true
    m.castShadow = false
    m.visible = false
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
    const s = m.boundingSphere || m.geometry.boundingSphere
    M.push([m, s.center, s.radius, d, sh])
    G.add(m)
  }
  const inst = async (g, L, d, sh) => {
    const by = new Map()
    for (const v of L) {
      const k = Math.floor(v[0] / CS) * 64 + Math.floor(v[2] / CS)
      by.has(k) ? by.get(k).push(v) : by.set(k, [v])
    }
    for (const a of by.values()) {
      const m = new THREE.InstancedMesh(g, pm, a.length)
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(a.length * 3).fill(1), 3)
      /* the same shader as the other plain things */ a.forEach((v, i) =>
        m.setMatrixAt(i, m4.compose(p.set(v[0], v[1], v[2]), q.setFromAxisAngle(up, v[3]), one))
      )
      m.computeBoundingSphere()
      add(m, d, sh)
      bytes += a.length * 64
      await rest()
    }
  }
  for (let k = 0; k < 3; k++) await inst(CANOPY[k](), D[k], LOW ? 90 : 230, 45)
  await inst(ladder(), LD, LOW ? 90 : 260, 45)
  if (BN.length) await inst(pen(), BN, 170, 45)
  if (FT.size) {
    const mat = patch(
      new THREE.MeshStandardMaterial({
        roughness: 0.95,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      }),
      {
        vd: 'attribute float aK; varying float vK;',
        vb: 'vK=aK;',
        fd: 'varying float vK;',
        fm: `{ float k_=step(.5,vK); vec4 d=k_>.5?pd(vW.xz*1.1+vW.y*2.,L_CONCRETE):pd(vW.xz*1.9,L_GRAVEL),n_=k_>.5?pn(vW.xz*1.1,L_CONCRETE):pn(vW.xz*1.9,L_GRAVEL); float w_=texture2D(tW,vW.xz*.11).a; vec3 c=k_>.5?d.rgb*vec3(.60,.585,.56):mix(vec3(dot(d.rgb,vec3(.3,.59,.11))),d.rgb,.6)*vec3(1.06,1.,.93)*(.95+.70*w_)*n_.w*n_.w; if(k_<.5) c=mix(c,vec3(.055,.075,.022)*(.6+.9*n_.w),smoothstep(.60,.80,texture2D(tW,vW.xz*.37+.4).b)*.7*(1.-uSnow)); // moss and a little weed between the stones
 c*=1.-.35*uWet*(1.-uSnow); diffuseColor.rgb=mix(c,vec3(.80,.835,.87),uSnow*.96); gR=mix(d.a,.5,uWet); gN=normalize(gN+vec3(n_.x,0.,n_.y)*(1.-uSnow)); gE=diffuseColor.rgb*lampL(vW,0.); }`
      },
      'house foot'
    )
    for (const [P, K, I] of FT.values()) {
      if (!I.length) continue
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g.setAttribute(
        'normal',
        new THREE.Int8BufferAttribute(
          new Int8Array(P.length).map((_, i) => (i % 3 === 1 ? 127 : 0)),
          3,
          true
        )
      )
      g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1))
      g.setIndex(I)
      add(new THREE.Mesh(g, mat), 130)
      bytes += P.length * 6
      await rest()
    }
  }
  if (DT.size) {
    // dust, sand and moss that gather where the pavement meets the wall
    const mat = patch(
      new THREE.MeshStandardMaterial({
        roughness: 0.95,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      }),
      {
        vd: 'attribute float aK; varying float vK;',
        vb: 'vK=aK;',
        fd: 'varying float vK;',
        fm: `float a=texture2D(tW,vW.xz*.23).a,b=texture2D(tW,vW.xz*1.7+.3).b,g=texture2D(tW,vW.xz*.06).b,k=1.-vK; vec3 c=mix(vec3(.082,.076,.067),vec3(.155,.143,.122),b*.7+a*.3); c=mix(c,vec3(.066,.078,.042),smoothstep(.55,.75,g*.5+b*.5)*smoothstep(.72,.98,k)*.8*(1.-uSnow)); c*=1.-.3*uWet*(1.-uSnow); diffuseColor.rgb=mix(c,vec3(.80,.835,.87),uSnow); diffuseColor.a=clamp(k*k*k*(.10+.75*a)+smoothstep(.86,1.,k)*.35+(b-.5)*.5*k*k,0.,.78)*smoothstep(0.,.12,k)*mix(1.,.8,uSnow); gE=diffuseColor.rgb*lampL(vW,0.);`
      },
      'house dust'
    )
    for (const [P, K, I] of DT.values()) {
      if (!I.length) continue
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g.setAttribute(
        'normal',
        new THREE.Int8BufferAttribute(
          new Int8Array(P.length).map((_, i) => (i % 3 === 1 ? 127 : 0)),
          3,
          true
        )
      )
      g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1))
      g.setIndex(I)
      const q_ = new THREE.Mesh(g, mat)
      q_.userData.treatAsOpaque = true
      /* lies on the ground: shaded with it, not drawn once more (cheap.js) */ add(q_, 100)
      bytes += P.length * 6
      await rest()
    }
  }
  if (PL.length) {
    const S = 1024,
      cw = 64,
      ch = 44,
      T = [...new Set(PL.map((v) => v[5]))],
      cv = document.createElement('canvas')
    cv.width = cv.height = S
    const g = cv.getContext('2d')
    g.fillStyle = '#e9e7e0'
    g.fillRect(0, 0, S, S)
    g.fillStyle = '#15171a'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const cx = Math.floor(S / cw),
      ix = new Map(
        T.slice(0, cx * Math.floor(S / ch)).map((t, i) => {
          const x = (i % cx) * cw,
            y = Math.floor(i / cx) * ch
          g.font = `700 ${t.length > 3 ? 20 : t.length > 2 ? 27 : 34}px "Helvetica Neue",Arial,sans-serif`
          g.fillText(t, x + cw / 2, y + ch / 2 + 2, cw - 8)
          g.strokeStyle = '#8a8a86'
          g.lineWidth = 2
          g.strokeRect(x + 1, y + 1, cw - 2, ch - 2)
          return [t, [x / S, y / S]]
        })
      )
    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    tex.flipY = false
    const mat = patch(
      new THREE.MeshStandardMaterial({ roughness: 0.4 }),
      {
        vd: 'attribute vec2 aU; varying vec2 vT;',
        vb: 'vT=aU;',
        fd: 'uniform sampler2D tT; varying vec2 vT;',
        uniforms: { tT: { value: tex } },
        fm: 'vec3 t_=texture2D(tT,vT).rgb; diffuseColor.rgb=t_*.8; gR=.4; gE=t_*(uNight*.55*vec3(1.,.9,.72));'
      },
      'house numbers'
    )
    const by = new Map()
    for (const v of PL)
      if (ix.has(v[5])) {
        const k = Math.floor(v[0] / 512) * 64 + Math.floor(v[2] / 512)
        if (!by.has(k)) by.set(k, [[], [], [], []])
        const [P, N, U, I] = by.get(k),
          [x, y, z, tx, tz, t] = v,
          [u, w] = ix.get(t),
          o = P.length / 3
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1]
        ]) {
          P.push(x + tx * a * 0.17, y + b * 0.117, z + tz * a * 0.17)
          N.push(-tz, 0, tx)
          U.push(u + (a > 0 ? cw / S : 0), w + (b > 0 ? 0 : ch / S))
        }
        I.push(o, o + 1, o + 2, o, o + 2, o + 3)
      }
    for (const [P, N, U, I] of by.values()) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
      g.setAttribute('aU', new THREE.Float32BufferAttribute(U, 2))
      g.setIndex(I)
      add(new THREE.Mesh(g, mat), 70)
    }
  }
  if (import.meta.env.DEV) G.where = [...D, LD, BN]
  handholds?.parts(D, LD)
  G.stats = {
    doors: D.map((d) => d.length),
    ladders: LD.length,
    pens: BN.length,
    numbers: PL.length,
    strips: FT.size,
    bytes
  }
  G.tick = (e, z) => {
    for (const [m, c, r, d, sh] of M) {
      const k = Math.max(0, c.distanceTo(e) - r) / z
      // Keep a visible batch through small changes of zoom or viewing distance.
      const retain = !LOW && !DISTANCE.focus && m.visible ? 1.06 : 1
      m.visible = k < d * DISTANCE.facades * retain
      m.castShadow = sh > 0 && !LOW && k < sh * DISTANCE.facades
    }
  }
  return G
}
