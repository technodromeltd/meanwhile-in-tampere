// Lay out both the listeners and the player on the same four places per bench.
export function concertSeats(S, stage, benches) {
  const audience = [],
    places = []
  for (const [i, bench] of benches.entries()) {
    const { angle } = bench
    const reserved = i < 16 && i % 3 !== 2 ? (i % 2 ? 1 : -1) : 0
    for (const slot of [-3, -1, 1, 3]) {
      const along = slot * 0.32
      const place = {
        x: stage.x + bench.x + Math.cos(angle) * along,
        y: stage.y + bench.y + 0.02,
        z: stage.z + bench.z - Math.sin(angle) * along,
        angle
      }
      if (slot === reserved) audience.push({ ...place, ph0: 0.008 * i })
      else places.push(place)
    }
  }

  function offer() {
    if (S.concertSeat) return { t: 'concertSeat', s: 'stand up' }
    if (!S.on || Math.abs(S.p.x - stage.x) > 9 || Math.abs(S.p.z - stage.z - 12) > 7) return
    let nearest,
      best = 1.25 ** 2
    for (const place of places) {
      if (Math.abs(S.p.y - place.y) > 0.55) continue
      const d = (S.p.x - place.x) ** 2 + (S.p.z - place.z) ** 2
      if (d < best) {
        best = d
        nearest = place
      }
    }
    if (nearest) return { t: 'concertSeat', s: 'sit down', place: nearest }
  }

  function sit(place) {
    S.concertSeat = { angle: place.angle, from: S.p.clone(), ready: false }
    S.p.set(place.x, place.y, place.z)
    S.speed = S.vy = 0
    S.td = null
    S.face = place.angle
    S.yaw = Math.atan2(place.x - stage.x, place.z - stage.z)
    S.pitch = Math.atan2(stage.y + 1.12 - place.y - 1.22, Math.hypot(place.x - stage.x, place.z - stage.z))
  }
  function stand() {
    // Return to the side the player approached from, outside the bench collider.
    S.p.copy(S.concertSeat.from)
    S.concertSeat = null
    S.face = S.yaw
    S.td = null
  }
  function input({ moving, held }) {
    // Let go of the approach stick before movement can take us out of the seat.
    if (!moving && !held) S.concertSeat.ready = true
    else if (S.concertSeat.ready) stand()
  }
  return { audience, offer, sit, stand, input }
}
