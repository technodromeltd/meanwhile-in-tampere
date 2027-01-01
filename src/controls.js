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
      ['E', 'talk to someone'],
      ['E', 'sit down or stand up at Laikunlava'],
      ['E', 'order at Keskustori or take a bite'],
      ['1 / 2 / 3', 'choose a reply'],
      ['Space', 'jump'],
      ['Shift + Space', 'vault or grab a ledge'],
      ['Ctrl', 'lower from a ledge']
    ]
  ],
  [
    'Things to do',
    [
      ['M', 'map and travel'],
      ['K', 'city walk, 10 sights'],
      ['E', 'start a small game at a yellow ring'],
      ['J', 'delivery job'],
      ['P', 'photo mode'],
      ['Y', 'copy view link']
    ]
  ],
  [
    'Vehicles',
    [
      ['E', 'get in or out'],
      ['B', 'choose or change vehicle'],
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
    'In the air',
    [
      ['F', 'camera drone / get out there'],
      ['W A S D', 'fly, or FPV pitch and roll'],
      ['Space / C', 'height or FPV thrust'],
      ['Mouse', 'aim the camera'],
      ['Q / E', 'yaw left or right'],
      ['Shift', 'faster'],
      ['Wheel / ±', 'zoom or FPV tilt'],
      ['Z', 'look down / level'],
      ['X', 'lock flight direction'],
      ['V', 'manual FPV / recover']
    ]
  ],
  [
    'Lake skating',
    [
      ['E', 'get skates at Särkänniemi in winter'],
      ['A / D', 'hold and alternate as the light arrives'],
      ['Space', 'brake on the ice'],
      ['V', 'look back or watch the quartet'],
      ['J', 'skip to the last 65 metres'],
      ['P', 'pay at the café door'],
      ['C', 'change seats in the café'],
      ['Esc', 'return skates or choose how to leave the café']
    ]
  ],
  [
    'World and screen',
    [
      ['T / G', 'time forward or back'],
      ['N', 'next season'],
      ['R', 'weather'],
      ['X', 'sound off or on'],
      ['U', 'hide or show texts'],
      ['Esc / F1', 'graphics settings'],
      ['I', 'FIN / ENG'],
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
  [
    'Move and explore',
    [
      ['Left thumb', 'Drag to move or steer. Push fully to run.'],
      ['Right thumb', 'Drag to look around.'],
      ['Use', 'Interact or get in and out.'],
      ['Jump', 'Hold while running to vault or climb.'],
      ['Minimap', 'Tap to open the map. Pinch to zoom or tap a place to travel.'],
      ['Menu', 'Change the time, weather or graphics, or start a city walk.']
    ]
  ],
  [
    'Vehicles and drone',
    [
      ['Vehicles', 'Choose a vehicle from the menu.'],
      ['Brake', 'Hold to slow down.'],
      ['View', 'Switch camera.'],
      ['Radio', 'Choose a station.'],
      ['Menu → Drone', 'Fly with the left stick and aim with the right.'],
      ['⌃ / ⌄', 'Change altitude. Choose Walk from the menu to land.']
    ]
  ]
]
// list: the buttons of a controller ([name, what it does]), or nothing for the keyboard; tips: those of them for the first minute
export function showControls(list, tips = []) {
  $('#keys').innerHTML = (list || FIRST).slice(0, 6).map(row).join('')
  $('#keys2').innerHTML = page(
    list
      ? [
          ['Move and drive', list.slice(0, 10)],
          ['Map, world and screen', list.slice(10)]
        ]
      : TOUCH
        ? TOUCHES
        : GROUPS
  )
  $('#help').classList.toggle('one', !!list)
  $('#tips').innerHTML = (list ? tips : TOUCH ? [] : FIRST.slice(2)).map(row).join('')
}
export const helpOn = () => $('#help').classList.contains('on')
// watch(open) is told when the page opens or closes (main.js: the mouse pointer)
export const watch = { help: null }
export const toggleHelp = (on = !helpOn()) => {
  if (on === helpOn()) return
  $('#help').classList.toggle('on', on)
  watch.help?.(on)
}
export function initControls() {
  showControls()
  if (TOUCH) $('[data-help]').textContent = 'Controls'
  $('#help .close').onclick = () => toggleHelp(false)
  document.querySelectorAll('[data-help]').forEach((b) => (b.onclick = () => toggleHelp()))
}
