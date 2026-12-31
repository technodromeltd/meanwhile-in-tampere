import { ease } from './glide.js'

// The recording has one male soloist, a bass response and ensemble
// refrains. These are cue points in the supplied mix, not separate stems.
// Mouth opening follows the live amplitude, including breaths and pauses.
export function sing(levels, t, volume, custom = false) {
  const part = (a, b) => ease(a - 0.14, a + 0.08, t) * (1 - ease(b - 0.08, b + 0.14, t))
  const chorus = custom ? 1 : Math.max(part(3.8, 14.4), part(36.4, 51.2), part(74.1, 88.9), part(111, 142.4))
  const bass = custom ? 1 : Math.max(chorus, part(0, 4))
  levels[0] = volume * bass * (0.82 + 0.14 * Math.sin(t * 7))
  levels[1] = volume * chorus * (0.74 + 0.23 * Math.sin(t * 10))
  levels[2] = volume * chorus * (0.78 + 0.22 * Math.sin(t * 8 + 1))
  levels[3] = volume
}
