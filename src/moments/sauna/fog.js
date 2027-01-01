import { Color } from 'three'
// Balls of steam that move by themselves: from the stones up, along the ceiling, over the benches and down. Also the breath and the
// warm skin outside. Writes into the two attributes of puffs() in room.js.
export class Fog {
  constructor(mesh) {
    this.mesh = mesh
    this.n = mesh.geometry.instanceCount
    this.P = mesh.geometry.attributes.aP
    this.Q = mesh.geometry.attributes.aQ
    this.all = []
    this.i = 0
  }
  /** o: x y z, vx vy vz, size and how it grows, a: strength, life in seconds, drag, top: the ceiling, wait */
  add(o) {
    this.all[this.i] = {
      age: 0,
      wait: 0,
      drag: 0.6,
      grow: 0.3,
      top: 1e9,
      turn: Math.random() * 6.3,
      seed: Math.random(),
      ...o
    }
    this.i = (this.i + 1) % this.n
  }
  clear() {
    this.all.length = 0
    this.i = 0
    this.Q.array.fill(0)
    this.Q.needsUpdate = true
  }
  update(dt) {
    const { P, Q } = this
    for (let i = 0; i < this.n; i++) {
      const p = this.all[i]
      let a = 0
      if (p) {
        if (p.wait > 0) p.wait -= dt
        else if ((p.age += dt) < p.life) {
          const k = Math.exp(-dt * p.drag)
          p.vx *= k
          p.vy *= k
          p.vz *= k
          if (p.y + p.size * 0.35 > p.top) {
            // under the ceiling it rolls out to the sides and towards the benches
            p.y = p.top - p.size * 0.35
            if (p.vy > 0.3) {
              const s = p.vy
              p.vx += s * p.rx
              p.vz += s * p.rz
              p.drag = 0.5
            }
            p.vy = -0.05
          }
          if (p.sink) p.vy -= p.sink * dt
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.z += p.vz * dt
          p.size += p.grow * dt
          p.turn += dt * (p.seed - 0.5) * 0.5
          const t = p.age / p.life
          a = p.a * Math.min(1, t * (p.soft || 9)) * (1 - t) ** 1.2
        }
        P.setXYZW(i, p.x, p.y, p.z, p.size)
        Q.setXYZ(i, a, p.turn, p.seed)
      }
    }
    P.needsUpdate = Q.needsUpdate = true
  }
}
/** what shines white outside: bright by day, a little of the lantern at night */
export const airColour = (c, night, exposure) => {
  ;(c.isColor ? c : new Color()).setRGB(0.8 - 0.55 * night, 0.84 - 0.66 * night, 0.9 - 0.76 * night)
  return c.multiplyScalar(1.1 / Math.max(0.05, exposure))
}
