// Only the loose strands have morph targets. Their roots stay fixed and the
// displacement grows towards each tip. The same deformations cast the shadows.
export function hairBreeze(weights) {
  let time = 0,
    lastYaw,
    lastPitch
  let bend = 0,
    lift = 0,
    vx = 0,
    vz = 0
  return (dt, yaw, pitch, weather = 0) => {
    if (!(dt > 0)) return
    // A turn leaves the free ends trailing briefly. Ignore discontinuities
    // when the game resumes after a pause.
    if (lastYaw !== undefined && dt < 0.2) {
      bend -= 3 * (yaw - lastYaw)
      lift += 2.4 * (pitch - lastPitch)
    }
    lastYaw = yaw
    lastPitch = pitch
    const elapsed = Math.min(dt, 0.1)
    const steps = Math.ceil(elapsed * 90),
      h = elapsed / steps
    const strength = 1 + 0.12 * weather
    let gust
    for (let i = 0; i < steps; i++) {
      time += h
      gust = strength * (0.66 + 0.21 * Math.sin(1.37 * time) + 0.13 * Math.sin(0.61 * time))
      const x = gust * (0.19 + 0.56 * Math.sin(2.46 * time) + 0.23 * Math.sin(4.37 * time))
      const z = gust * (0.37 * Math.sin(2.05 * time) - 0.17 * Math.sin(5.62 * time))
      // Damped motion in the two directions of the long locks.
      vx += h * (80 * (x - bend) - 12 * vx)
      vz += h * (104 * (z - lift) - 14 * vz)
      bend += h * vx
      lift += h * vz
    }
    // The last two targets encode the phase of a wave travelling down
    // each strand. A separate clock keeps the breeze continuous on song loops.
    const phase = 6.7 * time + Math.sin(2.2 * time)
    weights[0] = Math.max(-1, Math.min(1, bend))
    weights[1] = Math.max(-1, Math.min(1, lift))
    weights[2] = gust * Math.sin(phase)
    weights[3] = gust * Math.cos(phase)
  }
}
