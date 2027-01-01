import './sauna.css'
import { CAST, WHO } from './lines.js'

// Time the exchanges and gestures independently of the subtitle setting.
// An interruption moves the next speaker forward without silencing the last one.
export class Voices {
  constructor(stage, speech) {
    this.speech = speech
    this.box = document.createElement('div')
    this.box.className = 'sauna'
    stage.append(this.box)
    this.queue = []
    this.left = 0
    this.idle = 9
    this.still = 0
    this.who = null
    this.output = null
  }
  // The focus of the conversation can change before a previous speaker finishes.
  speaking(who) {
    if (!this.speech.isSpeaking(CAST[who])) return 0
    return this.who === who && this.loud ? 2 : 1
  }
  get busy() {
    return this.queue.length > 0 || this.left > 0 || this.still > 0
  }
  say(entry, first, after = 0) {
    if (first) {
      this.queue.length = this.queue.findLastIndex((q) => q[2]) + 1
      if (!this.queue.length) this.left = Math.min(this.left, this.loud ? 1.6 : 0.9)
    }
    this.still = Math.max(this.still, after)
    this.queue.push(...entry)
  }
  hush(after = 0) {
    this.queue.length = 0
    this.left = Math.min(this.left, 0.25)
    this.still = after
  }
  update(dt) {
    this.left -= dt
    if (this.still > 0) this.still -= dt
    this.idle = this.left > 0 ? 0 : this.idle + dt
    if (this.left > 0) return
    this.who = null
    if (this.still > 0 || !this.queue.length) return
    const [who, text, loud] = this.queue.shift()
    this.who = who
    this.loud = !!loud
    this.left = (loud ? 1.2 : 1.5) + text.length * (loud ? 0.035 : 0.05)
    const interrupted = this.queue[0]?.[2]
    if (interrupted) this.left *= 0.72
    this.speech.say(CAST[who], text, {
      label: WHO[who],
      level: loud ? 1.24 : 0.95,
      output: this.output(who),
      duration: (seconds) => {
        if (!interrupted && this.who === who && this.left > 0.95) this.left = Math.max(this.left, seconds + 0.18)
      }
    })
  }
}
