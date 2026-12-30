// The entrance of Nokia Arena on Ratapihankatu: a black steel frame with six glass doors, a roof over the pavement and the name above it. Behind the glass one sees the corridor of the arena
// (a picture from its threshold, looked up by the direction of the eye, as in the market hall's door). Loaded when somebody comes near.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { propMat } from './models.js'
import { photo } from './texgpu.js'
export const DOOR = { x: 657.35, z: 519.35, yaw: -1.234 } // the middle of the straight piece of the wall, yaw looks out of the building
const W2 = 6.6,
  H = 3.35,
  F = '"Avenir Next Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif'
export class ArenaDoor {
  constructor({ scene, W, renderer, S, sky }, at = DOOR) {
    Object.assign(this, { S, sky })
    const P = [],
      BL = [0.018, 0.019, 0.021],
      ST = [0.33, 0.34, 0.35],
      GR = [0.16, 0.16, 0.16],
      b = (x0, x1, a, c, z0, z1, k = BL, e = 0) => {
        const g = new THREE.BoxGeometry(x1 - x0, c - a, z1 - z0).translate((x0 + x1) / 2, (a + c) / 2, (z0 + z1) / 2),
          n = g.attributes.position.count
        g.setAttribute(
          'color',
          new THREE.BufferAttribute(
            new Float32Array(n * 3).map((_, i) => k[i % 3]),
            3
          )
        )
        g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n).fill(e), 1))
        P.push(g)
      }
    // frame, roof, threshold mat; mullions between the doors, handles
    for (const s of [-1, 1])
      b(Math.min(s * W2, s * (W2 + 0.35)), Math.max(s * W2, s * (W2 + 0.35)), 0, H + 0.95, -0.4, 0.42)
    b(-W2 - 0.35, W2 + 0.35, H, H + 0.95, -0.4, 0.42)
    b(-W2 - 0.55, W2 + 0.55, H - 0.02, H + 0.16, 0.42, 1.55)
    b(-W2, W2, -0.35, 0.02, -0.3, 0.55, GR)
    b(-W2, W2, 2.42, 2.52, 0.06, 0.2)
    const n = 6,
      w = (W2 * 2) / n
    for (let i = 0; i <= n; i++) {
      const x = -W2 + i * w
      b(x - 0.05, x + 0.05, 0, H, 0.04, 0.2)
    }
    for (let i = 0; i < n; i++) {
      const x = -W2 + (i + 0.5) * w
      b(x - 0.035, x + 0.035, 0, 2.42, 0.06, 0.16)
      for (const s of [-1, 1]) {
        b(Math.min(x + s * 0.1, x + s * 0.13), Math.max(x + s * 0.1, x + s * 0.13), 0.75, 1.65, 0.19, 0.22, ST)
        b(
          Math.min(x + s * 0.035, x + s * (w / 2 - 0.05)),
          Math.max(x + s * 0.035, x + s * (w / 2 - 0.05)),
          0,
          0.12,
          0.07,
          0.15
        )
      }
    }
    const g = (this.g = new THREE.Group()),
      y0 = Math.max(W.ground(at.x + 1.2, at.z - 0.4), W.ground(at.x + 0.6, at.z)),
      m = new THREE.Mesh(mergeGeometries(P), propMat({ r: 0.4, m: 0.3 }))
    g.name = 'arena door'
    g.position.set(at.x + 0.21, y0, at.z - 0.073)
    g.rotation.y = at.yaw + Math.PI
    m.castShadow = m.receiveShadow = true
    // glass with the corridor behind it, the letters, the light under the roof: one surface
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 96
    {
      const q = c.getContext('2d')
      q.fillStyle = '#000'
      q.fillRect(0, 0, 1024, 96)
      q.fillStyle = '#fff'
      q.font = `700 82px ${F}`
      q.textAlign = 'center'
      q.textBaseline = 'middle'
      q.letterSpacing = '10px'
      q.fillText('NOKIA ARENA', 512, 52)
    }
    const tw = new THREE.CanvasTexture(c)
    tw.anisotropy = 8
    const q = (x0, x1, y0, y1, z, k) => {
        const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z)
        g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(4).fill(k), 1))
        return g
      },
      un = new THREE.PlaneGeometry(W2 * 2, 1.1).rotateX(Math.PI / 2).translate(0, H - 0.025, 0.98)
    un.setAttribute('k', new THREE.BufferAttribute(new Float32Array(4).fill(2), 1))
    const t = new THREE.DataTexture(new Uint8Array([60, 62, 66, 255]), 1, 1)
    t.needsUpdate = true
    const u = (this.u = {
        t: { value: t },
        w: { value: tw },
        e: { value: new THREE.Vector3() },
        s: { value: new THREE.Vector3() },
        n: { value: 0 }
      }),
      ty = Math.tan((62 * Math.PI) / 360)
    const v = new THREE.Mesh(
      mergeGeometries([q(-W2, W2, 0, H, 0.1, 0), q(-W2 * 0.62, W2 * 0.62, H + 0.25, H + 0.93, 0.43, 1), un]),
      new THREE.ShaderMaterial({
        uniforms: u,
        defines: { TX: ((ty * 1280) / 720).toFixed(4), TY: ty.toFixed(4) },
        vertexShader:
          'attribute float k; varying float K; varying vec2 U; varying vec3 P; void main(){ P=position; U=uv; K=k; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader:
          'uniform sampler2D t,w; uniform vec3 e,s; uniform float n; varying float K; varying vec2 U; varying vec3 P; void main(){ vec3 d=normalize(P-e),c; if(K<.5){ vec3 h=P+d*(8./max(.2,-d.z)); vec2 u=vec2(h.x/8.,(h.y-1.62)/8.)/vec2(TX,TY)*.5+.5; u.x=1.-abs(1.-mod(u.x,2.)); c=pow(texture2D(t,clamp(u,.004,.996)).rgb,vec3(2.))*.62; float f=pow(1.-abs(d.z),4.); c=c*(1.-f)*.86+s*(.045+.75*f); c*=.7+.3*smoothstep(0.,.4,P.y); } else if(K<1.5){ float a=texture2D(w,U).r; c=mix(vec3(.018,.019,.021)*(s*2.+.1),vec3(.86,.93,1.)*(n*2.6+s*1.1),a); } else { float l=smoothstep(.30,.36,abs(fract(U.x*6.)-.5)); c=mix(vec3(1.,.95,.86)*(.35+1.9*n),vec3(.02)*(s+.1),l*1.); c=mix(vec3(.03)*(s+.1),c,step(abs(U.y-.5),.10)); } gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
      })
    )
    g.add(m, v)
    g.updateMatrixWorld(true)
    const I = g.matrixWorld.clone().invert()
    v.onBeforeRender = (r, sc, cam) => {
      u.e.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(I)
      v.material.uniformsNeedUpdate = true
    }
    scene.add(g)
    photo(renderer, import.meta.env.BASE_URL + 'photo/arena/door.webp', 0, 0, { plain: true, flip: true, an: 4 })
      .then((x) => (u.t.value = x))
      .catch((e) => console.warn('arena door:', e.message))
  }
  frame(d) {
    this.g.visible = d < 260
    const e = this.sky.dir.y,
      l = Math.max(0, Math.min(1, (e + 0.1) / 0.5))
    this.u.s.value.set(0.5, 0.6, 0.75).multiplyScalar(0.02 + l * 0.9)
    this.u.n.value = 1 - 0.75 * l
  }
}
