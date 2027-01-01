import { preferences } from '../preferences.js'
import './moments.css'
import { key as named } from '../keyname.js'
import { tr } from '../words.js'

// The words of the small games on the screen: a strip at the top while one plays, and cards for the start, the pause and the end.
const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}
const set = (e, t) => e.textContent !== t && (e.textContent = t)
const stars = (n) => {
  const r = el('div', 'stars')
  r.setAttribute('role', 'img')
  r.setAttribute('aria-label', tr(`${n} of 3 stars`, `${n}/3 tähteä`))
  for (let i = 0; i < 3; i++) {
    const s = el('i', i < n ? 'full' : '', '★')
    s.style.setProperty('--i', i)
    r.append(s)
  }
  return r
}
export class Panel {
  constructor(press, input) {
    this.press = press
    this.input = input
    this.root = el('div')
    this.root.id = 'moment'
    this.strip = el('div', 'strip')
    this.title = el('b')
    this.line = el('span')
    this.bars = el('div', 'bars')
    this.strip.append(this.title, this.line, this.bars)
    this.word = el('div', 'word')
    this.word.setAttribute('role', 'status')
    this.help = el('div', 'help')
    this.box = el('div', 'box')
    this.box.setAttribute('role', 'dialog')
    this.box.hidden = true
    this.stage = el('div', 'stage') // for what one game draws itself
    this.black = el('div', 'black')
    this.button = el('button', 'hold', tr('Action', 'Toiminto'))
    for (const [n, v] of [
      ['pointerdown', true],
      ['pointerup', false],
      ['pointercancel', false],
      ['pointerleave', false]
    ])
      this.button.addEventListener(n, () => this.onHold?.(v))
    this.root.append(this.stage, this.strip, this.word, this.help, this.button, this.black, this.box)
    document.body.append(this.root)
    this.gauges = new Map()
    this.clear()
  }
  /** the strip: a short title and one line. Nothing: the strip goes. */
  say(title = '', line = '') {
    set(this.title, title)
    set(this.line, line)
    this.strip.classList.toggle('on', !!(title || line))
  }
  /** a bar 0..1 in the strip. o: { from, to } the good part, 0..1; tone: 'good', 'warn', 'bad' */
  bar(id, label, v, o = {}) {
    let b = this.gauges.get(id)
    if (v === undefined) {
      b?.e.remove()
      return this.gauges.delete(id)
    }
    if (!b) {
      const e = el('label'),
        name = el('small'),
        track = el('div', 'track'),
        zone = el('u'),
        fill = el('i')
      track.append(zone, fill)
      e.append(name, track)
      this.bars.append(e)
      this.gauges.set(id, (b = { e, name, zone, fill }))
    }
    set(b.name, label)
    b.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`
    b.e.dataset.tone = o.tone || ''
    b.zone.hidden = o.from === undefined
    if (o.from !== undefined) {
      b.zone.style.left = o.from * 100 + '%'
      b.zone.style.width = (o.to - o.from) * 100 + '%'
    }
  }
  /** one short word in the middle that goes by itself. tone: 'good', 'bad' or nothing */
  flash(text, tone = '', ms = 1500) {
    clearTimeout(this.timer)
    this.word.className = 'word ' + tone
    this.word.textContent = text
    void this.word.offsetWidth // the movement begins anew
    this.word.classList.add('on')
    this.timer = setTimeout(() => this.word.classList.remove('on'), ms)
  }
  /** the line of keys at the bottom: [['E', 'open the doors'], …] */
  keys(list = []) {
    const t = JSON.stringify(list) + this.input.pad
    if (t === this.shown) return
    this.shown = t
    this.help.replaceChildren(...list.map(([k, s]) => this.row(k, s, 'span')))
    this.help.classList.toggle('on', list.length > 0)
  }
  row(k, s, tag = 'li') {
    const r = el(tag)
    for (const one of k.split(' '))
      r.append(el('kbd', '', this.input.pad && one === 'Space' ? named('Space') : this.input.pad ? named(one) : one))
    r.append(' ' + s)
    return r
  }
  choice(list) {
    const row = el('div', 'choice')
    for (const [k, text, code, main] of list) {
      const b = el('button', main ? 'main' : '')
      b.type = 'button'
      if (!this.input.touch || this.input.pad)
        b.append(el('kbd', '', this.input.pad ? (code === 'KeyE' ? named('E') : 'B') : k))
      b.append(text)
      b.onclick = () => this.press(code)
      row.append(b)
    }
    return row
  }
  show(...parts) {
    this.box.replaceChildren(...parts.filter(Boolean), preferences())
    this.box.hidden = false
    this.box.classList.remove('in')
    void this.box.offsetWidth
    this.box.classList.add('in')
  }
  card(c, best) {
    const keys = el('ul')
    for (const [k, s] of c.controls) keys.append(this.row(k, s))
    const meta = el('p', 'meta', c.time)
    if (c.place) meta.append(', ', c.place)
    this.show(
      el('h2', '', c.name),
      meta,
      best && stars(best.stars),
      el('p', 'goal', c.goal),
      keys,
      this.choice([
        ['E', tr('Start', 'Aloita'), 'KeyE', true],
        ['Esc', tr('Not now', 'Ei nyt'), 'Escape']
      ])
    )
  }
  pause(c) {
    this.show(
      el('h2', '', c.name),
      el('p', 'goal', tr('Paused', 'Tauolla')),
      this.choice([
        ['E', tr('Go on', 'Jatka'), 'KeyE', true],
        ['Esc', tr('Stop here', 'Lopeta tähän'), 'Escape']
      ])
    )
  }
  result(c, r) {
    const list = el('ul', 'why')
    for (const l of r.lines.slice(0, 3)) list.append(el('li', '', l))
    const pay = el('p', 'pay', r.pay)
    if (r.record) pay.append(el('em', '', tr('New best', 'Uusi ennätys')))
    this.say()
    this.keys()
    this.show(
      el('h2', '', c.name),
      stars(r.stars),
      list,
      pay,
      this.choice([
        ['E', tr('Again', 'Uudestaan'), 'KeyE', true],
        ['Esc', tr('Done', 'Valmis'), 'Escape']
      ])
    )
  }
  hideCards() {
    this.box.hidden = true
  }
  clear() {
    this.say()
    this.keys()
    for (const id of [...this.gauges.keys()]) this.bar(id)
    this.stage.replaceChildren()
    this.word.classList.remove('on')
  }
  dark(v) {
    this.black.classList.toggle('on', v)
    return new Promise((r) => setTimeout(r, v ? 260 : 0))
  }
}
