import { hairBreeze } from './laikkuHair.js'
import { guitarMotion, alignGuitarPalm } from './laikkuMotion.js'
import { stageShadows } from './laikkuShadows.js'
import { concertSeats } from './concertSeats.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { packedModels } from './packed.js'
import { BOX } from './solids.js'

const X = -44.6,
  Z = -103.4,
  Y = 92.12
const title = 'Nainen joka hukkui Tammerkoskeen'
// Follow the park grade so the paving meets the steps and the bench feet sit on turf.
function forecourt(root, W, S, seats) {
  function surface(turf) {
    const size = 256,
      cv = document.createElement('canvas')
    cv.width = cv.height = size
    const ctx = cv.getContext('2d')
    const data = ctx.createImageData(size, size)
    let seed = 94
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        seed = (seed * 16807) % 2147483647
        const noise = seed / 2147483647 - 0.5,
          grout = x % 64 < 2 || y % 64 < 2
        const n = turf ? noise * 46 : noise * 18 - (grout ? 35 : 0) + 6 * Math.sin(13 * (x >> 6) + (y >> 6))
        data.data.set(turf ? [71 + n, 97 + n, 43 + n, 255] : [164 + n, 162 + n, 157 + n, 255], (y * size + x) * 4)
      }
    ctx.putImageData(data, 0, 0)
    const map = new T.CanvasTexture(cv)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    const depth = turf ? 11 : 5,
      mid = turf ? 12.5 : 4.5
    const g = new T.PlaneGeometry(14.4, depth, 48, depth * 4).rotateX(-Math.PI / 2).translate(0, 0, mid)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      p.setY(i, W.ground(X + x, Z + z) - Y + 0.038)
    }
    // Soft contact beneath the benches, including on the low graphics setting.
    const tint = []
    for (let i = 0; i < p.count; i++) {
      let shade = 1
      if (turf)
        for (const seat of seats) {
          const dx = p.getX(i) - seat.x,
            dz = p.getZ(i) - seat.z + 0.15
          const across = Math.max(0, Math.abs(dx) - 1.12)
          shade = Math.min(shade, 1 - 0.42 * Math.exp(-9 * (across ** 2 + (dz + Math.sin(seat.angle) * dx) ** 2)))
        }
      tint.push(shade, shade, shade)
    }
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    g.computeVertexNormals()
    map.repeat.set(6, depth / 2.4)
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ map, roughness: 1, vertexColors: true }))
    m.receiveShadow = true
    root.add(m)
    return m
  }
  const grass = surface(true),
    paving = surface(false)
  return () => {
    grass.visible = paving.visible = !S.snow
  }
}

function stage(root, seats) {
  const parts = []
  function put(g, c, x, y, z, rz = 0) {
    g.rotateZ(rz).translate(x, y, z)
    g.setAttribute(
      'color',
      new T.Float32BufferAttribute(Array(g.attributes.position.count).fill(new T.Color(c).toArray()).flat(), 3)
    )
    parts.push(g.index ? g.toNonIndexed() : g)
  }
  function box(c, x, y, z, w, h, d) {
    put(new T.BoxGeometry(w, h, d), c, x, y, z)
  }
  function rod(c, x, y, z, r, h, rz) {
    put(new T.CylinderGeometry(r, r, h, 12), c, x, y, z, rz)
  }
  function finish(mat) {
    const m = new T.Mesh(mergeGeometries(parts), mat)
    stageShadows(m)
    root.add(m)
    parts.length = 0
    return m
  }
  const steel = 0x5e6364,
    black = 0x202323,
    wood = 0x936742
  box(0x9b9e9c, 0, -0.56, 0, 9, 1, 3.8)
  for (let i = 0; i < 20; i++) box(i % 2 ? 0xa78a69 : 0xa18463, 0, -0.03, -1.805 + i * 0.19, 9, 0.06, 0.187)
  for (let i = 0; i < 3; i++) {
    box(0xb7b9b8, 0, -0.27 - i * 0.16, 2.06 + i * 0.34, 9, 0.24, 0.34)
    box(steel, 0, -0.18 - i * 0.16, 2.235 + i * 0.34, 9, 0.026, 0.014)
  }
  // Slim mullions, folding glazed sides and a timber-lined projecting roof.
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 5; i++) box(steel, 4.4 * s, 1.852 + 0.068 * i, -1.71 + 0.7 * i, 0.09, 3.704 + 0.136 * i, 0.056)
    box(black, 4.4 * s, 3.66, 0.02, 0.1, 0.06, 3.64)
    box(steel, 4.4 * s, 0.05, 0.02, 0.1, 0.1, 3.64)
    box(black, 3.46 * s, 3.54, 1.77, 0.41, 0.69, 0.36)
    box(0x353a3b, 3.46 * s, 3.54, 1.96, 0.36, 0.63, 0.024)
    rod(black, 3.46 * s, 3.93, 1.77, 0.026, 0.21)
  }
  box(black, 0, 3.89, 1.75, 8.85, 0.068, 0.068)
  // Chair and a low boom microphone.
  for (const s of [-1, 1]) {
    for (const z of [-0.19, 0.18]) rod(black, 0.205 * s, 0.215, z, 0.014, 0.43)
    rod(black, 0.205 * s, 0.65, -0.19, 0.013, 0.46)
  }
  box(wood, 0, 0.423, 0, 0.47, 0.045, 0.436)
  box(wood, 0, 0.803, -0.195, 0.47, 0.15, 0.035)
  rod(black, -0.49, 0.018, 0.6, 0.129, 0.036)
  rod(black, -0.49, 0.54, 0.6, 0.009, 1.05)
  const boom = (from, to, r, c) => {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to),
      d = b.clone().sub(a)
    const g = new T.CylinderGeometry(r, r, d.length(), 12)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
    put(g, c, ...a.lerp(b, 0.5).toArray())
  }
  boom([-0.62, 1.018, 0.68], [-0.094, 1.145, 0.356], 0.011, black)
  boom([-0.094, 1.145, 0.356], [-0.012, 1.15, 0.235], 0.017, black)
  put(new T.SphereGeometry(0.029, 12, 10), steel, -0.012, 1.15, 0.235)
  finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, emissive: 0x11100f }))
  for (const side of [-1, 1]) box(0x99aeb0, side * 4.4, 1.83, 0, 0.024, 3.66, 3.55)
  box(0x91a6aa, 0, 1.86, -1.75, 8.86, 3.72, 0.024)
  finish(
    new T.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      roughness: 0.23
    })
  )
  // Bent ceiling with a thin weather skin, exposed triangular trusses and suspended light rail.
  const ceiling = (z) => 4.02 + 0.21 * z + 0.038 * z * z
  for (let i = 0; i < 38; i++) {
    const z = -2 + i * 0.13,
      slope = -Math.atan(0.21 + 0.076 * z)
    put(new T.BoxGeometry(9.46, 0.092, 0.16).rotateX(slope), 0x737677, 0, ceiling(z) + 0.092, z)
    put(
      new T.BoxGeometry(9.39, 0.048, 0.131 / Math.cos(slope)).rotateX(slope),
      i % 3 ? wood : 0xa27552,
      0,
      ceiling(z),
      z
    )
  }
  for (const z of [-1.6, 0.02, 1.77]) {
    const h = ceiling(z) - 0.49
    box(steel, 0, h, z, 8.85, 0.042, 0.042)
    for (let i = 0; i < 16; i++) {
      const x = -4.4 + i * 0.55
      boom([x, h, z], [x + 0.55, h + 0.45, z], 0.014, steel)
      rod(steel, x, h + 0.225, z, 0.014, 0.45)
      if (z > 1 && i % 2 === 1) put(new T.CylinderGeometry(0.069, 0.065, 0.17, 12).rotateX(0.44), black, x, h - 0.1, z)
    }
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) box(0x86593c, 0, 0.068 + i * 0.42 + j * 0.139, -0.78 - i * 0.29, 4.4, 0.133, 0.28)
  }
  finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, emissive: 0x100b06 }))
  // Body contour and soundboard in guitar-local coordinates. Neck points to the player's left.
  const contour = new T.Shape()
  contour.moveTo(-0.29, 0)
  for (const s of [1, -1]) {
    if (s > 0)
      contour
        .bezierCurveTo(-0.29, 0.21, -0.135, 0.228, -0.047, 0.159)
        .bezierCurveTo(0.065, 0.067, 0.071, 0.172, 0.158, 0.15)
        .bezierCurveTo(0.24, 0.13, 0.24, 0.062, 0.24, 0)
    else
      contour
        .bezierCurveTo(0.24, -0.062, 0.24, -0.13, 0.158, -0.15)
        .bezierCurveTo(0.071, -0.172, 0.065, -0.067, -0.047, -0.159)
        .bezierCurveTo(-0.135, -0.228, -0.29, -0.21, -0.29, 0)
  }
  put(
    new T.ExtrudeGeometry(contour, { depth: 0.097, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }),
    0x582919,
    0,
    0,
    -0.05
  )
  put(new T.ShapeGeometry(contour), 0xe2a451, 0, 0, 0.052)
  for (const [r, c, z] of [
    [0.06, 0x552f1c, 0.053],
    [0.056, 0xffd186, 0.054],
    [0.05, 0x1d120e, 0.055]
  ])
    put(new T.CircleGeometry(r, 36), c, 0.053, 0, z)
  box(0x3c2117, -0.097, 0, 0.061, 0.033, 0.146, 0.014)
  box(0x45231a, 0.42, 0, 0.025, 0.42, 0.055, 0.05)
  box(0x251714, 0.37, 0, 0.055, 0.49, 0.055, 0.01)
  box(0x6a3721, 0.675, 0, 0.032, 0.144, 0.078, 0.024)
  for (let i = 0; i < 18; i++) box(0xdeb67d, 0.61 - 0.72 * (1 - 2 ** (-i / 12)), 0, 0.061, 0.002, 0.055, 0.002)
  for (let i = 0; i < 6; i++) {
    box(0xffedcd, 0.265, (i - 2.5) * 0.008, 0.07, 0.724, 0.0008, 0.001)
    rod(steel, 0.635 + 0.041 * (i % 3), i < 3 ? 0.044 : -0.044, 0.034, 0.008, 0.025)
  }
  const guitar = finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, emissive: 0x160b05 }))
  guitar.position.set(-0.068, 0.821, 0.18)
  guitar.rotation.set(-0.035, 0, 0.22)
  // Split the bench rows around a walkable central aisle.
  for (const seat of seats) {
    const { x, y, z, angle } = seat
    const first = parts.length
    for (let i = -2; i <= 2; i++) box(0x96948c, x, y + 0.416, z + i * 0.081, 2.56, 0.061, 0.074)
    for (const off of [-1.04, 1.04]) {
      box(steel, x + off, y + 0.36, z, 0.052, 0.056, 0.39)
      for (const s of [-1, 1]) box(steel, x + off, y + 0.104, z + s * 0.147, 0.045, 0.51, 0.044)
    }
    for (let i = first; i < parts.length; i++) parts[i].translate(-x, 0, -z).rotateY(angle).translate(x, 0, z)
  }
  finish(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65 }))
  const light = document.createElement('canvas')
  light.width = light.height = 128
  const g = light.getContext('2d'),
    gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [t, a] of [
    [0, 1],
    [0.45, 0.42],
    [1, 0]
  ])
    gradient.addColorStop(t, 'rgba(255,255,255,' + a + ')')
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  const glow = new T.CanvasTexture(light)
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.43, 0.79),
    new T.MeshBasicMaterial({ map: glow, color: 0x160d17, transparent: true, opacity: 0.8, depthWrite: false })
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.006
  root.add(shadow)
}
// Solve shoulder and elbow rotations in world space after sampling the seated clip.
function guitarArm(body, side, pose) {
  const bone = (name) => body.getObjectByName('Bip01_' + side + '_' + name)
  const upper = bone('UpperArm'),
    elbow = bone('Forearm'),
    wrist = bone('Hand')
  const fingerOffsets = [0, 0.001, 0.012, 0.007, -0.009]
  const fingers = [0, 1, 2, 3, 4].map((i) => [bone('Finger' + i), bone('Finger' + i + '1'), bone('Finger' + i + '2')])
  for (const joint of [upper, elbow, wrist, ...fingers.flatMap(([base, mid]) => [base, mid])])
    pose.push([joint, joint.quaternion.clone()])
  const point = (node) => node.getWorldPosition(new T.Vector3())
  // Reuse scratch transforms across the individual finger joints.
  const origin = new T.Vector3(),
    from = new T.Vector3(),
    to = new T.Vector3()
  const rotation = new T.Quaternion(),
    parent = new T.Quaternion(),
    inverse = new T.Quaternion()
  function aim(joint, end, target) {
    joint.getWorldPosition(origin)
    end.getWorldPosition(from).sub(origin).normalize()
    to.subVectors(target, origin).normalize()
    rotation.setFromUnitVectors(from, to)
    joint.parent.getWorldQuaternion(parent)
    joint.quaternion.premultiply(inverse.copy(parent).invert().multiply(rotation).multiply(parent))
  }
  return (target, tip) => {
    const a = point(upper),
      b = point(elbow),
      c = point(wrist),
      u = a.distanceTo(b),
      v = b.distanceTo(c)
    const dir = target.clone().sub(a),
      d = Math.min(dir.length(), u + v - 0.0001)
    dir.normalize()
    const pole = side === 'L' ? new T.Vector3(0.5, -1, -0.25) : new T.Vector3(-1, 0.53, 0.45)
    pole.addScaledVector(dir, -pole.dot(dir)).normalize()
    const f = (u * u - v * v + d * d) / (2 * d)
    aim(upper, elbow, a.addScaledVector(dir, f).addScaledVector(pole, Math.sqrt(Math.max(0, u * u - f * f))))
    aim(elbow, wrist, target)
    aim(wrist, fingers[2][0], tip)
    alignGuitarPalm(wrist, side, fingers[1][0], fingers[2][0], fingers[4][0])
    const [thumb, knuckle, end] = fingers[0]
    if (side === 'L') {
      // The thumb braces the back. The fingertips curve over the front.
      aim(thumb, knuckle, target.clone().add(new T.Vector3(0.025, 0.064, -0.077)))
      aim(knuckle, end, target.clone().add(new T.Vector3(0.026, 0.13, -0.085)))
      for (let i = 1; i <= 4; i++) {
        const [base, mid, distal] = fingers[i]
        const touch = point(base)
        touch.y = target.y + 0.105 + 0.22 * (touch.x - target.x) + fingerOffsets[i]
        touch.z = Z + 0.246
        const arc = touch.clone()
        arc.z += 0.036
        aim(base, mid, arc)
        aim(mid, distal, touch)
      }
    } else {
      // Keep the thumb above the picking fingers as the wrist moves.
      aim(thumb, knuckle, target.clone().add(new T.Vector3(0.07, -0.04, -0.075)))
      aim(knuckle, end, target.clone().add(new T.Vector3(0.09, -0.085, -0.105)))
      for (let i = 1; i <= 4; i++) {
        const [, mid, distal] = fingers[i]
        const touch = point(mid)
        touch.x += 0.022
        touch.y -= 0.016
        touch.z = Z + 0.252
        aim(mid, distal, touch)
      }
    }
  }
}
// The portrait is baked into the skinned mesh. Keep its brows, freckles,
// eyes and lips in the original colour space when tinting the hair and cloth.
function singerMaterial(material) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 uvHair = vMapUv;
      float strand = dot(diffuseColor.rgb, vec3(.299, .587, .114));
      bool scalp = uvHair.y < .34 && (uvHair.y < .137 || abs(uvHair.x - .75) > .073);
      bool lash = uvHair.y > .87 && abs(uvHair.x-.747)<.049;
      // Two skirt panels, bodice and sleeves. Keep the original shadow
      // detail in the fabric and feather the neckline into the skin.
      bool panel = abs(uvHair.x-.25)<.082;
      float footprint = max(fwidth(uvHair.x)*78.,fwidth(uvHair.y)*39.);
      bool bareArm = uvHair.x<.5 && abs(uvHair.x-.25)>.097 && uvHair.y>.405 && uvHair.y<.605;
      if (bareArm) {
        float elbow = smoothstep(.005,.042,abs(abs(uvHair.x-.25)-.141));
        diffuseColor.rgb = vec3(.505,.26,.148)*(.84+.16*elbow)*mix(1.,.72,smoothstep(.18,.22,abs(uvHair.x-.25)));
      } else if (panel || (uvHair.x<.5 && uvHair.y>.405 && uvHair.y<.605)) {
        vec2 st = uvHair * vec2(78.,39.);
        vec2 cell = floor(st);
        vec2 rand = fract(sin(vec2(dot(cell,vec2(13.13,77.9)),dot(cell,vec2(39.4,19.2))))*4358.37);
        vec2 q = fract(st)-.5 + .31*(rand-.5);
        float r = length(q);
        float petals = cos(atan(q.y,q.x)* (rand.x>.36 ? 9. : 5.)+rand.y*6.);
        float width = (.175+.059*petals+.053*rand.y)*(rand.x>.36 ? 1. : .78);
        float aa = clamp(footprint,.016,.28)*.55;
        vec3 cloth = vec3(.005,.012,.033);
        vec2 leaf = q-vec2(.07,.285);
        float stem = length(vec2(leaf.x+.5*leaf.y,leaf.y*.24));
        cloth = mix(cloth,vec3(.17,.185,.049),1.-smoothstep(.017-aa,.017+aa,stem));
        vec3 flower = rand.x>.36 ? vec3(.92,.87,.75) : vec3(.15,.32,.61);
        flower = mix(vec3(.96,.50,.045),flower,smoothstep(.067-aa,.067+aa,r));
        cloth = mix(cloth,flower,1.-smoothstep(width-aa,width+aa,r));
        cloth = mix(cloth,vec3(.053,.07,.092),smoothstep(.15,.55,footprint));
        diffuseColor.rgb = mix(cloth*clamp(strand*27.,.24,1.25),diffuseColor.rgb,smoothstep(.145,.28,diffuseColor.r));
      } else if (lash) {
        // Separate lash filaments sit on a single texel of the lid card.
        if (abs(uvHair.x-.744)<.00025 && abs(uvHair.y-.91)<.00025) diffuseColor.a = 1.;
        diffuseColor.rgb = vec3(.021,.012,.007);
      } else if (uvHair.x > .5 && scalp) {
        float mask = 1. - smoothstep(.032, .132, diffuseColor.r);
        float lightness = sqrt(strand);
        float highlight = smoothstep(.028,.205,lightness);
        // Darker roots where the hair meets the skin.
        highlight *= 1. - .93 * smoothstep(.105,.205,lightness);
        vec3 blonde = mix(vec3(.06,.029,.012), vec3(.325,.161,.061), highlight);
        diffuseColor.rgb = mix(diffuseColor.rgb, blonde, mask);
      } else if (uvHair.x>.5 && uvHair.y>.35 && uvHair.y<.57 && abs(uvHair.x-.75)<.15) {
        diffuseColor.rgb *= mix(vec3(1.),vec3(.94,1.05,1.22),smoothstep(.35,.404,uvHair.y));
      } else if (uvHair.x>.5 && uvHair.x<.60 && uvHair.y>.43) {
        diffuseColor.rgb *= vec3(.62,.54,.49);
      }
    `
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;')
  }
}
async function soloist(root) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js')
  ])
  const loader = packedModels(new GLTFLoader().setMeshoptDecoder(MeshoptDecoder))
  const directory = import.meta.env.BASE_URL + 'photo/models/people/'
  const [model, clips, { singerFace }, track] = await Promise.all([
    loader.loadAsync(directory + 'laikunlava.glb'),
    loader.loadAsync(directory + 'clips_f.glb'),
    import('./laikkuFace.js'),
    fetch(new URL('./laikkuFace.bin', import.meta.url)).then(async (r) => {
      if (!r.ok) throw new Error('Laikunlava facial animation ' + r.status)
      return new Uint8Array(await r.arrayBuffer())
    })
  ])
  const body = model.scene
  body.traverse((m) => {
    if (!m.isMesh) return
    stageShadows(m)
    if (!m.isSkinnedMesh) {
      if (m.name === 'Strands' || m.name === 'Wisps') {
        m.material.roughness = 0.66
        m.material.emissive.setRGB(0.036, 0.021, 0.009)
      }
      return
    }
    m.frustumCulled = false
    singerMaterial(m.material)
    m.material.normalScale.setScalar(0.38)
    m.material.emissive.setRGB(0.36, 0.31, 0.285)
  })
  const head = body.getObjectByName('Bip01_Head')
  const face = singerFace(body, track)
  const breeze = hairBreeze(body.getObjectByName('Wisps')?.morphTargetInfluences ?? [])
  const mixer = new T.AnimationMixer(body)
  mixer.clipAction(clips.animations.find((a) => a.name === 'sit')).play()
  // The seated clip leans back. Bring the shoulders over the instrument and
  // counter-rotate the head to keep the singer facing the microphone.
  const spine = body.getObjectByName('Bip01_Spine')
  const lean = (bone, angle, axis = new T.Vector3(1, 0, 0)) => {
    axis.applyQuaternion(bone.parent.getWorldQuaternion(new T.Quaternion()).invert())
    bone.rotateOnWorldAxis(axis, angle)
  }
  // Restore sampled rotations before the mixer skips unchanged tracks.
  const collar = body.getObjectByName('Bip01_R_Clavicle')
  const pose = [spine, head, collar].map((bone) => [bone, bone.quaternion.clone()])
  const left = guitarArm(body, 'L', pose),
    right = guitarArm(body, 'R', pose)
  root.add(body)
  let nod = 0
  return (dt, t, weather) => {
    const { open, voice, away, look, closed, breath } = face(t)
    for (const [bone, rotation] of pose) bone.quaternion.copy(rotation)
    mixer.update(dt * 0.35)
    for (const [bone, rotation] of pose) rotation.copy(bone.quaternion)
    const { stroke, accent, fret } = guitarMotion(t)
    nod += (accent - nod) * (1 - Math.exp(-dt * 10))
    lean(spine, 0.22 + 0.012 * nod + 0.006 * breath)
    const pitch = -0.15 + 0.05 * nod - 0.035 * open - 0.022 * voice + 0.17 * away + 0.025 * closed
    const yaw = 0.065 * Math.sin(t * 0.51) + 0.205 * away + 0.17 * look
    const roll = 0.026 * Math.sin(0.85 * t) + 0.035 * closed
    lean(head, pitch)
    lean(head, yaw, new T.Vector3(0, 1, 0))
    lean(head, roll, new T.Vector3(0, 0, 1))
    breeze(dt, yaw + roll, pitch, weather)
    // Roll the picking shoulder forward to clear the upper rim of the body.
    lean(collar, 0.52, new T.Vector3(0, 1, 0))
    const at = (x, y, z) => new T.Vector3(X + x, Y + y, Z + z)
    const strum = 0.024 * stroke
    left(at(fret, 0.81 + (fret - 0.36) * 0.22, 0.207), at(fret, 0.88 + (fret - 0.36) * 0.22, 0.288))
    right(at(-0.144, 0.929 + strum, 0.352), at(-0.053, 0.843 + 1.4 * strum, 0.284 + 0.008 * Math.abs(stroke)))
  }
}

function liveMix(sound) {
  const x = sound.x,
    audio = new Audio(import.meta.env.BASE_URL + 'laikunlava.mp3')
  audio.loop = true
  const src = x.createMediaElementSource(audio),
    eq = x.createBiquadFilter(),
    pan = x.createPanner(),
    wide = x.createGain(),
    direct = x.createGain(),
    master = x.createGain()
  eq.type = 'lowpass'
  eq.frequency.value = 18000
  pan.panningModel = 'HRTF'
  pan.refDistance = 10
  pan.rolloffFactor = 0
  pan.setPosition(X, Y + 1.55, Z)
  master.gain.value = 0
  src.connect(eq)
  eq.connect(pan).connect(direct).connect(master)
  eq.connect(wide).connect(master)
  // Keep the original stereo master up front. A quiet reflection from the
  // canopy follows the directional feed, without adding a long reverb tail.
  const canopy = x.createDelay(0.1),
    reflection = x.createGain()
  canopy.delayTime.value = 0.032
  reflection.gain.value = 0.075
  direct.connect(canopy).connect(reflection).connect(master)
  master.connect(sound.limiter)
  let retryAt = 0
  function play() {
    if (!audio.paused || x.currentTime < retryAt) return
    retryAt = x.currentTime + 3
    audio.play().catch(() => {
      /* Retry automatically if the browser initially blocked playback. */
    })
  }
  function fadeOut() {
    sound.set(master.gain, 0, 0.24)
    sound.set(sound.out.gain, 0.7, 0.25)
  }
  function mix(d, front) {
    const near = Math.max(0, Math.min(1, (18 - d) / 11)) * front
    sound.set(wide.gain, 0.69 * near, 0.22)
    sound.set(direct.gain, 1 - 0.69 * near, 0.22)
    sound.set(eq.frequency, 1800 + (front * 16000) / (1 + Math.max(0, d - 9) * 0.13), 0.25)
    sound.set(
      master.gain,
      Math.min(1, 8 / Math.max(1, d)) * Math.max(0, Math.min(1, (40 - d) / 16)) * (0.34 + 0.66 * front),
      0.32
    )
    sound.set(sound.out.gain, 0.7 - (audio.paused ? 0 : near * 0.49), 0.42)
  }
  return { audio, play, mix, fadeOut }
}
export function concert(scene, W, solids, S, folk, sound, toast) {
  const root = new T.Group()
  root.name = 'Laikunlava'
  root.position.set(X, Y, Z)
  scene.add(root)
  solids.add(BOX, X, Z, 0, 4.52, 1.9, 0.05, Y - 1.1, Y + 4)
  const seats = []
  for (let row = 0; row < 6; row++)
    for (const side of [-1, 1])
      for (let block = 0; block < 2; block++) {
        const x = side * (2.18 + block * 3.13 + (row % 2) * 0.34),
          z = 8.6 + row * 1.54 - block * 0.54,
          y = W.ground(X + x, Z + z)
        if (
          !solids.free(X + x, Z + z, y, 0.75) ||
          Math.abs(W.ground(X + x - 1, Z + z) - W.ground(X + x + 1, Z + z)) > 0.32
        )
          continue
        const angle = side * (block ? 0.28 : 0.08)
        seats.push({ x, y: y - Y + 0.038, z, angle })
        solids.add(BOX, X + x, Z + z, angle, 1.28, 0.2, 0.04, y - 0.2, y + 0.46)
      }
  const seating = concertSeats(S, root.position, seats)
  let built = false,
    season,
    anim,
    loading = false,
    retryAt = 0,
    music,
    audible = false,
    d = Infinity,
    registered
  function update(dt, inside) {
    d = inside || !S.play ? Infinity : Math.hypot(S.p.x - X, S.p.z - Z, S.p.y - Y)
    root.visible = d < 135
    if (root.visible && !built) {
      built = true
      season = forecourt(root, W, S, seats)
      stage(root, seats)
    }
    // Give the dedicated model time to load before the 26 m audio trigger.
    if (d < 55 && !anim && !loading && S.time >= retryAt) {
      loading = true
      soloist(root)
        .then((fn) => (anim = fn))
        .catch((e) => {
          loading = false
          retryAt = S.time + 15
          console.warn('Laikunlava', e)
        })
    }
    if (root.visible) season?.()
    if (root.visible && folk.still && registered !== folk.still) {
      registered = folk.still
      for (const { x, y, z, angle, ph0 } of seating.audience)
        registered.unshift({ x, y, z, a: angle, clip: 'sit', still: true, bench: true, ph0, concert: true })
    }
    // The concert runs independently once started. Distance only changes the mix.
    if (!music && d < 26 && sound.x) {
      music = liveMix(sound)
      toast('Laikunlava', title, 5500)
    }
    if (music && d < 40) {
      music.play()
      audible = true
      music.mix(d, Math.max(0, Math.min(1, (S.p.z - Z + 2) / 5)))
    } else if (audible) {
      music.fadeOut()
      audible = false
    }
    if (root.visible) anim?.(dt, music?.audio.currentTime ?? 0, S.weather)
  }
  return {
    update,
    seating,
    get near() {
      return d < 19
    }
  }
}
