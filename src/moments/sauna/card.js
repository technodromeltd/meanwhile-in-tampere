import { tr } from '../../words.js'
export default {
  id: 'sauna',
  name: tr('Löyly and a dip', 'Löylyt ja pulahdus'),
  place: 'Kuuma, Laukontori',
  x: -96,
  z: 428,
  r: 3,
  time: tr('3 minutes', '3 minuuttia'),
  offer: tr('go to the sauna', 'mene saunaan'),
  hint: tr('The sauna by the harbour is hot.', 'Sataman sauna on kuuma.'),
  goal: tr('Keep the steam right, then swim.', 'Pidä löyly sopivana ja mene uimaan.'),
  controls: [['Space', tr('play', 'pelaa')]],
  load: () => import('./game.js')
}
