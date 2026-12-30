// Full screen where the browser allows it. iPhone browsers do not, so there we explain the home-screen route,
// which opens the game without any browser bars.
const d = document,
  root = d.documentElement
const can =
  !!(root.requestFullscreen || root.webkitRequestFullscreen) &&
  (d.fullscreenEnabled ?? d.webkitFullscreenEnabled ?? true)
const isOn = () => !!(d.fullscreenElement || d.webkitFullscreenElement)
const app = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches
const ios =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
export function initFullscreen() {
  const btns = [...d.querySelectorAll('[data-full]')],
    tip = d.querySelector('#fstip'),
    show = !app() && (can || ios)
  btns.forEach((b) => (b.style.display = show ? '' : 'none'))
  if (!show) return
  const label = () =>
    btns.forEach((b) => {
      const s = isOn()
      b.textContent = b.dataset.full === 'short' ? (s ? 'Exit full' : 'Full') : s ? 'Exit full screen' : 'Full screen'
      b.setAttribute('aria-label', s ? 'Exit full screen' : 'Full screen')
    })
  const help = () => tip.classList.add('on')
  const toggle = async () => {
    if (!can) return help()
    try {
      if (isOn()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d)
      else
        await (root.requestFullscreen
          ? root.requestFullscreen({ navigationUI: 'hide' })
          : root.webkitRequestFullscreen())
    } catch (e) {
      console.warn('full screen refused', e)
      if (ios) help()
    }
  }
  btns.forEach((b) => b.addEventListener('click', toggle))
  for (const n of ['fullscreenchange', 'webkitfullscreenchange'])
    d.addEventListener(n, () => {
      label()
      setTimeout(() => dispatchEvent(new Event('resize')), 120)
    })
  tip.querySelector('button').onclick = () => tip.classList.remove('on')
  label()
}
