// What the cube and the bands of light show during the contest. Signs in the arena are in Finnish, as everywhere in the city.
const F = '"Avenir Next Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif',
  word = (g, t, x, y, h, al = 'center', col = '#fff') => {
    g.font = `800 ${h}px ${F}`
    g.textAlign = al
    g.textBaseline = 'middle'
    g.fillStyle = col
    g.fillText(t, x, y)
  },
  marks = (g, r, n, x, y, s) => {
    for (let i = 0; i < 5; i++) {
      const q = r[i],
        X = x + i * s * 2.7
      g.beginPath()
      g.arc(X, y, s, 0, 7)
      g.lineWidth = s * 0.24
      g.strokeStyle = i === n && !q ? '#fff' : '#7f8aa0'
      if (q === 'goal') {
        g.fillStyle = '#3ecb6e'
        g.fill()
      } else if (q) {
        g.strokeStyle = '#e2453c'
        g.moveTo(X - s * 0.5, y - s * 0.5)
        g.lineTo(X + s * 0.5, y + s * 0.5)
        g.moveTo(X + s * 0.5, y - s * 0.5)
        g.lineTo(X - s * 0.5, y + s * 0.5)
      }
      if (q !== 'goal') g.stroke()
    }
  }
/** A: the arena. o: { r: results so far, n: the shot of now, seat, row, team, run: goals running, best, intro } bands: the bands of light too */
export function screens(A, o, bands = true) {
  const { r, n, seat, row, team, run, best, intro } = o,
    col = ['#d8521c', '#e8b820'][team],
    c = A.cS.getContext('2d'),
    extra = n > 4,
    name = `PAIKKA ${seat}, RIVI ${row}`
  c.fillStyle = intro ? col : '#070a14'
  c.fillRect(0, 0, 1024, 124)
  if (intro) word(c, name, 512, 66, 96, 'center', team ? '#0a2a16' : '#fff')
  else {
    c.fillStyle = col
    c.fillRect(0, 0, 18, 124)
    c.fillRect(1006, 0, 18, 124)
    word(c, extra ? 'VIELÄ YKSI' : 'RANKKARIT', 46, 42, 50, 'left')
    word(c, name, 46, 92, 34, 'left', '#b8c4d8')
    if (extra) {
      if (run) word(c, `PUTKI ${run}`, 560, 64, 76, 'left')
      word(c, `ENNÄTYS ${best}`, 980, 64, 40, 'right', '#b8c4d8')
    } else marks(c, r, n, 560, 63, 34)
  }
  A.tS.needsUpdate = true
  if (!bands) return
  const g = A.cL.getContext('2d')
  for (const y of [0, 64]) {
    g.fillStyle = y ? '#101f66' : '#0b1026'
    g.fillRect(0, y, 2048, 64)
    for (let i = 0; i < 4; i++) {
      g.fillStyle = col
      g.fillRect(i * 512, y, 10, 64)
      if ((i + (y ? 1 : 0)) % 2)
        extra
          ? word(g, run ? `PUTKI ${run}` : 'VIELÄ YKSI', i * 512 + 260, y + 34, 46)
          : marks(g, r, n, i * 512 + 110, y + 32, 18)
      else word(g, y ? name : 'RANGAISTUSLAUKAUS', i * 512 + 260, y + 34, 42)
    }
  }
  A.tL.needsUpdate = true
}
