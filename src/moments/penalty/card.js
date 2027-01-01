import { tr } from '../../words.js'
export default {
  id: 'penalty',
  name: tr('Penalty shot', 'Rangaistuslaukaus'),
  place: 'Nokia Arena',
  x: 659,
  z: 518,
  r: 3,
  time: tr('2 minutes', '2 minuuttia'),
  offer: tr('take a penalty shot', 'ota rangaistuslaukaus'),
  hint: tr('The crowd wants a shooter.', 'Yleisö haluaa laukojan.'),
  goal: tr('Beat the goalkeeper.', 'Voita maalivahti.'),
  controls: [['Space', tr('play', 'pelaa')]],
  load: () => import('./game.js')
}
