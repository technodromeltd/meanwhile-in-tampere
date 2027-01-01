import { tr } from '../words.js'

// Captions follow the UI language. A Finnish line has the same recording in either language.
const originals = new Map()
export function phrase(en, fi) {
  const text = tr(en, fi)
  originals.set(text, fi)
  return text
}

export function clip(game, voice, text) {
  const fi = originals.get(text)
  if (!fi) return
  let hash = 2166136261
  for (const ch of fi) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619)
  return { name: voice + '_' + game + (hash >>> 0), fi }
}
