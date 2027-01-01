import { tr } from '../../words.js'
export default {
  id: 'bus',
  name: tr('Bus shift', 'Bussivuoro'),
  place: 'Keskustori',
  x: -58,
  z: 104,
  r: 3,
  time: tr('4 minutes', '4 minuuttia'),
  offer: tr('take over the bus', 'ota bussi ajoon'),
  hint: tr('A bus on Keskustori is waiting for its driver.', 'Keskustorilla bussi odottaa kuljettajaa.'),
  goal: tr('Drive one short round on time and gently.', 'Aja lyhyt kierros ajallaan ja pehmeästi.'),
  controls: [['Space', tr('play', 'pelaa')]],
  load: () => import('./game.js')
}
