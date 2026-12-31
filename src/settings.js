import { PRESETS, RANGES, SCALES, profile } from './graphics.js'
import { SETTINGS, QUAL, TOUCH } from './quality.js'
import './settings.css'

const title = (s) => s[0].toUpperCase() + s.slice(1)
const descriptions = {
  low: 'Simpler lighting, fewer people and less traffic for phones and slower computers.',
  medium: 'Soft contact shadows with fewer people and cars for integrated graphics.',
  high: 'Detailed ground textures, reflections and a busy city for gaming GPUs.',
  ultra: 'High-quality shadows and the most detail. Best for powerful GPUs with extra memory.'
}

export function graphicsMenu({ snapshot, pause, apply }) {
  const panel = document.querySelector('#graphics')
  const $ = (s) => panel.querySelector(s)
  const form = $('form'),
    { distance, scale } = form.elements
  for (const name of PRESETS) {
    const label = document.createElement('label')
    label.innerHTML = '<input type="radio" name="preset" value="' + name + '"><span>' + title(name) + '</span>'
    $('.levels').append(label)
  }
  for (const v of SCALES)
    scale.add(new Option(v === 'adaptive' ? 'Adaptive' : v === '100' ? '100% · Native' : v + '%', v))
  const levels = form.elements.preset
  const choice = () => ({ preset: levels.value, distance: distance.value, scale: scale.value })
  function refresh(range) {
    const current = choice()
    const base = profile({ ...current, distance: 'preset' }, TOUCH, devicePixelRatio)
    distance.disabled = base.low
    distance.replaceChildren(new Option(title(base.range), 'preset'))
    if (!base.low) for (const v of RANGES) if (v !== base.range) distance.add(new Option(title(v), v))
    distance.value = !base.low && range !== base.range ? range : 'preset'
    $('.desc').textContent =
      (levels.value === 'auto' ? 'Auto uses ' + title(base.level) + ' on this device. ' : '') + descriptions[base.level]
    const next = profile(choice(), TOUCH, devicePixelRatio)
    $('button[type=submit]').disabled =
      levels.value === SETTINGS.preset && next.range === QUAL.range && scale.value === SETTINGS.scale
    $('.scale-help').textContent = next.adaptive
      ? 'Adjusts to keep motion smooth.'
      : 'Fixed percentage of the display resolution.'
    $('.range-help').textContent = next.low
      ? 'Low limits detail to nearby streets.'
      : next.range === 'cinematic'
        ? 'Longest view. Uses more GPU memory.'
        : 'How far fine details stay visible.'
  }
  form.onchange = (e) => {
    if (e.target.name === 'preset') scale.value = 'adaptive'
    refresh(e.target.name === 'preset' ? 'preset' : distance.value)
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (!$('button[type=submit]').disabled) apply(choice())
  }
  panel.onclick = (e) => {
    if (e.target === panel || e.target.closest('[data-dismiss]')) panel.close()
  }
  panel.onclose = () => pause(false)
  return {
    get open() {
      return panel.open
    },
    toggle() {
      if (panel.open) return panel.close()
      const { pixels, fps, note } = snapshot()
      $('.stats').textContent = 'Now on ' + title(QUAL.level) + '  ·  ' + pixels + (fps ? '  ·  ' + fps + ' fps' : '')
      $('.restart').textContent = note
      levels.value = SETTINGS.preset
      scale.value = SETTINGS.scale
      refresh(SETTINGS.distance)
      pause(true)
      panel.showModal()
      $('input:checked').focus({ preventScroll: true })
      panel.scrollTop = 0
    }
  }
}
