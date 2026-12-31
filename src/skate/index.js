import { opened } from '../later.js'
import { atRental } from './landing.js'
import { euros, prices } from '../wallet.js'
import { tr } from '../words.js'

// Only download the models and build the trail when someone visits the
// winter waterfront. A winter outing owns neither a renderer nor a clock.
export function iceSkating(game) {
  const { S, scene, sound, toast } = game
  let tour,
    loading,
    boarding = false,
    retry = 0
  const nearby = () => !!S.snow && Math.abs(S.p.x + 1200) < 820 && Math.abs(S.p.z + 1420) < 1100
  function load() {
    if (!loading)
      loading = opened
        .then(() => import('./tour.js'))
        .then((m) => m.makeTour(game))
        .then((t) => {
          tour = t
          scene.add(t.root)
          t.show(nearby())
          return t
        })
        .catch((e) => {
          console.warn('Skating unavailable', e)
          loading = null
          retry = performance.now() + 30000
        })
    return loading
  }
  function offer() {
    if (!S.snow || S.mode !== 'walk') return
    if (atRental(S))
      return {
        t: 'skate',
        s: boarding
          ? tr('Lacing up…', 'Luistimet jalkaan…')
          : tr(
              'Get skates · Siilinkarin Kotakahvila 1.5 km · ticket ',
              'Ota luistimet · Siilinkarin Kotakahvila 1,5 km · lippu '
            ) + euros(prices.kota)
      }
    if (tour?.atCafe()) return { t: 'skate', cafe: true, s: 'Siilinkarin Kotakahvila' }
  }
  async function use(n) {
    if (boarding) return
    boarding = true
    try {
      sound.start()
      sound.x?.resume().catch(() => {})
    } catch {}
    const ride = await load()
    boarding = false
    // A map trip or a change of season may have happened while loading.
    const now = offer()
    if (!now || now.cafe !== n.cafe || S.rest || S.mount || S.photo?.on || S.transport?.open) return
    if (!ride)
      return toast(
        'Näsijärvi',
        tr('Could not load the skates. Try again.', 'Luistimet eivät latautuneet. Yritä uudelleen.')
      )
    ride.enter(n.cafe)
  }
  function update(dt) {
    const near = nearby()
    if (!tour) {
      if (near && !loading && performance.now() >= retry) load()
      return
    }
    if (!S.snow && S.mode === 'skate') tour.leave(false)
    tour.show(near)
    if (near) tour.update(dt)
  }
  return {
    offer,
    use,
    update,
    key: (c) => tour.key(c),
    pad: (p, hit) => tour.pad(p, hit),
    travel() {
      if (S.mode === 'skate') tour.leave(false)
    },
    release() {
      tour?.release()
    },
    get indoors() {
      return !!tour?.indoors
    },
    get trip() {
      return tour?.trip
    }
  }
}
