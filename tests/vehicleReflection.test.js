import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { vehicleReflection, vehiclePost } from '../src/vehicleReflection.js'

test('low quality keeps environment lighting without a history texture', () => {
  for (const glass of [false, true]) assert.equal(vehiclePost(false, glass), '')
})

test('vehicle paint and glass use reprojected scene colour only on depth hits', async (t) => {
  const browser = await chromium
    .launch({ channel: 'chrome', args: ['--disable-background-networking', '--enable-unsafe-swiftshader'] })
    .catch((e) => {
      if (!e.message.includes('is not found') && !e.message.includes("doesn't exist")) throw e
      t.skip('Chrome is unavailable')
    })
  if (!browser) return
  t.after(() => browser.close())
  const page = await browser.newPage()
  for (const glass of [false, true]) {
    const pixels = await page.evaluate(
      ({ fd, post }) => {
        const gl = document.createElement('canvas').getContext('webgl2')
        const program = gl.createProgram()
        function attach(type, src) {
          const shader = gl.createShader(type)
          gl.shaderSource(shader, '#version 300 es\n' + src)
          gl.compileShader(shader)
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
          gl.attachShader(program, shader)
        }
        attach(gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}')
        attach(
          gl.FRAGMENT_SHADER,
          `precision highp float;
        uniform vec3 cameraPosition;
        out vec4 result;
        ${fd}
        void main(){
          vec3 vW=vec3(0.,0.,-2.),gN=vec3(1.,0.,0.),outgoingLight=vec3(0.,0.,.5);
          float gC=1.,gS=0.;
          vec3 clearcoatSpecularIndirect=outgoingLight;
          struct Light {vec3 indirectSpecular;};
          Light reflectedLight=Light(outgoingLight);
          ${post}
          result=vec4(outgoingLight,1.);
        }`
        )
        gl.linkProgram(program)
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
        gl.useProgram(program)
        gl.viewport(0, 0, 1, 1)
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
        for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
          gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST)
        // A red and green wall. Moving the previous eye changes which half the ray hits.
        function draw(x, depth, enabled = 1) {
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA32F,
            2,
            1,
            0,
            gl.RGBA,
            gl.FLOAT,
            new Float32Array([1, 0, 0, depth, 0, 1, 0, depth])
          )
          gl.uniform1f(gl.getUniformLocation(program, 'uSSR'), enabled)
          gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uPV'), false, [
            1,
            0,
            0,
            0,
            0,
            1,
            0,
            0,
            0,
            0,
            -1,
            -1,
            x,
            0,
            0,
            0
          ])
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          const pixel = new Uint8Array(4)
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
          return Array.from(pixel)
        }
        return [draw(-1, 4), draw(1, 4), draw(1, 2), draw(1, 400), draw(10, 4), draw(1, 4, 0)]
      },
      { fd: vehicleReflection, post: vehiclePost(true, glass) }
    )
    const miss = [0, 0, 128, 255]
    assert.deepEqual(pixels, [[255, 0, 0, 255], [0, 255, 0, 255], miss, miss, miss, miss])
  }
})
