// What the browser keeps between two visits. It can be forbidden (blocked cookies, private windows, a page in a frame) or full, and
// what lies there can be damaged: then the game goes on without it.
export const read = (key) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export const write = (key, value) => {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
/** the value of a key written as JSON; `other` when there is none, or one of another kind (a list instead of an object, say) */
export const readJSON = (key, other) => {
  try {
    const v = JSON.parse(read(key))
    return v && typeof v === typeof other && Array.isArray(v) === Array.isArray(other) ? v : other
  } catch {
    return other
  }
}
