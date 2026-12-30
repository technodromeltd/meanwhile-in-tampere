// One ribbon and one spray emitter per contact patch. The rings in wreck.js
// own the GPU buffers. No ground queries or particle integration on the CPU.
const sat = (x) => Math.max(0, Math.min(1, x))
const random = (w) => (w.seed = (Math.imul(w.seed, 1664525) + 1013904223) >>> 0) / 4294967296
const powder = [0.86, 0.9, 0.97],
  dust = [0.55, 0.44, 0.31],
  mist = [0.64, 0.72, 0.78],
  smoke = [0.62, 0.62, 0.62]

export class TyreTracks {
  constructor(low, marks, puffs, noise) {
    this.low = low
    this.marks = marks
    this.puffs = puffs
    this.noise = noise
    this.skid = 0
    this.paths = Array.from({ length: 4 }, (_, i) => ({
      contact: false,
      kind: -1,
      x: 0,
      y: 0,
      z: 0,
      nx: 0,
      nz: 0,
      phase: 0,
      px: 0,
      py: 0,
      pz: 0,
      credit: 0,
      pool: false,
      seed: 31903 + i * 739391
    }))
  }

  update(dt, time, wheels, snow, yaw) {
    if (!(dt > 0)) return
    let energy = 0,
      speed = 0
    for (let i = 0; i < 4; i++) {
      const path = this.paths[i],
        tyre = wheels?.[i]
      if (!tyre || !(tyre.load > 0)) {
        path.contact = false
        continue
      }
      const { x, y, z, skid, surface, wet } = tyre
      const dx = x - path.px,
        dz = z - path.pz,
        dy = y - path.py
      path.px = x
      path.py = y
      path.pz = z
      const step = Math.hypot(dx, dz)
      const reset = !path.contact || dt > 0.15 || step > Math.min(3.2, 70 * dt + 0.1) || Math.abs(dy) > 0.4
      const soft = surface === 'gravel' || surface === 'grass',
        ice = surface === 'ice'
      const pressure = Math.min(1.2, Math.sqrt(tyre.load / 3300))
      const strength =
        pressure *
        (snow
          ? (ice ? 0.23 : 0.4) + 0.34 * skid
          : soft
            ? 0.13 + 0.45 * skid
            : (0.73 - wet * 0.42) * sat((skid - 0.08) / 0.92))
      const kind = snow ? 2 : soft ? 4 : strength > 0.02 ? 0 : -1
      if (reset) {
        path.contact = true
        path.kind = -1
        path.credit = i * 0.23
        path.pool = wet > 0.65
      }
      const sp = reset ? 0 : Math.max(step / dt, Math.abs(tyre.speed))
      if (kind !== path.kind) {
        path.kind = kind
        path.x = x
        path.y = y
        path.z = z
        path.nx = path.nz = path.phase = 0
      } else if (kind >= 0) this.ribbon(path, tyre, time, sp, strength)
      if (reset) continue
      const scrub = skid * pressure * (ice ? 0.32 : soft && !snow ? 0.21 : 1 - wet * 0.3)
      energy += scrub * scrub
      speed = Math.max(speed, sp)
      // Displaced water, powder and dirt increase with speed. On dry
      // pavement only dissipative slip produces smoke, even under braking.
      const spray = !snow && wet > 0.2
      const amount = snow
        ? (ice ? 0.34 : 0.68) + skid * 0.42
        : spray
          ? wet * (soft ? 0.6 : 1)
          : soft
            ? (surface === 'grass' ? 0.32 : 0.76) + skid * 0.35
            : skid * skid
      const flow = sat((sp - 2) / 14) * sat(amount * pressure)
      // The film in road.js contributes at most 0.58. Crossing into a
      // puddle throws a fan immediately, even for a short patch of water.
      const entry = !path.pool && wet > 0.68 && flow > 0.25
      path.pool = wet > (path.pool ? 0.6 : 0.68)
      path.credit += flow * dt * (this.low ? 9 : 18)
      if (path.credit < 1 && !entry) continue
      path.credit = entry ? 0 : path.credit % 1
      const colour = snow ? powder : spray ? mist : soft ? dust : smoke
      const a = yaw + tyre.steer,
        side = (i & 1 ? 1 : -1) * (0.35 + random(path)) * (entry ? 2.4 : 0.6 + flow)
      const vx = (0.18 * dx) / dt + Math.cos(a) * side,
        vz = (0.18 * dz) / dt - Math.sin(a) * side
      const end = time + (spray ? 0.41 : 0.72) * (0.8 + random(path) * 0.5)
      const opacity = (snow ? 0.27 : entry ? 0.37 : spray ? 0.18 : soft ? 0.21 : 0.15) * (0.45 + flow * 0.55)
      this.puffs.add(
        x,
        y + 0.09,
        z,
        time,
        vx,
        0.35 + random(path) * flow,
        vz,
        end,
        colour[0],
        colour[1],
        colour[2],
        opacity,
        0.1,
        0.28 + 0.38 * flow,
        y,
        random(path),
        end
      )
      if (path.pool && !this.low && (entry || flow > 0.45)) {
        for (let k = 0; k < (entry ? 3 : 1); k++) {
          const scale = 1.05 + random(path)
          this.puffs.add(
            x,
            y + 0.07,
            z,
            time,
            vx * scale,
            0.7 + random(path) * 1.6,
            vz * scale,
            end,
            0.74,
            0.8,
            0.86,
            0.56 * flow,
            0.007,
            0,
            y,
            2 + random(path) * 0.99,
            end
          )
        }
      }
    }
    const target = Math.min(1, Math.sqrt(energy * 0.5))
    this.skid += (target - this.skid) * -Math.expm1(-(target > this.skid ? 16 : 9) * dt)
    this.noise.skid(speed ? this.skid : 0, speed)
  }

  ribbon(path, tyre, time, sp, strength) {
    const { x, y, z } = tyre,
      dx = x - path.x,
      dz = z - path.z,
      length = Math.hypot(dx, dz)
    if (length < Math.min(0.85, Math.max(0.3, sp * 0.05))) return
    const nx = -dz / length,
      nz = dx / length
    // Share both corners across a bend, but start a fresh pair on reversal.
    const join = nx * path.nx + nz * path.nz > 0.4
    if (length < 4 && Math.abs(y - path.y) < 0.4) {
      const end = time + (this.low ? 40 : 75)
      this.marks.add(
        path.x,
        path.z,
        x,
        z,
        path.y,
        y,
        path.kind === 0 ? 0.105 : 0.13,
        path.kind,
        strength,
        path.phase,
        end,
        tyre.skid,
        join ? path.nx : nx,
        join ? path.nz : nz,
        nx,
        nz,
        end
      )
    }
    path.phase = (path.phase + length) % 1
    path.x = x
    path.y = y
    path.z = z
    path.nx = nx
    path.nz = nz
  }
}
