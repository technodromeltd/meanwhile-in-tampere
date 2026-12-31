import * as T from 'three'
import { add, mesh, box, rod, surface, sign, facing, point } from './trail.js'
import { LENGTH, clamp, ease } from './glide.js'
import { random, wood, beam, tableWood, blanket, stone, metal, bark, hide, sack, lettering } from './textiles.js'
import { kota } from './kota.js'
import { singers, audience } from './people.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const V = T.Vector3,
  TAU = 2 * Math.PI
const snow = surface('#ebf0fa'),
  pine = surface('#a56134')
const oak = beam,
  iron = surface('#30343a'),
  brass = metal
const trimRed = surface('#782519'),
  cream = surface('#ffedc5'),
  steel = surface('#acc3cc', { metalness: 0.45, roughness: 0.27 })
const lamp = new T.MeshBasicMaterial({ color: new T.Color(3.2, 1.82, 0.65) })
// Batch the fixed woodwork, canvas, branches and light strings. Leave
// characters, the serving tray and the fire free to move.
function batch(root, moving = []) {
  const sets = new Map()
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert()
  function collect(o) {
    if (moving.includes(o)) return
    if (o.isMesh && !o.material.transparent) {
      const m = o.material
      if (!sets.has(m)) sets.set(m, [])
      sets.get(m).push(o)
    }
    o.children.forEach(collect)
  }
  collect(root)
  for (const [m, set] of sets) {
    if (set.length < 2) continue
    const pieces = set.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld))
      o.removeFromParent()
      return g
    })
    const merged = mesh(root, mergeGeometries(pieces), m)
    // The tiny bulbs and the many strands of fleece have baked shadows.
    if (m.isMeshBasicMaterial || m.vertexColors) merged.castShadow = false
  }
}
// Footprints for the main world's winter walking collisions.
function wall(o, x, z, w, d, h) {
  const coords = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1]
  ].flatMap(([u, v]) => {
    const p = o.localToWorld(new V(x + (u * w) / 2, 0, z + (v * d) / 2))
    return [p.x, p.z]
  })
  return [o.getWorldPosition(new V()).y + h, ...coords]
}
const halo = document.createElement('canvas')
halo.width = halo.height = 96
const ctx = halo.getContext('2d'),
  soft = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
soft.addColorStop(0, '#fff')
soft.addColorStop(0.28, '#ffffff8c')
soft.addColorStop(1, '#ffffff00')
ctx.fillStyle = soft
ctx.fillRect(0, 0, 96, 96)
const mist = new T.CanvasTexture(halo)
function plume(parent, color) {
  return add(
    parent,
    new T.Sprite(new T.SpriteMaterial({ map: mist, transparent: true, opacity: 0, depthWrite: false, color }))
  )
}
function pool(parent, x, z, w) {
  const mat = new T.MeshBasicMaterial({
    map: mist,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: '#ff9c4a',
    opacity: 0.54
  })
  const glow = add(parent, new T.Mesh(new T.PlaneGeometry(w, w), mat), x, 0.019, z)
  glow.rotation.x = -Math.PI / 2
  glow.renderOrder = 5
  return mat
}
const ring = (a, y, r) => new V(Math.sin(a) * r, y, -13.6 + Math.cos(a) * r)
const globe = new T.IcosahedronGeometry(0.026, 0)
const bulb = new T.MeshBasicMaterial({ color: new T.Color(4.28, 2.45, 1.12) })
const amber = new T.MeshBasicMaterial({ color: new T.Color(2.92, 1.1, 0.19) })
// The lamp glass and its soft halo share one position. Batch halos into
// one point cloud per size, including those in the branches and garlands.
function lighting(root) {
  const lamps = new Map()
  function glow(p, size) {
    if (!lamps.has(size)) lamps.set(size, [])
    lamps.get(size).push(p)
  }
  function string(a, b, count, sag = 0.5) {
    let prev = a
    for (let i = 1; i <= count; i++) {
      const v = a.clone().lerp(b, i / count)
      v.y -= sag * Math.sin((Math.PI * i) / count)
      rod(root, prev, v, 0.006, iron)
      const p = v.clone().add(new V(0, -0.106, 0))
      rod(root, v, p, 0.013, iron)
      mesh(root, globe, i % 5 ? bulb : amber, ...p.toArray())
      glow(p, 0.43)
      prev = v
    }
  }
  function lantern(x, y, z, scale = 1) {
    const o = add(root, new T.Group(), x, y, z)
    o.scale.setScalar(scale)
    for (const h of [0, 0.45]) box(o, 0.32, 0.052, 0.32, iron, 0, h, 0)
    for (const i of [-1, 1]) for (const j of [-1, 1]) box(o, 0.02, 0.45, 0.02, iron, 0.136 * i, 0.22, 0.136 * j)
    mesh(o, new T.CylinderGeometry(0.085, 0.254, 0.14, 4), brass, 0, 0.54, 0).rotation.y = Math.PI / 4
    mesh(o, new T.TorusGeometry(0.065, 0.012, 6, 16), brass, 0, 0.667, 0)
    mesh(o, new T.CylinderGeometry(0.077, 0.083, 0.23, 16), cream, 0, 0.23, 0)
    mesh(o, new T.SphereGeometry(0.023, 10, 7), bulb, 0, 0.351, 0).scale.y = 1.85
    glow(new V(x, y + 0.27 * scale, z), 1.85)
  }
  function finish() {
    for (const [size, list] of lamps) {
      const o = add(
        root,
        new T.Points(
          new T.BufferGeometry().setFromPoints(list),
          new T.PointsMaterial({
            map: mist,
            color: new T.Color(1.38, 0.64, 0.22),
            size: size * 0.58,
            transparent: true,
            opacity: 0.19,
            blending: T.AdditiveBlending,
            depthWrite: false
          })
        )
      )
      o.renderOrder = 6
    }
  }
  return { glow, string, lantern, finish }
}

// A folded hide and a single mesh of short tufts, draped over each side
// of the seat. The longer pieces of fleece catch the light at the hem.
function sheepskin() {
  const pos = [],
    colour = []
  const fur = hide
  function surfaceAt(u, v) {
    const t = Math.max(0, Math.abs(v) - 0.31)
    const r = 1 - 0.19 * Math.abs(v) ** 2 + 0.028 * Math.sin(v * 44) + 0.025 * Math.cos(u * 11)
    const y = 0.562 - t * 0.94 + 0.013 * Math.cos(23 * u + 3 * v) + 0.012 * Math.cos(27 * v - 3 * u)
    const z = Math.sign(v) * (Math.min(0.31, Math.abs(v)) + 0.042 * Math.sin(t * 7) + t * 0.028 * Math.sin(u * 19))
    return new V(u * r, y, z)
  }
  function vertex(p, c) {
    pos.push(...p.toArray())
    colour.push(c, 0.898 * c, 0.736 * c)
  }
  const geo = new T.BufferGeometry()
  for (let i = 0; i < 32; i++)
    for (let j = 0; j < 20; j++) {
      const u = i / 16 - 1,
        v = (j / 10 - 1) * 0.62
      const a = surfaceAt(u, v),
        b = surfaceAt(u + 0.0625, v),
        c = surfaceAt(u + 0.0625, v + 0.062),
        d = surfaceAt(u, v + 0.062)
      for (const p of [a, b, c, a, c, d]) vertex(p, 0.68 + random() * 0.23)
      for (let n = 0; n < 4; n++) {
        const p = surfaceAt(u + random() * 0.0625, v + random() * 0.062)
        const l = random() * 0.053 + 0.034
        const end = p
          .clone()
          .add(
            new V(
              l * Math.sin(u * 14) + random() * 0.03,
              Math.abs(v) > 0.31 ? -l : l,
              Math.sign(v) * (0.015 + random() * 0.05)
            )
          )
        vertex(p, 0.41)
        p.x += 0.028
        vertex(p, 0.7)
        vertex(end, 1.04 + random() * 0.22)
      }
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  geo.computeVertexNormals()
  return new T.Mesh(geo, fur)
}
function seats(room, lights) {
  const fleece = sheepskin()
  for (const [x, z, yaw] of [
    [1.65, -10.45, 0.235],
    [-3.85, -12.35, 0.67],
    [-2.42, -9.6, 0.32],

    [2.65, -14.5, -0.51],
    [3.3, -8.51, -0.4],
    [-5.66, -14.53, 0.85],
    [3.55, -10.16, -0.61]
  ]) {
    const seat = add(room, new T.Group(), x, 0.13, z)
    seat.rotation.y = yaw
    for (const s of [-1, 1]) {
      plank(seat, 0, 0.4, 0.142 * s, 2.38, 0.13, 0.275)
      for (const d of [-1, 1]) box(seat, 0.14, 0.39, 0.11, beam, s * 0.91, 0.195, d * 0.181)
      box(seat, 2.11, 0.12, 0.092, beam, 0, 0.21, s * 0.18)
    }
    const hide = add(seat, fleece.clone())
    hide.scale.x = 0.84 + random() * 0.18
    hide.rotation.y = random() * 0.077 - 0.035
    hide.castShadow = hide.receiveShadow = true
    const shadow = add(seat, new T.Mesh(new T.PlaneGeometry(3.9, 1.86), shade), 0, 0.017, 0)
    shadow.rotation.x = -Math.PI / 2
  }
  for (const [x, z] of [
    [-3.13, -13.82],
    [-3.48, -10.27],

    [-4.82, -15.86],
    [4.75, -15.8]
  ]) {
    mesh(room, new T.CylinderGeometry(0.255, 0.29, 0.61, 14), bark, x, 0.43, z)
    mesh(room, new T.CylinderGeometry(0.415, 0.41, 0.09, 32), wood, x, 0.753, z)
    lights.lantern(x, 0.83, z, 0.66)
  }
}
const shade = new T.MeshBasicMaterial({
  map: mist,
  transparent: true,
  color: 0x160a08,
  opacity: 0.8,
  depthWrite: false
})
// The same scanned planks run underfoot and across the riser. Take a
// different strip for each board instead of stretching a whole image onto it.
function plank(root, x, y, z, w, h, d, m = wood) {
  const g = new T.BoxGeometry(w, h, d)
  const { uv, position: p } = g.attributes
  const dx = random(),
    dz = random()
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, dx + (p.getZ(i) + 0.33 * p.getY(i)) * 0.7, dz + (p.getX(i) + 0.37 * p.getY(i)) * 0.49)
  }
  return mesh(root, g, m, x, y, z)
}
function hall(room, lights) {
  const { string, glow, lantern } = lights
  for (let i = -38; i <= 38; i++) {
    const z = i * 0.206,
      w = 2 * Math.sqrt(8.06 ** 2 - z * z)
    plank(room, 0, 0.068, -13.6 + z, w, 0.114, 0.203, i % 4 ? wood : beam)
  }
  // Block the last sliver of daylight between the canvas skirt and floor.
  const skirt = sack.clone()
  skirt.side = T.BackSide
  mesh(room, new T.CylinderGeometry(7.82, 7.94, 0.44, 60, 1, true, 0.131, TAU - 0.262), skirt, 0, 0.176, -13.6)
  mesh(room, new T.CylinderGeometry(8.44, 8.44, 0.07, 64), beam, 0, 0.04, -13.6)
  // Pole frame and guy lines under the fly.
  for (let j = 0; j < 12; j++) {
    const a = (TAU * (j + 0.5)) / 12
    rod(room, ring(a, 0.1, 7.48), ring(a, 9.37, 0.07), 0.074, wood, 0.037)
    const v = ring(a, 3.04, 4.87),
      u = ring(a + TAU / 12, 3.04, 4.87)
    rod(room, v, u, 0.057, beam)
    if (j !== 11 && j !== 5) string(v, u, 5, 0.24)
    if (j % 2 === 0) string(v, ring(a, 5.25, 0.84), 8, 0.58)
  }
  const stage = add(room, new T.Group(), 0, 0.5, -17.35)
  box(stage, 5.83, 0.32, 2.52, beam, 0, -0.196, 0)
  for (let i = -6; i <= 6; i++) plank(stage, 0, -0.03, i * 0.193, 5.91, 0.061, 0.19)
  for (const s of [-1, 1]) {
    rod(room, new V(2.84 * s, 0.11, -16.37), new V(s * 2.85, 3.99, -16.37), 0.085, beam)
    rod(room, new V(2.84 * s, 0.14, -18.05), new V(s * 2.45, 3.21, -17.8), 0.07, wood)
    lantern(s * 2.4, 0.51, -16.42, 0.65)
    const end = ring(s * 1.95, 2.79, 4.68)
    string(new V(s * 2.85, 3.68, -16.37), end, 6, 0.35)
    // Split firewood stacked by the stage.
    for (let i = 0; i < 26; i++) {
      const x = s * (3.28 + (i % 6) * 0.165 + 0.062 * Math.cos(i)),
        y = 0.218 + Math.floor(i / 6) * 0.158
      rod(room, new V(x, y, -17.26), new V(x, y, -16.74 + 0.087 * random()), 0.081, bark)
    }
  }
  rod(room, new V(-2.87, 3.68, -16.37), new V(2.87, 3.68, -16.37), 0.065, wood)
  string(new V(-2.85, 3.6, -16.24), new V(2.85, 3.66, -16.24), 14, 0.41)
  for (let i = 0; i < 13; i++) plank(stage, 0, 0.116 + i * 0.206, -0.92, 4.57, 0.201, 0.055, i % 3 ? beam : wood)
  box(stage, 1.93, 0.461, 0.037, sack, 0, 2.254, -0.86)
  mesh(stage, new T.PlaneGeometry(1.87, 0.425), lettering([['JÄÄKUORO', 247, 338]], true), 0, 2.254, -0.836)
  for (let i = 0; i < 4; i++) {
    // Soft shadows where the quartet stands in front of the backboard.
    add(stage, new T.Mesh(new T.PlaneGeometry(1.04, 2.38), shade), (i - 1.5) * 0.98, 0.93, -0.886)
    const sh = add(
      stage,
      new T.Mesh(new T.PlaneGeometry(1.14, 0.68), shade),
      (i - 1.5) * 0.84,
      0.005,
      Math.abs(i - 1.5) * 0.19
    )
    sh.rotation.x = -Math.PI / 2
  }
  const pit = add(room, new T.Group(), -1.71, 0.13, -13.85)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU
    mesh(pit, new T.DodecahedronGeometry(0.2, 1), stone, Math.sin(a) * 0.67, 0.121, Math.cos(a) * 0.67).scale.set(
      0.8 + random() * 0.35,
      0.6 + random() * 0.34,
      1
    )
  }
  for (const y of [0.39, 0.48])
    mesh(pit, new T.TorusGeometry(0.564, 0.021, 6, 40), metal, 0, y, 0).rotation.x = Math.PI / 2
  mesh(pit, new T.CylinderGeometry(0.15, 0.83, 0.57, 24), metal, 0, 3.6, 0)
  rod(pit, new V(0, 3.87, 0), new V(1.71, 9.9, 0.25), 0.139, iron)
  mesh(pit, new T.TorusGeometry(0.82, 0.021, 6, 40), metal, 0, 3.32, 0).rotation.x = Math.PI / 2
  glow(new V(-1.71, 0.86, -13.85), 1.85)
  seats(room, lights)
  counter(room, lights)
  return stage
}

function counter(room, lights) {
  const stand = add(room, new T.Group(), 4.62, 0.13, -13.67)
  stand.rotation.y = -1.24
  for (let i = 0; i < 6; i++) plank(stand, 0, 0.097 + 0.154 * i, 0.38, 2.72, 0.15, 0.055, beam)
  box(stand, 2.86, 0.079, 0.94, tableWood, 0, 0.958, 0)
  for (const x of [-0.99, -0.67]) {
    mesh(stand, new T.CylinderGeometry(0.131, 0.14, 0.437, 28), steel, x, 1.24, -0.064)
    for (const y of [1.035, 1.469]) mesh(stand, new T.CylinderGeometry(0.143, 0.141, 0.064, 32), iron, x, y, -0.064)
    box(stand, 0.064, 0.148, 0.066, iron, x, 1.44, 0.084)
  }
  for (let i = 0; i < 14; i++) {
    const x = (i % 7) * 0.146 - 0.367,
      z = 0.12 - Math.floor(i / 7) * 0.197
    mesh(stand, new T.CylinderGeometry(0.052, 0.039, 0.096, 24), cream, x, 1.05, z)
    mesh(stand, new T.CylinderGeometry(0.044, 0.045, 0.009, 24), wood, x, 1.098, z)
  }
  box(stand, 0.65, 0.025, 0.59, wood, 0.955, 1.02, 0)
  for (let i = 0; i < 9; i++) {
    const x = (i % 3) * 0.193 + 0.77,
      z = 0.18 - Math.floor(i / 3) * 0.18
    mesh(stand, new T.TorusGeometry(0.057, 0.031, 10, 26), pastryCrust, x, 1.061, z).rotation.x = Math.PI / 2
  }
  lights.lantern(4.09, 1.13, -12.17, 0.71)
}

const pastryCrust = surface('#c27838', { roughness: 0.79 })

function bonfire(root) {
  const pit = add(root, new T.Group(), -1.71, 0.27, -13.85)
  const charred = bark.clone()
  charred.color.set('#795439')
  mesh(pit, new T.CylinderGeometry(0.48, 0.39, 0.29, 14), iron, 0, 0.15, 0)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    rod(
      pit,
      new V(Math.sin(a) * 0.41, 0.2, Math.cos(a) * 0.41),
      new V(0.025 * Math.cos(a), 0.524 + 0.08 * random(), 0.04 * Math.sin(a)),
      0.081,
      charred,
      0.056
    )
  }
  // Each slice samples a different part of a rising turbulence field.
  // The actual logs cut through the flame and occlude the embers.
  const heat = { value: 0 }
  const fire = new T.ShaderMaterial({
    uniforms: { heat },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute float offset;
      varying vec3 v;
      void main(){
        v=vec3(uv,offset);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 v;
      uniform float heat, lampScale;
      float hash(vec2 p){
        vec3 a=fract(vec3(p.xyx)*.1031);
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float h=v.y;
        vec2 q=vec2(6.*v.x+v.z,3.*h-heat*1.65);
        float drift=noise(q*.61+vec2(.12*heat,0.))-.5;
        float x=v.x-.5+drift*h*.49;
        q.x+=drift*1.35;
        float swirl=.54*noise(q)+.29*noise(q*2.35+heat*.26)+.125*noise(q*5.87)+.045*noise(q*12.);
        float d=1.36*swirl-.15-h*.69-2.78*x*x;
        float a=smoothstep(.04,.31,d)*(1.-smoothstep(.75,1.,h))*smoothstep(0.,.12,h);
        a*=smoothstep(0.,.12,min(v.x,1.-v.x));
        vec3 flame=mix(vec3(.74,.044,.006),vec3(1.,.345,.025),smoothstep(.06,.45,d));
        flame=mix(flame,vec3(1.,.84,.45),smoothstep(.33,.74,d));
        gl_FragColor=vec4(flame*lampScale,1.1*a);
      }
    `
  })
  const slices = []
  for (let i = 0; i < 5; i++) {
    const g = new T.PlaneGeometry(0.96, 1.04)
    g.setAttribute('offset', new T.Float32BufferAttribute(new Float32Array(4).fill(i * 19), 1))
    g.translate(0, 0.776, i * 0.057 - 0.12)
    g.rotateY((i * Math.PI) / 5)
    slices.push(g)
  }
  const flicker = add(pit, new T.Mesh(mergeGeometries(slices), fire))
  flicker.renderOrder = 4
  const embersMat = new T.MeshBasicMaterial({ color: new T.Color(1.34, 0.116, 0.008) })
  for (let j = 0; j < 21; j++) {
    const a = (TAU * j) / 21
    const coal = mesh(
      pit,
      new T.DodecahedronGeometry(0.043, 0),
      embersMat,
      0.355 * Math.sin(a),
      0.292 + 0.043 * random(),
      0.355 * Math.cos(a)
    )
    coal.scale.y = 0.57
  }
  batch(pit)
  const flame = plume(pit, '#ff852b')
  flame.material.blending = T.AdditiveBlending
  flame.position.set(0, 0.58, 0.07)
  flame.material.opacity = 0.21
  const sparks = new T.BufferGeometry(),
    dots = new T.Float32BufferAttribute(new Float32Array(20 * 3), 3)
  sparks.setAttribute('position', dots)
  const embers = add(
    pit,
    new T.Points(
      sparks,
      new T.PointsMaterial({ color: new T.Color(4, 1.58, 0.22), size: 0.016, transparent: true, depthWrite: false })
    )
  )
  embers.frustumCulled = false
  return (time) => {
    for (let i = 0; i < dots.count; i++) {
      const a = (time * (0.54 + i * 0.023) + i * 0.376) % 1
      dots.setXYZ(
        i,
        0.16 * Math.sin(i + 3 * a) + a * a * 0.28,
        0.43 + a * (0.52 + i * 0.047),
        0.2 * Math.cos(i * 15 + a * 4)
      )
    }
    dots.needsUpdate = true
    heat.value = time
    flame.scale.set(1.29, 1.36 + 0.12 * Math.sin(time * 10), 1)
  }
}

function table(root) {
  const t = add(root, new T.Group(), 1.426, 0.13, -11.384)
  t.rotation.y = 0.235
  box(t, 1.52, 0.066, 0.78, tableWood, 0, 0.8, 0)
  for (const x of [-0.61, 0.61])
    for (const k of [-1, 1]) {
      rod(t, new V(x, 0, k * 0.34), new V(x, 0.78, -k * 0.3), 0.063, pine)
    }
  // A pair of candles, an embroidered napkin and soft contact shadows.
  const wax = surface('#f0d7b6')
  const tips = []
  for (const [x, z, h] of [
    [-0.636, -0.162, 0.175],
    [-0.536, -0.218, 0.124]
  ]) {
    const body = new T.CylinderGeometry(0.047, 0.052, h, 32, 8)
    const p = body.attributes.position
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i)),
        t = p.getY(i) / h + 0.5
      const drips = 0.004 * Math.sin(a * 7) + 0.007 * Math.cos(a * 3)
      p.setY(i, p.getY(i) + t ** 5 * (drips - 0.015 * (Math.hypot(p.getX(i), p.getZ(i)) < 0.022)))
    }
    body.computeVertexNormals()
    mesh(t, body, wax, x, 0.835 + h / 2, z)
    rod(t, new V(x, 0.828 + h, z), new V(x + 0.004, 0.852 + h, z), 0.0025, iron)
    const tip = new T.SphereGeometry(0.012, 12, 10)
    const pts = tip.attributes.position
    for (let i = 0; i < pts.count; i++) {
      const f = pts.getY(i) / 0.024 + 0.5
      pts.setXYZ(i, pts.getX(i) * (1.08 - 0.8 * f) + 0.008 * f * f, f * 0.054, pts.getZ(i) * (1.08 - 0.8 * f))
    }
    tips.push(mesh(t, tip, lamp, x, 0.842 + h, z))
    const light = plume(t, '#ffb545')
    light.position.set(x, 0.866 + h, z)
    light.material.blending = T.AdditiveBlending
    light.material.opacity = 0.256
    light.scale.setScalar(0.326)
  }
  const cloth = mesh(t, new T.PlaneGeometry(0.686, 0.473), blanket, 0.013, 0.835, 0.055)
  cloth.rotation.set(-Math.PI / 2, 0, -0.032)
  const serving = add(t, new T.Group(), 0, 0.844, 0.05)
  for (const [x, r] of [
    [-0.108, 0.5],
    [0.219, 0.33]
  ]) {
    const sh = add(serving, new T.Mesh(new T.PlaneGeometry(r, r), shade), x, -0.005, 0)
    sh.rotation.x = -Math.PI / 2
  }
  const enamel = surface('#344449', { roughness: 0.2 })
  mesh(serving, new T.CylinderGeometry(0.18, 0.136, 0.021, 46), cream, -0.108, 0, 0)
  mesh(serving, new T.TorusGeometry(0.163, 0.008, 10, 48), enamel, -0.108, 0.014, 0).rotation.x = Math.PI / 2
  const doughnut = add(serving, new T.Group(), -0.108, 0.063, 0)
  const crust = new T.TorusGeometry(0.084, 0.047, 28, 64)
  const edge = (u, v) =>
    0.047 * (1 + 0.075 * Math.cos(4 * u - 0.4) + 0.034 * Math.cos(7 * u + v) + 0.031 * Math.sin(13 * u + 2 * v))
  const { position, uv } = crust.attributes,
    toast = []
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i) * TAU,
      v = uv.getY(i) * TAU
    const h = edge(u, v),
      r = 0.084 + h * Math.cos(v)
    position.setXYZ(i, Math.cos(u) * r, Math.sin(u) * r, h * Math.sin(v))
    const c = 0.59 + 0.51 * random() + 0.66 * (1 - ease(0.03, 0.41, Math.abs(Math.sin(v) + 0.08 * Math.sin(u * 6))))
    toast.push(c, c ** 1.54, c ** 1.7)
  }
  crust.setAttribute('color', new T.Float32BufferAttribute(toast, 3))
  crust.computeVertexNormals()
  const pastry = mesh(doughnut, crust, surface('#c17d3d', { vertexColors: true, roughness: 0.79 }))
  pastry.rotation.x = -Math.PI / 2
  const sugar = new T.InstancedMesh(new T.IcosahedronGeometry(0.0019, 0), cream, 1250)
  const o = new T.Object3D()
  for (let i = 0; i < 1250; i++) {
    const u = Math.random() * TAU,
      v = Math.random() * Math.PI,
      h = edge(u, v),
      r = 0.084 + h * Math.cos(v)
    o.position.set(Math.cos(u) * r, h * Math.sin(v), -Math.sin(u) * r)
    o.rotation.set(u, v, u)
    o.scale.setScalar(0.37 + Math.random() * 0.88)
    o.updateMatrix()
    sugar.setMatrixAt(i, o.matrix)
  }
  doughnut.add(sugar)
  const mug = add(serving, new T.Group(), 0.219, 0.007, 0.012)
  mesh(
    mug,
    new T.CylinderGeometry(0.082, 0.074, 0.15, 36, 1, true),
    surface('#344449', { roughness: 0.2, side: T.DoubleSide }),
    0,
    0.075,
    0
  )
  mesh(mug, new T.TorusGeometry(0.082, 0.006, 10, 36), cream, 0, 0.153, 0).rotation.x = Math.PI / 2
  const coffee = mesh(
    mug,
    new T.CylinderGeometry(0.081, 0.081, 0.004, 36),
    surface('#30180e', { roughness: 0.58 }),
    0,
    0.147,
    0
  )
  mesh(mug, new T.TorusGeometry(0.048, 0.011, 10, 26), enamel, 0.089, 0.073, 0)
  const steam = []
  for (let i = 0; i < 6; i++) steam.push(plume(mug, '#fffef2'))
  return (time, state) => {
    tips.forEach((tip, i) => {
      tip.rotation.z = 0.093 * Math.sin(time * 8 + i) + 0.046 * Math.sin(time * 3.4)
      tip.scale.y = 0.98 + 0.067 * Math.sin(time * 16.36 + i * 3)
    })
    serving.visible = state.ordered
    const elapsed = time - state.bite
    const up = Math.sin(Math.PI * clamp(elapsed / 1.26))
    doughnut.visible = elapsed < 0.66
    doughnut.position.set(-0.108 + 0.09 * up, 0.063 + 0.49 * up, 0.45 * up)
    doughnut.rotation.x = up * 1.04
    const sip = clamp((time - state.sip) / 1.94)
    const lift = Math.sin(sip * Math.PI) ** 2
    mug.position.set(0.219 - 0.189 * lift, 0.007 + 0.266 * lift, 0.012 + 0.603 * lift)
    mug.rotation.x = 0.56 * lift
    coffee.position.y = 0.147 - 0.049 * ease(0.36, 0.65, sip)
    for (const [i, p] of steam.entries()) {
      const a = (time * 0.85 + i / 6) % 1
      p.position.set(Math.sin(time * 3 + 9 * a) * 0.024, 0.185 + a * 0.21, 0.016 * Math.sin(i))
      p.scale.set(0.065 + a * 0.05, 0.094 + a * 0.12, 1)
      p.material.opacity = 0.087 * (1 - a)
      p.renderOrder = 5
    }
  }
}

export function shore(root) {
  const depot = add(root, new T.Group(), ...point(0).toArray())
  depot.rotation.y = facing(0) + Math.PI
  const hut = add(depot, new T.Group(), -6.55, 0, 1.8)
  hut.rotation.y = 1.71
  box(hut, 3.9, 2.45, 2.48, '#a33624', 0, 1.23, 0)
  for (let i = -9; i <= 9; i++) box(hut, 0.045, 2.45, 0.06, trimRed, i * 0.201, 1.24, 1.25)
  for (let i = -5; i <= 5; i++) box(hut, 0.06, 2.45, 0.045, trimRed, 1.95, 1.24, i * 0.22)
  box(hut, 4.41, 0.22, 2.95, snow, 0, 2.55, 0)
  box(hut, 4.36, 0.1, 2.93, oak, 0, 2.418, 0)
  for (const x of [-1.94, 1.94]) for (const z of [-1.23, 1.23]) box(hut, 0.12, 2.35, 0.12, cream, x, 1.19, z)
  box(hut, 3.36, 0.98, 0.12, surface('#673319', { emissive: '#ff9434', emissiveIntensity: 0.75 }), 0, 1.39, 1.32)
  box(hut, 3.6, 0.12, 0.58, pine, 0, 0.91, 1.43)
  sign(hut, 'LUISTINVUOKRAAMO', 'SÄRKÄNNIEMI', 2.57, 0, 2, 1.43)
  for (let i = 0; i < 5; i++) {
    const boot = add(hut, new T.Group(), i * 0.57 - 1.11, 0.975, 1.57)
    box(boot, 0.427, 0.036, 0.018, steel, 0, 0.02, 0)
    box(boot, 0.386, 0.033, 0.06, brass, 0, 0.05, 0)
    box(boot, 0.325, 0.104, 0.143, iron, 0, 0.118, 0)
    box(boot, 0.165, 0.164, 0.135, iron, 0.076, 0.196, 0)
    box(boot, 0.177, 0.034, 0.148, trimRed, 0.076, 0.272, 0)
    for (let j = 0; j < 3; j++)
      box(boot, 0.086, 0.011, 0.147, cream, -0.009, 0.152 + j * 0.034, 0).rotation.z = j % 2 ? -0.22 : 0.22
  }
  for (const x of [-1.76, 1.76]) {
    box(hut, 0.1, 2.44, 0.15, pine, x, 1.21, 1.34)
    box(hut, 0.16, 0.29, 0.15, lamp, x, 1.74, 1.51)
    box(hut, 0.22, 0.07, 0.21, iron, x, 1.92, 1.51)
  }
  pool(depot, -4.7, 1.5, 6)
  // A second sign faces the city so walkers can spot the rental from land.
  box(depot, 0.12, 2.35, 0.12, oak, -3.9, 1.17, 5.5)
  sign(depot, 'RETKILUISTELU', '←  LUISTIMET', 2.52, -3.9, 2.05, 5.59)
  const walls = [wall(hut, 0, 0.2, 3.95, 2.9, 2.6)]
  batch(depot)
  return { root: depot, walls }
}

export async function makeCafe(parent) {
  const root = add(parent, new T.Group(), ...point(LENGTH).toArray())
  root.rotation.y = facing(LENGTH) + Math.PI
  const [band, guests] = await Promise.all([singers(), audience()])
  const outside = lighting(root)
  const footprint = kota(root, outside)
  const walls = [
    footprint,
    wall(root, 0, -5.24, 2.16, 0.93, 2.5),
    wall(root, -2.94, -2.19, 2.4, 0.42, 0.49),
    wall(root, -1.62, -2.62, 0.68, 0.68, 0.93),
    wall(root, 3.98, -3.02, 0.68, 0.68, 0.93),
    wall(root, 1.74, -0.24, 1.56, 0.36, 1.3)
  ]
  const smoke = Array.from({ length: 7 }, () => plume(root, '#bfc4c7'))
  outside.finish()
  const room = add(root, new T.Group()),
    lights = lighting(room)
  const stage = hall(room, lights)
  lights.finish()
  const moving = add(room, new T.Group())
  const fire = bonfire(moving),
    serve = table(moving)
  add(stage, band.root)
  add(room, guests.root)
  const voices = band.root.children.map((o, i) =>
    o.localToWorld(new V(0, i === 1 || i === 2 ? 1.57 : 1.64, 0.11)).toArray()
  )
  batch(root, [room])
  batch(room, [moving, band.root, guests.root])
  return {
    root,
    walls,
    voices,
    hearth: root.localToWorld(new V(-1.71, 0.76, -13.85)).toArray(),
    stage: stage.localToWorld(new V(0, 1.6, 0.15)),
    update(t, state, levels) {
      smoke.forEach((s, i) => {
        const u = (t * 0.15 + i / 7) % 1
        s.position.set(u * u * 4.86 + 0.25 * Math.sin(t + u * 7) * u, 10 + u * 3.46, -13.6 + 0.24 * Math.sin(i + u))
        s.scale.setScalar(0.66 + u * 3.4)
        s.material.opacity = 0.104 * (1 - u)
      })
      if (!room.visible) return
      fire(t)
      serve(t, state)
      band.update(t, levels)
      guests.update(t)
    },
    near(d) {
      room.visible = d < 62
    }
  }
}
