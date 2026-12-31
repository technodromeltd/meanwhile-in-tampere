import * as THREE from 'three'
import { barAngle } from './cyclefit.js'
import { dial } from './motorcycledial.js'
import { assembly, disc, nut, machined, ink, steel } from './motorcycleparts.js'
import { U } from './shared.js'
import { REAR, RU } from './rearview.js'
import { parts, oval, tube, rod, axle, box, ring } from './cycleparts.js'

const { PI, abs } = Math
const rubber = 0x202429,
  black = 0x343a40,
  alloy = 0xb9c2c7,
  brass = 0xd5a258

// Mounted on the steering assembly, including its sun hood. Paint only
// when a digit or one of the rev segments actually changes.
function computer(fork, metal, fit) {
  const screen = document.createElement('canvas')
  screen.width = 384
  screen.height = 240
  const ctx = screen.getContext('2d')
  const map = new THREE.CanvasTexture(screen)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const w = 0.101,
    h = w * 0.625
  const x = fit.x,
    y = fit.grip[1] + 0.058,
    z = fit.grip[2] + 0.1
  const place = (g, d) => g.rotateY(PI).translate(0, 0, d).rotateX(0.73).translate(x, y, z)
  parts(fork, metal, (add) => {
    add(rod(0.014, [x, fit.grip[1] - 0.025, fit.grip[2] + 0.083], [x, y - 0.039, z + 0.021]), black)
    add(place(box(w + 0.026, h + 0.026, 0.038, 0.012), 0.021), rubber)
    add(place(box(w + 0.01, h + 0.01, 0.008, 0.004), 0.004), black)
  })
  const mat = new THREE.MeshBasicMaterial({ map, toneMapped: false })
  const face = new THREE.Mesh(place(new THREE.PlaneGeometry(w, h), -0.001), mat)
  fork.add(face)
  let last
  function text(str, x, y, px, color, weight = 600) {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + px + 'px system-ui, sans-serif'
    ctx.fillText(str, x, y)
  }
  return {
    draw(b) {
      const speed = Math.round(abs(b.v) * 3.6)
      const revs = b.power > 0.04 && b.v > 0 ? Math.round((b.v * 30) / (PI * fit.radius * (b.gear || 1.18))) : 0
      const cells = Math.min(24, Math.round(revs / 5))
      const stamp = `${speed}/${revs}`
      if (stamp === last) return
      last = stamp
      const bg = ctx.createLinearGradient(0, 0, 55, 240)
      bg.addColorStop(0, '#d9e3cb')
      bg.addColorStop(1, '#afc1a8')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, 384, 240)
      const ink = '#142521',
        sub = '#3e5048'
      for (let j = 0; j < 24; j++) {
        ctx.fillStyle = j < cells ? ink : '#9aaf98'
        ctx.fillRect(13 + 15 * j, 18, 11, 17)
      }
      ctx.textAlign = 'center'
      text(String(speed), 145, 171, speed >= 100 ? 121 : 153, ink, 650)
      text('km/h', 145, 213, 34, sub)
      ctx.fillStyle = sub
      ctx.fillRect(268, 64, 2, 142)
      text(String(revs), 326, 148, 50, ink)
      text('RPM', 326, 203, 26, sub)
      map.needsUpdate = true
    },
    dispose() {
      mat.dispose()
      map.dispose()
    }
  }
}

// Reuse the car's view of the road and skyline behind the player. Both
// mirrors sample the same 64 rays, with opposite fields of view.
function mirrors(fork, metal, fit) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { bar: { value: 0 }, ...RU, uHz: U.uHzC },
    vertexShader: `varying vec2 coord;
    void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      REAR +
      `
    varying vec2 coord;uniform vec3 uHz;uniform float bar;
    void main(){
      float side=sign(coord.x);
      vec3 d=normalize(vec3(side*(.02+abs(coord.x)*.58)+bar*1.35,(coord.y-.58)*.43,1.));
      gl_FragColor=vec4(rearV(d,uHz*1.14,side),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  assembly(fork, metal, (add) => {
    for (const s of [-1, 1]) {
      const x = s * 0.467,
        y = 1.255,
        z = 0.351
      add(
        tube(
          0.008,
          [s * 0.231, fit.grip[1], 0.265],
          [s * 0.26, 1.139, 0.289],
          [s * 0.33, 1.191, 0.347],
          [x - s * 0.052, y - 0.024, z + 0.034]
        ),
        black
      )
      add(rod(0.018, [s * 0.23, 1.06, 0.265], [s * 0.25, 1.126, 0.285], 0.011), rubber)
      add(nut(0.016, 0.01).translate(s * 0.246, 1.112, 0.281), steel, machined)
      add(oval(0.021, 0.017, 0.024).translate(x - s * 0.052, y - 0.024, z + 0.034), rubber)
      const at = (g, offset) =>
        g
          .rotateY(PI)
          .translate(0, 0, offset)
          .rotateX(0.21)
          .rotateY(s * 0.395)
          .translate(x, y, z)
      // Taper the inside corner and round the outboard edge. Rim and glass
      // use the same outline, including the side-specific sweep.
      const contour = new THREE.Shape()
      contour.moveTo(s * 0.091, -0.016)
      contour.bezierCurveTo(s * 0.1, 0.015, s * 0.024, 0.046, -s * 0.075, 0.052)
      contour.quadraticCurveTo(-s * 0.105, 0.052, -s * 0.101, 0.023)
      contour.lineTo(-s * 0.096, -0.014)
      contour.bezierCurveTo(-s * 0.092, -0.041, -s * 0.04, -0.048, s * 0.051, -0.047)
      contour.quadraticCurveTo(s * 0.084, -0.046, s * 0.091, -0.016)
      const shell = new THREE.ExtrudeGeometry(contour, {
        depth: 0.014,
        bevelSegments: 3,
        bevelThickness: 0.011,
        bevelSize: 0.008,
        curveSegments: 6
      })
      add(at(shell, 0.008), rubber)
      add(at(new THREE.ShapeGeometry(contour, 8).scale(1.035, 1.048, 1), -0.0195), steel, machined)
      const face = at(new THREE.ShapeGeometry(contour, 10), -0.0203)
      const uv = face.attributes.uv
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) / 0.206 - s * 0.51, 0.5 + uv.getY(j) / 0.104)
      fork.add(new THREE.Mesh(face, mat))
    }
  })
  return mat
}

function risers(add, y, z) {
  // Upper bridge, split clamps and four exposed socket-head bolts.
  add(rod(0.032, [0, 0.926, 0.356], [0, 1.01, 0.316]), black)
  add(box(0.168, 0.039, 0.081, 0.017).translate(0, 0.964, 0.343), black)
  add(axle(0.015, 0.178).translate(0, y - 0.059, z + 0.075), black)
  for (const s of [-1, 1]) {
    const x = s * 0.057
    add(box(0.046, 0.072, 0.062, 0.012).translate(x, y - 0.093, z + 0.075), black)
    add(box(0.043, 0.023, 0.084, 0.009).translate(x, y - 0.046, z + 0.075), 0x50565c, machined)
    for (const d of [-0.025, 0.025]) {
      const v = z + 0.075 + d
      add(disc(0.011, 0.005, 16).translate(x, y - 0.034, v), ink)
      add(disc(0.008, 0.006, 16).translate(x, y - 0.032, v), alloy, machined)
      add(nut(0.004, 0.003).translate(x, y - 0.029, v), ink)
    }
    // A brake line and switch loom loop back to the headstock.
    add(
      tube(
        0.0045,
        [s * 0.249, y, z],
        [s * 0.211, y - 0.015, z - 0.013],
        [s * 0.127, y - 0.044, z + 0.047],
        [s * 0.065, 0.996, 0.351],
        [s * 0.06, 0.89, 0.428]
      ),
      ink
    )
    add(
      tube(
        0.005,
        [s * 0.214, y, z + 0.04],
        [s * 0.193, y - 0.017, z + 0.093],
        [s * 0.12, y - 0.064, z + 0.132],
        [s * 0.051, 0.936, 0.408]
      ),
      rubber
    )
    for (const d of [0.165, 0.179])
      add(
        axle(0.017, 0.007)
          .rotateZ(s * 0.41)
          .translate(s * d, y - 0.037 + (d - 0.165) * 0.47, z + 0.054),
        ink
      )
  }
  add(disc(0.032, 0.014).translate(0, 1, 0.284), ink)
  add(disc(0.024, 0.012).translate(0, 1.009, 0.284), steel, machined)
  add(disc(0.016, 0.01).translate(0, 1.012, 0.284), ink)
  add(box(0.029, 0.032, 0.011, 0.005).rotateY(0.31).translate(0, 1.028, 0.284), black)
}

function switchgear(add, s, hub, y, z) {
  const at = (g, x, h, d) => g.translate(hub + x * s, y + h, z + d)
  add(at(box(0.058, 0.071, 0.074, 0.016), 0.012, 0, 0), rubber)
  add(at(box(0.055, 0.058, 0.013, 0.006), 0.012, 0.003, -0.032), black)
  add(at(axle(0.028, 0.026), -0.019, 0, 0.018), ink)
  add(at(nut(0.011, 0.014), 0, 0.017, 0.061), steel, machined)
  if (s < 0) {
    // Engine cut-out, starter and front brake fluid reservoir.
    add(at(box(0.031, 0.024, 0.016, 0.005).rotateX(-0.32), 0.014, 0.016, -0.039), 0xc83327)
    add(at(box(0.024, 0.01, 0.011, 0.003), 0.013, -0.009, -0.039), ink)
    add(at(box(0.006, 0.003, 0.003), 0.014, 0.015, -0.047), alloy)
    add(at(box(0.073, 0.045, 0.056, 0.009), -0.021, 0.019, 0.063), black)
    add(at(box(0.075, 0.008, 0.058, 0.003), -0.021, 0.044, 0.063), rubber)
    for (const d of [-0.047, 0.005]) add(at(disc(0.004, 0.003, 10), d, 0.049, 0.063), steel, machined)
    for (let i = 0; i < 4; i++) add(at(box(0.032, 0.001, 0.002), -0.021, 0.048, 0.052 + 0.006 * i), 0x6e7477)
  } else {
    for (const h of [0.023, 0.003, -0.017]) {
      add(at(box(0.032, 0.014, 0.014, 0.004), 0.013, h, -0.036), ink)
      add(at(box(0.011, 0.003, 0.003), 0.013, h, -0.044), alloy)
    }
    add(at(box(0.012, 0.01, 0.009, 0.003), -0.009, 0.003, -0.037), brass)
  }
}

export function handlebars(fork, metal, fit, root) {
  const motor = !!fit.peg
  const [width, y, z] = fit.grip,
    mid = fit.x
  const dash = motor ? dial(root, metal) : computer(fork, metal, fit)
  const glass = motor && mirrors(fork, metal, fit)
  const grips = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.03, roughness: 0.81 })
  const levers = []
  const make = motor ? assembly : parts
  const bar = make(fork, metal, (add) => {
    if (motor) risers(add, y, z)
    for (const s of [1, -1]) {
      const x = mid + s * width,
        hub = x - s * 0.101
      const at = (g, d = 0) => g.translate(x + s * d, y, z)
      if (motor) {
        add(
          tube(
            0.016,
            [mid + s * 0.076, y - 0.059, z + 0.075],
            [mid + s * 0.15, y - 0.047, z + 0.074],
            [hub, y, z + 0.017],
            [x, y, z]
          ),
          black
        )
        switchgear(add, s, hub, y, z)
      } else {
        add(tube(0.012, [mid, y, z + 0.074], [hub, y + 0.004, z + 0.061], [x - s * 0.052, y, z], [x, y, z]), black)
        if (s > 0) {
          add(rod(0.009, [hub, y, z], [hub, y + 0.041, z + 0.024]), rubber)
          add(oval(0.027, 0.018, 0.027).translate(hub, y + 0.048, z + 0.024), brass)
        }
      }
      add(at(axle(0.018, 0.149)), black)
      add(at(axle(0.02, 0.01), 0.072), alloy)
      add(at(axle(0.023, 0.009), -0.064), motor ? brass : alloy)
      if (!motor) add(at(axle(0.027, 0.038), -0.089), rubber)
      else {
        add(at(axle(0.022, 0.032), 0.084), ink)
        add(at(axle(0.019, 0.004), 0.101), steel, machined)
      }
      add(rod(0.01, [hub, y, z + 0.015], [hub, y + 0.011, z + 0.062]), alloy)
      // Bowden housings run forward and cross under the stem.
      add(
        tube(
          motor ? 0.006 : 0.0037,
          [hub, y, z + 0.061],
          [hub - s * 0.055, y - (motor ? 0.051 : 0.005), z + 0.098],
          [mid - s * 0.036, y - (motor ? 0.111 : 0.034), z + 0.17],
          [mid - s * 0.052, y - 0.151, z + 0.194],
          [mid, y - 0.29, z + 0.21]
        ),
        rubber
      )
      const lever = make(fork, metal, (put) => {
        put(
          tube(0.0058, [0, 0, 0], [s * 0.046, 0.002, 0.023], [s * 0.113, -0.003, 0.022], [s * 0.15, -0.009, 0.004]),
          alloy
        )
        put(oval(0.009, 0.009, 0.009).translate(s * 0.15, -0.009, 0.004), alloy)
      })
      lever.position.set(hub, y + 0.011, z + 0.062)
      levers.push(lever)
    }
  })
  bar.name = 'Handlebar'
  parts(fork, grips, (add) => {
    for (const s of [1, -1]) {
      const x = mid + s * width
      add(axle(0.0185, 0.123).translate(x, y, z), rubber)
      for (let i = -6; i <= 6; i++) add(ring(0.0185, 0.0013, 16).translate(x + i * 0.009, y, z), black)
    }
  })
  return {
    draw(b) {
      if (glass) glass.uniforms.bar.value = barAngle(b)
      dash.draw(b)
      levers[0].rotation.y = motor ? (b.shift || 0) * 1.25 : b.bracing * 0.23
      levers[1].rotation.y = -b.bracing * 0.23
    },
    dispose() {
      dash.dispose()
      grips.dispose()
      if (glass) glass.dispose()
    }
  }
}
