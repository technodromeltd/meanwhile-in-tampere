// The round of the bus shift as data: over Hämeensilta, round the block behind Koskipuisto and back to Keskustori.
// It was drawn over the real lanes (on Hämeenkatu the rails, which buses share) and driven by a test with a 14 m bus.
// x, z: the middle of the bus; the third number rounds that corner with this radius, metres.
export const LINE = [
  [-44.6, 117],
  [-45.3, 112.6],
  [-48.9, 83.7, 11],
  [-5, 77.1, 30],
  [14, 72.1, 40],
  [34, 68.6],
  [100.5, 58.7, 12],
  [121.6, 57.6, 40],
  [144.2, 75.4, 60],
  [164.6, 97.3],
  [189.2, 124],
  [217.5, 155.3, 12],
  [240.8, 164.1, 12],
  [254.7, 150.8, 12],
  [251.2, 118, 40],
  [247.4, 92, 40],
  [242.5, 56, 40],
  [240.5, 33.3, 11],
  [190.6, 40.8, 40],
  [104.3, 54.1],
  [33.9, 64.6, 40],
  [8, 68.4, 40],
  [-4, 69.6, 40],
  [-24, 72.7, 40],
  [-49, 76.7, 11],
  [-46, 100, 30],
  [-44.9, 121]
]
// Where trams come from the side: the bus waits before it drives over their rails.
// from, to: the corners of the line this is about, as places; at: where the ways meet
export const GIVE = [
  { from: [196, 131.5], to: [214.5, 152], at: [219, 156] },
  { from: [246, 82], to: [241.5, 46], at: [237, 37] }
]
// at: the middle of the bus where it halts. on, off: how many get in and out.
export const HALTS = [
  { id: 'keskustori', at: [-45.3, 112.6], on: 3, off: 0 },
  { id: 'silta', at: [-13.5, 78.4], on: 2, off: 1 },
  { id: 'koski', at: [193.5, 128.9], on: 4, off: 1, old: true },
  { id: 'teatteri', at: [-14, 71.15], on: 2, off: 3, runner: true },
  { id: 'loppu', at: [-45.6, 109], on: 0, off: 99, last: true }
]
