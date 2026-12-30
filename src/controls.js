// All controls on one page, for the start page and for H during the game.
import { TOUCH } from './quality.js'
const $ = (s) => document.querySelector(s)
export const GROUPS = [
  [
    'On foot',
    [
      ['W A S D', 'move'],
      ['Mouse', 'look around'],
      ['Shift', 'run'],
      ['Space', 'jump'],
      ['Shift + Space', 'vault or grab a ledge'],
      ['Ctrl', 'lower from a ledge'],
      ['F', 'fly, and land again']
    ]
  ],
  [
    'Vehicles',
    [
      ['E', 'get in or out'],
      ['B', 'choose a vehicle'],
      ['W A S D', 'drive and steer'],
      ['Space', 'handbrake'],
      ['V', 'change camera'],
      ['Q / X', 'radio stations / power'],
      [', / .', 'change station'],
      ['− / +', 'radio volume'],
      ['C', 'dashboard camera'],
      ['O', 'drive assistant']
    ]
  ],
  [
    'Things to do',
    [
      ['M', 'map and travel'],
      ['K', 'city walk, 10 sights'],
      ['J', 'delivery job'],
      ['P', 'photo mode']
    ]
  ],
  [
    'World and screen',
    [
      ['T / G', 'time forward or back'],
      ['N', 'next season'],
      ['R', 'weather'],
      ['U', 'hide or show texts'],
      ['L', 'lighter or full graphics'],
      ['H', 'these controls']
    ]
  ]
]
const FIRST = [
  ['W A S D', 'move'],
  ['Mouse', 'look around'],
  ['E', 'get in or out'],
  ['B', 'vehicles'],
  ['M', 'map'],
  ['H', 'all controls']
]
const row = ([a, b]) => `<span><kbd>${a}</kbd>${b}</span>`
const page = (groups) =>
  groups
    .map(
      ([n, L]) =>
        `<section><h3>${n}</h3><dl>${L.map(([a, b]) => `<dt><kbd>${a}</kbd></dt><dd>${b}</dd>`).join('')}</dl></section>`
    )
    .join('')
const TOUCHES = [
  'Left thumb moves or drives. Push fully and hold Jump to freerun.',
  'Right thumb looks around.',
  'Tap Rides to choose a vehicle. Tap Radio when driving or at the helm.'
]
// list: the buttons of a controller ([name, what it does]), or nothing for the keyboard
export function showControls(list) {
  $('#keys').innerHTML = list
    ? list.slice(0, 6).map(row).join('')
    : TOUCH
      ? TOUCHES.map((t) => `<span>${t}</span>`).join('')
      : FIRST.map(row).join('')
  $('#keys2').innerHTML = page(list ? [['Controller', list]] : GROUPS)
  $('#help').classList.toggle('one', !!list)
  $('#tips').innerHTML = list || TOUCH ? '' : FIRST.slice(2).map(row).join('')
}
export const helpOn = () => $('#help').classList.contains('on')
export const toggleHelp = (on) => $('#help').classList.toggle('on', on)
export function initControls() {
  showControls()
  $('#help .close').onclick = () => toggleHelp(false)
  document.querySelectorAll('[data-help]').forEach((b) => (b.onclick = () => toggleHelp()))
}
