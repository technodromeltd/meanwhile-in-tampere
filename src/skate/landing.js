// The shore is just north of the park. Both the map and the starting-place
// picker send the walker to the counter, in sight of the first pair of poles.
export const launch = [-994, -925]
export const rental = { x: -993.6, z: -920, yaw: 1.14, pitch: -0.07, name: 'Särkänniemi' }
export function skateLink(q) {
  if (!q.has('skate') || q.has('x')) return false
  q.set('winter', '')
  for (const k of ['x', 'z', 'yaw', 'pitch']) q.set(k, rental[k])
  if (!q.has('h')) q.set('h', '13')
  return true
}
export function atRental(S) {
  return (
    S.snow && S.mode === 'walk' && Math.abs(S.p.y - 95.43) < 1.1 && (S.p.x + 998.4) ** 2 + (S.p.z + 922) ** 2 < 7.6 ** 2
  )
}
