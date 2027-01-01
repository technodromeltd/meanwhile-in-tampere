// Each line owns its lifetime. A second speaker cannot erase the first one's caption.
let enabled = false,
  region
const active = new Set()
try {
  enabled = localStorage.getItem('tre-subtitles') === '1'
} catch {}
export function subtitlesOn() {
  return enabled
}
export function setSubtitles(value) {
  enabled = value
  try {
    localStorage.setItem('tre-subtitles', value ? '1' : '0')
  } catch {}
  refreshSubtitles()
}
export function refreshSubtitles() {
  if (!region && enabled && active.size && typeof document !== 'undefined' && document.body) {
    region = document.createElement('div')
    region.id = 'subtitles'
    region.setAttribute('translate', 'no')
    region.setAttribute('aria-live', 'polite')
    document.body.append(region)
  }
  if (!region) return
  const lines = enabled ? [...active].slice(-3) : []
  region.replaceChildren(
    ...lines.map(({ text, who }) => {
      const row = document.createElement('div')
      if (who) {
        const label = document.createElement('b')
        label.textContent = who()
        row.append(label, '  ')
      }
      row.append(text())
      return row
    })
  )
}
export function subtitle(text, who) {
  const cue = { text, who }
  active.add(cue)
  refreshSubtitles()
  return () => {
    if (active.delete(cue)) refreshSubtitles()
  }
}
