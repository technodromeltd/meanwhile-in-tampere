import { CanvasTexture, CircleGeometry, Mesh, MeshBasicMaterial, SRGBColorSpace, TorusGeometry } from 'three'
import { rod, box } from './cycleparts.js'
import { assembly, disc, nut, ink, caseBlack, steel, alloy, gold, machined } from './motorcycleparts.js'

const { PI, cos, sin } = Math
// A fixed instrument bracket leaves a stationary reference behind the
// moving handlebar. Only update the display at a change of speed, gear or RPM.
export function dial(root, mat) {
  const panel = document.createElement('canvas')
  panel.width = panel.height = 448
  const ctx = panel.getContext('2d')
  const map = new CanvasTexture(panel)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const place = (g, d) => g.rotateY(PI).translate(0, 0, d).rotateX(0.649).translate(0, 1.105, 0.478)
  assembly(root, mat, (add) => {
    for (const s of [-1, 1]) {
      add(rod(0.012, [s * 0.025, 0.878, 0.382], [s * 0.06, 0.988, 0.478]), caseBlack)
      add(rod(0.011, [s * 0.06, 0.988, 0.478], [s * 0.043, 1.101, 0.512]), caseBlack)
    }
    const bezel = (r, h, z, c, m) => add(place(disc(r, h, 56).rotateX(PI / 2), z), c, m)
    bezel(0.083, 0.068, 0.052, caseBlack)
    bezel(0.107, 0.043, 0.023, ink)
    bezel(0.108, 0.009, 0.014, steel, machined)
    bezel(0.105, 0.014, 0.005, caseBlack)
    bezel(0.097, 0.006, 0.001, ink)
    add(place(new TorusGeometry(0.097, 0.002, 6, 64), -0.002), gold, machined)
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3
      add(
        place(
          nut(0.003, 0.003)
            .rotateX(PI / 2)
            .translate(0.102 * sin(a), 0.102 * cos(a), 0),
          -0.002
        ),
        alloy,
        machined
      )
    }
    add(place(box(0.033, 0.014, 0.012, 0.005).translate(0, -0.106, 0), 0.02), caseBlack)
  })
  const display = new MeshBasicMaterial({ map, toneMapped: false })
  const face = new Mesh(place(new CircleGeometry(0.094, 64), -0.003), display)
  face.name = 'Tachometer'
  root.add(face)
  ctx.translate(224, 224)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const bright = '#f5f8ee',
    accent = '#8fead8',
    muted = '#a3b5bd'
  const bg = ctx.createLinearGradient(-90, -180, 80, 224)
  bg.addColorStop(0, '#2b363c')
  bg.addColorStop(0.58, '#090f14')
  bg.addColorStop(1, '#151e23')
  const angle = (value) => PI * (0.745 + value * 0.151)
  function label(msg, x, y, size, c) {
    ctx.fillStyle = c
    ctx.font = '650 ' + size + 'px system-ui, sans-serif'
    ctx.fillText(msg, x, y)
  }
  function arc(radius, from, to, color, width) {
    ctx.beginPath()
    ctx.arc(0, 0, radius, angle(from), angle(to))
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  let last
  return {
    draw(b) {
      const speed = Math.round(Math.abs(b.v) * 3.6),
        rpm = Math.min(100, Math.round((b.rpm || 1350) / 100))
      const gear = b.v < -0.05 ? 'R' : speed ? b.gear || 1 : 'N'
      const stamp = `${speed}/${rpm}/${gear}`
      if (last === stamp) return
      last = stamp
      ctx.fillStyle = bg
      ctx.fillRect(-224, -224, 448, 448)
      arc(209, 0, 10, '#4e5e68', 12)
      arc(209, 8.5, 10, '#b53522', 12)
      arc(209, 0, rpm / 10, rpm >= 85 ? '#ff643c' : accent, 14)
      for (let j = 0; j <= 50; j++) {
        const a = angle(j / 5),
          major = j % 5 === 0,
          c = j >= 43 ? '#ff7349' : bright
        ctx.strokeStyle = c
        ctx.lineWidth = major ? 5 : 2
        ctx.beginPath()
        const r = major ? 173 : 185
        ctx.moveTo(cos(a) * r, sin(a) * r)
        ctx.lineTo(cos(a) * 198, sin(a) * 198)
        ctx.stroke()
        if (major) label(String(j / 5), cos(a) * 152, sin(a) * 152, 27, c)
      }
      arc(178, rpm / 10 - 0.046, rpm / 10 + 0.046, '#ff994f', 68)
      label('RPM × 1000', 0, -93, 19, muted)
      label(String(speed), 0, -5, speed >= 100 ? 114 : 135, bright)
      label('km/h', 0, 77, 29, muted)
      ctx.fillStyle = '#283c40'
      ctx.beginPath()
      ctx.roundRect(-42, 109, 84, 76, 15)
      ctx.fill()
      label(String(gear), 0, 146, 62, accent)
      map.needsUpdate = true
    },
    dispose() {
      display.dispose()
      map.dispose()
    }
  }
}
