import { QUAL } from './quality.js'
// Phones get small copies of pictures and models (made by tools/make_low.py: photo/<folder>/lo/<file>, listed in photo/lo.json) instead of big ones
// that they would only shrink. Without the list, or if one of the copies is missing, the originals are used.
const DIR = import.meta.env.BASE_URL + 'photo/',
  on = QUAL.low && !new URLSearchParams(location.search).has('nolo')
const list = on
  ? fetch(DIR + 'lo.json')
      .then((r) => (r.ok && /json/.test(r.headers.get('content-type') || '') ? r.json() : null))
      .then((j) => new Set(j?.files))
      .catch(() => new Set())
  : Promise.resolve(new Set())
// address -> address of the small copy, or the same address
export const lo = async (u) => {
  const k = u.startsWith(DIR) ? u.slice(DIR.length) : '',
    i = k.lastIndexOf('/')
  return k && (await list).has(k) ? DIR + k.slice(0, i) + '/lo' + k.slice(i) : u
}
// what: function that loads an address; the original is loaded when the small copy fails
export const small = async (u, load) => {
  const s = await lo(u)
  if (s === u) return load(u)
  try {
    return await load(s)
  } catch {
    return load(u)
  }
}
