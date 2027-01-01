import * as T from 'three'
import { U, patch } from '../../shared.js'
import { STONES, SEAM } from './rules.js'

// What one sees of the water: rings, drops, the stones with their wake, and the seam where slow water meets the stream.
const V = T.Vector3
export function makeWater(at, Y, flow) {
  const group = new T.Group()
  // ---- rings
  const N = 26,
    quad = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    g = new T.InstancedBufferGeometry()
  for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, quad.attributes[k])
  g.setIndex(quad.index)
  const A = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4)
  A.setUsage(T.DynamicDrawUsage)
  g.setAttribute('aR', A)
  const rings = new T.InstancedMesh(
      g,
      patch(
        new T.MeshStandardMaterial({ transparent: true, depthWrite: false }),
        {
          vd: 'attribute vec4 aR; varying vec2 vU; varying vec4 vR;',
          vb: 'vU=uv*2.-1.; vR=aR;',
          fd: 'varying vec2 vU; varying vec4 vR;',
          fm: `float r=length(vU),k=vR.x; r+=(texture2D(tW,vW.xz*.35).a-.5)*.07; float a=0.;
 for(int i=0;i<3;i++){ float q=k-float(i)*.17; if(q>0.) a+=(smoothstep(.055+.03*k,.0,abs(r-q*.96))-.55*smoothstep(.05+.03*k,.0,abs(r-q*.96+.07)))*(1.-float(i)*.27); }
 float l=a*(1.-k)*(1.-k*.5)*smoothstep(1.,.86,r)*vR.y*(.35+.65*smoothstep(.35,.65,texture2D(tW,vW.xz*.8+uTime*.05).a+.12*vU.x)); diffuseColor.rgb=l>0.?vec3(.80,.84,.85):vec3(.01,.014,.016); diffuseColor.a=min(.62,abs(l))*(.42+.58*smoothstep(2.5,9.,length(vW-cameraPosition))); if(diffuseColor.a<.01) discard; gR=.5; gN=vec3(0.,1.,0.); gE=diffuseColor.rgb*(lampL(vW,0.)*.8+vec3(.05)*uNight);`
        },
        'troutring'
      ),
      N
    ),
    M = new T.Matrix4(),
    live = []
  rings.frustumCulled = false
  rings.renderOrder = 5
  let turn = 0
  for (let i = 0; i < N; i++) {
    rings.setMatrixAt(i, M.makeScale(0, 0, 0))
    live.push({ age: 9, life: 1, size: 1, v: 0, x: 0, z: 0 })
  }
  // ---- drops
  const D = 90,
    dp = new T.BufferAttribute(new Float32Array(D * 3), 3),
    dg = new T.BufferGeometry(),
    dv = Array.from({ length: D }, () => ({ t: 0, v: new V() }))
  dp.array.fill(-99)
  dg.setAttribute('position', dp)
  const round = document.createElement('canvas')
  round.width = round.height = 32
  const c = round.getContext('2d'),
    gr = c.createRadialGradient(15, 12, 1, 16, 16, 15)
  gr.addColorStop(0, '#fff')
  gr.addColorStop(0.5, '#cfdde0c0')
  gr.addColorStop(1, '#cfdde000')
  c.fillStyle = gr
  c.fillRect(0, 0, 32, 32)
  const drops = new T.Points(
    dg,
    new T.PointsMaterial({ map: new T.CanvasTexture(round), size: 0.019, transparent: true, depthWrite: false })
  )
  drops.frustumCulled = false
  drops.renderOrder = 7
  let dn = 0
  // ---- where the cast will land
  const mark = new T.Mesh(
    new T.RingGeometry(0.42, 0.5, 40).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false })
  )
  mark.renderOrder = 5
  mark.visible = false
  // ---- stones: only their heads stand out
  const ball = new T.IcosahedronGeometry(1, 3),
    P = ball.attributes.position,
    v = new V()
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i)
    const f =
      1 +
      0.15 * Math.sin(v.x * 3.3 + v.y * 2.4) +
      0.1 * Math.sin(v.z * 4.1 - v.x * 2.9 + 1) +
      0.05 * Math.sin(v.y * 7.3 + v.z * 5) +
      0.03 * Math.sin(v.x * 13 + v.z * 11)
    P.setXYZ(i, v.x * f, v.y * f * 0.6, v.z * f * 0.78)
  }
  ball.computeVertexNormals()
  const stones = new T.InstancedMesh(
    ball,
    patch(
      new T.MeshStandardMaterial(),
      {
        vd: 'varying float vY;',
        vb: `vY=(instanceMatrix*vec4(transformed,1.)).y-${Y.toFixed(3)};`,
        fd: 'varying float vY;',
        fm: `vec3 c=vec3(.22,.20,.17); vec2 u=vW.xz+vec2(vW.y*.7,vW.y*.4);
#ifdef PHOTO
 c=pdg(u,L_BEDROCK,dFdx(u),dFdy(u)).rgb*vec3(.66,.62,.55);
#endif
 float n=texture2D(tW,vW.xz*.9+vW.y).b,h=vY+(n-.5)*.10; c*=.55+.8*n; c=mix(c*vec3(.36,.38,.24),c,smoothstep(.05,.22,h)); gR=mix(.28,.88,smoothstep(.06,.22,h)); float s=uSnow*smoothstep(.45,.75,gN.y+(n-.5)*.3)*smoothstep(.12,.2,h); c=mix(c,vec3(.78,.81,.86),s); gR=mix(gR,.9,s); diffuseColor.rgb=c; gE=c*lampL(vW,0.);`
      },
      'troutstone'
    ),
    STONES.length
  )
  const q = new T.Quaternion(),
    up = new V(0, 1, 0)
  STONES.forEach(([o, f, s], i) => {
    const p = at(o, f)
    stones.setMatrixAt(
      i,
      M.compose(new V(p.x, Y - 0.22 * s, p.z), q.setFromAxisAngle(up, i * 2.1 + 0.4), new V(s, s * 1.06, s))
    )
  })
  stones.computeBoundingSphere()
  stones.castShadow = stones.receiveShadow = true
  // ---- foam that the stream carries: two lines behind every stone, a collar before it, and the seam itself
  const pos = [],
    uv = [],
    str = [],
    idx = [],
    ribbon = (n, f) => {
      const b = pos.length / 3
      for (let i = 0; i <= n; i++) {
        const { o, d, w, a } = f(i / n)
        for (const k of [-1, 0, 1]) {
          const p = at(o + k * w, d)
          pos.push(p.x, Y + 0.022, p.z)
          uv.push(o + k * w, d)
          str.push(k ? 0 : a)
        }
        if (i < n)
          for (const k of [0, 1]) {
            const j = b + i * 3 + k
            idx.push(j, j + 1, j + 3, j + 1, j + 4, j + 3)
          }
      }
    }
  for (const [o, f, s] of STONES) {
    for (const k of [-1, 1])
      ribbon(14, (t) => ({
        o: o + k * s * (0.55 + 0.75 * Math.sqrt(t) + 0.12 * Math.sin(t * 9 + o)),
        d: f - s * 0.75 + t * (4.5 + 5 * s),
        w: 0.16 + 0.34 * t * s + 0.1 * s,
        a: (1 - t) ** 1.3 * 1.15 * Math.min(1, t * 8 + 0.3)
      }))
    ribbon(10, (t) => ({
      o: o + (t * 2 - 1) * s * 1.02,
      d: f - s * 0.74 + 0.9 * s * (t * 2 - 1) ** 2,
      w: 0.17 * s + 0.05,
      a: 0.95
    }))
  }
  ribbon(40, (t) => ({
    o: SEAM + 0.7 * Math.sin(t * 7) + 0.35 * Math.sin(t * 17 + 1),
    d: -24 + 42 * t,
    w: 0.75 + 0.3 * Math.sin(t * 11),
    a: 0.6 * Math.min(1, 6 * t, 6 * (1 - t))
  }))
  const fg = new T.BufferGeometry()
  fg.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  fg.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  )
  fg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  fg.setAttribute('aS', new T.Float32BufferAttribute(str, 1))
  fg.setIndex(idx)
  const foam = new T.Mesh(
    fg,
    patch(
      new T.MeshStandardMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide }),
      {
        vd: 'attribute float aS; varying vec2 vU; varying float vS;',
        vb: 'vU=uv; vS=aS;',
        fd: 'varying vec2 vU; varying float vS;',
        fm: `vec2 p=vU; float t=uTime,sp=.55; p.x+=(texture2D(tW,vec2(vU.x*.06,vU.y*.05-t*.02)).a-.5)*1.3; vec2 a=vec2(p.x,p.y-t*sp);
 float n=texture2D(tW,a*vec2(.33,.16)).a*.5+texture2D(tW,a*vec2(.9,.41)+.3).b*.5,f=texture2D(tW,a*vec2(2.3,1.3)).b;
 float cov=smoothstep(.66-.30*vS,.90-.26*vS,n+.42*(f-.5)+.05)*smoothstep(0.,.34,vS); diffuseColor.rgb=vec3(.62,.66,.66)*(.6+.55*f); diffuseColor.a=cov*.55*(.55+.45*f); if(diffuseColor.a<.01) discard; gR=.75; gN=vec3(0.,1.,0.); gE=diffuseColor.rgb*lampL(vW,0.)*.8;`
      },
      'troutfoam'
    )
  )
  foam.renderOrder = 4
  foam.receiveShadow = true
  group.add(rings, drops, mark, stones, foam)
  const api = {
    group,
    mark,
    /** a ring that grows to `size` metres in `life` seconds */
    ring(x, z, size = 1, life = 2, strength = 0.8) {
      Object.assign(live[(turn = (turn + 1) % N)], { age: 0, life, size, x, z, v: strength })
    },
    /** drops thrown up at a place */
    spray(x, y, z, n = 12, up = 2, wide = 0.9) {
      for (let i = 0; i < n; i++) {
        dn = (dn + 1) % D
        const a = Math.random() * 6.283,
          r = wide * Math.random()
        dp.setXYZ(dn, x + Math.cos(a) * 0.06, y, z + Math.sin(a) * 0.06)
        dv[dn].v.set(Math.cos(a) * r, up * (0.35 + 0.65 * Math.random()), Math.sin(a) * r)
        dv[dn].t = 1.4
      }
    },
    splash(x, z, size = 1) {
      api.ring(x, z, 0.9 * size, 1.9, 0.95)
      api.ring(x, z, 0.5 * size, 1.1, 0.8)
      api.spray(x, Y + 0.03, z, Math.round(9 * size), 1.5 + size * 0.9, 0.7 * size)
    },
    update(dt) {
      live.forEach((r, i) => {
        if (r.age > 5) return
        r.age += dt / r.life
        r.x += flow.x * 0.4 * dt
        r.z += flow.z * 0.4 * dt
        if (r.age >= 1) {
          r.age = 9
          M.makeScale(0, 0, 0)
        } else M.makeScale(r.size, 1, r.size).setPosition(r.x, Y + 0.03, r.z)
        rings.setMatrixAt(i, M)
        A.setXYZW(i, Math.sqrt(Math.min(1, r.age)), r.v, 0, 0)
      })
      rings.instanceMatrix.needsUpdate = A.needsUpdate = true
      for (let i = 0; i < D; i++) {
        const d = dv[i]
        if (d.t <= 0) continue
        d.t -= dt
        d.v.y -= 9.8 * dt
        const y = dp.getY(i) + d.v.y * dt
        if (y < Y || d.t <= 0) {
          if (y < Y && Math.random() < 0.25) api.ring(dp.getX(i), dp.getZ(i), 0.14, 0.7, 0.5)
          dp.setY(i, -99)
          d.t = 0
        } else dp.setXYZ(i, dp.getX(i) + d.v.x * dt, y, dp.getZ(i) + d.v.z * dt)
      }
      dp.needsUpdate = true
      drops.material.color.setScalar(0.8 - 0.62 * U.uNight.value)
    },
    still() {
      for (const r of live) r.age = 9
      for (let i = 0; i < N; i++) rings.setMatrixAt(i, M.makeScale(0, 0, 0))
      rings.instanceMatrix.needsUpdate = true
      for (const d of dv) d.t = 0
      dp.array.fill(-99)
      dp.needsUpdate = true
      mark.visible = false
    }
  }
  return api
}
