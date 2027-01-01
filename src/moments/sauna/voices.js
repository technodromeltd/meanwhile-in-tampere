import './sauna.css'
import { WHO, SIDE } from './lines.js'
// The bathers are heard, not seen: their words stand at the side they come from, one after another, and go by themselves.
export class Voices {
  constructor(stage) {
    this.box = document.createElement('div')
    this.box.className = 'sauna'
    this.list = document.createElement('div')
    this.list.className = 'talk'
    this.list.setAttribute('aria-live', 'polite')
    this.box.append(this.list)
    stage.append(this.box)
    this.queue = []
    this.shown = []
    this.pause = 0
  }
  get busy() {
    return this.queue.length > 0 || this.pause > 0
  }
  /** entry: [[who, words], …]. first: it replaces what was still to be said */
  say(entry, first) {
    if (first) this.queue.length = 0
    this.queue.push(...entry)
  }
  hush() {
    this.queue.length = 0
    for (const o of this.shown) o.left = Math.min(o.left, 0.2)
  }
  update(dt) {
    this.pause -= dt
    if (this.queue.length && this.pause <= 0) {
      const [who, text] = this.queue.shift(),
        e = document.createElement('p'),
        last = this.shown.at(-1)
      if (who) {
        const s = document.createElement('small')
        s.textContent = WHO[who]
        e.append(s)
      }
      e.append(text)
      e.className = who ? SIDE[who] : 'told'
      this.list.append(e)
      // two lines at most, so that nobody has to read while he throws
      if (last) last.left = Math.min(last.left, 1.6)
      this.shown.push({ e, left: 2.4 + text.length * 0.055 })
      this.pause = 1.5 + text.length * 0.03
    }
    for (const o of this.shown) {
      o.left -= dt
      o.e.classList.toggle('off', o.left < 0.4)
    }
    while (this.shown[0]?.left < 0) this.shown.shift().e.remove()
  }
}
