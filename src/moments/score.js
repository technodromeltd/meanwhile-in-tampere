// Points and pay of the small games. No browser here: tests/moments.test.js
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
/** how many of the three limits a value reaches */
export const starsOf = (v, limits) => limits.filter((l) => v >= l).length
/** in cents: taking part is worth something, every star more */
export const pay = (stars) => 300 + 400 * clamp(Math.round(stars) || 0, 0, 3)
/** what is remembered: the best of each, and how often it was played */
export const better = (old, now) => ({
  stars: Math.max(old?.stars ?? 0, now.stars),
  score: Math.max(old?.score ?? -Infinity, now.score),
  n: (old?.n || 0) + 1
})
