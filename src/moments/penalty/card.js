import { tr } from '../../words.js'

// Inside, one is asked at the ice and where the door of the arena opens to the stands; outside, a ring waits a few steps beside that door.
const ARENA = 'Nokia Arena',
  inside = (hall) => hall?.in && hall.at.id === ARENA && hall.h,
  // metres from the boards, as in arenageo.js, which belongs to the arena and is not loaded yet
  off = ({ x, z }) => {
    const a = Math.abs(x) - 21.5,
      b = Math.abs(z) - 5.5
    return (a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)) - 8.5
  }
export default {
  id: 'penalty',
  name: tr('Penalty shot', 'Rangaistuslaukaus'),
  place: ARENA,
  x: 662.6,
  z: 525.2,
  r: 1.9,
  yaw: 0.9,
  ring: true,
  time: tr('2 minutes', '2 minuuttia'),
  offer: tr('take the penalty shots', 'lähde laukomaan rankkareita'),
  hint: tr(
    'The arena is looking for a shooter in the crowd. Go to the edge of the ice.',
    'Areenalla haetaan laukojaa yleisöstä. Mene kaukalon reunalle.'
  ),
  goal: tr(
    'Five shots, one goalkeeper. Shoot where he is not. From three goals on you go on until you miss.',
    'Viisi laukausta, yksi maalivahti. Laukaise sinne, missä hän ei ole. Kolmella maalilla jatkat, kunnes menee ohi.'
  ),
  controls: [
    ['W A S D', tr('skate', 'luistele')],
    [tr('Mouse', 'Hiiri'), tr('move the puck and aim, or the arrow keys', 'kuljeta kiekkoa ja tähtää, tai nuolilla')],
    ['Space', tr('shoot, hold for a harder shot', 'laukaise, pohjassa pitäen kovempaa')],
    ['V', tr('your eyes or over the shoulder', 'omin silmin tai olan yli')]
  ],
  load: () => import('./game.js'),
  at({ hall }) {
    const h = inside(hall)
    if (!h) return hall?.in ? false : undefined // outside: the ring
    if (h.view !== 'walk' || h.tv || h.offer()) return false // a seat, skates and the way out come first
    const d = off(h.lp)
    return d < 2.6 || (d > 20.6 && d < 23.4 && h.lp.x > 40 && Math.abs(h.lp.z) < 5)
  },
  tell: ({ hall }) => !!inside(hall)?.canSee?.() // the stands may still be loading
}
