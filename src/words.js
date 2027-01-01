import { read } from './store.js'

const language = read('tre-language') || globalThis.navigator?.language || 'en'
export let english = !/^fi(?:-|$)/i.test(language)
export function setEnglish(value) {
  english = value
}

// Card details and dialogue banks are built once, before the player chooses a language.
const pairs = new Map()
export function tr(en, fi) {
  if (typeof en === 'string' && typeof fi === 'string' && !pairs.has(en) && /\p{L}/u.test(en)) {
    const pair = [en, fi]
    pairs.set(en, pair)
    pairs.set(fi, pair)
  }
  return english ? en : fi
}
export function localized(text) {
  return pairs.get(text)?.[english ? 0 : 1]
}
