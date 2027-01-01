import { tr } from '../../words.js'
export default {
  id: 'trout',
  name: tr('Trout in the rapids', 'Taimen koskessa'),
  place: 'Tammerkoski',
  x: 30,
  z: -60,
  r: 3,
  time: tr('3 minutes', '3 minuuttia'),
  offer: tr('take the rod', 'ota vapa'),
  hint: tr('Somebody left a fishing rod by the rapids.', 'Kosken rannalla odottaa vapa.'),
  goal: tr('Cast, feel the bite and land a trout.', 'Heitä, tunne tärppi ja väsytä taimen.'),
  controls: [['Space', tr('play', 'pelaa')]],
  load: () => import('./game.js')
}
