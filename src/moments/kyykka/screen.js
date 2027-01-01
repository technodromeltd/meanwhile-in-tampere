import './kyykka.css'
import { tr } from '../../words.js'
import { PATCHES, paint, won } from './patches.js'

// What only this game draws over the picture: who says what, one small word beside a pin, and the patches at the end.
const el = (to, tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  to.append(e)
  return e
}
export class Screen {
  constructor(stage) {
    const root = (this.root = el(stage, 'div', 'kyykka'))
    this.talk = el(root, 'div', 'talk')
    this.talk.setAttribute('role', 'status')
    this.who = el(this.talk, 'b')
    this.what = el(this.talk, 'span')
    this.tag = el(root, 'div', 'tag')
    this.sewn = el(root, 'div', 'sewn')
    this.left = 0
  }
  say(who, what, time = 3.2) {
    this.who.textContent = who
    this.what.textContent = what
    this.talk.classList.add('on')
    this.left = time + what.length * 0.02
  }
  hush() {
    this.left = 0
    this.talk.classList.remove('on')
  }
  /** a small word at a place of the picture, in pixels; nothing: it goes */
  word(text, x, y) {
    this.tag.classList.toggle('on', !!text)
    if (!text) return
    if (this.tag.textContent !== text) this.tag.textContent = text
    this.tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
  }
  /** the six patches in a row, empty places for those that are missing. fresh: the one that is sewn on now */
  patches(fresh) {
    const have = won()
    this.sewn.replaceChildren()
    PATCHES.forEach((_, i) => {
      const p = el(this.sewn, 'div', 'patch')
      if (!have.includes(i)) return
      p.classList.add('have')
      p.append(paint(i))
      if (i !== fresh) return
      p.classList.add('fresh')
    })
    this.sewn.setAttribute('role', 'img')
    this.sewn.setAttribute('aria-label', tr(`${have.length} of 6 patches`, `${have.length}/6 haalarimerkkiä`))
    this.sewn.classList.add('on')
  }
  update(dt) {
    if (this.left > 0 && (this.left -= dt) <= 0) this.hush()
  }
}
