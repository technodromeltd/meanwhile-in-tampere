import { tr } from '../../words.js'

// The bus stands beside the platforms on the south side of Keskustori with its front door open; the ring lies at that door.
export default {
  id: 'bus',
  name: tr('Bus shift', 'Bussivuoro'),
  place: 'Keskustori',
  x: -42.9,
  z: 106.1,
  r: 3,
  stand: [-41.9, 103.4],
  yaw: 2.32,
  time: tr('4 minutes', '4 minuuttia'),
  offer: tr('take one short round', 'aja yksi lyhyt kierros'),
  hint: tr(
    'The traffic office calls on the radio of an empty bus: could somebody take one short round?',
    'Tyhjän bussin radiosta kuuluu liikennetoimisto: ehtisikö joku ajaa yhden lyhyen kierroksen?'
  ),
  goal: tr(
    'Three stops and back to the square, with people standing and a wedding cake on the floor. Drive gently for the stars, or wildly for the biggest bill.',
    'Kolme pysäkkiä ja takaisin torille. Kyydissä seistään, ja lattialla on hääkakku. Aja nätisti, niin saat tähdet, tai hurjasti, niin saat suurimman laskun.'
  ),
  controls: [
    [
      'W S',
      tr('drive and brake, short presses brake softly', 'kaasu ja jarru, lyhyet painallukset jarruttavat pehmeästi')
    ],
    ['A D', tr('steer', 'ohjaus')],
    ['E', tr('open and close the doors', 'ovet auki ja kiinni')],
    ['Space', tr('emergency brake', 'hätäjarru')],
    ['V', tr('from the seat, from behind, or inside the bus', 'kuskin paikalta, takaa tai bussin sisältä')]
  ],
  moving: true,
  keys: ['KeyV', 'KeyQ', 'Comma', 'Period'],
  load: () => import('./game.js')
}
