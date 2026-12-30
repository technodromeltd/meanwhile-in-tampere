import * as THREE from 'three'
import { U } from './shared.js'
import { QUAL } from './quality.js'
import { LAMPS } from './lamps.js'
// Shadows that street lamps throw from people and cars near the eye: one soft figure on the ground away from each of the two strongest lamps.
const LOW = QUAL.low,
  CAP = LOW ? 28 : 110,
  SEE = LOW ? 24 : 42,
  L2 = LOW ? 1 : 2
let mesh = null,
  A,
  B,
  near = [],
  tick = 0
function make(scene) {
  const g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  g.setAttribute('position', q.attributes.position)
  g.setIndex(q.index)
  A = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  B = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  for (const [k, a] of [
    ['iA', A],
    ['iB', B]
  ]) {
    a.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute(k, a)
  }
  g.instanceCount = 0
  // iA: feet and width (cars: negative), iB: end of the shadow and strength
  mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      vertexShader:
        'attribute vec4 iA,iB; varying vec2 v; flat varying vec2 k; void main(){ vec3 d=iB.xyz-iA.xyz; float L=max(length(d.xz),.01); vec2 e=d.xz/L; float w=abs(iA.w); vec3 p=iA.xyz+d*position.y+vec3(-e.y,0.,e.x)*position.x*w; p.y+=.035; v=vec2(position.x*w,position.y); k=vec2(iA.w,iB.w); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
      fragmentShader: `varying vec2 v; flat varying vec2 k; void main(){ float x=abs(v.x),y=v.y,a,b=.02+.09*y; if(k.x<0.){ float w=-k.x*.5; a=smoothstep(w,w*.62,x)*smoothstep(1.,.55,y); } else {
 float w=y<.48?.16+.02*y:y<.8?.235:mix(.20,.055,smoothstep(.80,.87,y)); if(y>.86) w=.105*sqrt(max(0.,1.-pow((y-.93)/.075,2.))); a=smoothstep(w+b,w-b*.6,x); a*=mix(1.,smoothstep(-.01,.05+b,x+.02),step(y,.42)*.55); a*=1.-.55*y; } a*=k.y; if(a<.01) discard; gl_FragColor=vec4(0.,0.,0.,a); }`
    })
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  mesh.name = 'lamp shadows'
  scene.add(mesh)
}
export function nightShade(scene, pos) {
  const n = U.uNight.value,
    G = window.G,
    W = LAMPS.W,
    P = G?.people
  if (n < 0.2 || !P?.p || !W?.ground) {
    if (mesh) mesh.visible = false
    return
  }
  if (!mesh) make(scene)
  mesh.visible = true
  if (tick-- <= 0) {
    tick = 20
    near = (G.traffic?.parked || [])
      .filter((c) => !c.hide && Math.abs(c.x - pos.x) < SEE && Math.abs(c.z - pos.z) < SEE)
      .slice(0, LOW ? 6 : 24)
  }
  let i = 0
  const V = P.v3,
    lamps = U.uLp.value,
    k = 0.62 * n * (1 - 0.55 * U.uWet.value)
  const cast = (x, y, z, h, w) => {
    const D = Math.hypot(x - pos.x, z - pos.z)
    if (D > SEE || Math.abs(y - pos.y) > 14) return
    let a = 0,
      b = 0,
      p = null,
      q = null,
      s = 0.0035
    for (const l of lamps) {
      if (l.w <= 0) continue
      const H = l.y - y
      if (H < h + 0.6) continue
      const d = (l.x - x) ** 2 + (l.z - z) ** 2,
        e = (l.w * H) / Math.pow(d + H * H, 1.5)
      s += e
      if (e > a) {
        b = a
        q = p
        a = e
        p = l
      } else if (e > b) {
        b = e
        q = l
      }
    }
    for (const [l, e] of L2 > 1
      ? [
          [p, a],
          [q, b]
        ]
      : [[p, a]]) {
      if (!l || i >= CAP) continue
      const dx = x - l.x,
        dz = z - l.z,
        d = Math.hypot(dx, dz),
        t = Math.min(7, (h * d) / (l.y - y - h)),
        o = (e / s) * k * Math.min(1, (SEE - D) / 8) * Math.min(1, t / 0.5)
      if (o < 0.05) continue
      const m = t + (w < 0 ? 1.1 : 0),
        X = x + (dx / d) * m,
        Z = z + (dz / d) * m,
        Y = W.ground(X, Z, y + 0.3)
      A.setXYZW(i, x, y, z, w)
      B.setXYZW(i, X, Math.abs(Y - y) < 1.2 ? Y : y, Z, o)
      i++
    }
  }
  for (const l of V?.on ? [V.live, V.act] : [P.p])
    for (const c of l || []) if ((c.e || c.still) && !c.bench) cast(c.x, c.y, c.z, 1.7, 0.95)
  const S = G.S
  if (S?.mode === 'walk') cast(S.p.x, S.p.y, S.p.z, 1.75, 0.95)
  for (const c of near) cast(c.x, c.y, c.z, 1.3, -3.6)
  mesh.geometry.instanceCount = i
  A.needsUpdate = B.needsUpdate = true
}
