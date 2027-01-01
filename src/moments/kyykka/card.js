import { tr } from '../../words.js'
// The lawn at the south end of Koskipuisto. The field looks up the river; game.js has its middle and its turn.
export default {
  id: 'kyykka',
  name: tr('Kyykkä with students', 'Kyykkää opiskelijoiden kanssa'),
  place: 'Koskipuisto',
  x: 147.83,
  z: 11.26,
  r: 3.2,
  stand: [146.4, 14.1],
  yaw: (15 * Math.PI) / 8 - 0.12,
  time: tr('3 minutes', '3 minuuttia'),
  offer: tr('pick up a bat', 'ota karttu käteen'),
  hint: tr(
    'Students are throwing wooden bats at small pins on the lawn. They are one player short.',
    'Opiskelijat heittävät kyykkää nurmikolla. Yksi pelaaja puuttuu.'
  ),
  goal: tr(
    'Knock the pins out of the far square with your bats. A pin left inside costs two points, a pin on the line one.',
    'Heitä kyykät ulos takaneliöstä. Neliöön jäänyt kyykkä maksaa kaksi pistettä, viivalle jäänyt yhden.'
  ),
  controls: [
    ['A D', tr('or the mouse: aim', 'tai hiiri: tähtää')],
    ['Space', tr('hold to swing back, let go to throw', 'pidä pohjassa, päästä irti ja heitä')],
    ['W S', tr('steep or flat throw', 'kaari tai matala heitto')]
  ],
  load: () => import('./game.js')
}
