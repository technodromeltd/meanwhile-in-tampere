// Opens one file of squeeze.js, off the page.
import { open } from './squeeze.js'
self.onmessage = async (e) => {
  try {
    const r = await open(e.data)
    self.postMessage({ r }, r instanceof ArrayBuffer ? [r] : [])
  } catch (x) {
    self.postMessage({ err: String(x?.message || x) })
  }
}
