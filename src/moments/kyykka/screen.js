import './kyykka.css'
import { tr } from '../../words.js'
import { PATCHES, paint, won } from './patches.js'

// What only this game draws over the picture: one small word beside a pin, and the patches at the end.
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
    this.tag = el(root, 'div', 'tag')
    this.sewn = el(root, 'div', 'sewn')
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
}
