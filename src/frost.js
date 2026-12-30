// First frost, a morning in the middle of October: rime on grass, roofs and the forest floor, yellow birches, the lakes open and steaming. It is snow that never gets thick (uSnow at a fifth), melts
// before noon where the sun gets up, and comes back in the evening. S.frost: 1 while this season lasts (S.snow stays 0: water is water)
export const FROST = {
  doy: 284,
  name: 'First frost',
  text: 'A clear night in October. Rime until the sun has climbed, the birches are yellow.'
}
const ss = (a, b, x) => {
  x = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
// how much snow there is to lie (uSnow, which follows in a second)
export const rime = (S, alt) =>
  S.frost && !S.snow
    ? 0.24 * (S.hour < 13 ? 1 - 0.9 * ss(7, 17, alt) : 0.1 + 0.9 * ss(19, 24, S.hour)) * (S.weather ? 0.35 : 1)
    : S.snow
// summer, first frost, winter
export const nextSeason = (S) => {
  if (S.snow) S.snow = S.frost = 0
  else if (S.frost) {
    S.frost = 0
    S.snow = 1
  } else S.frost = 1
}
