// Request fullscreen from the Start gesture only. The touch UI must also fit in a normal browser tab.
export function initFullscreen(d = document, view = window) {
  const root = d.documentElement,
    nav = view.navigator,
    installed = nav.standalone || view.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches,
    ios = /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1),
    can =
      !!(root.requestFullscreen || root.webkitRequestFullscreen) &&
      (d.fullscreenEnabled ?? d.webkitFullscreenEnabled ?? true),
    isOn = () => !!(d.fullscreenElement || d.webkitFullscreenElement),
    btns = [...d.querySelectorAll('[data-full]')],
    tip = d.querySelector('#fstip')
  let pending = false,
    tried = false
  for (const b of btns) b.hidden = installed || (!can && !ios)
  if (installed || (!can && !ios)) return () => {}

  const label = () => {
    const full = isOn()
    for (const b of btns) {
      b.textContent = full ? 'Exit full screen' : 'Full screen'
      b.setAttribute('aria-label', full ? 'Exit full screen' : 'Full screen')
    }
    if (full) tip.classList.remove('on')
  }
  async function toggle(manual) {
    if (pending || (!manual && (tried || isOn()))) return
    tried = true // respect a manual exit on the start screen
    if (!can) {
      if (manual) tip.classList.add('on')
      return
    }
    pending = true
    try {
      if (isOn()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d)
      else if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' })
      else await root.webkitRequestFullscreen()
    } catch {
      // A refused automatic request must never cover the game with a dialog.
      if (manual && ios) tip.classList.add('on')
    } finally {
      pending = false
      label()
    }
  }
  for (const b of btns) b.addEventListener('click', () => toggle(true))
  for (const n of ['fullscreenchange', 'webkitfullscreenchange']) d.addEventListener(n, label)
  tip.querySelector('button').onclick = () => tip.classList.remove('on')
  label()
  return () => toggle(false)
}
