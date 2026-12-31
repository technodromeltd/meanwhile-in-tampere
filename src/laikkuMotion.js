// Centiseconds and attack strength from the supplied recording. Use the media
// clock so coming back into range, slow frames and looping need no catch-up.
import { Vector3, Quaternion } from 'three'
import attacks from './laikkuCues.json' with { type: 'json' }

// Change hand position on separated accents. These are gestures, not a score.
const shifts = []
for (const [time, strength] of attacks) {
  if (strength >= 50 && time - (shifts.at(-1) ?? 0) > 145) shifts.push(time)
}

function nextIndex(list, time, stamp) {
  let lo = 0,
    hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (stamp(list[mid]) <= time) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function guitarMotion(seconds) {
  const t = seconds * 100
  const i = nextIndex(attacks, t, (cue) => cue[0])
  // Lift before contact, follow through, then let the wrist settle.
  let stroke = 0,
    accent = 0
  if (i) {
    const [time, strength] = attacks[i - 1]
    const age = t - time
    const weight = 0.4 + 0.006 * strength
    if (age < 16) stroke = -weight * Math.sin((Math.PI * age) / 16) * (1 - age / 16)
    accent = weight * Math.exp(-age / 15)
  }
  if (i < attacks.length) {
    const [time, strength] = attacks[i]
    if (time - t < 10) stroke += (0.4 + 0.006 * strength) * Math.sin((Math.PI * (time - t)) / 10)
  }
  const j = nextIndex(shifts, t, (time) => time)
  const fraction = j < shifts.length ? Math.max(0, 1 - (shifts[j] - t) / 24) : 0
  const slide = j + fraction * fraction * (3 - 2 * fraction)
  return { stroke, accent, fret: 0.36 + 0.038 * Math.sin(slide * 2.4) }
}

// Aiming the middle finger alone leaves the palm free to turn inside out.
// Roll around that aim until the index-to-pinky line follows the instrument.
export function alignGuitarPalm(wrist, side, index, middle, little) {
  const point = (node) => node.getWorldPosition(new Vector3())
  const axis = point(middle).sub(point(wrist)).normalize()
  const across = point(index).sub(point(little)).projectOnPlane(axis).normalize()
  // The left index points towards the headstock. The right thumb stays up.
  const desired = (side === 'L' ? new Vector3(1, 0.22, 0) : new Vector3(0.68, 1, 0)).projectOnPlane(axis).normalize()
  const roll = Math.atan2(axis.dot(across.clone().cross(desired)), across.dot(desired))
  const parent = wrist.parent.getWorldQuaternion(new Quaternion())
  wrist.rotateOnWorldAxis(axis.applyQuaternion(parent.invert()), roll)
}
