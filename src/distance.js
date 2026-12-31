// Distances in metres, except for multipliers of existing per-model ranges.
// Only the film camera can hold a group of LODs still across a short move.
export function drawDistance(low, mode) {
  const cinematic = !low && mode === 'cinematic'
  const tier = (light, high, film) => (low ? light : cinematic ? film : high)
  return {
    cinematic,
    terrain: tier(1, 1.18, 1.9),
    landmarks: tier(1, 1.4, 2.8),
    facades: tier(1, 1.22, 1.85),
    props: tier(1, 1.12, 1.65),
    vehicles: tier(1, 1.12, 1.6),
    tram: tier(0.6, 1.25, 2),
    trees: tier(1, 1.08, 1.5),
    kerbs: tier(58, 145, 230),
    kerbHeight: tier(70, 115, 220),
    kerbInterval: tier(6, 3, 1),
    paint: tier(75, 165, 260),
    paintHeight: tier(90, 145, 240),
    paintBudget: tier(1400, 8500, 22000),
    plates: tier(60, 85, 155),
    focus: null,
    direction: null,
    lock(point) {
      if (!cinematic) return
      this.focus = point?.clone() ?? null
      this.direction = null
    },
    // Never leave detail behind after a teleport or a return to the street.
    track(camera, flying, forward) {
      if (this.focus && (!flying || this.focus.distanceToSquared(camera) > 96 ** 2)) this.lock(null)
      // Let the shadow map cover one patch of ground for the whole take.
      if (this.focus && !this.direction && forward) this.direction = forward.clone()
      return this.focus ?? camera
    }
  }
}
