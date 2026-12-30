import * as THREE from 'three'
import { U, patch } from './shared.js'
import { QUAL } from './quality.js'
import { pause } from './gpuq.js'
// How near the bank of the river is (shallow water in summer, the ice shelf in winter: water.js), made once from the river's own mesh; and steam over the open water, made on the first winter day.
const steamMat = () =>
  patch(
    new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }),
    {
      vd: 'attribute vec4 aS; varying vec2 vU; varying float vA; varying float vQ;', // aS: start of its life, speed, width, height
      vb: `float q=fract(uTime*aS.y+aS.x); vU=uv; vQ=aS.x; vec3 rt=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); transformed=rt*position.x*aS.z*(.7+.6*q)+vec3(.35,0.,.94)*(q-.5)*9.+vec3(0.,(position.y+.5)*aS.w*(.55+.75*q)-.25,0.); vA=smoothstep(0.,.25,q)*smoothstep(1.,.45,q);`,
      fd: 'uniform float uMist; varying vec2 vU; varying float vA; varying float vQ;',
      fm: `vec2 c=vec2((vU.x-.5)*2.,vU.y); float n=texture2D(tW,vec2(vU.x*.23+vQ*7.,vU.y*.13-uTime*.012)).a*.6+texture2D(tW,vec2(vU.x*.61+vQ*3.,vU.y*.37-uTime*.03)).a*.4; float a=smoothstep(1.,.15,abs(c.x)+(n-.5)*.9)*smoothstep(0.,.16,c.y)*smoothstep(1.,.12,c.y+(n-.5)*1.1); a*=vA*.34*smoothstep(.28,.62,n)*smoothstep(2.,11.,length(vW-cameraPosition))*uMist; if(a<.004) discard; diffuseColor.rgb=vec3(.90,.92,.94); diffuseColor.a=a; gN=vec3(0.,1.,0.); gR=1.; gE=diffuseColor.rgb*lampL(vW,1.)*.8;`
    },
    'riversteam'
  )
export async function bankMap(mesh) {
  const g = mesh.geometry,
    D = g.attributes.position.data,
    V = D.array,
    s = D.stride,
    I = g.index.array,
    x0 = -170,
    z0 = -480,
    k = QUAL.low ? 2 : 1,
    w = 360 / k,
    h = 860 / k,
    R = 16 / k,
    d = new Float32Array(w * h).fill(R),
    E = new Map()
  let t0 = performance.now()
  const rest = async () => {
    if (performance.now() - t0 > 4) {
      await pause()
      t0 = performance.now()
    }
  }
  // edges with one triangle only are the bank; the mesh is a 2 m grid that reaches about a metre under the quay
  for (let i = 0; i < I.length; i += 3) {
    if (!(i & 4095)) await rest()
    if (I[i] === I[i + 1] || V[I[i] * s + 4] < 0.5) continue
    for (let e = 0; e < 3; e++) {
      const a = I[i + e],
        b = I[i + ((e + 1) % 3)],
        q = a < b ? a * 1e6 + b : b * 1e6 + a
      E.set(q, (E.get(q) || 0) + 1)
    }
  }
  for (const [q, n] of E) {
    if (n > 1) continue
    await rest()
    const a = Math.floor(q / 1e6) * s,
      b = (q % 1e6) * s,
      X = ((V[a] + V[b]) / 2 - x0) / k,
      Z = ((V[a + 2] + V[b + 2]) / 2 - z0) / k
    if (X < -R || Z < -R || X > w + R || Z > h + R) continue
    for (let j = Math.max(0, Math.ceil(Z - R)); j <= Math.min(h - 1, Z + R); j++)
      for (let i = Math.max(0, Math.ceil(X - R)); i <= Math.min(w - 1, X + R); i++) {
        const r = Math.hypot(i + 0.5 - X, j + 0.5 - Z),
          o = j * w + i
        if (r < d[o]) d[o] = r
      }
  }
  const px = new Uint8Array(w * h)
  for (let i = 0; i < px.length; i++)
    px[i] = Math.round((1 - Math.max(0, d[i] - 1.6 / k) / R) * 255 * (d[i] < R ? 1 : 0))
  const t = new THREE.DataTexture(px, w, h, THREE.RedFormat)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  U.tBank.value = t
  U.uBk.value.set(x0, z0, 1 / 360, 1 / 860)
  return { d, w, k, x0, z0, V, s }
}
export function riverSteam(scene, { d, w, k, x0, z0, V, s }) {
  // steam: most of it below the weirs, where the water is open and torn
  const n = QUAL.low ? 50 : 190,
    A = [],
    P = [],
    c = []
  for (let i = 0; i < V.length; i += s)
    if (V[i + 4] > 0.5 && V[i] > x0 + 20 && V[i] < 180 && V[i + 2] > -330 && V[i + 2] < 350) {
      const X = ((V[i] - x0) / k) | 0,
        Z = ((V[i + 2] - z0) / k) | 0
      if (d[Z * w + X] * k > 6) {
        c.push(i)
        if (V[i + 3] > 0.12) c.push(i, i, i)
      }
    }
  if (!c.length) return null
  for (let i = 0; i < n; i++) {
    const o = c[(Math.random() * c.length) | 0]
    P.push(V[o], V[o + 1], V[o + 2])
    A.push(Math.random(), 0.03 + Math.random() * 0.035, 9 + Math.random() * 13, 2.2 + Math.random() * 3.4)
  }
  const q = new THREE.PlaneGeometry(1, 1),
    G = new THREE.InstancedBufferGeometry()
  for (const e of ['position', 'normal', 'uv']) G.setAttribute(e, q.attributes[e])
  G.setIndex(q.index)
  G.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(A), 4))
  const m = new THREE.InstancedMesh(G, steamMat(), n),
    M = new THREE.Matrix4()
  for (let i = 0; i < n; i++) m.setMatrixAt(i, M.makeTranslation(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]))
  m.frustumCulled = false
  m.receiveShadow = true
  m.renderOrder = 6
  m.name = 'river steam'
  scene.add(m)
  return m
}
// Boulders that stand out of the shallows south of Hameensilta (photo M150892969)
const stoneMat = () =>
  patch(
    new THREE.MeshStandardMaterial(),
    {
      vd: 'varying float vY;',
      vb: 'vY=(instanceMatrix*vec4(transformed,1.)).y-instanceMatrix[3].y;',
      fd: 'varying float vY;',
      fm: `vec3 c=vec3(.20,.165,.12);
#ifdef PHOTO
 c=pdg(vW.xz+vW.y*.6,L_BEDROCK,dFdx(vW.xz+vW.y*.6),dFdy(vW.xz+vW.y*.6)).rgb*vec3(.62,.54,.42);
#endif
 float n=texture2D(tW,vW.xz*.9+vW.y).b,h=vY+(n-.5)*.12; c*=.6+.7*n; c=mix(c,c*vec3(.34,.38,.20),smoothstep(.16,.03,h)); gR=mix(.45,.9,smoothstep(.04,.18,h)); c=mix(c,vec3(.75,.78,.83),uSnow*smoothstep(.3,.6,gN.y)*smoothstep(.05,.12,h)); diffuseColor.rgb=c; gE=c*lampL(vW,0.);`
    },
    'riverstone'
  )
export function riverStones(scene, { d, w, k, x0, z0, V, s }) {
  const c = [[136.6, 135.9, 0.95]],
    r = (i) => (Math.sin(i * 127.1) * 43758.5453) % 1,
    h = (i) => Math.abs(r(i))
  let q = 0
  for (let i = 0; i < V.length && c.length < 17; i += s) {
    const x = V[i],
      z = V[i + 2]
    if (z < 92 || z > 236 || V[i + 4] < 0.5 || V[i + 3] > 0.05 || h(i) > 0.02) continue
    const e = d[(((z - z0) / k) | 0) * w + (((x - x0) / k) | 0)] * k
    if (e < 3.4 || e > 8 || c.some((p) => Math.hypot(p[0] - x, p[1] - z) < 5)) continue
    c.push([x + h(i + 1), z + h(i + 2), 0.4 + 0.45 * h(i + 3)])
    if (++q > 15) break
  }
  const near = (x, z) => {
    let b = 1e9,
      y = 81.2
    for (let i = 0; i < V.length; i += s) {
      const e = (V[i] - x) ** 2 + (V[i + 2] - z) ** 2
      if (e < b) {
        b = e
        y = V[i + 1]
      }
    }
    return y
  }
  const g = new THREE.IcosahedronGeometry(1, 3),
    P = g.attributes.position,
    v = new THREE.Vector3()
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i)
    const f =
      1 +
      0.13 * Math.sin(v.x * 3.1 + v.y * 2.2) +
      0.09 * Math.sin(v.z * 4.3 - v.x * 2.7 + 1) +
      0.05 * Math.sin(v.y * 7 + v.z * 5)
    P.setXYZ(i, v.x * f, v.y * f * 0.72, v.z * f * 0.8)
    v.set(v.x * f, v.y * f * 1.3, v.z * f * 1.2).normalize()
    g.attributes.normal.setXYZ(i, v.x, v.y, v.z)
  }
  const m = new THREE.InstancedMesh(g, stoneMat(), c.length),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    S = new THREE.Vector3()
  c.forEach(([x, z, a], i) =>
    m.setMatrixAt(
      i,
      M.compose(v.set(x, near(x, z) - a * 0.16, z), Q.setFromAxisAngle(S.set(0, 1, 0), i * 2.4), S.set(a, a, a))
    )
  )
  m.computeBoundingSphere()
  m.receiveShadow = m.castShadow = true
  m.name = 'river stones'
  scene.add(m)
  return m
}
