// Long waves on the lakes. The water material uses these same four bands for
// its normal, with the shorter wind ripples left to the existing texture atlas.
// Wavelength (m), direction in XZ, peak amplitude (m), phase (rad).
const G = 9.81
export const swellBands = [
  [24.7, 0.93, 0.36, 0.055, 1.27],
  [15.3, 0.62, 0.45, 0.046, 4.12],
  [9.3, 0.25, 0.97, 0.032, 5.94],
  [5.8, 0.98, -0.17, 0.019, 2.71]
].map(([length, x, z, amplitude, phase]) => {
  const k = (2 * Math.PI) / length,
    scale = k / Math.hypot(x, z)
  return { kx: x * scale, kz: z * scale, omega: Math.sqrt(G * k), amplitude, phase }
})

export function swellStrength(wind, rain, night, ice) {
  const breeze = Math.max(0, Math.min(1, (wind - 0.86) / 0.62))
  return (0.46 + 0.37 * breeze + 0.17 * rain) * (1 - 0.45 * night * (1 - rain)) * (1 - ice)
}

// Average a sinusoid and its first moment over [-halfExtent, halfExtent].
// The series at zero also covers waves travelling exactly along an axis.
const sinc = (x) => (Math.abs(x) < 0.01 ? 1 - (x * x) / 6 : Math.sin(x) / x)
const moment = (x, mean) => (Math.abs(x) < 0.01 ? x * (1 - (x * x) / 10) : (3 * (mean - Math.cos(x))) / x)

// Integrate hydrostatic pressure over the rectangular waterplane, analytically.
// Each band contributes a mean height and two torques about the hull centre.
// Thus waves shorter than the hull mostly cancel, even at grazing incidence.
export function sampleHull(b, kind, strength, time, dt = 0) {
  const ship = kind === 'ship',
    row = kind === 'row'
  const length = b.L ?? (ship ? 27 : row ? 4.8 : 7.6)
  const beam = b.W ?? (ship ? 5.6 : row ? 1.56 : 2.4)
  const draft = b.draft ?? (ship ? 1 : row ? 0.12 : 0.42)
  const l = length * 0.42,
    w = beam * 0.4
  const h = (b.hydro ??= { heaveRate: 0, pitchRate: 0, rollRate: 0 })
  const t = time + dt * 0.5,
    a = b.a + b.yawRate * dt * 0.5
  const s = Math.sin(a),
    c = Math.cos(a)
  const x = b.x + (c * b.drift - s * b.v) * dt * 0.5
  const z = b.z - (s * b.drift + c * b.v) * dt * 0.5
  let height = 0,
    pitch = 0,
    roll = 0,
    resistance = 0
  for (const band of swellBands) {
    const { kx, kz, omega, amplitude, phase } = band
    const theta = kx * x + kz * z - omega * t + phase
    const kf = -kx * s - kz * c,
      u = kf * l,
      v = (kx * c - kz * s) * w
    const along = sinc(u),
      across = sinc(v),
      A = strength * amplitude,
      crest = A * Math.cos(theta)
    height += A * Math.sin(theta) * along * across
    pitch += (crest * moment(u, along) * across) / l
    roll += (crest * moment(v, across) * along) / w
    // Added resistance from crossing wave fronts. Use mean squared bow
    // slope and encounter frequency, including overtaking a following wave.
    resistance += 0.5 * (A * kf * across) ** 2 * Math.abs(1 - (kf * b.v) / omega)
  }
  h.height = height
  h.pitch = pitch
  h.roll = roll
  h.drag = (resistance * Math.abs(b.v)) / draft
  // Effective mass per unit waterplane area, including entrained water,
  // expressed as a depth. The beam term slows a broad hull's response.
  h.omega = Math.sqrt(G / (0.7 * draft + 0.14 * beam))
  return h
}

// Implicit midpoint update of a damped oscillator driven by buoyancy.
function impulse(error, rate, omega, damping, dt) {
  const k = omega * omega,
    d = 2 * damping * omega + 0.5 * dt * k
  return (dt * (k * error - d * rate)) / (1 + 0.5 * dt * d)
}

export function floatHull(b, dt, trim, heel) {
  const h = b.hydro
  const dy = impulse(h.height - b.bob, h.heaveRate, h.omega, 0.66, dt)
  const dp = impulse(h.pitch + trim - b.pitch, h.pitchRate, h.omega * 1.16, 0.63, dt)
  const dr = impulse(h.roll + heel - b.roll, h.rollRate, h.omega * 0.88, 0.56, dt)
  b.bob += dt * (h.heaveRate + dy * 0.5)
  b.pitch += dt * (h.pitchRate + dp * 0.5)
  b.roll += dt * (h.rollRate + dr * 0.5)
  h.heaveRate += dy
  h.pitchRate += dp
  h.rollRate += dr
}
