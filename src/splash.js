import * as THREE from 'three'
import { U } from './shared.js'
import { COVER } from './cover.js'
import { QUAL } from './quality.js'
// Rain that lands: rings and small crowns on the ground, on decks and on the river around the eye. Each drop lives a third of a second and falls again somewhere else.
export class Splash {
  constructor(scene, W) {
    const n = (this.n = QUAL.low ? 160 : 520)
    this.W = W
    this.t = new Float32Array(n).fill(-1)
    const g = new THREE.InstancedBufferGeometry(),
      P = [],
      I = []
    for (const k of [0, 1]) {
      const b = P.length / 3
      P.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k)
      I.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
    g.setIndex(I)
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)
    this.a.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('s', this.a)
    g.instanceCount = n
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime, uA: { value: 0 }, uL: { value: new THREE.Color() } },
      vertexShader: `attribute vec4 s; uniform float uTime; varying vec4 v; void main(){ float a=clamp((uTime-abs(s.w))*3.,0.,1.),k=position.z,h=fract(s.x*7.3+s.z*3.1),w=step(s.w,0.); vec3 p=s.xyz; v=vec4(position.xy,k,a); if(k<.5){ float r=(.018+.05*h*h)*(1.-w)*sqrt(a+.03); p+=vec3(position.x*r,.012,position.y*r); } else { vec3 rt=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); float q=.008+.014*h; p+=rt*position.x*q*(.6+a)+vec3(0.,(position.y*.5+.5)*q*2.6*sin(a*3.1416),0.); } vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_Position.z-=.0006*gl_Position.w; v.w=a+step(m.z,-22.)*2.; }`,
      fragmentShader: `uniform float uA; uniform vec3 uL; varying vec4 v; void main(){ float a=v.w,o; if(v.z<.5){ float r=length(v.xy); o=smoothstep(.24,.0,abs(r-.76))*(1.-a)*(1.-a)*.42; } else { vec2 q=vec2(v.x,v.y*.5+.5); q.x+=.25*sin(q.y*5.+v.w*9.); o=smoothstep(.75-.45*q.y,.0,abs(q.x))*smoothstep(1.,.35,q.y)*(1.-a)*.5; } o*=uA; if(o<.01||a>1.) discard; gl_FragColor=vec4(uL,o); }`
    })
    this.m = new THREE.Mesh(g, m)
    this.m.frustumCulled = false
    this.m.renderOrder = 4
    this.m.visible = false
    this.m.name = 'splashes'
    scene.add(this.m)
  }
  update(p, yaw, rain, L) {
    const u = this.m.material.uniforms,
      on = (this.m.visible = rain > 0.03)
    if (!on) return
    u.uA.value = Math.min(1, rain * 1.2)
    u.uL.value.copy(L)
    const now = U.uTime.value,
      { a, t, W } = this,
      A = a.array
    for (let i = 0; i < this.n; i++)
      if (t[i] < now || t[i] > now + 2) {
        const b = yaw + (Math.random() - 0.5) * 2.2,
          d = 0.9 + 12 * Math.random() ** 0.8,
          x = p.x - Math.sin(b) * d,
          z = p.z - Math.cos(b) * d,
          w = W.water(x, z),
          g = W.ground(x, z, p.y),
          s = now + Math.random() * 0.05,
          wa = w > -90 && w > g
        t[i] = s + 0.33
        if (W.house?.(x, z, g + 1) || COVER.at(W, x, z) > g + 1.6) {
          A[i * 4 + 1] = -99
          continue
        }
        A[i * 4] = x
        A[i * 4 + 1] = wa ? w : g
        A[i * 4 + 2] = z
        A[i * 4 + 3] = wa ? -s : s
      }
    a.needsUpdate = true
  }
}
