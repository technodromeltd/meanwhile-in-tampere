import { input } from './touch.js'
import { button } from './screen.js'
// The name of a key as the player has it in front of him: the letter on the keyboard, or the button of the controller in use.
const ON = { E: 'Y', V: 'X', K: 'B', P: 'R3', B: 'L3', F: 'L1', M: 'Share', H: 'Options', Space: 'R1' },
  PAD = { J: 'D-pad ↓', N: 'D-pad →', R: 'D-pad ←', T: 'D-pad ↑' }
export const key = (k) => (input.pad ? PAD[k] || button(input.pad, ON[k] || k) : k)
// a button of the controller by its PlayStation name: R2 is RT on the others
export const pad = (n) => button(input.pad, n)
