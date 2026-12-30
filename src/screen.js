// Small rules of the screens and controls that need no browser (tests/screens.test.js).

// How far a wheel event turns, in notches of a mouse wheel. A trackpad sends dozens of small steps a second: counted as whole notches,
// one stroke of two fingers would go from one end of a scale to the other.
export const notch = (e) =>
  Math.max(-1, Math.min(1, (e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1)) / 100))

// The day that each season stands for: [month, day], and the same in words for the corner of the screen.
export const day = (S) => (S.snow ? [2, 14] : S.frost ? [10, 11] : [7, 15])
export const dayText = (S) => (S.snow ? '14 February' : S.frost ? '11 October' : '15 July')

// The buttons of a controller as they are printed on it. p: the sign of its upper button, △ on a PlayStation, Y on all others.
const XBOX = { R2: 'RT', L2: 'LT', R1: 'RB', L1: 'LB', L3: 'LS', R3: 'RS', Share: 'View', Options: 'Menu' },
  PS = { A: '✕', B: '○', X: '□', Y: '△' }
export const button = (p, n) => (p === '△' ? PS[n] : XBOX[n]) || n
