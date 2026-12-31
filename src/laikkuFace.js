import { Quaternion, Vector3 } from 'three'

// The five channels are sampled every 20 ms from the supplied master.
// Finnish sound alignment gives the lip shapes. Vocal energy, measured on
// the isolated vocal, keeps the expression independent of guitar and mix.
export function vocalPose(track, time) {
  const frame = Math.max(0, time * 50)
  const offset = Math.floor(frame) * 5,
    mix = frame % 1
  const channel = (k) => ((track[offset + k] || 0) * (1 - mix) + (track[offset + 5 + k] || 0) * mix) / 255
  return { open: channel(0), round: channel(1), spread: channel(2), seal: channel(3), voice: channel(4) }
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
const pulse = (t, start, end, fade) => smooth((t - start) / fade) * smooth((end - t) / fade)
// Direction of gaze during the instrumental passages, then longer eye
// closures at phrase endings. All cues are seconds on the same media clock.
const breaks = [
  [0, 12.85],
  [16.65, 18.75],
  [60.9, 62.9],
  [86.6, 101.4],
  [131.1, 133.1],
  [174.9, 190.2],
  [241.4, 257.2]
]
const rests = [
  [15.63, 16.52],
  [41.81, 43.46],
  [54.5, 55.55],
  [66.1, 68.65],
  [78.9, 80.3],
  [103.2, 104.4],
  [126, 126.65],
  [148.4, 150.5],
  [154.1, 156.8],
  [168.05, 169.12],
  [198.6, 200.3],
  [212.3, 213.86],
  [224.4, 226.14],
  [238.2, 241.65]
]
// prettier-ignore
const blinks = [2.4,6.1,9.7,12.28,18.98,22.58,25.25,28.92,31.23,35.14,38.52,44.36,48.52,50.4,56.9,60.57,62.92,69.08,72.26,75.61,82.04,86.24,89.8,94.55,97.75,101.19,107.82,112.02,114.21,118.84,121.72,124.4,130.9,133.37,136.92,140.54,143.94,145.52,151.26,157.41,161.84,164.31,170.55,174.59,177.85,181.6,186.31,190.12,192.34,195.16,201.25,203.02,206.96,209.16,214.76,219.2,221.07,227.74,232.14,234.47,243.78,247.63,251.98,255.56]

// The clip animates the body only. Convert offsets in the upright bind
// pose into each facial joint's local frame once, before the clip runs.
export function singerFace(body, track) {
  body.updateMatrixWorld(true)
  const displacement = new Vector3(),
    rotation = new Quaternion()
  function joint(name) {
    const bone = body.getObjectByName('Bip01_' + name)
    const rest = bone.position.clone(),
      q = bone.quaternion.clone()
    const local = bone.parent.getWorldQuaternion(new Quaternion()).invert()
    const x = new Vector3(1, 0, 0).applyQuaternion(local),
      y = new Vector3(0, 1, 0).applyQuaternion(local)
    return (dx, dy, dz, pitch = 0, yaw = 0) => {
      bone.position.copy(rest).add(displacement.set(dx, dy, dz).multiplyScalar(0.001).applyQuaternion(local))
      if (name === 'MJaw' || name.endsWith('Eye')) {
        bone.quaternion
          .copy(q)
          .premultiply(rotation.setFromAxisAngle(x, pitch))
          .premultiply(rotation.setFromAxisAngle(y, yaw))
      }
    }
  }
  const jaw = joint('MJaw'),
    upper = joint('MUpperLip'),
    lower = joint('MBottomLip'),
    tongue = joint('MTongue'),
    brow = joint('MMiddleEyebrow')
  const sides = ['L', 'R'].map((side, i) => ({
    sign: i ? -1 : 1,
    eye: joint(side + 'Eye'),
    lid: joint(side + 'EyeBlinkTop'),
    lowerLid: joint(side + 'EyeBlinkBottom'),
    inner: joint(side + 'InnerEyebrow'),
    outer: joint(side + 'OuterEyebrow'),
    cheek: joint(side + 'Cheek'),
    corner: joint(side + 'MouthCorner'),
    top: joint(side + 'Upperlip'),
    bottom: joint(side + 'MouthBottom')
  }))
  const crest = (ranges, t, fade) => {
    let v = 0
    for (const [a, b] of ranges) if (t >= a && t <= b) v = Math.max(v, pulse(t, a, b, fade))
    return v
  }
  return (t) => {
    const { open, round, spread, seal, voice } = vocalPose(track, t)
    const away = crest(breaks, t, 0.64),
      closed = crest(rests, t, 0.34)
    let blink = closed
    for (const u of blinks)
      if (t > u - 0.085 && t < u + 0.145)
        blink = Math.max(blink, smooth((t - u + 0.085) / 0.075) * smooth((u + 0.145 - t) / 0.142))
    const emotion = pulse(t, 62.7, 86.5, 2) + pulse(t, 151.1, 174.8, 2) + pulse(t, 225, 242, 3)
    const breath = Math.sin(t * 1.9)
    const lift = voice * (0.52 + 0.58 * emotion) + 0.35 * closed + 0.08 * breath
    jaw(0, -1.7 * open, 1.8 * round, 0.166 * open)
    upper(0, 2.4 * open + spread - 0.65 * seal, 5 * round)
    lower(0, -1.8 * open + 0.6 * seal, 4.6 * round)
    tongue(0, 4 * open, 2 * open)
    brow(0, 3.1 * lift, 0)
    const look = 0.062 * Math.sin(t * 0.72) + 0.046 * Math.sin(t * 1.83)
    for (const { sign: s, eye, lid, lowerLid, inner, outer, cheek, corner, top, bottom } of sides) {
      eye(0, 0, 0, -0.027 + 0.15 * away + 0.03 * closed, look + 0.09 * away)
      lid(0, -12.2 * blink - (0.68 + 1.45 * away + 0.32 * voice) * (1 - blink), 1.65 * blink)
      lowerLid(0, 3.6 * blink + 0.82 * voice, 1.3 * blink)
      inner(-s * lift, 2.85 * lift, 0)
      outer(0, 1.1 * lift - 0.6 * closed + s * 0.32 * breath, 0)
      cheek(0, 1.6 * voice + spread, 0)
      corner(s * (4.4 * spread - 10.2 * round), -7.3 * open + 1.6 * spread - 1.2 * emotion, 3.1 * round)
      top(-s * 4 * round, 1.8 * open + spread, 5 * round)
      bottom(-s * 4 * round, -1.6 * open, 5 * round)
    }
    return { open, voice, away, look, closed, breath }
  }
}
