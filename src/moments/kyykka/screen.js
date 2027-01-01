import './kyykka.css'
import { tr } from '../../words.js'
import { GREEN } from './match.js'

// What only this game draws over the picture: who says what, the swing of the arm, and the price of every pin that is still in.
const NS = 'http://www.w3.org/2000/svg'
// the arc runs from the left over the top to the right
const arc = (a, b, r = 92) => {
  const p = (v) => `${(108 - Math.cos(v * Math.PI) * r).toFixed(1)} ${(104 - Math.sin(v * Math.PI) * r).toFixed(1)}`
  return `M ${p(a)} A ${r} ${r} 0 0 1 ${p(b)}`
}
const el = (to, tag, cls, text) => {
  const e = document.createElement(tag)
  e.className = cls
  if (text) e.textContent = text
  to.append(e)
  return e
}
export class Screen {
  constructor(stage) {
    const root = (this.root = el(stage, 'div', 'kyykka'))
    this.talk = el(root, 'div', 'talk')
    this.talk.setAttribute('role', 'status')
    this.who = el(this.talk, 'b', '')
    this.what = el(this.talk, 'span', '')
    this.box = el(root, 'div', 'swing')
    const svg = document.createElementNS(NS, 'svg')
    svg.setAttribute('viewBox', '0 0 216 108')
    const path = (cls, d) => {
      const p = document.createElementNS(NS, 'path')
      if (cls) p.setAttribute('class', cls)
      p.setAttribute('d', d)
      svg.append(p)
      return p
    }
    path('', arc(0, 1))
    path('zone', arc(...GREEN))
    this.needle = path('needle', 'M 32 104 L 4 104')
    this.box.append(svg)
    const k = el(this.box, 'div', 'kinds')
    this.kinds = {
      sweep: el(k, 'span', '', tr('S flat', 'S matala')),
      lob: el(k, 'span', '', tr('W steep', 'W kaari'))
    }
    this.tags = []
    this.left = 0
  }
  say(who, what, time = 3.2) {
    this.who.textContent = who
    this.what.textContent = what
    this.talk.classList.add('on')
    this.left = time + what.length * 0.02
  }
  /** power 0..1, or nothing: the arc goes */
  swing(power, type) {
    this.box.classList.toggle('on', power !== undefined)
    if (power === undefined) return
    this.box.classList.toggle('lob', type === 'lob')
    for (const k in this.kinds) this.kinds[k].classList.toggle('now', k === type)
    this.needle.style.transform = `rotate(${(power * 180).toFixed(1)}deg)`
  }
  /** list of [x, y, price, on the line] in pixels */
  prices(list) {
    while (this.tags.length < list.length) this.tags.push(el(this.root, 'div', 'tag'))
    this.tags.forEach((t, i) => {
      const p = list[i]
      t.hidden = !p
      if (!p) return
      t.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`
      t.textContent = p[2]
      t.classList.toggle('line', p[3])
    })
  }
  update(dt) {
    if (this.left > 0 && (this.left -= dt) <= 0) this.talk.classList.remove('on')
  }
}
