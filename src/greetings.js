// The pedestrian keeps their place in the walking graph while they turn
// towards the visitor. An encounter lasts for one gesture, even in a photo.
const { abs, sin, cos, atan2, hypot, min, max } = Math
const busyHands = 512 | 32768 | (1 << 19) // umbrella, phone or pram
const hasDog = (c) => !!(c.w4?.[1][0] & (1 << 20))
const standing = new Set(['wait', 'chat', 'idle', 'idle2', 'pocket', 'fold', 'hip'])
const free = (c) =>
  !c.concert && !c.vendor && !c.cr && !c.ride && !(c.w4?.[1][0] & busyHands) && (!c.still || standing.has(c.clip))
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export function greetingOffer(folk, S) {
  if (!folk?.live || !S.on || S.speed > 3.4 || S.time < S.greetUntil) return null
  let best = null,
    score = 6
  for (const list of [folk.live, folk.act || []])
    for (const c of list) {
      if (!free(c) || c.hello || !(c.still || c.e) || abs(c.y - S.p.y) > 1.15 || c.D0 > 6) continue
      const x = c.x - S.p.x,
        z = c.z - S.p.z,
        d = hypot(x, z)
      const forward = -sin(S.yaw) * x - cos(S.yaw) * z
      const dog = d < 2.8 && hasDog(c)
      if (d < 0.4 || d > 5.5 || forward < d * (dog ? 0.3 : 0.7)) continue
      const rank = d + 2.5 * (1 - forward / d) - (dog ? 1.5 : 0)
      if (rank >= score || folk.roadsAt(c.x, c.z, -0.3).some(Boolean)) continue
      let blocked = false
      for (let i = 0.4; i < d; i += 0.5) {
        if (folk.W.inside(S.p.x + (x * i) / d, S.p.z + (z * i) / d, c.y + 1.3)) {
          blocked = true
          break
        }
      }
      if (!blocked) {
        score = rank
        best = { t: 'greet', c, dog, s: dog ? 'say hi to the dog' : c.club ? 'wave to the fans' : 'wave hello' }
      }
    }
  return best
}

function turn(c, S, delay, dog = false) {
  const facing = atan2(c.x - S.p.x, c.z - S.p.z)
  const start = S.time + delay
  c.hello = { start, end: start + 2.3, facing, dog, drone: S.mode === 'fly' }
}

export function greet({ c, dog }, S) {
  S.greetAt = S.time
  S.greetUntil = S.time + 3.5
  turn(c, S, 0.16, dog)
  // Companions answer a beat later.
  const leader = c.lead || c
  for (const friend of [leader, ...(leader.pals || [])]) {
    if (
      friend !== c &&
      (friend === leader || friend.lead === leader) &&
      free(friend) &&
      hypot(friend.x - c.x, friend.z - c.z) < 2
    )
      turn(friend, S, 0.4 + (friend.ph0 || 0) * 0.45)
  }
}

export function noticeDrone(c, S, folk, distance = c.D0) {
  if (
    S.mode !== 'fly' ||
    !S.play ||
    S.speed > 8 ||
    distance > 9 ||
    c.hello ||
    c.ph0 > 0.22 ||
    S.time < c.nextLook ||
    S.time < folk.nextLook ||
    !free(c)
  )
    return
  const h = S.p.y - c.y
  if (h < 2 || h > 8 || folk.roadsAt(c.x, c.z).some(Boolean)) return
  turn(c, S, 0.2)
  c.nextLook = S.time + 35
  folk.nextLook = S.time + 4
}

export function respond(c, S) {
  const h = c.hello
  if (!h || c.cr || S.time >= h.end) {
    c.hello = null
    return c.a
  }
  const t = S.time - h.start
  const w = ease(t / 0.5) * ease((h.end - S.time) / 0.55)
  const delta = h.facing - c.a
  return c.a + w * atan2(sin(delta), cos(delta))
}

export function wave(folk, c, at) {
  const clip = folk.clip[c.av.g].wave
  const elapsed = folk.S.time - at
  if (clip && elapsed >= 0 && elapsed < clip.dur) folk.frame(c, clip, elapsed / clip.dur)
}
