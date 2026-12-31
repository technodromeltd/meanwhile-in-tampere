import * as THREE from 'three'
import { U } from './shared.js'
import { REAR, RU } from './rearview.js'
import { parts, oval, tube, rod, axle, box, ring } from './cycleparts.js'

const { PI, abs } = Math
const rubber = 0x202429,
  black = 0x343a40,
  alloy = 0xb9c2c7,
  brass = 0xd5a258

// Mounted on the steering assembly, including its sun hood. Paint only
// when a digit, the gear, or one of the rev segments actually changes.
function computer(fork, metal, fit) {
  const motor = !!fit.peg
  const screen = document.createElement('canvas')
  screen.width = 384
  screen.height = 240
  const ctx = screen.getContext('2d')
  const map = new THREE.CanvasTexture(screen)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const w = motor ? 0.19 : 0.101,
    h = w * 0.625
  const x = fit.x,
    y = fit.grip[1] + (motor ? 0.026 : 0.058),
    z = fit.grip[2] + (motor ? 0.155 : 0.1)
  const place = (g, d) => g.rotateY(PI).translate(0, 0, d).rotateX(0.73).translate(x, y, z)
  parts(fork, metal, (add) => {
    add(rod(0.014, [x, fit.grip[1] - (motor ? 0.072 : 0.025), fit.grip[2] + 0.083], [x, y - 0.039, z + 0.021]), black)
    add(place(box(w + 0.026, h + 0.026, 0.038, 0.012), 0.021), rubber)
    add(place(box(w + 0.01, h + 0.01, 0.008, 0.004), 0.004), motor ? alloy : black)
    if (motor) add(place(box(w + 0.044, 0.009, 0.067, 0.004).translate(0, h / 2 + 0.015, 0), 0.01), black)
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
      const revs = motor
        ? b.rpm || 1350
        : b.power > 0.04 && b.v > 0
          ? Math.round((b.v * 30) / (PI * fit.radius * (b.gear || 1.18)))
          : 0
      const cells = Math.min(24, Math.round(revs / (motor ? 400 : 5)))
      const gear = motor ? (b.v < -0.05 ? 'R' : speed ? b.gear || 1 : 'N') : revs
      const stamp = `${speed}/${cells}/${gear}`
      if (stamp === last) return
      last = stamp
      const bg = ctx.createLinearGradient(0, 0, 55, 240)
      bg.addColorStop(0, motor ? '#26363e' : '#d9e3cb')
      bg.addColorStop(1, motor ? '#081018' : '#afc1a8')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, 384, 240)
      const ink = motor ? '#f4fcff' : '#142521',
        sub = motor ? '#9eb2bd' : '#3e5048'
      for (let j = 0; j < 24; j++) {
        ctx.fillStyle = j < cells ? (motor ? (j > 19 ? '#ff8148' : '#70dbce') : ink) : motor ? '#40545c' : '#9aaf98'
        ctx.fillRect(13 + 15 * j, 18, 11, 17)
      }
      ctx.textAlign = 'center'
      text(String(speed), 145, 171, speed >= 100 ? 121 : 153, ink, 650)
      text('km/h', 145, 213, 34, sub)
      ctx.fillStyle = sub
      ctx.fillRect(268, 64, 2, 142)
      text(String(gear), 326, 148, motor ? 83 : 50, motor ? '#9bf6de' : ink)
      text(motor ? 'GEAR' : 'RPM', 326, 203, 26, sub)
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
    uniforms: { ...RU, uHz: U.uHzC },
    vertexShader: `varying vec2 coord;
    void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:
      REAR +
      `
    varying vec2 coord;uniform vec3 uHz;
    void main(){
      float side=sign(coord.x);
      vec3 d=normalize(vec3(side*(.02+abs(coord.x)*.58),(coord.y-.58)*.43,1.));
      gl_FragColor=vec4(rearV(d,uHz*1.14,side),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  })
  parts(fork, metal, (add) => {
    for (const s of [-1, 1]) {
      const x = s * 0.477,
        y = 1.265,
        z = 0.36
      add(tube(0.009, [s * 0.231, fit.grip[1], 0.296], [s * 0.262, 1.139, 0.321], [x - s * 0.05, y - 0.021, z]), black)
      add(rod(0.016, [s * 0.23, 1.042, 0.296], [s * 0.245, 1.115, 0.308], 0.013), rubber)
      const at = (g, offset) =>
        g
          .rotateY(PI)
          .translate(0, 0, offset)
          .rotateX(0.17)
          .rotateY(s * 0.37)
          .translate(x, y, z)
      add(at(oval(0.098, 0.061, 0.037), 0.012), rubber)
      add(at(oval(0.096, 0.059, 0.014), -0.014), black)
      const face = at(new THREE.CircleGeometry(1, 36).scale(0.089, 0.052, 1), -0.029)
      const uv = face.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, s < 0 ? uv.getX(i) + 0.001 : uv.getX(i) - 1.001)
      fork.add(new THREE.Mesh(face, mat))
    }
  })
  return mat
}

export function handlebars(fork, metal, fit) {
  const motor = !!fit.peg
  const [width, y, z] = fit.grip,
    mid = fit.x
  const dash = computer(fork, metal, fit)
  const glass = motor && mirrors(fork, metal, fit)
  const grips = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.03, roughness: 0.81 })
  const levers = []
  parts(fork, metal, (add) => {
    if (motor) {
      add(rod(0.029, [mid, 0.898, 0.401], [mid, 1, 0.359]), rubber)
      add(axle(0.017, 0.198).translate(mid, y - 0.06, z + 0.085), black)
    }
    for (const s of [1, -1]) {
      const x = mid + s * width,
        hub = x - s * 0.101
      const at = (g, d = 0) => g.translate(x + s * d, y, z)
      if (motor) {
        add(
          tube(
            0.016,
            [mid + s * 0.076, y - 0.06, z + 0.085],
            [mid + s * 0.15, y - 0.047, z + 0.074],
            [hub, y, z + 0.017],
            [x, y, z]
          ),
          black
        )
        add(box(0.052, 0.064, 0.051, 0.012).translate(mid + s * 0.057, y - 0.068, z + 0.085), black)
        add(rod(0.009, [mid + s * 0.057, y - 0.039, z + 0.085], [mid + s * 0.057, y - 0.03, z + 0.085]), alloy)
        add(at(box(0.023, 0.018, 0.01, 0.004).translate(0, 0.019, -0.032), -0.086), s < 0 ? 0xed553e : alloy)
        if (s < 0) add(box(0.072, 0.052, 0.053, 0.01).translate(hub, y + 0.024, z + 0.059), black)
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
      add(at(motor ? box(0.051, 0.057, 0.069, 0.012) : axle(0.027, 0.038), -0.089), rubber)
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
      const lever = parts(fork, metal, (put) => {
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
  parts(fork, grips, (add) => {
    for (const s of [1, -1]) {
      const x = mid + s * width
      add(axle(0.0185, 0.123).translate(x, y, z), rubber)
      for (let i = -6; i <= 6; i++) add(ring(0.0185, 0.0013, 16).translate(x + i * 0.009, y, z), black)
    }
  })
  return {
    draw(b) {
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
