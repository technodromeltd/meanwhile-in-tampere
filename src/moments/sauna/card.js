import { tr } from '../../words.js'
export default {
  id: 'sauna',
  name: tr('Löyly and a dip', 'Löylyt ja pulahdus'),
  place: 'Kuuma, Laukontori',
  // on the paving in front of the entrance
  x: -116.6,
  z: 440.4,
  stand: [-119.6, 438.6],
  yaw: -1.75,
  r: 3,
  time: tr('4 minutes', '4 minuuttia'),
  offer: tr('go to the sauna', 'mene saunaan'),
  hint: tr(
    'The sauna by the harbour is hot, and there is room on the bench.',
    'Sataman sauna on kuuma, ja lauteilla on tilaa.'
  ),
  goal: tr(
    'Throw steam so that the whole bench is happy, then breathe calmly in the lake.',
    'Heitä löylyä niin, että koko laude viihtyy, ja hengitä sitten rauhassa järvessä.'
  ),
  controls: [
    ['Space', tr('first: hold to fill the ladle', 'ensin: pidä pohjassa, kauha täyttyy')],
    [
      'Space',
      tr(
        'then: hold to swing, let go to throw. The water goes where you look',
        'sitten: pidä pohjassa ja päästä, löyly lentää sinne, minne katsot'
      )
    ],
    ['A D', tr('look left or right, as with the mouse', 'katso vasemmalle tai oikealle, kuten hiirellä')],
    ['W S', tr('a bench up or down, later the steps to the lake', 'laudetta ylös tai alas, myöhemmin portaat järveen')],
    ['Space', tr('in the water: hold while you breathe out', 'vedessä: pidä pohjassa, kun hengität ulos')]
  ],
  load: () => import('./game.js')
}
