import { tr } from '../../words.js'

// What passengers bring along, and what it turns into when the bus is driven badly. Only numbers and names, no three.js:
// how a thing looks is in stuff.js, how it moves in physics.js, what it does to the day in mayhem.js.
// Every thing is a few balls [x, y, z, radius, share of the weight]; y = 0 is its bottom.
const ring = (n, r, y, b, k = 1, t = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + t) / n) * Math.PI * 2
      return [Math.cos(a) * r, y, Math.sin(a) * r, b, k]
    }),
  box = (x, y, z, r, k = 1) =>
    [-1, 1].flatMap((a) =>
      [0, 1].flatMap((b) => [-1, 1].map((c) => [a * (x / 2 - r), b ? y - r : r, c * (z / 2 - r), r, k]))
    )
// a wedding cake is for thirty people
const Z = 1.3,
  zoom = (l) => l.map(([x, y, z, r, k = 1]) => [x * Z, y * Z, z * Z, r * Z, k])
export const CREAM = 0xfff1da,
  YOLK = 0xf3a51c,
  SOUP = 0xb3b04c,
  JAM = 0x8c0f1f,
  JUICE = 0xf08a1e,
  MILK = 0xf7f7f2,
  WATER = 0xb9d3da
// m kilograms; mess: a knock of this speed (m/s) leaves a splat of goo; snap: this one breaks it, into: what comes out, with places;
// pull: it gives way under this much braking (m/s²) even if nothing touches it; bits: small pieces; price in euros, asked for once
export const THINGS = {
  wedding: {
    name: tr('wedding cake', 'hääkakku'),
    price: 480,
    m: 6,
    mu: 0.55,
    zoom: Z,
    balls: zoom([...ring(6, 0.13, 0.05, 0.05), ...ring(4, 0.07, 0.18, 0.045, 0.6), [0, 0.29, 0, 0.045, 0.4]]),
    snap: 1.2,
    pull: 4,
    into: [
      ['tier1', 0, 0, 0],
      ['tier2', 0, 0.112 * Z, 0],
      ['tier3', 0, 0.214 * Z, 0],
      ['couple', 0, 0.302 * Z, 0]
    ],
    goo: CREAM,
    sound: 'splat'
  },
  tier1: {
    m: 2.6,
    mu: 0.3,
    zoom: Z,
    balls: zoom([...ring(7, 0.125, 0.052, 0.05), [0, 0.052, 0, 0.05]]),
    mess: 0.9,
    snap: 3.3,
    goo: CREAM,
    size: 0.2,
    bits: [['crumb', 9]],
    sound: 'splat'
  },
  tier2: {
    m: 1.5,
    mu: 0.24,
    zoom: Z,
    balls: zoom([...ring(6, 0.085, 0.048, 0.046), [0, 0.048, 0, 0.046]]),
    mess: 0.9,
    snap: 2.9,
    goo: CREAM,
    size: 0.16,
    bits: [['crumb', 7]],
    sound: 'splat'
  },
  tier3: {
    m: 0.8,
    mu: 0.24,
    zoom: Z,
    balls: zoom(ring(5, 0.045, 0.042, 0.04)),
    mess: 0.9,
    snap: 2.5,
    goo: CREAM,
    size: 0.13,
    bits: [['crumb', 5]],
    sound: 'splat'
  },
  couple: {
    m: 0.1,
    bounce: 0.35,
    zoom: Z,
    balls: zoom([
      [0, 0.02, 0, 0.02],
      [0, 0.062, 0, 0.018, 0.5]
    ]),
    sound: 'clink'
  },
  cake: {
    name: tr('cream cake', 'täytekakku'),
    price: 45,
    m: 1.6,
    mu: 0.4,
    balls: [...ring(6, 0.085, 0.045, 0.043), [0, 0.045, 0, 0.043]],
    mess: 0.9,
    snap: 2.7,
    goo: CREAM,
    size: 0.19,
    bits: [
      ['crumb', 7],
      ['berry', 5]
    ],
    sound: 'splat'
  },
  eggs: {
    name: tr('tray of eggs', 'munakenno'),
    m: 1.8,
    balls: box(0.3, 0.08, 0.3, 0.035),
    snap: 1.5,
    pull: 5.4,
    into: [
      ['tray', 0, 0, 0],
      ...Array.from({ length: 20 }, (_, i) => ['egg', ((i % 5) - 2) * 0.055, 0.075, (Math.floor(i / 5) - 1.5) * 0.06])
    ],
    sound: 'thud'
  },
  tray: { m: 0.1, drag: 0.4, balls: box(0.28, 0.03, 0.28, 0.014) },
  egg: {
    name: [tr('egg', 'kananmuna'), tr('eggs', 'kananmunaa')],
    price: 0.5,
    m: 0.06,
    mu: 0.4,
    balls: [[0, 0.022, 0, 0.022]],
    snap: 1.15,
    goo: YOLK,
    size: 0.05,
    bits: [['shell', 2]],
    sound: 'crack'
  },
  china: {
    name: tr('coffee set', 'kahviastiasto'),
    m: 5,
    balls: [...ring(5, 0.095, 0.035, 0.034), ...ring(5, 0.095, 0.17, 0.034, 1, 0.5), [0, 0.28, 0, 0.055]],
    snap: 1.1,
    pull: 4.6,
    into: [...Array.from({ length: 9 }, (_, i) => ['plate', 0, 0.004 + i * 0.027, 0]), ['teapot', 0, 0.25, 0]],
    sound: 'clink'
  },
  plate: {
    name: [tr('plate', 'lautanen'), tr('plates', 'lautasta')],
    price: 24,
    m: 0.35,
    mu: 0.35,
    balls: [...ring(5, 0.092, 0.013, 0.0125), [0, 0.013, 0, 0.0125]],
    snap: 1.55,
    bits: [['shard', 4]],
    sound: 'smash'
  },
  teapot: {
    name: tr('teapot', 'kahvipannu'),
    price: 85,
    m: 0.7,
    balls: [
      [0, 0.06, 0, 0.06],
      [0.07, 0.07, 0, 0.022, 0.2],
      [-0.07, 0.07, 0, 0.022, 0.2]
    ],
    snap: 1.9,
    bits: [['shard', 6]],
    goo: 0x3a2113,
    size: 0.12,
    sound: 'smash'
  },
  fish: {
    name: tr('fish bowl', 'kultakalan malja'),
    price: 60,
    m: 5,
    balls: [...ring(6, 0.075, 0.06, 0.055), ...ring(5, 0.075, 0.15, 0.05)],
    mess: 1,
    snap: 1.9,
    goo: WATER,
    size: 0.24,
    bits: [['grain', 16]],
    into: [['reijo', 0, 0.1, 0]],
    sound: 'smash'
  },
  reijo: {
    m: 0.08,
    mu: 0.25,
    bounce: 0.3,
    balls: [
      [0.018, 0.02, 0, 0.018],
      [-0.02, 0.02, 0, 0.014, 0.5]
    ]
  },
  soup: {
    name: tr('pea soup', 'hernekeitto'),
    price: 38,
    m: 8,
    mu: 0.42,
    balls: [...ring(6, 0.1, 0.05, 0.05), ...ring(6, 0.1, 0.16, 0.05)],
    snap: 1.3,
    pull: 4.3,
    into: [
      ['pot', 0, 0, 0],
      ['lid', 0, 0.215, 0]
    ],
    goo: SOUP,
    size: 0.26,
    sound: 'clank'
  },
  pot: {
    m: 7,
    mu: 0.3,
    balls: [...ring(6, 0.1, 0.05, 0.05), ...ring(6, 0.1, 0.16, 0.05)],
    mess: 0.5,
    full: 16, // so many splats until it is empty
    goo: SOUP,
    size: 0.22,
    sound: 'clank'
  },
  lid: { m: 0.6, bounce: 0.3, balls: [...ring(6, 0.12, 0.014, 0.013), [0, 0.035, 0, 0.02]], sound: 'clank' },
  sausage: {
    name: tr('black sausage with jam', 'mustamakkara ja hillo'),
    price: 24,
    m: 2,
    balls: box(0.3, 0.12, 0.2, 0.04),
    snap: 1.5,
    pull: 5.2,
    into: [
      ['carton', 0, 0, 0],
      ['jar', 0.07, 0.06, 0],
      ...Array.from({ length: 8 }, (_, i) => [
        'mustis',
        -0.06 + (i % 2) * 0.05,
        0.05 + (i >> 2) * 0.04,
        (i % 4) * 0.045 - 0.07
      ])
    ],
    goo: JAM,
    size: 0.14,
    sound: 'thud'
  },
  carton: { m: 0.1, drag: 0.4, balls: box(0.28, 0.05, 0.18, 0.02) },
  jar: {
    m: 0.4,
    balls: [
      [0, 0.03, 0, 0.03],
      [0, 0.06, 0, 0.03]
    ],
    snap: 1.2,
    goo: JAM,
    size: 0.2,
    bits: [['grain', 7]],
    sound: 'smash'
  },
  mustis: {
    m: 0.12,
    mu: 0.3,
    bounce: 0.25,
    balls: [-1, 0, 1].map((i) => [i * 0.04, 0.019 + Math.abs(i) * 0.006, 0, 0.019]),
    mess: 2.2,
    goo: 0x1d1210,
    size: 0.05,
    sound: 'splat'
  },
  gnome: {
    name: tr('garden gnome', 'puutarhatonttu'),
    price: 75,
    m: 15,
    mu: 0.35,
    balls: [...ring(4, 0.06, 0.06, 0.06), [0, 0.2, 0, 0.1, 2], [0, 0.34, 0, 0.08], [0, 0.46, 0, 0.045, 0.4]],
    snap: 5.2,
    bits: [
      ['shard', 6],
      ['brick', 8]
    ],
    sound: 'clonk'
  },
  balloon: {
    name: [tr('balloon', 'ilmapallo'), tr('balloons', 'ilmapalloa')],
    price: 4,
    m: 0.012,
    lift: 1.45,
    drag: 2.4,
    bounce: 0.5,
    mu: 0.2,
    balls: [[0, 0, 0, 0.13]],
    snap: 5,
    sound: 'pop'
  },
  bag: {
    m: 4,
    mu: 0.5,
    balls: [...ring(5, 0.08, 0.06, 0.06), [0, 0.2, 0, 0.09, 2]],
    snap: 1.5,
    pull: 3.8,
    into: [
      ['sack', 0, 0, 0],
      ['milk', 0.05, 0.08, 0.02],
      ['bread', -0.05, 0.12, 0],
      ...Array.from({ length: 9 }, (_, i) => [
        'orange',
        (i % 3) * 0.075 - 0.075,
        0.24 + Math.floor(i / 3) * 0.07,
        ((i * 2) % 3) * 0.06 - 0.06
      ])
    ],
    sound: 'thud'
  },
  sack: { m: 0.08, drag: 1.5, balls: box(0.2, 0.06, 0.16, 0.025) },
  milk: {
    name: tr('milk', 'maitotölkki'),
    price: 1.3,
    m: 1,
    balls: [0, 1, 2].flatMap((i) => [
      [0.012, 0.035 + i * 0.065, 0.012, 0.035],
      [-0.012, 0.035 + i * 0.065, -0.012, 0.035]
    ]),
    snap: 2.3,
    goo: MILK,
    size: 0.28,
    sound: 'splat'
  },
  bread: { m: 0.5, mu: 0.5, balls: [-2, -1, 0, 1, 2].map((i) => [i * 0.06, 0.032, 0, 0.032]), sound: 'thud' },
  orange: {
    m: 0.2,
    mu: 0.55,
    bounce: 0.35,
    balls: [[0, 0, 0, 0.037]],
    mess: 5.5,
    goo: JUICE,
    size: 0.09,
    sound: 'bump'
  },
  // ---- what is left of things
  drop: { m: 0.01, drag: 0.3, balls: [[0, 0, 0, 0.011]], mess: 0, size: 0.055, gone: true },
  crumb: { m: 0.03, mu: 0.6, balls: [[0, 0, 0, 0.024]], mess: 0.8, goo: CREAM, size: 0.045, once: true },
  berry: { m: 0.01, bounce: 0.2, balls: [[0, 0, 0, 0.013]] },
  shell: { m: 0.002, drag: 1, balls: [[0, 0, 0, 0.01]] },
  shard: { m: 0.05, bounce: 0.25, balls: [[0, 0, 0, 0.012]], sharp: true },
  brick: { m: 0.3, bounce: 0.15, balls: [[0, 0, 0, 0.025]], sharp: true },
  grain: { m: 0.006, bounce: 0.3, balls: [[0, 0, 0, 0.007]], sharp: true }
}
export const WINDOW = { price: 620, name: [tr('window', 'ikkuna'), tr('windows', 'ikkunaa')] }
/** how many of each may be there at once: stuff.js makes room for them */
export const MOST = {
  drop: 90,
  crumb: 60,
  berry: 12,
  shell: 40,
  shard: 70,
  brick: 12,
  grain: 220,
  egg: 24,
  plate: 12,
  orange: 12
}

// where it stands: on the floor of the saloon, on a seat, on the knees of its owner, or it is held in the hand
export const PLACES = {
  left: { at: [-0.9, 0.36, -0.8], stand: [-0.34, -0.8] },
  right: { at: [0.84, 0.36, 0.42], stand: [0.3, 0.4] },
  seat: { at: [0.55, 0.875, -3.44], stand: [0.14, -3.4] },
  lap: null,
  arms: null,
  hand: null
}

/** The bill of the day: what was broken, how often, and what it costs */
export class Bill {
  constructor() {
    this.sum = 0
    this.list = new Map()
  }
  add(key, name, price, n = 1) {
    const o = this.list.get(key) || { key, name, n: 0, sum: 0 }
    o.n += n
    o.sum += price * n
    this.sum += price * n
    this.list.set(key, o)
    return o
  }
  /** the dearest things first */
  get top() {
    return [...this.list.values()].sort((a, b) => b.sum - a.sum || b.n - a.n)
  }
  /** what the traffic office calls it */
  get rank() {
    const s = this.sum
    return s < 1
      ? tr('Not a scratch', 'Ei naarmuakaan')
      : s < 100
        ? tr('A few crumbs', 'Vähän murusia')
        : s < 700
          ? tr('A lively ride', 'Vauhdikas kyyti')
          : s < 2500
            ? tr('The cleaner has questions', 'Siivoojalla on kysyttävää')
            : s < 6000
              ? tr('Rally on wheels of a bus', 'Jyväskylän rallit')
              : tr('This was once a bus', 'Tää oli joskus bussi')
  }
}
/** a line of the bill: '2 windows'. What there can be more of has a name for one and a name for many */
export const label = ({ name, n }) =>
  Array.isArray(name) ? (n > 1 ? n + ' ' + name[1] : name[0]) : (n > 1 ? n + ' × ' : '') + name
export const euros = (v) =>
  (v % 1 && v < 20 ? v.toFixed(2).replace('.', tr('.', ',')) : Math.round(v).toLocaleString(tr('en-GB', 'fi-FI'))) +
  ' €'
