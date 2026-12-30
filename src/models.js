import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U, patch } from './shared.js'
import { PH } from './materials.js'
const LEAF = 'vec3(.80,.53,.88)',
  LEAFF = 'vec3(.92,.47,.98)' // summer broadleaf (close, far) measured against July photos: olive, not neon; only with the photographic light
const V = (x, y, z) => new THREE.Vector3(x, y, z)
export function seeded(s) {
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}
const paint = (g, r, gg, b, e = 0) => {
  const n = g.attributes.position.count,
    c = new Float32Array(n * 3),
    a = new Float32Array(n).fill(e)
  for (let i = 0; i < n; i++) {
    c[i * 3] = r
    c[i * 3 + 1] = gg
    c[i * 3 + 2] = b
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  g.setAttribute('aE', new THREE.BufferAttribute(a, 1))
  return g.index ? g.toNonIndexed() : g
}
export const boxg = (w, h, d, x, y, z, c, e) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c, e)
const cyl = (r0, r1, h, n, x, y, z, c, e) =>
  paint(new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z), ...c, e)
const strip = (g) => {
  if (g.index) g = g.toNonIndexed()
  for (const k of Object.keys(g.attributes))
    if (!['position', 'normal', 'uv', 'color', 'aE'].includes(k)) g.deleteAttribute(k)
  return g
}
export const merge = (a) => mergeGeometries(a.map(strip))
// ------------------------------------------------------------------ trees
function leafTex(kind) {
  const S = 256,
    c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d'),
    r = seeded(kind * 97 + 5)
  g.clearRect(0, 0, S, S)
  if (kind < 2) {
    for (let k = 0; k < (kind ? 95 : 120); k++) {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * 108,
        x = 128 + Math.cos(a) * d,
        y = 128 + Math.sin(a) * d,
        s = kind ? 11 + r() * 8 : 7 + r() * 5,
        l = 24 + r() * 22
      g.save()
      g.translate(x, y)
      g.rotate(r() * 6.28)
      g.fillStyle = kind
        ? `hsl(${88 + r() * 18},${42 + r() * 14}%,${l}%)`
        : `hsl(${76 + r() * 18},${44 + r() * 14}%,${l + 5}%)`
      g.beginPath()
      g.moveTo(0, -s)
      g.bezierCurveTo(s * 0.9, -s * 0.5, s * 0.7, s * 0.6, 0, s)
      g.bezierCurveTo(-s * 0.7, s * 0.6, -s * 0.9, -s * 0.5, 0, -s)
      g.fill()
      g.strokeStyle = 'rgba(20,30,5,.35)'
      g.lineWidth = 1
      g.beginPath()
      g.moveTo(0, -s)
      g.lineTo(0, s)
      g.stroke()
      g.restore()
    }
  } else {
    g.lineCap = 'round'
    const needle = (x, y, a, l) => {
      g.strokeStyle =
        kind === 2
          ? `hsl(${98 + r() * 22},${30 + r() * 14}%,${13 + r() * 15}%)`
          : `hsl(${92 + r() * 24},${26 + r() * 14}%,${20 + r() * 18}%)`
      g.lineWidth = 2 + r()
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
      g.stroke()
    }
    if (kind === 2)
      for (let b = -5; b <= 5; b++) {
        const L = 116 - Math.abs(b) * 9
        for (let t = 0; t < L; t += 3.4) {
          const x = 128 + b * 0.2 * t * 0.95 + b * 2,
            y = 250 - t * 2 * (1 - Math.abs(b) * 0.045)
          for (const s of [-1, 1]) needle(x, y, -Math.PI / 2 + b * 0.2 + s * (0.7 + r() * 0.35), 13 + r() * 9)
        }
      }
    else
      for (let k = 0; k < 30; k++) {
        const a = r() * 6.28,
          d = Math.sqrt(r()) * 84,
          x = 128 + Math.cos(a) * d,
          y = 128 + Math.sin(a) * d
        for (let n = 0; n < 26; n++) needle(x, y, r() * 6.28, 18 + r() * 18)
      }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  // coverage-preserving colour bleed so mipmaps do not darken
  const d = g.getImageData(0, 0, S, S),
    a = d.data
  let R = 0,
    G = 0,
    B = 0,
    n = 0
  for (let i = 0; i < a.length; i += 4)
    if (a[i + 3] > 200) {
      R += a[i]
      G += a[i + 1]
      B += a[i + 2]
      n++
    }
  for (let i = 0; i < a.length; i += 4)
    if (a[i + 3] < 8) {
      a[i] = R / n
      a[i + 1] = G / n
      a[i + 2] = B / n
      a[i + 3] = 1
    }
  g.putImageData(d, 0, 0)
  return t
}
function treeGeo(kind) {
  const r = seeded(kind * 331 + 17),
    wood = [],
    P = [],
    N = [],
    UV = [],
    center = V(0, kind === 3 ? 10 : 8, 0)
  const limb = (a, b, r0, r1, n = 5) => {
    const d = b.clone().sub(a),
      l = d.length(),
      g = new THREE.CylinderGeometry(r1, r0, l, n, 1, true)
    g.translate(0, l / 2, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()))
    g.translate(a.x, a.y, a.z)
    wood.push(g.toNonIndexed())
  }
  const card = (c, s, q, h = s, sph = 0.75) => {
    const e = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ].map(([x, y]) =>
        V((x * s) / 2, (y * h) / 2, 0)
          .applyQuaternion(q)
          .add(c)
      ),
      n0 = V(0, 0, 1).applyQuaternion(q)
    if (n0.y < 0) n0.negate()
    for (const k of [0, 1, 2, 0, 2, 3]) {
      P.push(e[k].x, e[k].y, e[k].z)
      const n = e[k].clone().sub(center)
      n.y *= 0.8
      n.normalize()
        .lerp(n0, 1 - sph)
        .normalize()
      N.push(n.x, n.y, n.z)
      UV.push(k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0)
    }
  }
  const rq = () =>
    new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 2.2, r() * 6.28, (r() - 0.5) * 1.4))
  if (kind < 2) {
    // broadleaf
    const grow = (p, d, l, rad, dep) => {
      const q = p.clone().addScaledVector(d, l)
      limb(p, q, rad, rad * 0.68, dep > 2 ? 7 : dep > 0 ? 4 : 3)
      if (dep <= 1)
        for (let k = 0; k < (dep ? 2 : 3); k++) {
          const c = p
            .clone()
            .lerp(q, 0.4 + r() * 0.75)
            .add(V((r() - 0.5) * 1.2, (r() - 0.5) * 1, (r() - 0.5) * 1.2))
          card(c, 1.7 + r() * 0.9, rq())
        }
      if (dep === 0) {
        for (let t = 0; t < 5; t++) {
          const c = p.clone().lerp(q, 0.25 + t * 0.18),
            e = c
              .clone()
              .add(d.clone().multiplyScalar(0.8))
              .add(V((r() - 0.5) * 1.7, r() * 0.7, (r() - 0.5) * 1.7))
          limb(c, e, 0.016, 0.006, 3)
        }
        return
      }
      const n = dep > 2 ? 4 : 3
      const off = r() * 6.28
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * 6.28 + r() * 0.5,
          sp = kind ? 0.75 : 0.5,
          nd = d
            .clone()
            .multiplyScalar(1)
            .add(V(Math.cos(a) * sp, kind ? 0.12 : 0.3, Math.sin(a) * sp))
            .normalize()
        grow(q, nd, l * (0.68 + r() * 0.16), rad * 0.62, dep - 1)
      }
      if (dep > 1)
        grow(
          q,
          d
            .clone()
            .add(V((r() - 0.5) * 0.25, 0.15, (r() - 0.5) * 0.25))
            .normalize(),
          l * 0.78,
          rad * 0.66,
          dep - 1
        )
    }
    grow(V(0, -0.3, 0), V(0.02, 1, 0.01).normalize(), kind ? 3.1 : 4, kind ? 0.24 : 0.17, 3)
    for (let k = 0; k < (kind ? 150 : 120); k++) {
      const a = r() * 6.28,
        u = r() * 2 - 1,
        s = Math.sqrt(1 - u * u),
        q = 0.55 + 0.45 * Math.cbrt(r()),
        taper = 1 - Math.max(0, u) * (kind ? 0.15 : 0.45)
      card(
        V(
          Math.cos(a) * s * q * (kind ? 3.7 : 2.5) * taper,
          (kind ? 8.6 : 9.6) + u * q * (kind ? 4.3 : 5.6),
          Math.sin(a) * s * q * (kind ? 3.7 : 2.5) * taper
        ),
        1.6 + r() * 0.9,
        rq()
      )
    }
  } else if (kind === 2) {
    // spruce
    const H = 16
    limb(V(0, -0.3, 0), V(0, H, 0), 0.24, 0.02, 7)
    for (let y = 0.9; y < H; y += 0.52) {
      const f = 1 - y / H,
        L = 0.35 + 3.3 * Math.pow(f, 0.85),
        n = Math.max(3, Math.round(5 + f * 3)),
        o = r() * 6
      for (let k = 0; k < n; k++) {
        const a = o + (k / n) * 6.28 + r() * 0.3,
          l = L * (0.85 + r() * 0.3),
          dr = -0.28 - 0.25 * f,
          m = new THREE.Matrix4().makeBasis(
            V(-Math.sin(a), 0, Math.cos(a)),
            V(Math.cos(a) * Math.cos(dr), Math.sin(dr), Math.sin(a) * Math.cos(dr)),
            V(-Math.cos(a) * Math.sin(dr), Math.cos(dr), -Math.sin(a) * Math.sin(dr))
          )
        center.set(0, y - 1.5, 0)
        card(
          V(Math.cos(a) * l * 0.5, y + Math.sin(dr) * l * 0.5, Math.sin(a) * l * 0.5),
          l * 0.92,
          new THREE.Quaternion().setFromRotationMatrix(m),
          l * 1.08,
          0.5
        )
      }
    }
  } else {
    // pine
    const H = 15
    limb(V(0, -0.3, 0), V(0.15, H * 0.6, 0.1), 0.26, 0.17, 7)
    limb(V(0.15, H * 0.6, 0.1), V(0, H, 0), 0.17, 0.04, 6)
    for (let y = H * 0.52; y < H; y += 0.75) {
      const f = (H - y) / (H * 0.48),
        n = 4,
        o = r() * 6
      for (let k = 0; k < n; k++) {
        const a = o + (k / n) * 6.28,
          l = 0.7 + 2.3 * Math.sin(Math.min(1, f * 1.3 + 0.12) * 1.9) * (0.7 + r() * 0.5),
          e = V(Math.cos(a) * l, y + l * 0.28, Math.sin(a) * l)
        limb(V(0.05, y, 0.03), e, 0.05, 0.02, 3)
        card(e, 2 + r() * 0.6, rq())
        card(
          e
            .clone()
            .lerp(V(0, y, 0), 0.35)
            .add(V(0, 0.3, 0)),
          1.9,
          rq()
        )
      }
    }
  }
  const w = mergeGeometries(wood),
    l = new THREE.BufferGeometry()
  l.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  l.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  l.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2))
  return [w, l]
}
const windV =
  'float wp_=instanceMatrix[3][0]*.13+instanceMatrix[3][2]*.17; float wk=max(0.,transformed.y-2.)*.011*uWind; transformed.x+=sin(uTime*1.3+wp_+transformed.y*.25)*wk; transformed.z+=cos(uTime*1.05+wp_*1.4+transformed.x*.4)*wk*.7;'
export class Trees {
  constructor(renderer, scene, W) {
    this.W = W
    this.scene = scene
    const T = W.trees,
      n = T.length / 4
    this.n = n
    this.y = new Float32Array(n)
    for (let i = 0; i < n; i++) this.y[i] = W.height(T[i * 4], T[i * 4 + 1])
    this.R = 105
    this.last = V(1e9, 0, 0)
    const barkC = [
      'vec3(.72,.71,.68)',
      'vec3(.17,.145,.12)',
      'vec3(.17,.125,.10)',
      'mix(vec3(.20,.15,.12),vec3(.42,.21,.10),smoothstep(5.,9.,vH))'
    ]
    this.kinds = [0, 1, 2, 3].map((k) => {
      const [w, l] = treeGeo(k),
        tex = leafTex(k),
        cap = 900
      const wm = patch(
        new THREE.MeshStandardMaterial({ roughness: 0.95 }),
        {
          vd: 'varying float vH; varying vec3 vL;',
          vb: 'vH=position.y; vL=position;' + windV,
          fd: 'varying float vH; varying vec3 vL;',
          fm: `float a=atan(vL.z,vL.x)*.5; float q=texture2D(tW,vec2(a*2.,vL.y*${k ? '.35' : '.9'})).a,q2=texture2D(tW,vec2(a*3.,vL.y*.12)).b; diffuseColor.rgb=${barkC[k]}*(.55+.8*q); ${k ? '' : 'diffuseColor.rgb*=mix(1.,.12,smoothstep(.60,.70,q)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.08,.07),smoothstep(5.5,9.,vH)*.85);'} gN=normalize(gN+vec3(q-.5,0.,q2-.5)*.5); if(gN.y>.15) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.89,.95),uSnow*smoothstep(.15,.5,gN.y)); gE=diffuseColor.rgb*lampL(vW,vH*.6);`
        },
        'bark' + k
      )
      const lm = patch(
        new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75 }),
        {
          vb: windV + (k < 2 ? 'transformed*=step(uSnow,.5);' : ''),
          fm: `vec3 n0=normalize(vWN); gN=n0; float hu=h2(floor(vW.xz*.09)); diffuseColor.rgb*=mix(vec3(.74,.60,.80),vec3(.98,.70,.80),hu)*.74${PH.on && k < 2 ? '*' + LEAF + '*mix(.8,1.12,h2(floor(vW.xz*.09)+7.))' : ''}; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.87,.94),uSnow*smoothstep(.25,.95,n0.y*.9+(texture2D(tW,vW.xz*.31+vW.y*.17).b-.5)*1.7+.12)*.8); gE=diffuseColor.rgb*lampL(vW,max(0.,vW.y-uHb));`.replace(
            'vW.y-uHb',
            '0.'
          ),
          post: 'vec3 vd_=normalize(vW-cameraPosition); outgoingLight+=diffuseColor.rgb*directionalLights[0].color*pow(max(0.,dot((viewMatrix*vec4(vd_,0.)).xyz,directionalLights[0].direction)),3.)*.10;'
        },
        'leaf' + (k < 2 ? 1 : 2)
      )
      const mk = (g, m) => {
        const q = new THREE.InstancedMesh(g, m, cap)
        q.castShadow = q.receiveShadow = true
        q.frustumCulled = false
        q.count = 0
        scene.add(q)
        return q
      }
      return {
        w,
        l,
        wm: mk(w, wm),
        lm: mk(l, lm),
        tex,
        dm: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.42 })
      }
    })
    this.kinds.forEach((k, i) => {
      if (i < 2)
        k.dm.onBeforeCompile = (s) => {
          s.uniforms.uSnow = U.uSnow
          s.vertexShader =
            'uniform float uSnow;\n' +
            s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed*=step(uSnow,.5);')
        }
      k.lm.customDepthMaterial = k.dm
    })
    this.bake(renderer)
    this.far()
  }
  bake(r) {
    // render each species to an impostor atlas: 4 species x (summer, winter)
    const S = 256,
      rt = new THREE.WebGLRenderTarget(S * 4, S * 4, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        colorSpace: THREE.NoColorSpace
      }),
      cam = new THREE.OrthographicCamera(-5, 5, 18, -0.5, 0.1, 60)
    cam.position.set(0, 0, 30)
    rt.texture.anisotropy = 4
    const old = r.getClearColor(new THREE.Color()),
      oa = r.getClearAlpha(),
      tm = r.toneMapping
    r.toneMapping = THREE.NoToneMapping
    r.setRenderTarget(rt)
    r.setClearColor(0x33401f, 0)
    r.clear()
    r.autoClear = false
    const bc = [0xb0aea8, 0x4a4038, 0x4a3c34, 0x6a4a36]
    this.kinds.forEach((k, i) => {
      for (const w of [0, 1]) {
        const s = new THREE.Scene(),
          a = new THREE.Mesh(k.w, new THREE.MeshBasicMaterial({ color: bc[i] })),
          b = new THREE.Mesh(
            k.l,
            new THREE.ShaderMaterial({
              side: THREE.DoubleSide,
              uniforms: { t: { value: k.tex } },
              vertexShader:
                'varying vec2 u; varying vec3 n; void main(){u=uv;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
              fragmentShader: `uniform sampler2D t; varying vec2 u; varying vec3 n; void main(){ vec4 c=texture2D(t,u); if(c.a<.4) discard; vec3 k=pow(c.rgb,vec3(1./2.2))*(.62+.42*n.y+.12*n.x); ${w ? 'k=mix(k,vec3(.86,.9,.95),smoothstep(.0,.9,n.y-.05)*.75);' : ''} gl_FragColor=vec4(k,1.); }`
            })
          )
        if (w && i < 2) b.visible = false
        s.add(a, b)
        r.setViewport(i * S, w * S * 2, S, S * 2)
        rt.viewport.set(i * S, w * S * 2, S, S * 2)
        r.setRenderTarget(rt)
        r.render(s, cam)
      }
    })
    r.setRenderTarget(null)
    r.autoClear = true
    r.setClearColor(old, oa)
    r.toneMapping = tm
    this.rt = rt
    this.atlas = rt.texture
  }
  far() {
    const T = this.W.trees,
      n = this.n,
      g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-5, -0.5, 0, 5, -0.5, 0, 5, 18, 0, -5, 18, 0], 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    g.setIndex([0, 1, 2, 0, 2, 3])
    const a = new Float32Array(n * 4),
      k = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      a[i * 4] = T[i * 4]
      a[i * 4 + 1] = this.y[i]
      a[i * 4 + 2] = T[i * 4 + 1]
      a[i * 4 + 3] = T[i * 4 + 3]
      k[i] = T[i * 4 + 2]
    }
    g.setAttribute('iP', new THREE.InstancedBufferAttribute(a, 4))
    g.setAttribute('iK', new THREE.InstancedBufferAttribute(k, 1))
    g.instanceCount = n
    this.uR = { value: this.R }
    this.uC = { value: new THREE.Vector3() }
    const m = patch(
      new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }),
      {
        uniforms: { tA: { value: this.atlas }, uR: this.uR, uC: this.uC },
        vd: 'attribute vec4 iP; attribute float iK; uniform float uR; uniform vec3 uC; varying vec2 vA; varying vec3 vNn; varying float vTn;',
        vb: `vTn=.8+.32*h_(iP.xz+3.); vec3 to=cameraPosition-iP.xyz; vec2 dx=normalize(to.zx*vec2(1.,-1.)); float vis=step(uR,distance(uC.xz,iP.xz)); float fl=h_(iP.xz)>.5?1.:-1.; transformed=iP.xyz+(vec3(dx.x,0.,dx.y)*position.x+vec3(0.,position.y,0.))*iP.w*vis; vA=vec2((iK+(uv.x-.5)*fl*.98+.5)/4.,uv.y*.5+step(.5,uSnow)*.5); vNn=normalize(vec3(dx.x,0.,dx.y)*(uv.x-.5)*1.5+vec3(0.,.35+uv.y*.6,0.)+normalize(to)*.55);`,
        fd: 'uniform sampler2D tA; varying vec2 vA; varying vec3 vNn; varying float vTn;',
        fm: `vec4 q=texture2D(tA,vA); if(q.a<.38) discard; diffuseColor.rgb=pow(q.rgb/max(q.a,.5),vec3(2.2))*vec3(.70,.55,.70);${PH.on ? ' if(vA.x<.5&&vA.y<.5) diffuseColor.rgb*=' + LEAFF + '*vTn;' : ''} gN=normalize(vNn); gR=1.;`
      },
      'imp'
    )
    const f = m.onBeforeCompile
    m.onBeforeCompile = (s) => {
      f(s)
      s.vertexShader = s.vertexShader.replace(
        'void main() {',
        'float h_(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}\nvoid main() {'
      )
    }
    const q = new THREE.Mesh(g, m)
    q.frustumCulled = false
    this.scene.add(q)
    this.fm = q
  }
  update(p, force) {
    if (!force && Math.hypot(p.x - this.last.x, p.z - this.last.z) < 7) return
    this.last.copy(p)
    this.uC.value.copy(p)
    const T = this.W.trees,
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      up = V(0, 1, 0),
      c = [0, 0, 0, 0],
      R2 = this.R * this.R
    for (let i = 0; i < this.n; i++) {
      const x = T[i * 4],
        z = T[i * 4 + 1],
        dx = x - p.x,
        dz = z - p.z
      if (dx * dx + dz * dz >= R2) continue
      const k = T[i * 4 + 2]
      if (c[k] >= 900) continue
      const s = T[i * 4 + 3]
      m.compose(V(x, this.y[i], z), q.setFromAxisAngle(up, (i * 2.399) % 6.28), V(s, s, s))
      this.kinds[k].wm.setMatrixAt(c[k], m)
      this.kinds[k].lm.setMatrixAt(c[k], m)
      c[k]++
    }
    this.kinds.forEach((k, i) => {
      for (const a of [k.wm, k.lm]) {
        a.count = c[i]
        a.instanceMatrix.needsUpdate = true
      }
    })
  }
}
// ------------------------------------------------------------------ generic props
export const propMat = (o = {}) =>
  patch(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: o.r ?? 0.55,
      metalness: o.m ?? 0.15,
      side: o.side ?? THREE.FrontSide
    }),
    {
      vd: 'attribute float aE; varying float vE;',
      vb: 'vE=aE;\n#ifdef USE_INSTANCING\nif(aE<-1.5){ float q_=-aE-2.,i_=floor(q_); if(fract(sin(dot(instanceMatrix[3].xyz,vec3(12.9898,37.719,78.233))+i_*5.7)*43758.5453)>q_-i_) transformed*=0.; }\n#endif\n',
      fd: 'varying float vE;',
      fm: 'if(vE<-.5&&vE>-1.5||vE<-6.5){ gR=.06; gM=.62; } if(gN.y>.6) { float s_=uSnow*.85*step(vE,.01); }',
      post: 'float el=vE>1.5?1.:uNight; outgoingLight+=vColor.rgb*step(.01,vE)*el*(vE>.99?5.:1.6)+vColor.rgb*step(vE,.01)*lampL(vW,1.);'
    },
    'prop' + (o.r ?? '') + (o.m ?? '') + (o.side ?? '')
  )
export function cells(scene, geo, mat, list, dist, shadow, mtx, color) {
  const by = new Map()
  list.forEach((q) => {
    const k = Math.floor(q[0] / 192) + ',' + Math.floor((q.length > 5 ? q[2] : q[1]) / 192)
    by.has(k) ? by.get(k).push(q) : by.set(k, [q])
  })
  const out = [],
    m = new THREE.Matrix4(),
    c = new THREE.Color()
  for (const a of by.values()) {
    const q = new THREE.InstancedMesh(geo, mat, a.length)
    a.forEach((v, i) => {
      mtx(v, m)
      q.setMatrixAt(i, m)
      if (color) q.setColorAt(i, color(v, i, c))
    })
    q.computeBoundingSphere()
    q.matrixAutoUpdate = false
    q.castShadow = shadow
    q.receiveShadow = true
    q.userData.d = dist
    scene.add(q)
    out.push(q)
  }
  return out
}
const DK = [0.045, 0.048, 0.052],
  GY = [0.33, 0.34, 0.35]
export const lampGeo = () =>
  merge([
    cyl(0.09, 0.055, 7.4, 8, 0, -0.2, 0, DK),
    boxg(0.07, 0.07, 1.5, 0, 7.15, 0.7, DK),
    boxg(0.24, 0.09, 0.6, 0, 7.13, 1.5, DK),
    boxg(0.18, 0.02, 0.46, 0, 7.07, 1.5, [1, 0.8, 0.52], 1),
    cyl(0.15, 0.13, 0.9, 8, 0, -0.2, 0, DK)
  ])
export const benchGeo = () => {
  const w = [0.3, 0.17, 0.08],
    a = []
  for (let i = 0; i < 4; i++) a.push(boxg(1.8, 0.035, 0.095, 0, 0.45, -0.17 + i * 0.115, w))
  for (let i = 0; i < 3; i++) a.push(boxg(1.8, 0.09, 0.03, 0, 0.6 + i * 0.12, -0.24 - i * 0.03, w))
  for (const x of [-0.75, 0.75])
    a.push(
      boxg(0.05, 0.45, 0.05, x, 0.22, 0.15, DK),
      boxg(0.05, 0.88, 0.05, x, 0.42, -0.25, DK),
      boxg(0.05, 0.05, 0.45, x, 0.42, -0.03, DK)
    )
  return merge(a)
}
export const stopGeo = () =>
  merge([
    boxg(4, 0.1, 1.5, 0, 2.45, 0, GY),
    ...[-1.9, 1.9].flatMap((x) => [boxg(0.07, 2.45, 0.07, x, 1.2, 0.6, DK), boxg(0.07, 2.45, 0.07, x, 1.2, -0.65, DK)]),
    boxg(3.7, 1.75, 0.02, 0, 1.35, -0.67, [0.2, 0.26, 0.28]),
    boxg(2.4, 0.06, 0.36, 0, 0.48, -0.42, [0.28, 0.17, 0.09]),
    boxg(0.06, 0.45, 0.3, -1, 0.24, -0.42, DK),
    boxg(0.06, 0.45, 0.3, 1, 0.24, -0.42, DK),
    boxg(3.4, 0.03, 0.05, 0, 2.38, 0, [1, 0.93, 0.8], 1)
  ])
export const signalGeo = () => merge([cyl(0.06, 0.06, 3.3, 8, 0, -0.1, 0, GY), boxg(0.3, 0.92, 0.2, 0, 2.85, 0.1, DK)])
export const balcGeo = () => {
  const c = [0.62, 0.61, 0.59]
  return merge([
    boxg(1, 0.16, 1.45, 0, -0.02, 0.72, c),
    boxg(0.97, 0.92, 0.03, 0, 0.52, 1.42, [0.3, 0.36, 0.38]),
    boxg(0.015, 0.92, 1.4, -0.48, 0.52, 0.72, [0.42, 0.45, 0.46]),
    boxg(0.015, 0.92, 1.4, 0.48, 0.52, 0.72, [0.42, 0.45, 0.46]),
    boxg(1, 0.045, 0.06, 0, 1.0, 1.42, [0.55, 0.55, 0.55])
  ])
}
// ------------------------------------------------------------------ vehicles (lofted bodies)
export const CAR = [
  {
    L: 4.45,
    W: 1.82,
    top: [
      [0, 0.62],
      [0.03, 0.78],
      [0.22, 0.93],
      [0.29, 0.97],
      [0.44, 1.4],
      [0.55, 1.46],
      [0.72, 1.42],
      [0.9, 1.02],
      [0.97, 0.98],
      [1, 0.72]
    ],
    belt: 0.93,
    g: [0.3, 0.9]
  },
  {
    L: 4.7,
    W: 1.84,
    top: [
      [0, 0.62],
      [0.03, 0.78],
      [0.21, 0.95],
      [0.28, 0.99],
      [0.42, 1.43],
      [0.55, 1.5],
      [0.86, 1.46],
      [0.96, 1.08],
      [0.985, 0.98],
      [1, 0.75]
    ],
    belt: 0.95,
    g: [0.29, 0.965]
  },
  {
    L: 5.1,
    W: 1.95,
    top: [
      [0, 0.75],
      [0.03, 0.95],
      [0.13, 1.12],
      [0.18, 1.2],
      [0.31, 1.85],
      [0.42, 1.98],
      [0.93, 1.98],
      [0.985, 1.88],
      [0.995, 1.4],
      [1, 0.8]
    ],
    belt: 1.12,
    g: [0.17, 0.42]
  }
]
export function carGeo(t) {
  const { L, W, top, belt, g } = CAR[t],
    at = (u) => {
      let i = 0
      while (i < top.length - 2 && u > top[i + 1][0]) i++
      const a = top[i],
        b = top[i + 1],
        k = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0])))
      return a[1] + (b[1] - a[1]) * k
    }
  const S = [
      0, 0.012, 0.03, 0.07, 0.12, 0.16, 0.2, 0.24, 0.28, 0.3, 0.33, 0.37, 0.41, 0.44, 0.48, 0.52, 0.535, 0.56, 0.6,
      0.66, 0.72, 0.74, 0.78, 0.82, 0.86, 0.9, 0.93, 0.96, 0.985, 1
    ],
    M = 12,
    P = [],
    col = [],
    out = []
  const wh = [0.175, 0.8],
    wr = 0.33 / L + 0.012
  const ring = S.map((u) => {
    const y = at(u),
      e = Math.min(1, Math.pow(Math.min(u, 1 - u) / 0.055 + 0.12, 0.45)),
      w = (W / 2) * (0.8 + 0.2 * e),
      b = Math.min(belt, y - 0.05),
      z = (u - 0.5) * L,
      inn = Math.max(0, Math.min(1, (y - belt) / 0.5)),
      rw = w * (1 - 0.24 * inn),
      arch = wh.reduce(
        (m, c) => Math.max(m, Math.abs(u - c) < wr ? Math.sqrt(1 - ((u - c) / wr) ** 2) * 0.36 + 0.3 : 0),
        0
      ),
      lo = Math.max(0.2, arch),
      lw = Math.max(lo + 0.01, 0.34),
      mid = Math.max(lw + 0.02, 0.62)
    const pts = [
      [w * 0.8, lo],
      [w * 0.97, lw],
      [w, Math.min(mid, b - 0.06)],
      [w * 0.965, b],
      [rw * 1.0 + (w - rw) * 0.06, y - 0.055 * (inn > 0.1 ? 1 : 0.6)],
      [rw * 0.82, y - 0.008]
    ]
    return [
      ...pts.map(([x, q]) => [x, q, z]),
      ...pts
        .slice()
        .reverse()
        .map(([x, q]) => [-x, q, z])
    ]
  })
  const flat = ring.flat(),
    bg = new THREE.BufferGeometry(),
    I = [],
    Cc = []
  for (let s = 0; s < S.length - 1; s++) {
    const u = (S[s] + S[s + 1]) / 2
    for (let j = 0; j < M - 1; j++) {
      const a = s * M + j,
        b = a + 1,
        c = a + M,
        d = c + 1
      let k = [1, 1, 1],
        e = 0
      const seg = j > 5 ? 10 - j : j,
        slope = Math.abs(at(S[s + 1]) - at(S[s])) / ((S[s + 1] - S[s]) * L),
        high = at(u) > belt + 0.06
      const inG = u > g[0] && u < g[1]
      if (seg === 0) k = [0.03, 0.03, 0.03]
      if (
        seg === 3 &&
        inG &&
        high &&
        !(u > 0.525 && u < 0.545) &&
        !(t < 2 && u > 0.725 && u < 0.745) &&
        at(u) > belt + 0.12
      )
        k = [0.012, 0.014, 0.016]
      if ((seg === 4 || seg === 5) && slope > 0.33 && inG && at(u) > belt + 0.04 && at(u) < top[4][1] + 0.05)
        k = [0.012, 0.014, 0.016]
      if (s < 3 && s > 0 && seg === 2) {
        k = [1, 0.97, 0.88]
        e = 1
      }
      if (s > S.length - 4 && seg === 2) {
        k = [0.7, 0.015, 0.01]
        e = 1
      }
      I.push(a, b, c, b, d, c)
      Cc.push([k, e], [k, e])
    }
  }
  bg.setAttribute('position', new THREE.Float32BufferAttribute(flat.flat(), 3))
  bg.setIndex(I)
  bg.computeVertexNormals()
  const ng = bg.toNonIndexed(),
    c = [],
    e = []
  Cc.forEach(([k, q]) => {
    for (let i = 0; i < 3; i++) {
      c.push(...k)
      e.push(q)
    }
  })
  ng.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
  ng.setAttribute('aE', new THREE.Float32BufferAttribute(e, 1))
  ng.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((c.length / 3) * 2), 2))
  const cap = (z, s) => {
    const h = at(z > 0 ? 1 : 0)
    return merge([
      boxg(W * 0.84, h - 0.52, 0.06, 0, (h + 0.5) / 2, z, [1, 1, 1]),
      boxg(W * 0.86, 0.26, 0.1, 0, 0.38, z, [0.05, 0.052, 0.055]),
      ...(s > 0
        ? [-1, 1].map((q) => boxg(0.34, 0.15, 0.05, q * W * 0.32, h - 0.16, z + 0.03, [0.55, 0.012, 0.01], 1))
        : [
            boxg(W * 0.5, 0.13, 0.03, 0, 0.6, z - 0.03, [0.03, 0.03, 0.032]),
            ...[-1, 1].map((q) => boxg(0.34, 0.12, 0.05, q * W * 0.32, h - 0.1, z - 0.03, [1, 0.97, 0.88], 1))
          ])
    ])
  }
  const parts = [
    ng,
    cap(-L / 2 + 0.02, -1),
    cap(L / 2 - 0.02, 1),
    boxg(W * 0.84, 0.06, L * 0.9, 0, 0.24, 0, DK),
    boxg(0.5, 0.11, 0.02, 0, 0.48, -L / 2 - 0.012, [0.8, 0.8, 0.8]),
    boxg(0.5, 0.11, 0.02, 0, 0.55, L / 2 + 0.012, [0.8, 0.8, 0.8])
  ]
  for (const s of [-1, 1])
    parts.push(boxg(0.2, 0.13, 0.12, s * (W / 2 + 0.06), belt + 0.06, (g[0] + 0.075 - 0.5) * L, [0.6, 0.6, 0.6]))
  for (const u of wh)
    for (const s of [-1, 1]) {
      const q = (r, w, c, o) => {
        const g2 = new THREE.CylinderGeometry(r, r, w, 18)
        g2.rotateZ(Math.PI / 2)
        g2.translate(s * (W / 2 - 0.13 + o), 0.33, (u - 0.5) * L)
        return paint(g2, ...c)
      }
      parts.push(
        q(0.33, 0.22, [0.02, 0.02, 0.022], 0),
        q(0.215, 0.225, [0.42, 0.43, 0.45], 0.004),
        q(0.07, 0.23, [0.1, 0.1, 0.1], 0.006)
      )
      for (let k = 0; k < 5; k++) {
        const g3 = new THREE.BoxGeometry(0.02, 0.15, 0.05)
          .translate(0, 0.12, 0)
          .rotateX(k * 1.2566)
          .translate(s * (W / 2 - 0.015), 0.33, (u - 0.5) * L)
        parts.push(paint(g3, 0.08, 0.08, 0.085))
      }
    }
  return merge(parts)
}
export const carFar = (t) => {
  const { L, W, belt } = CAR[t],
    h = t === 2 ? 1.95 : 1.44
  return merge([
    boxg(W * 0.96, belt - 0.3, L * 0.97, 0, (belt + 0.3) / 2, 0, [1, 1, 1]),
    boxg(W * 0.78, h - belt, L * (t === 2 ? 0.8 : 0.5), 0, (belt + h) / 2, L * 0.06, [0.05, 0.055, 0.06]),
    boxg(W * 0.74, 0.03, L * (t === 2 ? 0.8 : 0.42), 0, h, L * 0.06, [1, 1, 1]),
    boxg(W * 0.9, 0.1, 0.04, 0, 0.68, -L / 2 + 0.04, [1, 0.97, 0.88], 1),
    boxg(W * 0.9, 0.1, 0.04, 0, 0.75, L / 2 - 0.04, [0.7, 0.015, 0.01], 1)
  ])
}
export function boxVehicle(L, W, H, body, band, nose, wheels) {
  // tram module or bus
  const a = [
    boxg(W, H * 0.36, L, 0, 0.35 + H * 0.18, 0, body),
    boxg(W * 0.985, H * 0.4, L * 0.985, 0, 0.35 + H * 0.54, 0, band),
    boxg(W, H * 0.22, L, 0, 0.35 + H * 0.84, 0, [0.82, 0.82, 0.8]),
    boxg(W * 0.8, 0.28, L * 0.8, 0, H + 0.42, 0, [0.5, 0.51, 0.52]),
    boxg(W * 0.9, 0.3, L * 0.94, 0, 0.24, 0, DK)
  ]
  for (let z = -L / 2 + 1; z < L / 2 - 0.4; z += 1.45)
    for (const s of [-1, 1])
      a.push(boxg(0.03, H * 0.4, 0.1, ((s * W) / 2) * 0.99, 0.35 + H * 0.54, z, [0.06, 0.06, 0.065]))
  for (const s of [-1, 1])
    a.push(
      boxg(0.02, 0.5, L * 0.9, s * W * 0.2, 0.35 + H * 0.62, 0, [1, 0.9, 0.72], 0.5),
      boxg(0.05, H * 0.62, 1.25, s * (W / 2 - 0.005), 0.4 + H * 0.36, L * 0.18, [0.09, 0.1, 0.11])
    )
  for (const n of nose) {
    const z = (n * L) / 2,
      seg = (r0, r1, y, h, c) => {
        const g = new THREE.CylinderGeometry(r1, r0, h, 24, 1, false, -Math.PI / 2, Math.PI)
        g.scale(1, 1, 0.72)
        if (n < 0) g.rotateY(Math.PI)
        g.translate(0, y + h / 2, z - n * 0.02)
        a.push(paint(g, ...c))
      }
    seg(W * 0.5, W * 0.5, 0.35, H * 0.36, body)
    seg(W * 0.5, W * 0.45, 0.35 + H * 0.36, H * 0.42, band)
    seg(W * 0.45, W * 0.38, 0.35 + H * 0.78, H * 0.17, body)
    a.push(boxg(W * 0.5, 0.22, 0.04, 0, 0.35 + H * 0.83, z + n * W * 0.312, [1, 0.62, 0.18], 0.5))
    for (const s of [-1, 1])
      a.push(
        boxg(0.3, 0.15, 0.1, s * W * 0.27, 0.98, z + n * W * 0.302, n < 0 ? [1, 0.96, 0.88] : [0.8, 0.02, 0.01], 1)
      )
  }
  for (const w of wheels)
    for (const s of [-1, 1]) {
      const g = new THREE.CylinderGeometry(0.45, 0.45, 0.25, 16)
        .rotateZ(Math.PI / 2)
        .translate(s * (W / 2 - 0.16), 0.45, w)
      a.push(paint(g, 0.03, 0.03, 0.032))
    }
  return merge(a)
}
// ------------------------------------------------------------------ people
export function personGeo() {
  const J = [],
    add = (g, c, j) => {
      const q = paint(g, ...c)
      q.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2).fill(0), 2)
      )
      const uv = q.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, j[0], j[1])
      J.push(q)
    }
  const cap = (r, h, x, y, z, rx = 1, rz = 1) =>
      new THREE.CapsuleGeometry(r, h, 4, 10).scale(rx, 1, rz).translate(x, y, z),
    skin = [0.62, 0.42, 0.32],
    top = [1, 1, 1],
    pant = [0.055, 0.06, 0.085]
  add(cap(0.165, 0.3, 0, 1.24, 0, 1.12, 0.74), top, [0, 0])
  add(cap(0.15, 0.12, 0, 0.97, 0, 1.05, 0.8), pant, [0, 0])
  add(cap(0.052, 0.06, 0, 1.51, 0), skin, [0, 0])
  add(new THREE.SphereGeometry(0.102, 14, 12).scale(0.92, 1.18, 1.03).translate(0, 1.655, -0.005), skin, [0, 0])
  add(
    new THREE.SphereGeometry(0.112, 14, 10, 0, 6.3, 0, 1.75)
      .scale(0.95, 1.12, 1.06)
      .rotateX(-0.35)
      .translate(0, 1.685, 0.018),
    [0.09, 0.055, 0.035],
    [0, 0]
  )
  add(new THREE.SphereGeometry(0.02, 6, 5).translate(0, 1.645, -0.108), skin, [0, 0])
  for (const s of [-1, 1]) {
    add(cap(0.076, 0.34, s * 0.09, 0.7, 0), pant, [s, 0.92])
    add(cap(0.056, 0.34, s * 0.092, 0.29, 0.012), pant, [s * 2, 0.92])
    add(
      new THREE.BoxGeometry(0.088, 0.075, 0.25, 2, 1, 2).translate(s * 0.092, 0.045, -0.045),
      [0.05, 0.045, 0.04],
      [s * 2, 0.92]
    )
    add(cap(0.05, 0.24, s * 0.235, 1.26, 0), top, [s * 3, 1.42])
    add(cap(0.041, 0.22, s * 0.25, 0.99, -0.02), top, [s * 4, 1.42])
    add(new THREE.SphereGeometry(0.043, 8, 6).scale(0.8, 1.3, 1).translate(s * 0.252, 0.83, -0.03), skin, [s * 4, 1.42])
  }
  return merge(J)
}
export const personMat = () =>
  patch(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    {
      vd: `attribute float aE; attribute vec2 aW; vec3 rx(vec3 p,float y,float a){ float c=cos(a),s=sin(a); p.y-=y; return vec3(p.x,p.y*c-p.z*s+y,p.y*s+p.z*c); }
  vec3 walk(vec3 p,vec2 j,vec2 w){ float k=abs(j.x),s=sign(j.x); if(k<.5){ p.y+=abs(sin(w.x))*.025*w.y; return p; } float ph=w.x+(s>0.?0.:3.14159); if(k<2.5){ float a=sin(ph)*.48*w.y; if(k>1.5) p=rx(p,.50,-max(0.,cos(ph))*.85*w.y); p=rx(p,.92,a); } else { float a=-sin(ph)*.42*w.y; if(k>3.5) p=rx(p,1.13,.30+.18*w.y); p=rx(p,1.42,a); } p.y+=abs(sin(w.x))*.025*w.y; return p; }`,
      vn: 'objectNormal=walk(objectNormal+position,uv,aW)-walk(position,uv,aW);',
      vb: 'transformed=walk(position,uv,aW);',
      fm: '',
      post: 'outgoingLight+=vColor.rgb*lampL(vW,1.)*.8;'
    },
    'person'
  )
