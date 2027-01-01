import './sauna.css'
import { WHO } from './lines.js'
// What is said in the sauna, one line at a time, long enough to be read: beside the head of whoever says it as long as that is in the
// picture, else low on the left.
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
    this.who = null // whoever speaks now
    this.where = null // (who) => [x, y] of the head in the picture, 0..1, or nothing
  }
  get busy() {
    return this.queue.length > 0 || this.left > 0 || this.still > 0
  }
  /** entry: [[who, words], …]. first: it replaces what was still to be said, but for shouts. after: seconds of nothing before it */
  say(entry, first, after = 0) {
    if (first) {
      // nothing stops whoever shouts about the door
      this.queue.length = this.queue.findLastIndex((q) => q[2]) + 1
      if (!this.queue.length) this.left = Math.min(this.left, this.now && this.loud ? 1.6 : 0.9)
    }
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
        this.now = this.who = null
      }
    }
    if (this.now) this.place()
    if (this.now || this.still > 0 || !this.queue.length) return
    const [who, text, loud] = this.queue.shift(),
      e = document.createElement('p')
    if (who) {
      const s = document.createElement('small')
      s.textContent = WHO[who]
      e.append(s)
    } else e.className = 'told'
    if (loud) e.className = 'loud'
    e.append(text)
    this.list.append(e)
    this.now = e
    this.who = who
    this.loud = !!loud
    this.left = (loud ? 1.2 : 1.5) + text.length * (loud ? 0.035 : 0.05)
    // whoever shouts does not wait
    if (this.queue[0]?.[2]) this.left *= 0.72
    this.at = null
    this.tall = 0
    this.place()
  }
  /** the words hang beside the head and follow it softly */
  place() {
    const p = this.who && this.where?.(this.who),
      e = this.now
    e.classList.toggle('at', !!p)
    if (!p) return (e.style.transform = '')
    const a = (this.at ||= [...p])
    a[0] += (p[0] - a[0]) * 0.2
    a[1] += (p[1] - a[1]) * 0.2
    // all of it stays in the picture, and under the small bar
    this.tall ||= e.offsetHeight + 18
    const least = (this.tall + (Math.abs(a[0] - 0.5) < 0.24 ? 62 : 8)) / innerHeight
    e.style.transform = `translate(${(a[0] * 100).toFixed(2)}vw, ${(Math.max(a[1], least) * 100).toFixed(2)}vh)`
  }
}
