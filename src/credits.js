import catalogue from './radio.json' with { type: 'json' }
// Asset credits are built by tools/build_credits.py. The radio has its own catalogue.
// Opens from any [data-credits] button on the page and from a button it adds to the touch "More" menu.
const BASE = import.meta.env.BASE_URL,
  OWN = 'Own work'
const css = `
#credits{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;padding:0;background:#0d1216;color:var(--ink);overflow:hidden}#credits[open]{display:flex;flex-direction:column}#credits::backdrop{background:#0d1216}
#credits header{flex:none;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:calc(12px + env(safe-area-inset-top)) max(calc(20px + env(safe-area-inset-right)),calc(50% - 430px)) 12px max(calc(20px + env(safe-area-inset-left)),calc(50% - 430px));border-bottom:1px solid #fff2}#credits h2{font-size:26px;font-weight:700;letter-spacing:-.02em;line-height:1.1}#credits header button{min-height:44px;padding:0 20px;font-size:15px}
#credits .body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;-webkit-user-select:text;user-select:text;padding:20px calc(20px + env(safe-area-inset-right)) calc(40px + env(safe-area-inset-bottom)) calc(20px + env(safe-area-inset-left))}#credits .body:focus{outline:none}#credits .in{max-width:860px;margin:0 auto}
#credits p{max-width:68ch;margin:0 0 14px;color:#f3f1ecd0;overflow-wrap:anywhere}#credits a{color:var(--ink);text-decoration:underline;text-decoration-color:#fff6;text-underline-offset:3px;overflow-wrap:anywhere}#credits a:hover{text-decoration-color:currentColor}#credits :focus-visible{outline:3px solid #fff;outline-offset:2px}
#credits details{border-top:1px solid #fff2}#credits details:last-child{border-bottom:1px solid #fff2}#credits summary{display:flex;align-items:baseline;gap:12px;min-height:52px;padding:14px 0;cursor:pointer;font-size:18px;font-weight:600;list-style:none}#credits summary::-webkit-details-marker{display:none}#credits summary::before{content:"+";flex:none;width:16px;color:var(--dim)}#credits details[open]>summary::before{content:"–"}#credits summary span{margin-left:auto;color:var(--dim);font-size:14px;font-weight:500;font-variant-numeric:tabular-nums;white-space:nowrap}
#credits .g{padding:0 0 20px 28px}#credits .g>b{font-weight:600;overflow-wrap:anywhere}#credits .g>i{font-style:normal;color:var(--dim);display:block;font-size:14px}#credits ul{list-style:none;padding:0;margin:4px 0 0;columns:2;column-gap:28px}#credits ul.one{columns:1}#credits li{break-inside:avoid;padding:6px 0;line-height:1.35}#credits small{display:block;font-size:13px;color:var(--dim);max-width:68ch;overflow-wrap:anywhere}#credits .n{padding-left:28px}#credits .t p{white-space:pre-line}
@media (max-width:640px){#credits ul{columns:1}#credits .g,#credits .n{padding-left:0}#credits li{padding:8px 0}}`

const el = (tag, text, cls) => {
  const e = document.createElement(tag)
  if (text) e.textContent = text
  if (cls) e.className = cls
  return e
}
// links come from data files: only web addresses and files of this site are accepted
function link(text, url) {
  if (!url || (/^[a-z][a-z\d+.-]*:/i.test(url) && !/^https?:/i.test(url))) return el('span', text)
  const a = el('a', text)
  a.href = /^https?:/i.test(url) ? url : BASE + url.replace(/^\/+/, '')
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  return a
}
function fold(title, count, open) {
  const d = el('details'),
    s = el('summary', title)
  if (count) s.append(el('span', String(count)))
  d.append(s)
  d.open = !!open
  return d
}
function change(text, tag = 'small', prefix = 'Changed: ') {
  const row = el(tag, '', tag === 'p' ? 'n' : '')
  row.append(prefix, el('span', text))
  return row
}
function group(g) {
  const b = el('div', '', 'g'),
    own = g.licence.name === OWN,
    l = el('i')
  b.append(el('b', g.author))
  if (!own) {
    l.append('Licence: ', link(g.licence.name, g.licence.url))
    b.append(l)
  }
  if (g.changed) b.append(change(g.changed))
  const u = el('ul', '', g.works.length < 4 ? 'one' : '')
  for (const w of g.works) {
    const i = el('li')
    i.append(link(w.title, w.url))
    if (w.changed) i.append(change(w.changed))
    if (w.note) i.append(el('small', w.note))
    u.append(i)
  }
  b.append(u)
  return b
}
function fill(into, d) {
  const n = [
    el(
      'p',
      'Meanwhile in Tampere is built on maps, photographs, 3D models and sounds shared by the people and organisations below. They have not reviewed or endorsed this game. Each title links to its source.'
    )
  ]
  d.sections.forEach((s, k) => {
    const f = fold(
      s.title,
      s.groups.reduce((a, g) => a + g.works.length, 0),
      k === 0
    )
    if (s.changed) f.append(change(s.changed, 'p', s.all ? 'Changed: ' : 'Changed, unless noted otherwise: '))
    f.append(...s.groups.map(group))
    n.push(f)
  })
  for (const t of d.texts) {
    const f = fold(t.title),
      b = el('div', '', 'g t')
    b.append(el('p', t.text))
    if (t.links) {
      const u = el('ul', '', 'one')
      for (const l of t.links) {
        const i = el('li')
        i.append(link(l.title, l.url))
        u.append(i)
      }
      b.append(u)
    }
    f.append(b)
    n.push(f)
  }
  const radio = fold('Vehicle radio · ' + catalogue.name, catalogue.tracks.length),
    list = el('ul', '', 'one')
  for (const song of catalogue.tracks) list.append(el('li', song.title + ' · ' + song.genre))
  const note = el(
    'p',
    'Original music made for the game with ACE Music V1 Flash, including synthetic Finnish vocals. Kaiku plays a separate instrumental loop of ' +
      catalogue.loop.title +
      '. The stations and frequencies are fictional.'
  )
  radio.append(note, list)
  const speech = fold('Finnish voices', 10)
  speech.append(
    el(
      'p',
      import.meta.env.DEV
        ? 'Local previews can use Kaiku (ZONOS3-Mini) for street dialogue. Announcements and fallback voices use Supertonic 3.'
        : 'Announcements use F5. Street dialogue uses F1–F4 and M1–M5. Speech generated locally with Supertonic 3.'
    ),
    link('Supertonic 3', 'https://huggingface.co/Supertone/supertonic-3')
  )
  const ice = fold('Lake skating')
  ice.append(
    el('p', 'Pyykkipojan polkka · Tampere Simulator'),
    el('p', 'Skate blades and fire · OpenAI Sound'),
    link('Kota fabrics and wood · Poly Haven CC0', 'https://polyhaven.com/license')
  )
  const concert = fold('Laikunlava')
  concert.append(el('p', 'Nainen joka hukkui Tammerkoskeen'))
  into.replaceChildren(...n, speech, radio, ice, concert)
}

const dlg = el('dialog'),
  body = el('div', '', 'body'),
  box = el('div', '', 'in')
let done = false
{
  const style = el('style', css),
    head = el('header'),
    h = el('h2', 'Credits'),
    x = el('button', 'Close', 'ghost')
  dlg.id = 'credits'
  h.id = 'credits-title'
  dlg.setAttribute('aria-labelledby', h.id)
  x.type = 'button'
  x.onclick = () => dlg.close()
  body.tabIndex = -1
  head.append(h, x)
  body.append(box)
  dlg.append(head, body)
  document.head.append(style)
  document.body.append(dlg)
}
async function load() {
  if (done) return
  box.replaceChildren(el('p', 'Loading credits…'))
  try {
    const r = await fetch(BASE + 'credits.json', { cache: 'no-cache' })
    if (!r.ok) throw new Error('HTTP ' + r.status)
    const list = await r.json()
    const { creditsOfDetails } = await import('./community/credits.js')
    list.sections.splice(-1, 0, ...creditsOfDetails())
    fill(box, list)
    done = true
  } catch (e) {
    console.warn('no credits', e)
    const b = el('button', 'Try again')
    b.type = 'button'
    b.onclick = load
    box.replaceChildren(el('p', 'The credits could not be loaded. Check your connection and try again.'), b)
  }
}
export function openCredits() {
  if (dlg.open) return
  document.exitPointerLock?.()
  dispatchEvent(new Event('blur')) // the game lets go of all keys and sticks on blur
  dlg.showModal()
  body.focus()
  load()
}
dlg.addEventListener('close', () => {
  if (document.querySelector('#start.off')) document.activeElement?.blur?.()
})
// While the page is open the game must not see keys, touches or drags. This listener is added before the game adds its own.
for (const n of [
  'keydown',
  'pointerdown',
  'pointermove',
  'mousedown',
  'touchstart',
  'touchmove',
  'contextmenu',
  'dblclick'
])
  addEventListener(
    n,
    (e) => {
      if (dlg.open) e.stopImmediatePropagation()
    },
    { capture: true, passive: true }
  )
document.addEventListener('click', (e) => {
  if (e.target instanceof Element && e.target.closest('[data-credits]')) {
    e.target.closest('.tb.more')?.classList.remove('on')
    openCredits()
  }
})
// the touch menu is made when the game has loaded
const menu = () => {
  const m = document.querySelector('#touch .tb.more')
  if (!m) return false
  if (!m.querySelector('[data-credits]')) {
    const b = el('button', 'Credits')
    b.type = 'button'
    b.dataset.credits = ''
    m.append(b)
  }
  return true
}
if (!menu()) {
  const o = new MutationObserver(() => {
    if (menu()) o.disconnect()
  })
  o.observe(document.body, { childList: true })
}
