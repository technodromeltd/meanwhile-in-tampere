import './sauna.css'
import { WHO } from './lines.js'
// The bathers are heard, not seen. One line at a time stands low on the left, long enough to be read, and then the next.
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
    this.now = null
    this.left = 0
    this.idle = 9 // seconds since anybody spoke
    this.still = 0 // seconds in which nobody does
  }
  get busy() {
    return this.queue.length > 0 || this.left > 0 || this.still > 0
  }
  /** entry: [[who, words], …]. first: it replaces what was still to be said. after: seconds of nothing before it */
  say(entry, first, after = 0) {
    if (first) this.queue.length = 0
    if (first && this.left > 0.9) this.left = 0.9
    this.still = Math.max(this.still, after)
    this.queue.push(...entry)
  }
  hush(after = 0) {
    this.queue.length = 0
    this.left = Math.min(this.left, 0.25)
    this.still = after
  }
  update(dt) {
    this.left -= dt
    if (this.still > 0) this.still -= dt
    this.idle = this.left > 0 ? 0 : this.idle + dt
    if (this.now) {
      this.now.classList.toggle('off', this.left < 0.3)
      if (this.left <= 0) {
        this.now.remove()
        this.now = null
      }
    }
    if (this.now || this.still > 0 || !this.queue.length) return
    const [who, text] = this.queue.shift(),
      e = document.createElement('p')
    if (who) {
      const s = document.createElement('small')
      s.textContent = WHO[who]
      e.append(s)
    } else e.className = 'told'
    e.append(text)
    this.list.append(e)
    this.now = e
    this.left = 1.5 + text.length * 0.05
  }
}
