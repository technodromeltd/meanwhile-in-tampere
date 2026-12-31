import { floatHull, sampleHull } from './swell.js'
import { fits, scooterFit } from './cyclefit.js'

// Metres, seconds, radians. Positive steering turns left. The forward axis is local -Z.
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
export const ease = (rate, dt) => -Math.expm1(-rate * dt)
export const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI
const slow = (v, amount) => Math.sign(v) * Math.max(0, Math.abs(v) - amount)
const G = 9.81

export const driving = (S) =>
  S.mode === 'drive' || S.mode === 'cycle' || S.mode === 'helm' || S.mode === 'train' || !!S.cab

export function controls(K, input) {
  const x = (K.KeyA || K.ArrowLeft ? 1 : 0) - (K.KeyD || K.ArrowRight ? 1 : 0)
  const y = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0)
  const touch = input.touch && !input.pad
  const axis = (v) => Math.sign(v) * clamp((Math.abs(v) - 0.06) / 0.94, 0, 1)
  return {
    steer: Math.abs(input.x) > 0.06 ? -axis(input.x) : x,
    throttle: input.th || (touch && Math.abs(input.y) > 0.06 ? -axis(input.y) : y),
    brake: !!K.Space
  }
}

// Let a braking driver settle at zero before interpreting a held pedal as reverse.
export function direction(b, throttle, brake, dt) {
  if (brake || throttle >= 0 || b.v > 0.18) b.reverseTime = 0
  else b.reverseTime = (b.reverseTime || 0) + dt
  if (brake) return 0
  return throttle < 0 && b.v <= 0.18 && b.v > -0.02 && b.reverseTime < 0.32 ? 0 : throttle
}

export function motion(x, y, z, a, v = 0) {
  return {
    x,
    y,
    z,
    a,
    v,
    steer: 0,
    yawRate: 0,
    drift: 0,
    pitch: 0,
    roll: 0,
    phase: 0,
    power: 0,
    bob: 0,
    reverseTime: 0,
    plant: v ? 0 : 1,
    step: 0,
    bracing: 0
  }
}

// Steps small enough to sample both wheels even on a slow frame.
export function advance(b, dt) {
  const a = b.a + b.yawRate * dt * 0.5
  const s = Math.sin(a),
    c = Math.cos(a)
  b.x += (-s * b.v + c * b.drift) * dt
  b.z -= (c * b.v + s * b.drift) * dt
  b.a = wrap(b.a + b.yawRate * dt)
}

function steerCycle(b, fit, steer, dt, lateral, pivot) {
  const av = Math.abs(b.v),
    wb = fit.front - fit.rear,
    scooter = !!fit.deck
  // At walking speed steer the fork directly. At speed the rider sets a lean
  // and the tyres follow its arc. Reserve grip for braking on wet or loose ground.
  const side = Math.min(fit.peg ? 6.85 : scooter ? 3.2 : 4.45, lateral)
  const v2 = b.v * b.v,
    maxCurvature = 1 / Math.hypot(wb / Math.tan(fit.peg ? 0.575 : 0.73), v2 / side)
  const target = Math.atan((steer * maxCurvature * v2) / G)
  // Exact critically damped response. A key reversal has to carry the frame
  // back through upright, even if the player changes direction in one tick.
  const rate = fit.peg ? 9.5 : scooter ? 15 : 12.5,
    decay = Math.exp(-rate * dt)
  const error = b.roll - target,
    velocity = b.bankRate || 0,
    lead = velocity + rate * error
  b.roll = target + (error + lead * dt) * decay
  b.bankRate = (velocity - rate * lead * dt) * decay
  const riding = clamp((b.v - 1.4) / 2.8, 0, 1)
  b.turn = (b.turn || 0) + (steer - (b.turn || 0)) * ease(12, dt)
  // A small opposite bar input initiates the lean. Unwind it as the lean
  // settles, when lateral acceleration equals gravity times tan(bank).
  const counter = clamp((target - b.roll) * 1.8 - b.bankRate * 0.28, -0.7, 0.7)
  const arc = (G * Math.tan(b.roll) - counter * riding) / Math.max(1, v2)
  const curve = clamp((1 - riding) * b.turn * maxCurvature + riding * arc, -maxCurvature, maxCurvature)
  b.steer = Math.atan(wb * curve)
  b.yawRate = b.v * curve
  // Light cycles can pivot on a foot. On a stopped motorcycle only
  // the bars turn. The chassis needs rolling tyres to change heading.
  if (!fit.peg && pivot && av < 0.6) b.yawRate += b.steer * (1 - av / 0.6) * 1.85
  b.drift = fit.rear * b.yawRate * Math.min(1, av / 0.6)
}

// Overall reduction including final drive. Shift hysteresis keeps a steady
// throttle from hunting between gears. The clutch slips during takeoff.
const reduction = [21.4, 14.6, 10.9, 8.7, 7.3]
function motorcycleDrive(b, av, dt) {
  const rpm = (av * 30) / (Math.PI * b.fit.radius)
  b.gear ??= 1
  b.shift = Math.max(0, (b.shift || 0) - dt)
  const speed = rpm * reduction[b.gear - 1]
  if (!b.shift) {
    const up = speed > 5100 + b.power * 3050 && b.gear < reduction.length
    const down = speed < 2250 + b.power * 1400 && b.gear > 1
    if (up || down) {
      b.gear += up ? 1 : -1
      b.shift = 0.18
    }
  }
  const ratio = reduction[b.gear - 1]
  const coupled = Math.max(1350 + 2250 * b.power, rpm * ratio)
  b.rpm ??= 1350
  b.rpm += (coupled - b.rpm) * ease(16, dt)
  const clutch = 1 - 0.86 * Math.sin((Math.PI * b.shift) / 0.18)
  return b.power * clutch * Math.min(5.8, 0.406 * ratio) * clamp((9750 - b.rpm) / 900, 0, 1)
}

// The two springs carry the rider and frame. Weight transfer pushes the
// front down under braking, the rear down under power. A kerb reaches each
// wheel in turn. Use the actual height changes, excluding steady climbs.
function suspension(b, dt, grade, acceleration) {
  const slope = grade - b.pitch
  const load = clamp(-acceleration / G, -0.65, 0.95)
  const front = clamp(load * 0.069 + slope * 0.36, -0.03, 0.073)
  const rear = clamp(-load * 0.042 - slope * 0.3, -0.024, 0.045)
  b.forkSpeed = ((b.forkSpeed || 0) + (front - (b.fork || 0)) * 410 * dt) / (1 + 29 * dt)
  b.shockSpeed = ((b.shockSpeed || 0) + (rear - (b.shock || 0)) * 310 * dt) / (1 + 24 * dt)
  b.fork = (b.fork || 0) + b.forkSpeed * dt
  b.shock = (b.shock || 0) + b.shockSpeed * dt
}

export function cycleStep(b, input, dt, grade, grip, soft, scooter = !!b.fit?.deck) {
  if (dt <= 0) return
  const av = Math.abs(b.v),
    fit = b.fit || (scooter ? scooterFit : fits.bike0)
  const th = direction(b, input.throttle, input.brake, dt)
  const braking = input.brake || th * b.v < -0.01 || (!th && input.throttle < 0)
  // Pedalling is power limited, while an electric motor cuts out at 25 km/h.
  const motorcycle = !!fit.peg,
    previous = b.v
  const pedal = th > 0 && !braking
  b.power += ((pedal ? th : 0) - b.power) * ease(pedal ? 6.5 : 12, dt)
  const stroke = Math.sin(b.phase * 2 * Math.PI)
  const torque = 0.78 + 0.44 * stroke * stroke
  const push = motorcycle
    ? motorcycleDrive(b, av, dt)
    : scooter
      ? th * 2.85 * clamp((7.25 - av) / 1.3, 0, 1)
      : b.power * torque * Math.min(2.45, 9.5 / (av + 0.4)) * clamp((10.4 - av) / 2.4, 0, 1)
  const drive = braking ? 0 : pedal ? push : th * 1.8 * clamp(1 - av / 1.6, 0, 1)
  const engineBrake = motorcycle && b.v > 0 ? Math.min(av * 0.36, 1.12) * (1 - b.power) : 0
  const drag = motorcycle ? 0.14 + 0.0021 * av * av : (scooter ? 0.19 : 0.105) + av * av * 0.0058
  const resist = drag + (soft ? 0.55 : 0)
  const limit = G * grip
  const brakeDemand = input.brake ? (motorcycle ? 8.6 : 6.7) : (motorcycle ? 6.9 : 5.3) * Math.abs(input.throttle)
  // The engine and the brake both act through the contact patch. They
  // cannot independently use all the grip (particularly on snow).
  const decel = Math.min(limit, engineBrake + (braking ? brakeDemand : 0))
  const force = clamp(drive, -limit, limit) - G * Math.sin(grade)
  b.v = clamp(
    slow(b.v + force * dt, (resist + decel) * dt),
    motorcycle ? -1.05 : -1.65,
    motorcycle ? 36 : scooter ? 10 : 16
  )
  if ((braking || !th) && av < 0.1 && Math.abs(b.v) < 0.1) b.v = 0
  const lateral = Math.sqrt(Math.max(0.35, limit ** 2 - (Math.abs(drive) - decel) ** 2))
  steerCycle(b, fit, input.steer, dt, lateral, !input.brake && !th)
  const acceleration = (b.v - previous) / dt
  b.loadShift = (b.loadShift || 0) + (clamp(acceleration / G, -1, 0.7) - (b.loadShift || 0)) * ease(7, dt)
  b.distance = (b.distance || 0) + b.v * dt
  if (motorcycle) suspension(b, dt, grade, acceleration)
  b.pitch += (grade - b.pitch) * ease(15, dt)
  b.bracing += ((braking ? clamp(av / 2, 0, 1) : 0) - b.bracing) * ease(8, dt)
  b.step = (b.step + (dt * (Math.max(0, -b.v) + Math.abs(b.yawRate) * b.plant * 0.4)) / 1.12) % 1
  // Both wheel sets turn by the distance travelled at their own contact patch.
  const roll = (dt * b.v) / fit.radius
  b.wheel = wrap((b.wheel || 0) + roll)
  b.frontWheel = wrap((b.frontWheel || 0) + roll / Math.cos(b.steer))
  if (motorcycle) {
    // At a stop, balance on the left foot. Back up by walking, never on engine power.
    b.plant += (clamp(1 - b.v / 1.65, 0, 1) - b.plant) * ease(10, dt)
  } else if (scooter) {
    // Push once with the trailing foot. Recover onto the deck after toe-off.
    const launch = pedal && b.plant > 0.01 && b.v > 0
    b.kick = launch ? Math.min(0.31, (b.kick || 0) + b.v * dt) : (b.kick || 0) * Math.exp(-10 * dt)
    const down = pedal ? (b.v < 0.9 && b.plant > 0.9 ? 1 : 0) : clamp(1 - b.v / 1.25, 0, 1)
    b.plant += (down - b.plant) * ease(9, dt)
  } else {
    // The chain only drives the crank when the rider is pedalling.
    const ratio = clamp(av / 2.84, 1.18, 3.25)
    b.gear ??= ratio
    b.gear += (ratio - b.gear) * ease(3.2, dt)
    if (pedal && b.v > 0) b.phase = (b.phase + roll / (2 * Math.PI * b.gear)) % 1
    else if (av > 0.35 && b.v > 0) {
      // Freewheel with the cranks near level. Lift the inside pedal in a turn.
      const level = b.roll > 0.1 ? 0.12 : b.roll < -0.1 ? 0.62 : b.phase < 0.5 ? 0.25 : 0.75
      b.phase = (1 + b.phase + (wrap((level - b.phase) * 2 * Math.PI) / (2 * Math.PI)) * ease(5, dt)) % 1
    }
    b.plant += ((pedal ? 0 : clamp(1 - b.v / 1.1, 0, 1)) - b.plant) * ease(10, dt)
    // A hard downstroke rocks the frame opposite the pressing foot.
    // Fade as the rider spins up or freewheels. This never steers the tyres.
    const effort = (b.power * (1 - b.plant)) / (1 + av * 0.22)
    b.rock = -0.036 * effort * Math.sin(2 * Math.PI * b.phase)
  }
  advance(b, dt)
}

// Direction the lake breeze travels, shared by the traffic and the helm.
export const WIND = 0.95
function sailing(b, dt, time) {
  // Angle from the bow to the source of the wind. The sails luff inside
  // the no-go sector. A small auxiliary drive handles headwinds and astern.
  const rel = wrap(b.a - WIND),
    angle = Math.abs(rel),
    cross = Math.sin(rel)
  const reach = clamp((angle - 0.55) / 0.46, 0, 1)
  const polar = reach * (0.54 + 0.46 * Math.sin(angle * 0.88) - 0.14 * Math.cos(angle))
  const breeze = 6.4 + 0.7 * Math.sin(0.33 * time + b.x * 0.009) + 0.35 * Math.sin(0.67 * time)
  const apparent = Math.atan2(Math.abs(cross) * breeze, Math.cos(rel) * breeze + b.v)
  const forward = Math.max(0, b.power)
  const load = (forward * reach * breeze) / 6.4
  b.windAngle = rel
  b.aux = Math.abs(b.power) * (b.power < 0 ? 1 : 1 - reach)
  // Hold the tack through a dead run to avoid a spurious gybe at every gust.
  if (!b.tack || Math.abs(cross) > 0.09) b.tack = cross < 0 ? -1 : 1
  const trim = clamp(apparent * 0.53 - 0.2, 0.08, 1.26)
  b.sheet = (b.sheet || 0) + (b.tack * trim - (b.sheet || 0)) * ease(2.8, dt)
  b.fill = (b.fill || 0) + (load - (b.fill || 0)) * ease(3.2, dt)
  b.windHeel = 0.31 * cross * b.fill
  b.windward = (b.windward || 0) + (b.tack - (b.windward || 0)) * ease(2.4, dt)
  const thrust = forward * polar * (breeze / 6.4) ** 2 + b.aux * (b.power < 0 ? -0.22 : 0.24)
  return thrust
}

// Low-speed rowing or differential thrust can pivot the hull. A rudder gets
// more authority with flow, including reversed rudder action when backing up.
export function marineStep(b, input, dt, kind, waves, time) {
  if (dt <= 0) return
  const row = kind === 'row',
    ship = kind === 'ship',
    sail = kind === 'sail',
    av = Math.abs(b.v)
  const water = sampleHull(b, kind, waves, time, dt)
  const th = direction(b, input.throttle, input.brake, dt)
  b.steer += (input.steer - b.steer) * ease(ship ? 2.4 : 5, dt)
  b.power += (th - b.power) * ease(row ? 6 : ship ? 1.35 : 3.5, dt)
  if (input.brake || (!th && input.throttle < 0)) b.power = 0
  const thrust = sail ? 0.7 : row ? 1.35 : ship ? 0.62 : 2.95
  const top = b.top || (sail ? 3.9 : row ? 3.65 : ship ? 8.2 : 13.8)
  const drag = (thrust * (0.32 + (0.68 * av) / top)) / top + water.drag
  b.phase = (b.phase + dt * (0.3 + Math.abs(b.power) * 0.38)) % 1
  const pulse = row ? 1 + 0.72 * Math.sin(b.phase * Math.PI * 2) : 1
  const push = sail ? thrust * sailing(b, dt, time) : b.power * thrust * (b.power < 0 ? 0.44 : 1) * pulse
  const v0 = b.v,
    accel = (input.brake ? 0 : push) - drag * b.v
  b.v = slow(b.v + dt * accel, dt * (input.brake ? (ship ? 1.08 : 2.8) : !th && input.throttle < 0 ? 0.8 : 0.016))
  const flow = clamp(av / (ship ? 3 : 2), 0, 1)
  const yaw = (row ? 0.94 : ship ? 0.175 : sail ? 0.44 : 0.68) * (row ? 1 : 0.27 + 0.73 * flow)
  const target = b.steer * yaw * (b.v < -0.18 ? -1 : 1)
  b.yawRate += ((input.brake ? 0 : target) - b.yawRate) * ease(row ? 4 : ship ? 1.15 : 2.65, dt)
  // Rotate momentum into the new heading before shedding leeway. A hard
  // turn costs speed and the actual reaction at the keel drives the heel.
  const d = b.yawRate * dt,
    c = Math.cos(d),
    s = Math.sin(d)
  const sway = b.v * s + b.drift * c
  b.v = b.v * c - b.drift * s
  b.drift = sway * Math.exp(-dt * ((ship ? 1.3 : 2.45) + (input.brake ? 3 : 0)))
  if (input.brake && b.v * v0 <= 0) {
    b.v = 0
    if (Math.abs(b.drift) < 0.001) b.drift = 0
  }
  const planing = !ship && !row && !sail
  const trim = clamp(
    ((b.v - v0) / dt) * (planing ? 0.018 : 0.009) + (av / top) * (planing ? 0.036 : 0.006),
    -0.05,
    0.08
  )
  const heel = clamp(((sway - b.drift) / dt) * (planing ? 0.036 : ship ? -0.035 : -0.02), -0.22, 0.22)
  // A loaded keel resists the sideways wind, but does not eliminate leeway.
  if (sail) b.drift -= dt * b.windHeel * 1.65
  floatHull(b, dt, trim, heel + (sail ? b.windHeel : 0))
  advance(b, dt)
}

// A consist is measured from the front coupler in its direction of travel.
// Service braking starts before either end of the usable track.
export function railStep(g, input, dt, min, max, slope) {
  const th = direction(g, input.throttle, input.brake, dt)
  const brake = input.brake || th * g.v < -0.005 || (!th && input.throttle < 0)
  const sign = Math.sign(g.v || th),
    dist = g.dir * sign >= 0 ? max - g.s : g.s - min
  const speed = Math.abs(g.v),
    line = g.freight ? 9 : sign < 0 ? 12 : 32
  const approach = Math.sqrt(1.6 * Math.max(0, dist - 1.2))
  const pull = th * Math.min(g.freight ? 0.57 : 0.94, 13 / Math.max(1, speed))
  // Match a braking curve with some margin for the time it takes to
  // release traction. A stop at a buffer must never push the train back.
  if (dist <= 1.3 && speed < 0.1) {
    g.v = g.acc = 0
    return
  }
  const ceiling = Math.min(1.6 * (line - speed), 1.8 * (approach - speed) - 0.8)
  const target = brake
    ? -Math.sign(g.v) * (input.brake ? 2.25 : 1.3)
    : sign * Math.max(-1.3, Math.min(ceiling, sign * (pull - G * slope)))
  const acc = g.acc || 0
  g.acc = acc + clamp(target - acc, -dt * (sign < 0 ? 1.4 : 2.8), dt * (sign < 0 ? 2.8 : 1.4))
  const v = slow(g.v + g.acc * dt, (0.035 + 0.000085 * g.v ** 2) * dt)
  if ((brake && g.v * v <= 0) || (!th && Math.abs(v) < 0.035) || (sign * v < 0 && dist < 2)) g.v = g.acc = 0
  else g.v = v
  g.s += g.dir * g.v * dt
  if (g.s < min || g.s > max) {
    g.s = clamp(g.s, min, max)
    g.v = g.acc = 0
  }
}
// kilograms of a lorry or of what it pulls, half loaded
export const haulage = (t) => (t.L < 4 ? 600 : t.L * 1400)
