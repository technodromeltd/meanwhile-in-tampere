// The Web Audio panner sets direction and reduces volume nearby, but its inverse-distance
// curve never reaches silence. Taper the outer part of each audible range to zero as well.
export function tramGain(listener, pos, range) {
  if (!listener || !pos) return 0
  const d = Math.hypot(listener.x - pos[0], listener.y - pos[1], listener.z - pos[2])
  if (!(d < range)) return 0
  const t = Math.min(1, (1 - d / range) / 0.7)
  return t * t * (3 - 2 * t)
}

// These callbacks use the current camera and ride, both while a file loads and while it plays.
export function outsideTram(listener, source, range, ref) {
  const follow = typeof source === 'function'
  return {
    pos: follow ? undefined : source,
    follow: follow ? source : undefined,
    ref,
    level: (pos) => tramGain(listener, pos, range)
  }
}

export function insideTram(S, ride, tram) {
  return { level: () => Number(S.mode === 'tram' && ride.on === tram) }
}
