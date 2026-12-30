// A connection that stumbles does not leave holes in the city: every file is asked for again when the network drops or the
// host is out of breath (408, 425, 429 and all of 5xx; for some minutes after an upload a few files answer 522). A file that
// is not there (404) is an answer and is not asked for again. Import this first, in the page and in every worker that loads.
const plain = globalThis.fetch.bind(globalThis),
  WAITS = [400, 1500, 4000]
export const busy = (status) => status >= 500 || status === 408 || status === 425 || status === 429
export const nap = (ms) => new Promise((r) => setTimeout(r, ms))
// without any network it makes no sense to use up the attempts: wait for it, at most `ms`
const online = (ms) =>
  globalThis.navigator?.onLine === false && globalThis.addEventListener
    ? new Promise((r) => {
        const t = setTimeout(r, ms)
        globalThis.addEventListener(
          'online',
          () => {
            clearTimeout(t)
            r()
          },
          { once: true }
        )
      })
    : null
/** fetch(), up to four times. `get` and `waits` are for the tests. */
export async function steady(url, o, get = plain, waits = WAITS) {
  if (o?.method && o.method !== 'GET') return get(url, o)
  for (let i = 0; ; i++) {
    let r = null
    try {
      r = await get(url, o)
      if (!busy(r.status) || i >= waits.length) return r
      r.body?.cancel?.().catch(() => {})
    } catch (e) {
      if (i >= waits.length || e?.name === 'AbortError') throw e
    }
    await online(10000)
    await nap(waits[i] * (0.8 + Math.random() * 0.4))
  }
}
globalThis.fetch = (url, o) => steady(url, o)
