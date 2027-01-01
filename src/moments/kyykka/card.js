import { tr } from '../../words.js'
export default {
  id: 'kyykka',
  name: tr('Kyykkä with students', 'Kyykkää opiskelijoiden kanssa'),
  place: 'Koskipuisto',
  x: 90,
  z: -20,
  r: 3,
  time: tr('3 minutes', '3 minuuttia'),
  offer: tr('join the throwing game', 'liity peliin'),
  hint: tr('Students are throwing bats at small wooden pins.', 'Opiskelijat heittävät kyykkää.'),
  goal: tr('Clear the square with your bats.', 'Tyhjennä neliö kartuilla.'),
  controls: [['Space', tr('play', 'pelaa')]],
  load: () => import('./game.js')
}
