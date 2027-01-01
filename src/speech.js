import { subtitle } from './subtitles.js'
import { english } from './language.js'
import lines from './dialogue.json' with { type: 'json' }
import spoken from './dialogue-variants.json' with { type: 'json' }
import { greet } from './greetings.js'

const pairs = [
  ['coffee', 'buns'],
  ['hockey', 'peace'],
  ['tram', 'next'],
  ['local', 'lakes'],
  ['steps', 'count'],
  ['sauna', 'towel'],
  ['jam', 'portion'],
  ['late', 'bridge'],
  ['bikes', 'walked'],
  ['market', 'pastry'],
  ['lake', 'warm'],
  ['lost', 'round'],
  ['keys', 'pocket'],
  ['stepshome', 'downhill'],
  ['singer', 'bench'],
  ['fish', 'mitten'],
  ['bakery', 'receipt'],
  ['forecast', 'sunshine'],
  ['shoes', 'blisters'],
  ['busstop', 'leaving']
]
const variants = new Map()
for (const key of Object.keys(lines)) {
  const group = key.replace(/\d+$/, '')
  if (!variants.has(group)) variants.set(group, [])
  variants.get(group).push(key)
}
const choices = [
  ['food', 'Missä syödään?', 'Where can I eat?'],
  ['see', 'Mihin kannattais mennä?', 'What should I see?'],
  ['bye', 'Moro!', 'Bye!']
]
const position = (c) => [c.x, c.y + 1.55 * (c.s || 1), c.z]
export function voiceFor(c) {
  const count = c.av.f ? 4 : 5
  return (c.av.f ? 'F' : 'M') + (1 + (((c.av.i || 0) + Math.floor((c.ph0 || 0) * 100)) % count))
}

export function streetSpeech(S, sound, trains, folk) {
  const menu = document.createElement('div')
  menu.id = 'conversation'
  document.querySelector('#hud').append(menu)

  choices.forEach((choice, i) => {
    const button = document.createElement('button')
    const label = () => {
      button.textContent = i + 1 + '  ' + choice[1 + Number(english)]
    }
    label()
    window.addEventListener('game-language', label)
    button.onclick = () => select('Digit' + (i + 1))
    menu.append(button)
  })
  function caption(key, name) {
    if (!english && spoken[name]) return spoken[name]
    return key === 'station'
      ? english
        ? 'Train arriving. Stay behind the safety line.'
        : 'Huomio. Juna saapuu raiteelle. Pysykää turvaviivan takana.'
      : lines[key][Number(english)]
  }
  let talking,
    until = 0,
    cooldown = 0,
    next = 0,
    station = 0
  const queue = [],
    active = new Set()
  const distance = (c) => Math.hypot(S.p.x - c.x, S.p.y - c.y, S.p.z - c.z)
  const close = () => {
    talking = null
    menu.classList.remove('on')
  }
  function stop() {
    queue.length = 0
    for (const item of active) {
      item.shot?.s.stop()
      item.hide()
    }
    active.clear()
  }
  const bags = new Map()
  function pick(key, options) {
    if (!bags.has(key)) bags.set(key, { left: [], last: null })
    const bag = bags.get(key)
    if (!bag.left.length) {
      bag.left = options.slice()
      for (let i = bag.left.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[bag.left[i], bag.left[j]] = [bag.left[j], bag.left[i]]
      }
      if (bag.left.at(-1) === bag.last) bag.left.push(bag.left.shift())
    }
    return (bag.last = bag.left.pop())
  }
  function add(c, key, after) {
    const options = variants.get(key)
    if (options?.length > 1) key = pick(key, options)
    const name = c ? voiceFor(c) + '_' + key : 'station'
    if (sound.idx) {
      sound.idx[name] ||= {
        ogg: '../tramride/sound/' + name + '.ogg',
        mp3: '../tramride/sound/' + name + '.mp3',
        channels: 1
      }
      if (sound.x) sound.buf(name)
    }
    const item = { c, name, key, after }
    queue.push(item)
    cooldown = S.time + 15
    return item
  }
  function open(n) {
    greet(n, S)
    talking = n.c
    until = S.time + 9
    menu.classList.add('on')
    add(n.c, n.dog ? 'dog' : n.c.club ? 'fan' : 'hi')
  }
  function select(code) {
    if (!talking) return false
    if (code === 'Escape') {
      close()
      return true
    }
    const choice = choices[['Digit1', 'Digit2', 'Digit3'].indexOf(code)]
    if (!choice) return false
    if (distance(talking) < 7) {
      add(talking, choice[0])
    }
    close()
    return true
  }
  function update(blocked) {
    const now = S.time
    if (!S.play || blocked || S.mode === 'tram') {
      if (active.size || queue.length || talking) {
        close()
        stop()
      }
      return
    }
    if (talking && (now > until || distance(talking) > 7 || S.mode !== 'walk')) close()
    for (const item of active) {
      if (item.shot ? sound.shots?.includes(item.shot) : now < item.until) continue
      item.hide()
      active.delete(item)
      item.done = true
    }
    // Ambient replies wait for their own question. Independent conversations
    // and announcements can overlap without making a person interrupt themself.
    const occupied = new Set(Array.from(active, (item) => item.c))
    for (let i = 0; i < queue.length;) {
      const item = queue[i],
        { c, name, key, after } = item
      if ((c && distance(c) > 14) || after?.dropped) {
        item.dropped = true
        queue.splice(i, 1)
        continue
      }
      if (occupied.has(c) || (after && !after.done)) {
        i++
        continue
      }
      occupied.add(c)
      item.start ??= now
      if (sound.x && sound.idx) {
        item.shot = sound.shot(
          name,
          c ? 0.65 : 0.7,
          c
            ? { pos: position(c), follow: () => position(c), speaker: c, ref: 1.6, roll: 0.78 }
            : { pos: item.pos, ref: 24 }
        )
        if (!item.shot && now - item.start < 2) {
          i++
          continue
        }
      }
      queue.splice(i, 1)
      item.until = now + Math.max(1.8, 1.2 + caption(key, name).length * 0.05)
      item.hide = subtitle(() => caption(key, name))
      active.add(item)
    }
    if (now < next || talking) return
    // Keep platform announcements intelligible even when a group is in earshot.
    if (sound.shots?.some((s) => /^tr_(l_|n_|last)/.test(s.name))) return
    next = now + 0.3
    if (now >= station && trains.on)
      for (const g of trains.go) {
        const d = (g.stop - g.s) * g.dir
        if (g.st !== 1 || g.out || g.freight || g === trains.driver || d < 12 || d > 85) continue
        const p = []
        g.T.at(g.stop, p)
        if (Math.hypot(S.p.x - p[0], S.p.z - p[2]) < 65) {
          add(null, 'station').pos = [p[0], p[1] + 3, p[2]]
          station = now + 50
          return
        }
      }
    if (now < cooldown || !folk.live) return
    const driving = S.mode === 'drive',
      flying = S.mode === 'fly'
    if (!driving && !flying && S.mode !== 'walk') return
    const speed = driving ? Math.abs(S.v) : S.speed
    if (driving && speed <= 7) return
    let best,
      nearest = flying ? 8 : driving ? 5 : speed > 4 ? 2.8 : 7
    for (const group of [folk.live, folk.act || []])
      for (const c of group) {
        if (c.vendor || !c.av || c.ride || c.cr || c === folk.me || c.D0 > 12) continue
        const d = distance(c)
        if (d >= nearest || (!flying && Math.abs(c.y - S.p.y) > 1.5)) continue
        const other =
          c.lead ||
          c.pals?.find((friend) => friend.lead === c) ||
          (c.clip === 'chat' &&
            folk.act?.find(
              (friend) =>
                friend !== c &&
                friend.av &&
                !friend.ride &&
                Math.abs(friend.y - c.y) < 1 &&
                Math.hypot(friend.x - c.x, friend.z - c.z) < 2.4
            ))
        if (
          !driving &&
          !flying &&
          speed <= 4 &&
          !S.snack &&
          (!other?.av || distance(other) > 8 || Math.hypot(c.x - other.x, c.z - other.z) > 3)
        )
          continue
        nearest = d
        best = { c, other }
      }
    if (!best) return
    if (driving) add(best.c, 'car')
    else if (flying) add(best.c, 'drone')
    else if (speed > 4) add(best.c, 'run')
    else {
      if (S.snack) return add(best.c, 'snack')
      const [a, b] = pick('exchange', pairs)
      const first = add(best.c, a)
      add(best.other, b, first)
    }
  }
  return {
    vendor(c) {
      close()
      add(c, 'vendor')
    },
    open,
    select,
    update,
    get active() {
      return !!talking
    }
  }
}
