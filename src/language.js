import fi from './fi.json' with { type: 'json' }

export let english = false
try {
  english = localStorage.getItem('tre-language') === 'en'
} catch {}
const originals = new WeakMap()
// Match whole labels first. Dynamic HUD text can combine several phrases with keycaps, numbers or place names.
const phrases = Object.keys(fi)
  .filter(
    (k) =>
      ![
        'in',
        'of',
        'is',
        'to',
        'To',
        'with',
        'at',
        'At',
        'all',
        'play',
        'change',
        'turn',
        'back',
        'close',
        'ride',
        'save'
      ].includes(k)
  )
  .sort((a, b) => b.length - a.length)
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const match = new RegExp('(?<![\\p{L}])(?:' + phrases.map(escape).join('|') + ')(?![\\p{L}])', 'gu')
export function translated(text) {
  if (english || !/[a-zA-Z]/.test(text)) return text
  const key = text.trim().replace(/\s+/g, ' ')
  if (Object.hasOwn(fi, text.trim())) return text.replace(text.trim(), () => fi[text.trim()])
  if (Object.hasOwn(fi, key)) return text.replace(/\S[\s\S]*\S|\S/, () => fi[key])
  text = text
    .replace(/Stop (\d+) of (\d+) is /g, 'Kohde $1 / $2 · ')
    .replace(/(\d+) of (\d+)/g, '$1 / $2')
    .replace(/(\d+) sights found/g, '$1 kohdetta löydetty')
    .replace(/(board line \d+) to /gi, '$1 → ')
    .replace(/ stops? in (\d+) seconds?/g, ' pysähtyy $1 sekunnin kuluttua')
    .replace(/ in (\d+) seconds?/g, ' $1 sekunnin kuluttua')
  return text.replace(match, (part) => fi[part])
}
function localize(node) {
  const parent = node.parentElement
  if (
    !parent ||
    parent.closest(
      'script,style,[translate=no],#conversation,#speech,#street,#credits a,#credits .g>b,#credits .t,#credits li:not(:has(small))'
    )
  )
    return
  const saved = originals.get(node)
  const source = saved?.display === node.data ? saved.source : node.data
  const display = translated(source)
  if (display !== node.data) {
    originals.set(node, { source, display })
    node.data = display
  }
}
// Keep original accessible labels as well as visible text for in-place language changes.
function label(element) {
  const value = element.getAttribute('aria-label')
  if (!value) return
  const saved = originals.get(element)
  const source = saved?.display === value ? saved.source : value
  const display = translated(source)
  if (display !== value) {
    originals.set(element, { source, display })
    element.setAttribute('aria-label', display)
  }
}
function scan(root) {
  if (root.nodeType === 3) return localize(root)
  if (root.nodeType !== 1) return
  label(root)
  root.querySelectorAll('[aria-label]').forEach(label)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) localize(walker.currentNode)
}
function refresh() {
  document.documentElement.lang = english ? 'en' : 'fi'
  document.title = translated('Meanwhile in Tampere')
  scan(document.body)
  window.dispatchEvent(new Event('game-language'))
}
export function switchLanguage() {
  english = !english
  try {
    localStorage.setItem('tre-language', english ? 'en' : 'fi')
  } catch {}
  refresh()
}
if (typeof document !== 'undefined') {
  // The synchronous loading screen can appear before modules load.
  const title = document.querySelector('#start h1'),
    msg = document.getElementById('msg')
  if (title?.textContent === fi['Meanwhile in Tampere']) title.textContent = 'Meanwhile in Tampere'
  const loading = 'Laying out streets, rapids and rooftops…'
  if (msg?.textContent === fi[loading]) msg.textContent = loading
  refresh()
  new MutationObserver((changes) => {
    if (english) return
    for (const change of changes) {
      if (change.type === 'attributes') label(change.target)
      else if (change.type === 'characterData') localize(change.target)
      else for (const node of change.addedNodes) scan(node)
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributeFilter: ['aria-label'] })
}
