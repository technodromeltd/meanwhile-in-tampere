import { read } from './store.js'

// Match a saved language preference, then the browser locale.
const language = read('tre-language') || globalThis.navigator?.language || 'en'
const finnish = /^fi(?:-|$)/i.test(language)
export const tr = (en, fi) => (finnish ? fi : en)
