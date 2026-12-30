// Behind the start page: with nothing to draw, the loaders get the whole machine (GQ.pump) until what one sees at the start point is there: house fronts, people, cars, the market.
// Now and then one picture is drawn from the start point, unseen: it asks for the large fronts and close-up ground there and leaves no shader for the first step of the player.
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  over = (s) => s !== 'waiting' && s !== 'loading'
export async function curtain({ facades: f, folk, cars, props3d: p, land, prog, say, picture, limit = 14000 }) {
  const t0 = performance.now(),
    L = [
      ['Putting up the house fronts…', () => over(f.state)],
      ['Setting up the market…', () => over(p.state) || !!(p.pools.stall_o && p.pools.stall_s && p.pools.crate)],
      ['Letting the people out…', () => over(folk.state) && over(cars.state)],
      [
        'Opening the doors…',
        () => f.state !== 'on' || (!f.loads && !f.jobs.length && (f.want || 0) >= 0 && f.fr.every((q) => !q.busy))
      ]
    ]
  let n = 0,
    calm = 0,
    top = 0.62
  for (;;) {
    const open = L.filter((l) => !l[1]())
    prog(
      (top = Math.max(
        top,
        0.62 + 0.36 * Math.max((L.length - open.length) / L.length, (performance.now() - t0) / limit)
      )),
      1
    )
    if (open.length) say(open[0][0])
    calm = open.length ? 0 : calm + 1
    if (calm > 2 || performance.now() - t0 > limit) break
    await wait(150)
    if (over(f.state) ? n++ % 2 === 0 : n++ % 8 === 7)
      try {
        picture()
      } catch (e) {
        console.warn('start', e.message)
      }
  }
  return Math.round(performance.now() - t0)
}
