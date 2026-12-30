import { input } from './touch.js'
// The name of a key as the player has it in front of him: the letter on the keyboard, or the button of the controller in use.
export const key = (k) => {
  const p = input.pad,
    ps = p === '△'
  return !p
    ? k
    : {
        E: p,
        V: ps ? '□' : 'X',
        J: 'D-pad ↓',
        K: ps ? '○' : 'B',
        P: 'R3',
        N: 'D-pad →',
        R: 'D-pad ←',
        M: ps ? 'Share' : 'View'
      }[k] || k
}
