// Winter: the groomed ski tracks of the map (photo/nature/ski.json), a band of pressed snow with the ribs of the machine and the two grooves of the classic track.
// A strip that lies on the ground of a square; made when one comes near, only in winter.
import * as THREE from 'three'
import { U, patch } from '../shared.js'
import { pause } from '../gpuq.js'
const { hypot, max, min } = Math
export class Ski {
  constructor(N) {
    this.N = N
    this.O = N.O
    this.k = 0
    this.m = new Map()
  }
  mat() {
    return (this.mt ||= patch(
      new THREE.MeshStandardMaterial({
        roughness: 0.8,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4
      }),
      {
        vd: 'attribute vec4 aS; varying vec4 vS;',
        vb: 'vS=aS;',
        fd: 'varying vec4 vS;',
        fm: `
 float ds=distance(vW,cameraPosition),px=max(length(dFdx(vW)),length(dFdy(vW))),n1=texture2D(tW,vW.xz*.31).a,n2=texture2D(tW,vW.xz*2.3).b,n3=texture2D(tW,vW.xz*.043).a,ed=vS.z*.5-abs(vS.x),al=smoothstep(0.,.28,ed+(n1-.5)*.35);
 vec3 c=vec3(.755,.795,.845)*(.93+.10*n1+.06*n2); float s=0.,rib=sin(vS.x*6.2832/.032),vis=smoothstep(.016,.004,px); c*=1.+.05*rib*vis; s+=cos(vS.x*6.2832/.032)*.28*vis;
 if(vS.w>.5) for(int i=0;i<2;i++){ float o_=vS.z*.5-.62; if(i==1){ if(vS.z>3.) continue; o_=-o_; } float q=abs(vS.x-o_)-.115,e=smoothstep(.040+px*.6,.028-px*.3,abs(q))*min(1.,.06/px); c=mix(c,vec3(.50,.56,.66)*(.9+.2*n2),e*.8); s+=e*sign(q)*.9*step(.012,abs(q)); }
 c*=1.-.10*smoothstep(.52,.70,n3); al*=smoothstep(170.,120.,ds)*smoothstep(.4,.7,uSnow); if(al<.01) discard; gN=normalize(gN+vec3((n1-.5)*.10,0.,(n2-.5)*.10)); gR=.72; diffuseColor=vec4(c*(1.-.10*abs(s)*.3),al); gE=c*lampL(vW,0.);`
      },
      'skitrack'
    ))
  }
  async make(t) {
    const J = await (this.j ||= fetch(import.meta.env.BASE_URL + 'photo/nature/ski.json')
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}))),
      L = J[t.k]
    this.m.set(t, null)
    if (!L) return
    const P = [],
      S = [],
      I = [],
      W = this.O.W,
      Y = (x, z) => {
        const h = t.height(x, z),
          w = this.N.level(t, x, z)
        return (w > h ? w + 0.05 : h) + 0.045
      }
    let T0 = performance.now()
    for (const l of L) {
      const w = l[0] / 10,
        n = (l.length - 2) / 2
      let d = 0
      for (let i = 0; i < n; i++) {
        const x = t.x0 + l[2 + i * 2] / 10,
          z = t.z0 + l[3 + i * 2] / 10,
          a = max(0, i - 1),
          b = min(n - 1, i + 1)
        let dx = l[2 + b * 2] - l[2 + a * 2],
          dz = l[3 + b * 2] - l[3 + a * 2]
        const q = hypot(dx, dz) || 1
        dx /= q
        dz /= q
        if (i) d += hypot(l[2 + i * 2] - l[i * 2], l[3 + i * 2] - l[1 + i * 2]) / 10
        for (let k = -2; k <= 2; k++) {
          const u = (k / 4) * w,
            X = x - dz * u,
            Z = z + dx * u
          P.push(X, Y(X, Z), Z)
          S.push(u, d, w, l[1])
        }
        if (i) {
          const o = P.length / 3 - 10
          for (let k = 0; k < 4; k++) I.push(o + k, o + k + 5, o + k + 1, o + k + 1, o + k + 5, o + k + 6)
        }
        if (performance.now() - T0 > 2.5) {
          await pause()
          T0 = performance.now()
          if (t.state !== 'shown') {
            this.m.delete(t)
            return
          }
        }
      }
    }
    const G = new THREE.BufferGeometry()
    G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    G.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4))
    G.setIndex(I)
    G.computeVertexNormals()
    const a = G.attributes.normal.array
    for (let i = 0; i < a.length; i += 3)
      if (a[i + 1] < 0) {
        a[i] *= -1
        a[i + 1] *= -1
        a[i + 2] *= -1
      }
    G.computeBoundingSphere()
    const m = new THREE.Mesh(G, this.mat())
    m.material.side = THREE.DoubleSide
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    m.renderOrder = 1
    m.name = 'ski tracks'
    this.O.group.add(m)
    m.updateMatrixWorld(true)
    this.m.set(t, m)
  }
  update(p) {
    const on = U.uSnow.value > 0.5
    if (!on) {
      if (this.on) for (const t of [...this.m.keys()]) this.drop(t)
      this.on = false
      return
    }
    this.on = true
    if (this.busy) return
    for (const t of this.O.tiles.values()) {
      if (
        t.state !== 'shown' ||
        !t.nat ||
        this.m.has(t) ||
        hypot(max(t.x0 - p.x, p.x - t.x0 - 256, 0), max(t.z0 - p.z, p.z - t.z0 - 256, 0)) > 190
      )
        continue
      this.busy = true
      this.make(t)
        .catch((e) => this.O.bad('ski', t, e))
        .finally(() => {
          this.busy = false
        })
      break
    }
  }
  drop(t) {
    const m = this.m.get(t)
    if (m) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    this.m.delete(t)
  }
}
