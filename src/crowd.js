import { U } from './shared.js'
import { Jobs } from './crowdgpu.js'
import { Vehicles3D } from './vehicles3d.js'
import { People3D } from './people3d.js'
import { Cabin } from './cabin.js'
// Starts the real people and vehicles once the world is playable and runs them after the camera is placed.
export class Crowd {
  constructor(o) {
    Object.assign(this, o)
    this.jobs = new Jobs()
    const { renderer: r, scene, camera, W, S } = o
    this.cars = new Vehicles3D(r, scene, camera, W, o.traffic, this.jobs, S)
    this.folk = new People3D(r, scene, camera, W, o.people, this.jobs, S, this.cars)
    o.traffic.folk = this.folk
    this.cars.brake = () => (S.v > 0.4 && (o.K.KeyS || o.K.ArrowDown || o.K.padBrake)) || o.K.Space
    this.err = []
    this.cabin = this.cars.cabin = new Cabin({ ...o, cars: this.cars, folk: this.folk, jobs: this.jobs })
  }
  async start() {
    const t = performance.now(),
      run = async (n, p) => {
        try {
          await p.load()
          ;(this.ms ||= {})[n] = Math.round(performance.now() - t)
        } catch (e) {
          p.state = 'none'
          this.err.push(n + ': ' + e.message)
        }
      }
    await Promise.all([run('cars', this.cars), run('folk', this.folk)])
  }
  borrow(c) {
    this.cars.borrow(c)
  }
  update(dt) {
    if (!this.go) {
      this.go = true
      setTimeout(() => this.start(), 500)
    } // first picture is on the screen
    const c = this.camera.position,
      high = Math.max(0, c.y - this.W.height(c.x, c.z))
    if (!this.cars.on && !this.folk.on) return
    const t = performance.now()
    this.cars.begin()
    if (this.cars.on) {
      this.mine.material.visible = false
      this.mine.visible = true
    }
    if (this.folk.on) this.av.visible = false // the lamp of the player's car hangs on the old mesh
    this.cars.update(dt)
    this.cabin.folkNow(dt)
    this.folk.draw(dt)
    this.cars.flush(high)
    this.cabin.update(dt, this.camera)
    this.cpu = (this.cpu ?? 0) * 0.95 + (performance.now() - t) * 0.05
  }
}
