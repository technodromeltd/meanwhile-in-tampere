// Where people walk on the net of paths (actors.js Net): not on scraps of path that lead nowhere, and not into the short ends of others.
const free = (N, e) => {
  const l = N.out.get(e.b)
  if (l) for (const n of l) if (n.q !== e.q || n.b !== e.a) return true
  return false
}
// a stub: a few metres that end at a door, a quay or nothing
export const stub = (N, e) => e.L < 9 && !free(N, e)
// can somebody who starts on this edge walk at least `need` metres of different paths
export function roomy(N, e, need = 45) {
  const seen = new Set([e.q]),
    todo = [e]
  let sum = e.L
  for (let i = 0; i < todo.length && sum < need && i < 60; i++)
    for (const n of N.out.get(todo[i].b) || [])
      if (!seen.has(n.q)) {
        seen.add(n.q)
        sum += n.L
        todo.push(n)
      }
  return sum >= need
}
// the next edge: as the net gives it, but another one when that is a stub
export function onward(N, e, r) {
  let n = N.next(e, r)
  for (let k = 0; n && k < 4 && stub(N, n); k++) n = N.next(e, r)
  return n || N.out.get(e.b)?.[0] || null
}
