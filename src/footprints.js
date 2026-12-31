import * as THREE from 'three'

// One batch of ground-following boot impressions. Draw only the change in
// light, so the snow, shadows, lamps and pavement texture show through.
function batch(limit, clock, sun) {
  const geo = new THREE.BufferGeometry()
  const pos = new THREE.BufferAttribute(new Float32Array(limit * 12), 3).setUsage(THREE.DynamicDrawUsage)
  const info = new THREE.BufferAttribute(new Float32Array(limit * 16), 4).setUsage(THREE.DynamicDrawUsage)
  const index = new Uint16Array(limit * 6)
  for (let i = 0; i < limit; i++) {
    const n = i * 4
    index.set([n, n + 1, n + 2, n + 2, n + 1, n + 3], 6 * i)
  }
  geo.setIndex(new THREE.BufferAttribute(index, 1))
  geo.setAttribute('position', pos)
  geo.setAttribute('print', info)
  geo.setDrawRange(0, 0)
  const material = new THREE.ShaderMaterial({
    uniforms: { age: clock, sun: { value: sun } },
    depthWrite: false,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    vertexShader: `
      attribute vec4 print;
      uniform float age;
      uniform vec3 sun;
      varying vec2 shoe;
      varying float strength,light;
      void main(){
        float t=age-print.z;
        strength=(1.-smoothstep(.18,1.,t))*(1.-smoothstep(12.,27.,distance(cameraPosition,position)));
        shoe=print.xy;
        light=dot(sun.xz,vec2(cos(print.w),sin(print.w)));
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 shoe;
      varying float strength,light;
      void main(){
        // Local coordinates in metres. Broader forefoot, indented instep,
        // separated heel, light on the raised lip and fine chevron tread.
        vec2 p=shoe;
        float px=max(.001,fwidth(p.y)+fwidth(p.x));
        p.x-=p.y*.095;
        vec2 toe=vec2(p.x+.003,p.y-.061);
        toe.y-=clamp(toe.y,-.014,.024);
        vec2 heel=vec2(p.x,p.y+.094);
        heel.y-=clamp(heel.y,-.013,.011);
        float instep=length(vec2((p.x-.012)*1.45,(p.y+.022)*.65))-.049;
        float d=min(instep,min(length(toe*vec2(1.,.88))-.053,length(heel*vec2(1.,1.16))-.045));
        // A little loose snow breaks the edge. Keep the tread in the heel
        // and forefoot and let the arch make a shallower impression.
        d+=.0025*sin(328.*p.x+84.*p.y)*cos(275.*p.y);
        float line=abs(fract((p.y+.42*abs(p.x))/.026)-.5);
        float grooves=max(1.-smoothstep(.07,.20,line),1.-smoothstep(.002,.004,abs(abs(p.x)-.028)));
        float arch=1.-smoothstep(.008,.04,abs(p.y+.023));
        float tread=grooves*(1.-smoothstep(.002,.013,px))*(1.-arch);
        float w=px*.55+.002;
        float inside=1.-smoothstep(-w,w,d);
        float rim=1.-smoothstep(.002,.009+w,abs(d-.007));
        float shade=inside*(.36-.16*tread-.14*arch)+.12*(1.-smoothstep(.002,.011+w,abs(d+.007)));
        float ridge=rim*(.15+.09*light*sign(p.x));
        gl_FragColor=vec4(vec3(1.)+strength*(ridge-vec3(1.,.94,.83)*shade),1.);
      }`
  })
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = 'Footprints in snow'
  mesh.userData.treatAsOpaque = true // no second transparent pass for AO
  mesh.frustumCulled = false
  return mesh
}

export class Footprints {
  constructor(scene, W, roof, limit) {
    Object.assign(this, { scene, W, roof, limit })
    this.clock = { value: 0 }
    this.count = this.next = 0
    this.points = new Float32Array(12)
    this.sun = new THREE.Vector3()
  }
  update(dt, winter, fall, sun) {
    this.winter = winter
    if (!winter) {
      this.count = this.next = 0
      if (this.mesh) this.mesh.visible = false
      return
    }
    this.sun.copy(sun)
    // Snowfall fills prints faster. Pausing in Photo Mode freezes the clock.
    this.clock.value += dt * (1 / 100 + fall / 24)
    if (this.count && this.clock.value - this.last >= 1) this.count = this.next = 0
    if (this.mesh) this.mesh.visible = !!this.count
  }
  step(p, dx, dz, side, size = 1) {
    const len = Math.hypot(dx, dz)
    if (!this.winter || len < 0.0001 || len > 1) return
    dx /= len
    dz /= len
    const { W, points } = this
    const x = p.x - dz * 0.101 * side * size,
      z = p.z + dx * 0.101 * side * size
    const y = W.height(x, z)
    // No print on an overhead deck, under cover, inside or on open water.
    if (Math.abs(y - p.y) > 0.24 || W.water(x, z) > y || this.roof(W, x, z) > y + 1.6 || W.inside(x, z, y + 0.4)) return
    const h = y + W.lift(x, z)
    for (let i = 0; i < 4; i++) {
      const along = (i & 2 ? 0.185 : -0.185) * size,
        across = (i & 1 ? 0.087 : -0.087) * size
      const u = x + dx * along - dz * across,
        v = z + dz * along + dx * across
      const b = W.height(u, v) + W.lift(u, v)
      if (Math.abs(b - h) > 0.063) return // a raised kerb cuts through this foot
      points[i * 3] = u
      points[i * 3 + 1] = b + 0.005
      points[i * 3 + 2] = v
    }
    if (!this.mesh) {
      this.mesh = batch(this.limit, this.clock, this.sun)
      this.scene.add(this.mesh)
    }
    const g = this.mesh.geometry,
      { position, print } = g.attributes
    const n = this.next * 4
    position.array.set(points, n * 3)
    const right = Math.atan2(dx * side, -dz * side)
    for (let i = 0; i < 4; i++)
      print.setXYZW(n + i, (i & 1 ? 0.087 : -0.087) * side, i & 2 ? 0.185 : -0.185, this.clock.value, right)
    position.needsUpdate = print.needsUpdate = true
    this.last = this.clock.value
    this.next = (this.next + 1) % this.limit
    this.count = Math.min(this.count + 1, this.limit)
    g.setDrawRange(0, this.count * 6)
    this.mesh.visible = true
  }
}
