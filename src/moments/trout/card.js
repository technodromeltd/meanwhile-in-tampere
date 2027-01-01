import { tr } from '../../words.js'
// The grass bank between Satakunnansilta and the old factories: no railing, one metre above the water.
export default {
  id: 'trout',
  name: tr('Trout in the rapids', 'Taimen koskessa'),
  place: 'Tammerkoski',
  x: -1.1,
  z: -301.4,
  r: 2.6,
  stand: [-3.4, -300.6],
  yaw: -1.2,
  time: tr('3 minutes', '3 minuuttia'),
  offer: tr('take the rod', 'ota vapa'),
  hint: tr(
    'A fishing rod waits on the grass by Satakunnansilta, and something is feeding out there.',
    'Satakunnansillan vieressä nurmella odottaa vapa, ja kala käy pinnassa.'
  ),
  goal: tr(
    'Three minutes or three fish. Cast near a ring, wait for the hard pull, then tire the fish out without breaking the line.',
    'Kolme minuuttia tai kolme kalaa. Heitä renkaan lähelle, odota kovaa tärppiä ja väsytä kala niin, ettei siima katkea.'
  ),
  controls: [
    [
      'Space',
      tr(
        'hold and let go to cast, tap to strike, hold to reel',
        'paina ja päästä: heitto, napauta: vastaisku, pidä: kelaa'
      )
    ],
    [tr('Mouse', 'Hiiri'), tr('choose where to cast', 'valitse heiton suunta')],
    ['A D', tr('lean the rod against the fish', 'kallista vapaa kalaa vastaan')],
    ['E', tr('hold the fish until it is strong, then let go', 'pitele kalaa, kunnes se virkoaa, ja päästä')]
  ],
  load: () => import('./game.js')
}
