import bus from './bus/card.js'
import trout from './trout/card.js'
import sauna from './sauna/card.js'
import kyykka from './kyykka/card.js'
import penalty from './penalty/card.js'
export const CARDS = [bus, trout, sauna, kyykka, penalty]
/** ?moment=<id> starts beside a game with its card open */
export const momentLink = (Q) => {
  const c = CARDS.find((q) => q.id === Q.get('moment'))
  if (c && !Q.has('x')) {
    const [x, z] = c.stand || [c.x, c.z]
    Q.set('x', x)
    Q.set('z', z)
    if (c.yaw !== undefined) Q.set('yaw', c.yaw)
  }
  return c?.id
}
