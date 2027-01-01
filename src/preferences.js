import { english, switchLanguage } from './language.js'
import { subtitlesOn, setSubtitles, refreshSubtitles } from './subtitles.js'
import './preferences.css'

function sync(box) {
  const title = english ? 'Language' : 'Kieli'
  box.querySelector('[role=group]').setAttribute('aria-label', title)
  for (const button of box.querySelectorAll('[data-language]')) {
    button.setAttribute('aria-pressed', String((button.dataset.language === 'en') === english))
  }
  const toggle = box.querySelector('[data-subtitles]')
  toggle.setAttribute('aria-pressed', String(subtitlesOn()))
  toggle.textContent = english ? 'Subtitles' : 'Tekstitys'
}
function refresh() {
  document.querySelectorAll('.dialogue-settings').forEach(sync)
  refreshSubtitles()
}
export function preferences() {
  const box = document.createElement('div')
  box.className = 'dialogue-settings'
  box.setAttribute('translate', 'no')
  box.innerHTML = `<div role="group">
    <button type="button" data-language="fi" lang="fi" aria-label="Suomi">FIN</button>
    <button type="button" data-language="en" lang="en" aria-label="English">ENG</button>
  </div><button type="button" data-subtitles></button>`
  sync(box)
  box.onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.hasAttribute('data-subtitles')) {
      setSubtitles(!subtitlesOn())
      refresh()
    } else if ((b.dataset.language === 'en') !== english) switchLanguage()
    if (e.detail) b.blur()
  }
  // Focused controls should respond to Space and Enter without starting a game.
  box.onkeydown = (e) => {
    if (['Space', 'Enter', 'NumpadEnter'].includes(e.code)) e.stopPropagation()
  }
  return box
}
document.querySelector('#go')?.prepend(preferences())
document.querySelector('#help h2')?.after(preferences())
document.querySelector('#graphics header')?.after(preferences())
window.addEventListener('game-language', refresh)
